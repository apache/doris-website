import type lunr from 'lunr';

// Numeric values match the document groups in interfaces.js and the local search index.
export enum SearchDocumentType {
    Title = 0,
    Heading = 1,
    Description = 2,
    Keywords = 3,
    Content = 4,
}

export interface SearchDocument {
    i: number;
    t: string;
    u: string;
    p?: number;
    b?: string[];
    s?: string;
}

export interface WrappedIndex {
    type: SearchDocumentType;
    documents: SearchDocument[];
    index: lunr.Index;
}

export type MetadataPosition = [start: number, length: number];
export type MatchMetadata = Record<string, Record<string, { position?: MetadataPosition[] }>>;

export interface HighlightChunk {
    html: string;
    textLength: number;
}

export interface InitialSearchResult {
    document: SearchDocument;
    type: SearchDocumentType;
    page?: SearchDocument;
    metadata: MatchMetadata;
    tokens: string[];
    score: number;
    index?: number;
    isInterOfTree?: boolean;
    isLastOfTree?: boolean;
}

export interface SearchResult extends InitialSearchResult {
    index: number;
}

export type SmartTerm = { value: string; trailing?: boolean; maybeTyping?: boolean }[];

export interface WrappedTerm {
    term: SmartTerm;
    missed: number;
}

export interface SmartQuery {
    tokens: string[];
    term: { value: string; presence: lunr.Query.presence; wildcard: number }[];
}
