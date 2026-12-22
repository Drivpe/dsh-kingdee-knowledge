export const VIP = 'https://vip.kingdee.com'
const HDRS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/152.0.0.0',
  Accept: 'application/json',
  'Accept-Language': 'zh-CN,zh;q=0.9',
}
const MAX_KEYWORDS = 7
const MAX_TEXT_LEN = 100
const MAX_ANSWER_DETAILS = 5
const CACHE_MAX = 256

export type Kind = 'knowledge' | 'question' | 'article'
export type FetchLike = (url: string, init?: RequestInit) => Promise<{ ok: boolean; status: number; json(): Promise<any> }>
export interface CoreOpts { cacheTtlS?: number; timeoutMs?: number; fetch?: FetchLike }

export function html2text(h: unknown): string {
  if (!h) return ''
  const s = String(h)
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|h[1-6]|li|table)>/gi, '\n')
    .replace(/<\/t[dh]>/gi, '\t')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  return s.split('\n').map(l => l.replace(/[ \t]{2,}/g, ' ').trim()).filter(Boolean).join('\n')
}

const isTrue = (v: unknown) => String(v ?? '').toLowerCase() === 'true'
const titleOf = (...cs: unknown[]) => cs.map(c => (c == null ? '' : html2text(c).trim())).find(Boolean) ?? null
type ProductInfo = { products: string[]; productIds?: number[]; module?: string }

function productInfo(items: any, source?: any): ProductInfo {
  const names = new Set<string>(), ids = new Set<number>()
  const module = String(source?.moduleName ?? '').trim()
  const direct = { name: source?.productName, id: source?.productId }
  for (const entry of [...(Array.isArray(items) ? items : []), direct]) {
    if (entry?.type && entry.type !== 'product') continue
    const name = String(entry?.name ?? entry?.productName ?? '').trim()
    const id = Number(entry?.productId ?? entry?.id)
    if (name) names.add(name)
    if (Number.isSafeInteger(id) && id > 0) ids.add(id)
  }
  return { products: [...names].slice(0, 3), ...(ids.size && { productIds: [...ids].slice(0, 3) }), ...(module && { module }) }
}
const pickNames = (items: any) => productInfo(items).products

function formatDate(value: unknown): string | null {
  const text = typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''
  if (/^[1-9]\d{9}(\d{3})?$/.test(text)) {
    const ms = Number(text) * (text.length === 10 ? 1000 : 1)
    return new Date(ms + 8 * 3600_000).toISOString().slice(0, 10) // 社区时间 UTC+8
  }
  if (!/^\d{4}-\d{2}-\d{2}([T ]|$)/.test(text) || !Number.isFinite(Date.parse(text))) return null
  const day = text.slice(0, 10)
  return new Date(day).toISOString().startsWith(day) ? day : null
}

export function composeUrl(kind: Kind, id: unknown, answers?: Array<[unknown, boolean?]>): string | null {
  const sid = String(id ?? '').trim()
  if (!sid) return null
  if (kind !== 'question') return `${VIP}/${kind}/${sid}`
  const clean = (answers ?? []).map(([a, ad]) => [String(a ?? '').trim(), Boolean(ad)] as const).filter(([a]) => a)
  const aid = (clean.find(([, ad]) => ad) ?? clean[0])?.[0]
  return aid ? `${VIP}/questions/${sid}/answers/${aid}` : null
}

// In-process TTL cache (single-flight promise coalescing; deletes on failure).
const cache = new Map<string, { promise: Promise<unknown>; exp: number }>()
export function clearCache(): void { cache.clear() }

function cached<T>(key: string, ttlS: number, fn: () => Promise<T>, keep: (value: T) => boolean = () => true): Promise<T> {
  if (ttlS <= 0) return fn()
  const now = Date.now(), hit = cache.get(key)
  if (hit && hit.exp > now) return hit.promise as Promise<T>
  if (hit) cache.delete(key)
  while (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!)
  const drop = () => { if (cache.get(key)?.promise === promise) cache.delete(key) }
  const promise = fn().then(value => { if (!keep(value)) drop(); return value }, err => { drop(); throw err })
  cache.set(key, { promise, exp: now + ttlS * 1000 })
  return promise
}

async function getJson(url: string, opts: CoreOpts): Promise<any> {
  const res = await (opts.fetch ?? fetch)(url, { headers: HDRS, signal: AbortSignal.timeout(opts.timeoutMs ?? 20_000) })
  if (!res.ok) throw new Error(`Upstream HTTP ${res.status}`)
  const data = await res.json()
  if (data && typeof data === 'object' && data.errorCode != null) {
    throw new Error(`UpstreamError ${data.errorCode}: ${String(data.message ?? '').slice(0, 200)}`)
  }
  return data
}

type SearchItem = ProductInfo & {
  id: string; title: string | null; url: string | null; snippet: string | null; updatedAt?: string
} & ({ type: 'knowledge' | 'article' } | {
  type: 'question'; answerId: string | null; adopted: boolean; answersCount: number | null
})

function normItem(item: any): SearchItem | null {
  const kind = String(item?.['entity-type'] ?? '').normalize('NFKC').trim().toLowerCase()
  if (kind !== 'knowledge' && kind !== 'article' && kind !== 'answer') return null
  const hl = item.highlight ?? {}, q = item.question ?? {}
  const source = kind === 'answer' ? { ...item, ...q } : item
  const updatedAt = formatDate(source.updatedAt)
  const meta = { ...productInfo(source.classifies ?? source.products, source), ...(updatedAt && { updatedAt }) }
  if (kind === 'knowledge' || kind === 'article') {
    const id = String((kind === 'knowledge' ? item.knowledgeId : null) ?? item.id ?? '').trim()
    return { type: kind, id, title: titleOf(hl.title, item.title), url: composeUrl(kind, id), ...meta,
      snippet: html2text(hl.content ?? item.summary).slice(0, 120) || null }
  }
  const id = String(item.questionId ?? q.id ?? '').trim(), answerId = String(item.id ?? '').trim() || null
  return { type: 'question', id, title: titleOf(hl['question.title'], q.title, item.title), ...meta,
    answerId, url: composeUrl('question', id, [[answerId]]), adopted: isTrue(item.isAdopt),
    snippet: html2text(hl.description ?? item.summary).slice(0, 120) || null,
    answersCount: q.answers != null && Number.isSafeInteger(Number(q.answers)) ? Number(q.answers) : null }
}

function searchRoute(text: string, product: number, opts: CoreOpts) {
  return cached(`s:${product}:${text}`, opts.cacheTtlS ?? 120, async () => {
    const p = new URLSearchParams({ text, page: '1', pageSize: '10', global: 'false', sortsType: '0' })
    if (product !== 0) p.set('productIds[0]', String(product))
    for (const page of ['1', '2']) {
      p.set('page', page)
      const data = await getJson(`${VIP}/api/search?${p}`, opts)
      if (!Array.isArray(data?.content)) throw new Error('InvalidSearchResponse: expected content array')
      const content: unknown[] = data.content
      const items = content.map(normItem).filter((it): it is SearchItem => !!it?.id)
      if (items.length) return items
      if (page === '1' && data.last === false) continue
      if (page === '1' && !data.content.length && !Number(data.totalElements)) return []
      break
    }
    throw new Error('NoReadableResults: 社区返回了匹配信息，但未取得可读知识、问答或文章')
  }, items => items.length > 0)
}

export async function search(keywords: string | string[], opts: CoreOpts & { product?: number; limit?: number; offset?: number } = {}) {
  const { limit = 10, offset = 0 } = opts
  if (!Number.isInteger(limit) || limit < 1 || limit > 30) throw new Error('limit must be an integer from 1 to 30')
  if (!Number.isSafeInteger(offset) || offset < 0) throw new Error('offset must be a non-negative integer')
  const raw = (Array.isArray(keywords) ? keywords : [keywords]).map(k => String(k ?? '').trim()).filter(Boolean)
  const kws = [...new Set(raw)]
  if (!kws.length) throw new Error('keywords must not be empty')
  if (kws.length > MAX_KEYWORDS) throw new Error(`TooManyKeywords: ${kws.length} > ${MAX_KEYWORDS}`)
  for (const kw of kws) {
    if (kw.length > MAX_TEXT_LEN) throw new Error(`QueryTooLong: "${kw.slice(0, 20)}..." (${kw.length} > ${MAX_TEXT_LEN})`)
  }
  const product = opts.product ?? 93
  const settled = await Promise.allSettled(kws.map(kw => searchRoute(kw, product, opts)))
  const byKey = new Map<string, { item: SearchItem; score: number; matched: number[] }>()
  const errors: Array<{ keyword: string; error: string }> = []
  settled.forEach((r, i) => {
    if (r.status === 'rejected') { errors.push({ keyword: kws[i], error: String(r.reason?.message ?? r.reason) }); return }
    for (const [rank, it] of r.value.entries()) {
      const key = `${it.type}:${it.id}`
      let hit = byKey.get(key)
      if (!hit) {
        hit = { item: it, score: 0, matched: [] }
        byKey.set(key, hit)
      } else if (hit.item.type === 'question' && it.type === 'question') {
        const prev = hit.item
        // Only question-level fields can be merged across different answers.
        const replace = it.adopted !== prev.adopted ? it.adopted : !prev.answerId && it.answerId
        hit.item = { ...(replace ? it : prev), title: prev.title ?? it.title,
          answersCount: prev.answersCount == null ? it.answersCount : Math.max(prev.answersCount, it.answersCount ?? 0) }
      }
      if (hit.matched.at(-1) !== i) {
        hit.matched.push(i)
        hit.score += 1 / (60 + rank + 1)
      }
    }
  })
  if (errors.length === kws.length) throw new Error(errors[0].error)
  const results = [...byKey.values()].sort((a, b) => b.score - a.score).slice(offset, offset + limit)
    .map(({ item, matched }) => ({ ...structuredClone(item), matched }))
  const total = byKey.size, returned = results.length, hasMore = offset + returned < total
  return { keywords: kws, product, total, returned, hasMore, nextOffset: hasMore ? offset + returned : null,
    results, ...(errors.length ? { errors } : {}) }
}

const briefAnswer = (a: any) => ({
  id: String(a?.id ?? ''), adopted: isTrue(a?.isAdopt), creator: a?.creator?.name ?? null,
  contentText: html2text(a?.description ?? a?.summary ?? a?.content),
  discussion: (a?.appendQuestionsAndAnswers ?? []).map((e: any) => ({
    creator: e?.creator?.name ?? null, contentText: html2text(e?.content ?? e?.plainTextContent),
  })).filter((e: any) => e.contentText),
})

export async function read(id: string, kind: Kind, opts: CoreOpts & { maxChars?: number } = {}) {
  const sid = String(id ?? '').trim()
  if (!sid) throw new Error('id must not be empty')
  if (!['knowledge', 'question', 'article'].includes(kind)) throw new Error(`unsupported kind: ${kind}`)
  const data = await cached(`r:${kind}:${sid}`, opts.cacheTtlS ?? 120, async () => {
    if (kind === 'knowledge' || kind === 'article') {
      const path = kind === 'knowledge' ? `/knowledgeapi/knowledge/${sid}` : `/api/articles/${sid}`
      const doc = await getJson(`${VIP}${path}`, opts)
      return { id: sid, type: kind, title: doc.title ?? null, url: composeUrl(kind, sid),
        contentText: html2text(doc.content), products: pickNames(kind === 'knowledge' ? doc.products : doc.classifies),
        updatedAt: doc.updatedAt ?? null }
    }
    const q = await getJson(`${VIP}/api/questions/${sid}`, opts)
    const best = Array.isArray(q.bestAnswer) && q.bestAnswer[0] ? briefAnswer(q.bestAnswer[0]) : null
    let answers: ReturnType<typeof briefAnswer>[] = [], truncated: string | undefined, answersError: string | undefined
    try {
      const page1 = await getJson(`${VIP}/api/questions/${sid}/answers?page=1&pageSize=20`, opts)
      answers = (page1?.content ?? []).map(briefAnswer).sort((a: any, b: any) => Number(b.adopted) - Number(a.adopted))
      if (answers.length > MAX_ANSWER_DETAILS) truncated = 'answer_limit'
      const details = await Promise.allSettled(answers.slice(0, MAX_ANSWER_DETAILS).map(a => getJson(`${VIP}/api/answers/${a.id}`, opts)))
      details.forEach((r, i) => {
        if (r.status === 'rejected') {
          truncated = 'upstream_error'
          answersError ??= String(r.reason?.message ?? r.reason)
          return
        }
        const detail = briefAnswer(r.value)
        if (detail.contentText.length > answers[i].contentText.length) answers[i].contentText = detail.contentText
        if (detail.discussion.length) answers[i].discussion = detail.discussion
      })
    } catch (err: any) {
      truncated = 'upstream_error'
      answersError = String(err?.message ?? err)
    }
    const cands: Array<[string, boolean]> = [...(best ? [[best.id, true] as [string, boolean]] : []), ...answers.map(a => [a.id, a.adopted] as [string, boolean])]
    return { id: sid, type: 'question', title: q.title ?? null, url: composeUrl('question', sid, cands),
      contentText: html2text(q.description), isSolved: q.isSolved ?? null, answersTotal: q.answers ?? answers.length,
      ...(best ? { bestAnswer: best } : {}), answers, ...(truncated ? { truncated } : {}), ...(answersError ? { answersError } : {}) }
  }, value => !('answersError' in value))
  const maxChars = opts.maxChars ?? 16000
  if (maxChars > 0 && JSON.stringify(data).length > maxChars) {
    const out: any = { ...data, contentText: (data.contentText ?? '').slice(0, maxChars), charTruncated: true }
    if (Array.isArray(out.answers)) {
      out.answers = out.answers.map((a: any) => ({ ...a }))
      while (out.answers.length > 1 && JSON.stringify(out).length > maxChars) out.answers.pop()
      if (out.answers.length === 1 && JSON.stringify(out).length > maxChars) {
        const excess = JSON.stringify(out).length - maxChars
        out.answers[0].contentText = out.answers[0].contentText.slice(0, Math.max(0, out.answers[0].contentText.length - excess))
        if (JSON.stringify(out).length > maxChars) out.answers.pop()
      }
    }
    return out
  }
  return data
}
