import type { Kind } from './core.js';
import type { Content } from './content.js';
interface Discussion extends Content {
    creator: string | null;
    discussionIndex?: number;
}
interface Answer extends Content {
    id: string;
    url: string | null;
    adopted: boolean;
    creator: string | null;
    discussion: Discussion[];
}
export interface ReadDoc extends Content {
    id: string;
    type: Kind;
    title: string | null;
    url: string | null;
    products?: string[];
    productIds?: number[];
    module?: string;
    updatedAt?: string | null;
    bestAnswerId?: string;
    isSolved?: boolean | null;
    answersTotal?: number;
    truncated?: 'answer_limit' | 'upstream_error';
    answersError?: string;
    answers?: Answer[];
}
type Page = ReadDoc & {
    charTruncated?: true;
    nextOffset?: number;
};
export declare function pageRead(doc: ReadDoc, offset: number, maxChars: number): Page;
export {};
