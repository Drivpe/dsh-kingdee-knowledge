import type { Kind } from './core.js';
export type Content = {
    contentText: string;
    images?: {
        index: number;
        url: string;
    }[];
    references?: {
        index: number;
        url: string;
        title: string;
        kind?: Kind;
        id?: string;
    }[];
};
export declare function parseContent(html: unknown): Content;
