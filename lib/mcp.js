#!/usr/bin/env node
import { createInterface } from 'node:readline';
import { read, search } from './core.js';
const envNum = (k, fallback) => {
    const n = Number(process.env[k]);
    return process.env[k] != null && Number.isFinite(n) ? n : fallback;
};
const TOOLS = [
    {
        name: 'kingdee_search',
        description: '检索金蝶云社区（清单阶段）。支持多关键词并发（最多 7 个，每个 <= 100 字符），返回标题、摘要与可点原文链接。默认产品线 93（星空旗舰版），可选 87(苍穹)/1(星空企业版)/2(二开问答)/0(不过滤)。',
        inputSchema: {
            type: 'object',
            properties: {
                keywords: { type: 'array', items: { type: 'string' }, description: '1-7 个检索词，每个 <= 100 字符' },
                product: { type: 'integer', description: '产品线编号：93(默认星空旗舰)/87(苍穹)/1(星空企业版)/2(二开问答)/0(不过滤)' },
            },
            required: ['keywords'],
        },
    },
    {
        name: 'kingdee_read',
        description: '读取金蝶云社区单篇全文（knowledge / question / article）。question 会返回问题正文、采纳答案与前 5 条回答详情。',
        inputSchema: {
            type: 'object',
            properties: {
                id: { type: 'string', description: 'kingdee_search 返回的条目 id' },
                kind: { type: 'string', enum: ['knowledge', 'question', 'article'], description: '条目类型' },
            },
            required: ['id', 'kind'],
        },
    },
];
const send = (msg) => process.stdout.write(`${JSON.stringify(msg)}\n`);
async function handle(req) {
    const { id, method, params } = req ?? {};
    if (id === undefined)
        return;
    try {
        if (method === 'initialize') {
            return send({
                jsonrpc: '2.0', id,
                result: {
                    protocolVersion: typeof params?.protocolVersion === 'string' ? params.protocolVersion : '2024-11-05',
                    capabilities: { tools: {} },
                    serverInfo: { name: 'dsh-kingdee-knowledge', version: '0.1.0' },
                },
            });
        }
        if (method === 'ping')
            return send({ jsonrpc: '2.0', id, result: {} });
        if (method === 'tools/list')
            return send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
        if (method === 'tools/call') {
            const name = params?.name, args = params?.arguments ?? {};
            const cacheTtlS = envNum('KINGDEE_CACHE_TTL_S', 120);
            try {
                let data;
                if (name === 'kingdee_search') {
                    const product = args.product ?? envNum('KINGDEE_DEFAULT_PRODUCT_ID', 93);
                    data = await search(args.keywords, { product, cacheTtlS });
                }
                else if (name === 'kingdee_read') {
                    data = await read(args.id, args.kind, { cacheTtlS, maxChars: envNum('KINGDEE_READ_MAX_CHARS', 16000) });
                }
                else {
                    return send({ jsonrpc: '2.0', id, error: { code: -32602, message: `Unknown tool: ${name}` } });
                }
                return send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(data) }] } });
            }
            catch (err) {
                return send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: String(err?.message ?? err) }], isError: true } });
            }
        }
        send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
    }
    catch (err) {
        send({ jsonrpc: '2.0', id, error: { code: -32603, message: String(err?.message ?? err) } });
    }
}
const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', line => {
    const trimmed = line.trim();
    if (!trimmed)
        return;
    try {
        void handle(JSON.parse(trimmed));
    }
    catch {
        send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
    }
});
