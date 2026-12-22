export declare const TOOLS: readonly [{
    readonly name: "kingdee_search";
    readonly description: "按多路排名合并金蝶云社区候选。用结果的 type 和 id 读取原文。部分失败见 errors。";
    readonly inputSchema: {
        readonly type: "object";
        readonly properties: {
            readonly keywords: {
                readonly type: "array";
                readonly items: {
                    readonly type: "string";
                };
                readonly description: "1-7 个检索词，每个 <= 100 字符";
            };
            readonly product: {
                readonly type: "integer";
                readonly description: "未指定时省略，沿用设置，不询问产品线或版本。搜不到时可自行换线，除非用户限定范围。93 星空旗舰版、87 苍穹、1 星空企业版或标准版、2 二开问答、0 跨产品线。";
            };
            readonly limit: {
                readonly type: "integer";
                readonly description: "每次返回 1 至 30 条候选，默认 10。";
            };
            readonly offset: {
                readonly type: "integer";
                readonly description: "翻页时传上次的 nextOffset，保持关键词及产品不变。";
            };
        };
        readonly required: readonly ["keywords"];
    };
}, {
    readonly name: "kingdee_read";
    readonly description: "读取金蝶云社区原文、图片地址和关联链接。问答按采纳优先排序，回答有独立网址。";
    readonly inputSchema: {
        readonly type: "object";
        readonly properties: {
            readonly id: {
                readonly type: "string";
                readonly description: "搜索结果或 references 中的条目 id，保留字符串。";
            };
            readonly kind: {
                readonly type: "string";
                readonly enum: readonly ["knowledge", "question", "article"];
                readonly description: "搜索结果的 type 或 references 中的 kind。";
            };
            readonly offset: {
                readonly type: "integer";
                readonly description: "续读用上次的 nextOffset，保持条目及回答数不变。";
            };
            readonly maxChars: {
                readonly type: "integer";
                readonly description: "本次 JSON 字符预算，正整数，不能超过插件配置。省略时按配置读取。";
            };
            readonly answerLimit: {
                readonly type: "integer";
                readonly description: "问答读取 1 至 5 条回答，默认 5。";
            };
        };
        readonly required: readonly ["id", "kind"];
    };
}];
