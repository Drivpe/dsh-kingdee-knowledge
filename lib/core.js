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
const pickNames = (arr) => (arr ?? []).map((x) => x?.name).filter(Boolean).slice(0, 3);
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
    const data = await res.json();
    if (data && typeof data === 'object' && data.errorCode != null) {
        throw new Error(`UpstreamError ${data.errorCode}: ${String(data.message ?? '').slice(0, 200)}`);
    }
    return data;
}
function normItem(item) {
    const kind = String(item?.['entity-type'] ?? '').normalize('NFKC').trim().toLowerCase();
    const hl = item?.highlight ?? {};
    const products = pickNames(item?.classifies);
    if (kind === 'knowledge') {
        const id = String(item.knowledgeId ?? item.id ?? '');
        return { type: 'knowledge', id, title: titleOf(hl.title, item.title), url: composeUrl('knowledge', id),
            snippet: html2text(hl.content ?? item.summary).slice(0, 400) || null, products, comments: item.comments ?? null };
    }
    if (kind === 'answer') {
        const q = item.question ?? {}, id = String(item.questionId ?? q.id ?? ''), aid = String(item.id ?? '');
        const adopted = isTrue(item.isAdopt);
        return { type: 'question', id, title: titleOf(hl['question.title'], q.title, item.title),
            url: composeUrl('question', id, [[aid, adopted]]), _cands: [[aid, adopted]],
            snippet: html2text(hl.description ?? item.summary).slice(0, 400) || null,
            questionBody: html2text(q.description).slice(0, 500) || null,
            adopted, answersCount: q.answers ?? null, comments: item.comments ?? null,
            products: products.length ? products : (q.moduleName ? [q.moduleName] : []) };
    }
    if (kind === 'article') {
        const id = String(item.id ?? '');
        return { type: 'article', id, title: titleOf(hl.title, item.title), url: composeUrl('article', id),
            snippet: html2text(hl.content ?? item.summary).slice(0, 400) || null, products,
            comments: item.comments ?? null, supports: item.supports ?? null };
    }
    return null;
}
export async function search(keywords, opts = {}) {
    const raw = (Array.isArray(keywords) ? keywords : [keywords]).map(k => String(k ?? '').trim()).filter(Boolean);
    const kws = [...new Set(raw)];
    if (!kws.length)
        throw new Error('keywords must not be empty');
    if (kws.length > MAX_KEYWORDS)
        throw new Error(`TooManyKeywords: ${kws.length} > ${MAX_KEYWORDS}`);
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
        if (kind === 'knowledge' || kind === 'article') {
            const path = kind === 'knowledge' ? `/knowledgeapi/knowledge/${sid}` : `/api/articles/${sid}`;
            const doc = await getJson(`${VIP}${path}`, opts);
            return { id: sid, type: kind, title: doc.title ?? null, url: composeUrl(kind, sid),
                contentText: html2text(doc.content), products: pickNames(kind === 'knowledge' ? doc.products : doc.classifies),
                updatedAt: doc.updatedAt ?? null };
        }
        const q = await getJson(`${VIP}/api/questions/${sid}`, opts);
        const best = Array.isArray(q.bestAnswer) && q.bestAnswer[0] ? briefAnswer(q.bestAnswer[0]) : null;
        let answers = [], truncated, answersError;
        try {
            const page1 = await getJson(`${VIP}/api/questions/${sid}/answers?page=1&pageSize=20`, opts);
            answers = (page1?.content ?? []).map(briefAnswer).sort((a, b) => Number(b.adopted) - Number(a.adopted));
            if (answers.length > MAX_ANSWER_DETAILS)
                truncated = 'answer_limit';
            const details = await Promise.allSettled(answers.slice(0, MAX_ANSWER_DETAILS).map(a => getJson(`${VIP}/api/answers/${a.id}`, opts)));
            details.forEach((r, i) => {
                if (r.status === 'rejected') {
                    truncated = 'upstream_error';
                    answersError ??= String(r.reason?.message ?? r.reason);
                    return;
                }
                const detail = briefAnswer(r.value);
                if (detail.contentText.length > answers[i].contentText.length)
                    answers[i].contentText = detail.contentText;
                if (detail.discussion.length)
                    answers[i].discussion = detail.discussion;
            });
        }
        catch (err) {
            truncated = 'upstream_error';
            answersError = String(err?.message ?? err);
        }
        const cands = [...(best ? [[best.id, true]] : []), ...answers.map(a => [a.id, a.adopted])];
        return { id: sid, type: 'question', title: q.title ?? null, url: composeUrl('question', sid, cands),
            contentText: html2text(q.description), isSolved: q.isSolved ?? null, answersTotal: q.answers ?? answers.length,
            ...(best ? { bestAnswer: best } : {}), answers, ...(truncated ? { truncated } : {}), ...(answersError ? { answersError } : {}) };
    });
    const maxChars = opts.maxChars ?? 16000;
    if (maxChars > 0 && JSON.stringify(data).length > maxChars) {
        const out = { ...data, contentText: (data.contentText ?? '').slice(0, maxChars), charTruncated: true };
        if (Array.isArray(out.answers)) {
            out.answers = out.answers.map((a) => ({ ...a }));
            while (out.answers.length > 1 && JSON.stringify(out).length > maxChars)
                out.answers.pop();
            if (out.answers.length === 1 && JSON.stringify(out).length > maxChars) {
                const excess = JSON.stringify(out).length - maxChars;
                out.answers[0].contentText = out.answers[0].contentText.slice(0, Math.max(0, out.answers[0].contentText.length - excess));
                if (JSON.stringify(out).length > maxChars)
                    out.answers.pop();
            }
        }
        return out;
    }
    return data;
}
