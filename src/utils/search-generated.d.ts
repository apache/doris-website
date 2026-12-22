// The search plugin generates these two modules at build time, after type checking.
declare module '@generated/@yang1666204/docusaurus-search-local/default/generated-constants.js' {
    export const language: string[];
    export const removeDefaultStopWordFilter: boolean;
    export const searchIndexUrl: string;
    export const searchResultLimits: number;
}

declare module '@generated/@yang1666204/docusaurus-search-local/default/generated.js' {
    export const searchResultContextMaxLength: number;
    export const removeDefaultStemmer: boolean;
    export const explicitSearchResultPath: boolean;
    export const searchBarShortcut: boolean;
    export const searchBarShortcutHint: boolean;
    export const searchBarPosition: 'auto' | 'left' | 'right';
    export const docsPluginIdForPreferredVersion: string | undefined;
    export const indexDocs: boolean;
    export const searchContextByPaths: (string | { path: string; label: string | Record<string, string> })[] | null;
    export const hideSearchBarWithNoSearchContext: boolean;
    export const useAllContextsWithNoSearchContext: boolean;
    export const Mark: typeof import('mark.js') | null;
}
