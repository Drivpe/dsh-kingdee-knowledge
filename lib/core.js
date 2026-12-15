export const VIP = 'https://vip.kingdee.com';
const HDRS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/152.0.0.0',
    Accept: 'application/json',
    'Accept-Language': 'zh-CN,zh;q=0.9',
};
const MAX_KEYWORDS = 7;
const MAX_TEXT_LEN = 100;
const MAX_ANSWER_DETAILS = 5;
const CACHE_MAX = 256;
export function html2text(h) {
    if (!h)
        return '';
    const s = String(h)
        .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|tr|h[1-6]|li|table)>/gi, '\n')
        .replace(/<\/t[dh]>/gi, '\t')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    return s.split('\n').map(l => l.replace(/[ \t]{2,}/g, ' ').trim()).filter(Boolean).join('\n').replace(/\n{3,}/g, '\n\n');
}
const isTrue = (v) => String(v ?? '').toLowerCase() === 'true';
const titleOf = (...cs) => cs.map(c => (c == null ? '' : html2text(c).trim())).find(Boolean) ?? null;
export function composeUrl(kind, id, answers) {
    const sid = String(id ?? '').trim();
    if (!sid)
        return null;
    if (kind === 'knowledge')
        return `${VIP}/knowledge/${sid}`;
    if (kind === 'article')
        return `${VIP}/article/${sid}`;
    const clean = (answers ?? []).map(([a, ad]) => [String(a ?? '').trim(), Boolean(ad)]).filter(([a]) => a);
    const aid = (clean.find(([, ad]) => ad) ?? clean[0])?.[0];
    return aid ? `${VIP}/questions/${sid}/answers/${aid}` : null;
}
// In-process TTL cache (single-flight promise coalescing; deletes on failure).
const cache = new Map();
export function clearCache() { cache.clear(); }
function cached(key, ttlS, fn) {
    if (ttlS <= 0)
        return fn();
    const now = Date.now(), hit = cache.get(key);
    if (hit && hit.exp > now)
        return hit.promise;
    if (hit)
        cache.delete(key);
    while (cache.size >= CACHE_MAX)
        cache.delete(cache.keys().next().value);
    const promise = fn().catch(err => { cache.delete(key); throw err; });
    cache.set(key, { promise, exp: now + ttlS * 1000 });
    return promise;
}
async function getJson(url, opts) {
    const res = await (opts.fetch ?? fetch)(url, { headers: HDRS, signal: AbortSignal.timeout(opts.timeoutMs ?? 20_000) });
    if (!res.ok)
        throw new Error(`Upstream HTTP ${res.status}`);
    const d = await res.json();
    if (d && typeof d === 'object' && d.errorCode) {
        throw new Error(`UpstreamError ${d.errorCode}: ${String(d.message ?? '').slice(0, 200)}`);
    }
    return d;
}
function normItem(x) {
    const et = String(x?.['entity-type'] ?? '').normalize('NFKC').trim().toLowerCase();
    const hl = x?.highlight ?? {};
    const products = (x?.classifies ?? []).map((c) => c?.name).filter(Boolean).slice(0, 3);
    if (et === 'knowledge') {
        const id = String(x.knowledgeId ?? x.id ?? '');
        return { type: 'knowledge', id, title: titleOf(hl.title, x.title), url: composeUrl('knowledge', id),
            snippet: html2text(hl.content ?? x.summary).slice(0, 400) || null, products, comments: x.comments ?? null };
    }
    if (et === 'answer') {
        const q = x.question ?? {}, id = String(x.questionId ?? q.id ?? ''), aid = String(x.id ?? '');
        const adopted = isTrue(x.isAdopt);
        return { type: 'question', id, title: titleOf(hl['question.title'], q.title, x.title),
            url: composeUrl('question', id, [[aid, adopted]]), _cands: [[aid, adopted]],
            snippet: html2text(hl.description ?? x.summary).slice(0, 400) || null,
            questionBody: html2text(q.description).slice(0, 500) || null,
            adopted, answersCount: q.answers ?? null, comments: x.comments ?? null,
            products: products.length ? products : (q.moduleName ? [q.moduleName] : []) };
    }
    if (et === 'article') {
        const id = String(x.id ?? '');
        return { type: 'article', id, title: titleOf(hl.title, x.title), url: composeUrl('article', id),
            snippet: html2text(hl.content ?? x.summary).slice(0, 400) || null, products,
            comments: x.comments ?? null, supports: x.supports ?? null };
    }
    return null;
}
export async function search(keywords, opts = {}) {
    const raw = (Array.isArray(keywords) ? keywords : [keywords]).map(k => String(k ?? '').trim()).filter(Boolean);
    const kws = [...new Set(raw)].slice(0, MAX_KEYWORDS);
    if (!kws.length)
        throw new Error('keywords must not be empty');
    for (const kw of kws) {
        if (kw.length > MAX_TEXT_LEN)
            throw new Error(`QueryTooLong: "${kw.slice(0, 20)}..." (${kw.length} > ${MAX_TEXT_LEN})`);
    }
    const product = opts.product ?? 93;
    return cached(`s:${product}:${kws.join('\0')}`, opts.cacheTtlS ?? 120, async () => {
        const settled = await Promise.allSettled(kws.map(kw => {
            const p = new URLSearchParams({ text: kw, page: '1', pageSize: '10', global: 'false', sortsType: '0' });
            if (product !== 0)
                p.set('productIds[0]', String(product));
            return getJson(`${VIP}/api/search?${p}`, opts);
        }));
        const byKey = new Map(), order = [], errors = [];
        settled.forEach((r, i) => {
            if (r.status === 'rejected') {
                errors.push({ keyword: kws[i], error: String(r.reason?.message ?? r.reason) });
                return;
            }
            for (const rawItem of r.value?.content ?? []) {
                const it = normItem(rawItem);
                if (!it || !it.id)
                    continue;
                const key = `${it.type}:${it.id}`, prev = byKey.get(key);
                if (!prev) {
                    byKey.set(key, it);
                    order.push(key);
                    continue;
                }
                if (it.type === 'question' && prev.type === 'question') {
                    prev._cands.push(...it._cands);
                    prev.adopted = prev.adopted || it.adopted;
                    prev.answersCount = Math.max(prev.answersCount ?? 0, it.answersCount ?? 0) || prev.answersCount;
                    prev.comments = Math.max(prev.comments ?? 0, it.comments ?? 0) || prev.comments;
                    prev.snippet ??= it.snippet;
                    prev.questionBody ??= it.questionBody;
                    prev.url = composeUrl('question', prev.id, prev._cands);
                }
            }
        });
        if (!order.length && errors.length === kws.length)
            throw new Error(errors[0].error);
        const results = order.map(k => { const { _cands, ...clean } = byKey.get(k); return clean; });
        return { keywords: kws, product, results, ...(errors.length ? { errors } : {}) };
    });
}
const briefAnswer = (a) => ({
    id: String(a?.id ?? ''), adopted: isTrue(a?.isAdopt), creator: a?.creator?.name ?? null,
    contentText: html2text(a?.description ?? a?.summary ?? a?.content),
    discussion: (a?.appendQuestionsAndAnswers ?? []).map((e) => ({
        creator: e?.creator?.name ?? null, contentText: html2text(e?.content ?? e?.plainTextContent),
    })).filter((e) => e.contentText),
});
export async function read(id, kind, opts = {}) {
    const sid = String(id ?? '').trim();
    if (!sid)
        throw new Error('id must not be empty');
    if (!['knowledge', 'question', 'article'].includes(kind))
        throw new Error(`unsupported kind: ${kind}`);
    const data = await cached(`r:${kind}:${sid}`, opts.cacheTtlS ?? 120, async () => {
        if (kind === 'knowledge') {
            const d = await getJson(`${VIP}/knowledgeapi/knowledge/${sid}`, opts);
            return { id: sid, type: 'knowledge', title: d.title ?? null, url: composeUrl('knowledge', sid),
                contentText: html2text(d.content), products: (d.products ?? []).map((p) => p?.name).filter(Boolean).slice(0, 3), updatedAt: d.updatedAt ?? null };
        }
        if (kind === 'article') {
            const d = await getJson(`${VIP}/api/articles/${sid}`, opts);
            return { id: sid, type: 'article', title: d.title ?? null, url: composeUrl('article', sid),
                contentText: html2text(d.content), products: (d.classifies ?? []).map((c) => c?.name).filter(Boolean).slice(0, 3), updatedAt: d.updatedAt ?? null };
        }
        const d = await getJson(`${VIP}/api/questions/${sid}`, opts);
        const best = Array.isArray(d.bestAnswer) && d.bestAnswer[0] ? briefAnswer(d.bestAnswer[0]) : null;
        let answers = [], truncated;
        try {
            const page1 = await getJson(`${VIP}/api/questions/${sid}/answers?page=1&pageSize=20`, opts);
            answers = (page1?.content ?? []).map(briefAnswer).sort((a, b) => Number(b.adopted) - Number(a.adopted));
            if (answers.length > MAX_ANSWER_DETAILS)
                truncated = 'answer_limit';
            const dets = await Promise.allSettled(answers.slice(0, MAX_ANSWER_DETAILS).map(a => getJson(`${VIP}/api/answers/${a.id}`, opts)));
            dets.forEach((r, i) => {
                if (r.status === 'rejected') {
                    truncated = 'upstream_error';
                    return;
                }
                const det = briefAnswer(r.value);
                if (det.contentText.length > answers[i].contentText.length)
                    answers[i].contentText = det.contentText;
                if (det.discussion.length)
                    answers[i].discussion = det.discussion;
            });
        }
        catch {
            truncated = 'upstream_error';
        }
        const cands = [...(best ? [[best.id, true]] : []), ...answers.map(a => [a.id, a.adopted])];
        return { id: sid, type: 'question', title: d.title ?? null, url: composeUrl('question', sid, cands),
            contentText: html2text(d.description), isSolved: d.isSolved ?? null, answersTotal: d.answers ?? answers.length,
            ...(best ? { bestAnswer: best } : {}), answers, ...(truncated ? { truncated } : {}) };
    });
    const maxChars = opts.maxChars ?? 16000;
    if (maxChars > 0 && JSON.stringify(data).length > maxChars) {
        const out = { ...data, contentText: (data.contentText ?? '').slice(0, maxChars), charTruncated: true };
        if (Array.isArray(out.answers)) {
            out.answers = [...out.answers];
            while (out.answers.length && JSON.stringify(out).length > maxChars)
                out.answers.pop();
        }
        return out;
    }
    return data;
}
