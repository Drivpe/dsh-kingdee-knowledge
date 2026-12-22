const entities = new Map(Object.entries({
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ensp: ' ', emsp: '  ',
    colon: ':', tab: '\t', newline: '\n', hellip: '…', ndash: '–', mdash: '—',
    ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', copy: '©',
}));
function decode(text) {
    return text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (entity, name) => {
        if (!name.startsWith('#'))
            return entities.get(name.toLowerCase()) ?? entity;
        const n = Number(name.slice(1).replace(/^x/i, '0x'));
        if (!n || n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff))
            return '�';
        return n === 160 ? ' ' : String.fromCodePoint(n);
    });
}
function attributes(raw) {
    const attrs = new Map();
    for (const [, name, double, single, bare] of raw.matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
        const key = name.toLowerCase();
        if (!attrs.has(key))
            attrs.set(key, decode(double ?? single ?? bare ?? ''));
    }
    return attrs;
}
function resolve(raw) {
    const value = raw?.trim();
    if (!value || value.startsWith('#'))
        return;
    try {
        const url = new URL(value, 'https://vip.kingdee.com/');
        if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password)
            return url;
    }
    catch {
        return undefined;
    }
}
function target(url) {
    if (url.host !== 'vip.kingdee.com')
        return {};
    const doc = /^\/(knowledge|article)\/(\d+)\/?$/.exec(url.pathname);
    if (doc)
        return { kind: doc[1], id: doc[2] };
    const question = /^\/questions\/(\d+)(?:\/answers\/\d+)?\/?$/.exec(url.pathname);
    return question ? { kind: 'question', id: question[1] } : {};
}
// Tokenize the editor's HTML fragments before decoding entities: &lt;img&gt; is text.
// Quoted attributes may contain '>'. Keep unmatched '<' as literal text.
const tokens = /<!--[\s\S]*?(?:-->|$)|<(\/?)([a-z][\w:-]*)(?=[\s/>])((?:[^<>"']|"[^"]*"|'[^']*')*)>|[^<]+|</gi;
export function parseContent(html) {
    const images = [];
    const references = [];
    const lines = [];
    const lists = [];
    let line = '', prefix = '', hidden = '';
    let anchor;
    let code;
    let row, firstRow = false;
    function flush() {
        if (row)
            return;
        if (line.trim()) {
            lines.push(prefix + line.trim());
            prefix = '';
        }
        line = '';
    }
    function closeAnchor() {
        if (!anchor)
            return;
        const { url, label, fallback } = anchor;
        const title = label.replace(/\s+/g, ' ').trim() || fallback.trim() || url.href;
        const index = references.length + 1;
        references.push({ index, url: url.href, title, ...target(url) });
        line += `[链接${index}]`;
        anchor = undefined;
    }
    function closeCode() {
        if (!code)
            return;
        const { tag, body } = code;
        const block = tag === 'pre' || body.includes('\n');
        let fence = block ? '```' : '`';
        for (const [ticks] of body.matchAll(/`+/g)) {
            if (ticks.length >= fence.length)
                fence = ticks + '`';
        }
        if (block) {
            flush();
            lines.push(fence, body.replace(/^\n|\n$/g, ''), fence);
        }
        else {
            const pad = /^`|`$/.test(body) ? ' ' : '';
            line += fence + pad + body + pad + fence;
        }
        code = undefined;
    }
    for (const [raw, end, name, attrs] of String(html ?? '').replace(/\r\n?/g, '\n').matchAll(tokens)) {
        const tag = name?.toLowerCase();
        if (hidden) {
            if (end && tag === hidden)
                hidden = '';
            continue;
        }
        if (raw.startsWith('<!--'))
            continue;
        if (tag === 'script' || tag === 'style') {
            if (!end)
                hidden = tag;
            continue;
        }
        if (!tag) {
            const text = decode(raw);
            if (anchor)
                anchor.label += text;
            if (code)
                code.body += text;
            else {
                for (const [i, part] of text.split('\n').entries()) {
                    if (i)
                        flush();
                    line += (line.endsWith(' ') ? part.trimStart() : part).replace(/\s+/g, ' ');
                }
            }
        }
        else if (code) {
            if (end && tag === code.tag)
                closeCode();
            else if (tag === 'br' || (end && (tag === 'p' || tag === 'div')))
                code.body += '\n';
        }
        else if (!end && (tag === 'pre' || tag === 'code')) {
            code = { tag, body: '' };
        }
        else if (tag === 'img' && !end) {
            const a = attributes(attrs);
            const url = resolve(a.get('data-src')) ?? resolve(a.get('data-original')) ?? resolve(a.get('src'));
            if (!url)
                continue;
            const index = images.length + 1;
            images.push({ index, url: url.href });
            line += `[图${index}]`;
            if (anchor && !anchor.fallback)
                anchor.fallback = a.get('alt') ?? '';
        }
        else if (tag === 'a') {
            closeAnchor();
            if (!end) {
                const a = attributes(attrs), url = resolve(a.get('href'));
                if (url)
                    anchor = { url, label: '', fallback: a.get('title') ?? '' };
            }
        }
        else if (tag === 'ul' || tag === 'ol') {
            flush();
            if (end)
                lists.pop();
            else
                lists.push(tag === 'ol' ? 1 : null);
        }
        else if (tag === 'li') {
            flush();
            const next = lists.at(-1);
            prefix = end ? '' : '  '.repeat(Math.max(0, lists.length - 1)) + (next == null ? '- ' : `${next}. `);
            if (!end && next != null)
                lists[lists.length - 1] = next + 1;
        }
        else if (tag === 'table') {
            flush();
            firstRow = !end;
        }
        else if (tag === 'tr') {
            if (!end) {
                flush();
                row = [];
            }
            else if (row) {
                lines.push(`| ${row.join(' | ')} |`);
                if (firstRow)
                    lines.push(`| ${row.map(() => '---').join(' | ')} |`);
                row = undefined;
                firstRow = false;
            }
        }
        else if (row && (tag === 'td' || tag === 'th')) {
            if (end)
                row.push(line.trim().replace(/\|/g, '\\|'));
            line = '';
        }
        else if (/^h[1-6]$/.test(tag)) {
            flush();
            prefix = end ? '' : '#'.repeat(Number(tag[1])) + ' ';
        }
        else if (['p', 'div', 'br', 'section', 'blockquote', 'hr'].includes(tag)) {
            if (row)
                line += ' ';
            else
                flush();
        }
    }
    closeCode();
    closeAnchor();
    flush();
    return { contentText: lines.join('\n'), ...(images.length && { images }), ...(references.length && { references }) };
}
