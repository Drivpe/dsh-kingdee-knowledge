export const TOOLS = [
    {
        name: 'kingdee_search',
        description: '并发检索金蝶云社区，返回标题、摘要与原文链接。部分失败见 errors。',
        inputSchema: {
            type: 'object',
            properties: {
                keywords: { type: 'array', items: { type: 'string' }, description: '1-7 个检索词，每个 <= 100 字符' },
                product: { type: 'integer', description: '未指定时省略，沿用设置，不询问产品线或版本。仅按用户明确要求临时覆盖：93 星空旗舰版、87 苍穹、1 星空企业版或标准版、2 二开问答、0 跨产品线。无结果时换词，不切换产品线。' },
            },
            required: ['keywords'],
        },
    },
    {
        name: 'kingdee_read',
        description: '读取金蝶云社区全文。问答含问题、采纳答案与前 5 条回答详情。',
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
