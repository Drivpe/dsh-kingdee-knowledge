export declare const VIP = "https://vip.kingdee.com";
export type Kind = 'knowledge' | 'question' | 'article';
export type FetchLike = (url: string, init?: RequestInit) => Promise<{
    ok: boolean;
    status: number;
    json(): Promise<any>;
}>;
export interface CoreOpts {
    cacheTtlS?: number;
    timeoutMs?: number;
    fetch?: FetchLike;
}
export declare function html2text(h: unknown): string;
export declare function composeUrl(kind: Kind, id: unknown, answers?: Array<[unknown, boolean?]>): string | null;
export declare function clearCache(): void;
export declare function search(keywords: string | string[], opts?: CoreOpts & {
    product?: number;
}): Promise<{
    errors?: {
        keyword: string;
        error: string;
    }[] | undefined;
    keywords: string[];
    product: number;
    results: any[];
}>;
export declare function read(id: string, kind: Kind, opts?: CoreOpts & {
    maxChars?: number;
}): Promise<any>;
