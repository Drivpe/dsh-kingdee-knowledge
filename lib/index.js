import { defineTool } from '@deepseek-ai/dsh-tools';
import { BUNDLED_SKILL_RANK } from '@deepseek-ai/dsh-skill';
import z from '@deepseek-ai/schemastery';
import { clearCache, read, search } from './core.js';
export { clearCache, read, search };
export const name = 'kingdee-knowledge';
export const inject = ['tools', 'skills'];
export const Config = z.object({
    defaultProductId: z.number().default(93).volatile(),
    cacheTtlS: z.number().default(120).volatile(),
    readMaxChars: z.number().default(16000).volatile(),
});
const SKILL_MD = `# 金蝶云社区检索规范

当用户询问金蝶产品（星空旗舰版、苍穹、星空企业版/标准版、星空二开等）的配置、操作、报错、字段、接口问题时，**主动先调用 \`kingdee_search\`，再按标题挑选调用 \`kingdee_read\` 读取全文后作答**。

## 产品线编号（product）
- \`93\`：星空旗舰版（默认，不传即 93）
- \`87\`：苍穹
- \`1\`：星空企业版 / 标准版
- \`2\`：星空侧二开问答专区
- \`0\`：不过滤产品线（仅当用户明确跨产品或指定产品线未召回时使用）

## 拆词原则
- 每路关键词必须 <= 100 字符，最多 7 路；**词的区分度决定召回质量**。
- 保留 1 路完整问题句或核心短语；若有报错码、单据/字段名、标识符，单独成路；避免把泛词单独成路。

## 回答与引用规则
- 结论必须基于 \`kingdee_read\` 读到的原文，并**原样附带返回的 \`url\`**（\`url\` 为 null 时只给标题与类型，不编造链接）。
- 检索召回不足或失败时如实说明，不得退化为猜测或静默降级。
`;
const readCfg = (v, fallback) => (typeof v?.get === 'function' ? v.get() : v) ?? fallback;
export function apply(ctx, config = {}) {
    ctx.tools.register(defineTool({
        name: 'kingdee_search',
        description: '检索金蝶云社区（清单阶段）。支持多关键词并发（最多 7 个，每个 <= 100 字符），返回标题、摘要与可点原文链接。默认产品线 93（星空旗舰版），可选 87(苍穹)/1(星空企业版)/2(二开问答)/0(不过滤)。',
        parameters: {
            keywords: { type: 'array', items: { type: 'string' }, required: true, description: '1-7 个检索词，每个 <= 100 字符' },
            product: { type: 'integer', description: '产品线编号：93(默认星空旗舰)/87(苍穹)/1(星空企业版)/2(二开问答)/0(不过滤)' },
        },
        output: { schema: { type: 'json' }, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] },
        async execute(args) {
            const product = args.product ?? readCfg(config.defaultProductId, 93);
            const cacheTtlS = readCfg(config.cacheTtlS, 120);
            return search(args.keywords, { product, cacheTtlS });
        },
    }));
    ctx.tools.register(defineTool({
        name: 'kingdee_read',
        description: '读取金蝶云社区单篇全文（knowledge / question / article）。question 会返回问题正文、采纳答案与前 5 条回答详情。',
        parameters: {
            id: { type: 'string', required: true, description: 'kingdee_search 返回的条目 id' },
            kind: { type: 'string', enum: ['knowledge', 'question', 'article'], required: true, description: '条目类型' },
        },
        output: { schema: { type: 'json' }, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] },
        async execute(args) {
            const cacheTtlS = readCfg(config.cacheTtlS, 120);
            const maxChars = readCfg(config.readMaxChars, 16000);
            return read(args.id, args.kind, { cacheTtlS, maxChars });
        },
    }));
    const candidate = {
        name: 'kingdee-knowledge',
        description: '金蝶云社区检索规范：产品线编号识别、高区分度拆词、先搜后读与原文链接引用规则。用户问金蝶相关问题时使用。',
        invocation: { modelInvocable: true, userInvocable: true },
        provider: 'kingdee-knowledge',
        source: 'bundled',
        rank: BUNDLED_SKILL_RANK,
        locator: new URL(import.meta.url),
    };
    ctx.skills.registerProvider(() => ({
        name: 'kingdee-knowledge',
        list: () => Promise.resolve([candidate]),
        get: () => Promise.resolve({ ...candidate, content: SKILL_MD }),
    }));
}
