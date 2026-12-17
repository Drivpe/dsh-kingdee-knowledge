#!/usr/bin/env node
import { createInterface } from 'node:readline';
import { TOOLS } from './tools.js';
import { read, search } from './core.js';
const envNum = (k, fallback) => {
    const n = Number(process.env[k]);
    return process.env[k] != null && Number.isFinite(n) ? n : fallback;
};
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
