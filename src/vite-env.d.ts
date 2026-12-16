/// <reference types="vite/client" />

declare module 'virtual:doc-manifest' {
  export interface DocFileEntry {
    id: string;
    sourceFile: string;
    displayName: string;
    fetchPath: string;
    sizeBytes: number;
    updatedAt: string;
  }

  export const DOC_FILES: DocFileEntry[];
}
