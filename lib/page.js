const graphemes = new Intl.Segmenter('zh');
function alignToGraphemeOrMarker(spans, at) {
    const span = spans.find(s => s.start < at && at < s.end);
    if (!span)
        return at;
    const { body: { contentText: text }, start } = span;
    span.segments ??= graphemes.segment(text);
    const index = span.segments.containing(at - start).index;
    const open = text.lastIndexOf('[', index - 1);
    if (open >= 0) {
        const marker = /^\[(?:图|链接)\d+\]/.exec(text.slice(open));
        if (marker && open + marker[0].length > index)
            return start + open;
    }
    return start + index;
}
function fragment(body, contentText) {
    const out = { ...body, contentText };
    if (!body.images && !body.references)
        return out;
    const markers = new Set(contentText.match(/\[(?:图|链接)\d+\]/g));
    if (body.images) {
        out.images = body.images.filter(it => markers.has(`[图${it.index}]`));
        if (!out.images.length)
            delete out.images;
    }
    if (body.references) {
        out.references = body.references.filter(it => markers.has(`[链接${it.index}]`));
        if (!out.references.length)
            delete out.references;
    }
    return out;
}
function layout(doc) {
    const spans = [];
    let total = 0;
    function locate(body) {
        const start = total;
        total += body.contentText.length;
        const span = { start, end: total, body };
        spans.push(span);
        return span;
    }
    const root = locate(doc);
    const answers = doc.answers?.map(a => ({ answer: locate(a), discussion: a.discussion.map(locate) }));
    return { spans, total, root, answers };
}
function windowOf({ root, answers, total }, offset, end) {
    function take({ start, end: stop, body }) {
        if (start === stop)
            return start >= offset && (start < end || end === total) ? { ...body } : undefined;
        if (stop <= offset || start >= end)
            return;
        return fragment(body, body.contentText.slice(Math.max(0, offset - start), end - start));
    }
    const page = take(root) ?? fragment(root.body, '');
    if (answers)
        page.answers = answers.flatMap(({ answer, discussion }) => {
            const part = take(answer);
            const replies = discussion.flatMap((item, discussionIndex) => {
                const piece = take(item);
                return piece ? [{ ...piece, discussionIndex }] : [];
            });
            if (!part && !replies.length)
                return [];
            return [{ ...(part ?? fragment(answer.body, '')), discussion: replies }];
        });
    return end === total ? page : { ...page, charTruncated: true, nextOffset: end };
}
export function pageRead(doc, offset, maxChars) {
    if (!Number.isSafeInteger(offset) || offset < 0)
        throw new RangeError('offset must be a non-negative integer');
    if (!Number.isSafeInteger(maxChars) || maxChars < 0)
        throw new RangeError('maxChars must be a non-negative integer');
    const fits = (page) => !maxChars || JSON.stringify(page).length <= maxChars;
    if (!offset && fits(doc))
        return doc;
    const index = layout(doc);
    const { spans, total } = index;
    if (offset > total)
        throw new RangeError('offset exceeds content length');
    if (alignToGraphemeOrMarker(spans, offset) !== offset)
        throw new RangeError('offset splits a grapheme or media marker');
    if (offset && (!maxChars || total - offset <= maxChars)) {
        const lastPage = windowOf(index, offset, total);
        if (fits(lastPage))
            return lastPage;
    }
    let low = offset + 1, high = Math.min(total - 1, offset + maxChars);
    let best;
    while (low <= high) {
        const mid = Math.floor((low + high) / 2);
        const end = alignToGraphemeOrMarker(spans, mid);
        if (end === offset) {
            low = mid + 1;
            continue;
        }
        const page = windowOf(index, offset, end);
        if (fits(page)) {
            best = page;
            low = mid + 1;
        }
        else
            high = end - 1;
    }
    if (!best)
        throw new RangeError('maxChars too small for metadata and one complete text unit');
    return best;
}
