export type WordMergeStatus =
  | "idle"
  | "loading-files"
  | "ready"
  | "merging"
  | "error";

export type WordMergeItem = {
  id: string;
  file: File;
  fileName: string;
  fileSize: number;
  // Page count Word saved in docProps/app.xml; null when the file has none.
  pageCount: number | null;
  order: number;
};

// An unzipped .docx. Parsed XML parts are cached in `xml` and written back on save.
export type DocxPackage = {
  files: Record<string, Uint8Array>;
  xml: Map<string, Document>;
  mainPath: string;
};

export type DocxRelatedPart = {
  path: string;
  type: string;
};

export type DocxContentType = {
  contentType: string;
  isOverride: boolean;
};

export type DocxNotesKind = "footnotes" | "endnotes" | "comments";

export type DocxHeaderFooterKind = "header" | "footer";

// Shared state while appending documents onto the first one.
export type DocxMergeContext = {
  target: DocxPackage;
  document: Document;
  body: Element;
  nextDrawingId: number;
  nextBookmarkId: number;
  bookmarkNames: Set<string>;
  emptyHeaderFooterIds: Partial<Record<DocxHeaderFooterKind, string>>;
};

// Id remaps for one appended document. Relationship ids are per part, so they
// are passed separately.
export type DocxContentMaps = {
  numIds: Map<string, string>;
  bookmarkIds: Map<string, string>;
  bookmarkNames: Map<string, string>;
  notes: Record<DocxNotesKind, Map<string, string>>;
};
