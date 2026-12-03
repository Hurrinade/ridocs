import type {
  DocxContentMaps,
  DocxHeaderFooterKind,
  DocxMergeContext,
  DocxNotesKind,
  DocxPackage,
  DocxRelatedPart,
} from "@/types/merge-word/merge-word.types";
import {
  addRelationship,
  attributesOf,
  childElements,
  copyPart,
  createWordElement,
  descendants,
  getContentType,
  getRelatedPart,
  getRelationshipTargetPath,
  getRelationships,
  getWordAttribute,
  getXml,
  hasPart,
  isExternalRelationship,
  isWordElement,
  mergeRootNamespaces,
  NS,
  OFFICE_RELATIONSHIP_TYPE,
  parseXml,
  partFileName,
  readDocxPackage,
  registerContentType,
  relationshipTypeName,
  requireXml,
  saveDocxPackage,
  serializeXml,
  setWordAttribute,
  setXml,
  siblingOfMainPart,
} from "@/utils/merge-word/docx-package-utils";

/*
 * Merges .docx files in the browser. The first document is the base: its
 * styles, theme, settings and document properties win. Every following
 * document is appended as new sections, so each keeps its own page size,
 * margins, headers and footers and starts on a new page. Images, lists,
 * footnotes, endnotes, comments, hyperlinks and charts are copied with
 * remapped ids so nothing collides in the merged file.
 */

// Relationships of the main part that are merged by hand or belong to the base only.
const MAIN_PART_SKIPPED_RELATIONSHIPS = new Set([
  "styles",
  "numbering",
  "footnotes",
  "endnotes",
  "comments",
  "commentsExtended",
  "commentsIds",
  "commentsExtensible",
  "people",
  "settings",
  "webSettings",
  "fontTable",
  "theme",
  "stylesWithEffects",
  "glossaryDocument",
  "customXml",
]);

const NOTE_ELEMENTS = {
  footnotes: "footnote",
  endnotes: "endnote",
  comments: "comment",
} as const satisfies Record<DocxNotesKind, string>;

const NOTE_REFERENCES = {
  footnoteReference: "footnotes",
  endnoteReference: "endnotes",
  commentRangeStart: "comments",
  commentRangeEnd: "comments",
  commentReference: "comments",
} as const satisfies Record<string, DocxNotesKind>;

const HEADER_FOOTER_TYPES = ["default", "first", "even"] as const;

const HEADER_FOOTER_ROOTS = {
  header: "hdr",
  footer: "ftr",
} as const satisfies Record<DocxHeaderFooterKind, string>;

const BOOKMARK_NAME_MAX_LENGTH = 40;

function numericIds(elements: Element[], read: (element: Element) => string) {
  return elements
    .map((element) => Number.parseInt(read(element), 10))
    .filter(Number.isFinite);
}

function maxOf(values: number[]) {
  return values.reduce((max, value) => Math.max(max, value), 0);
}

function requireBody(document: Document) {
  const [body] = descendants(document, "body");

  if (!body) {
    throw new Error("The Word document has no body.");
  }

  return body;
}

/** Highest wp:docPr id across all XML parts; Word reports duplicates as corruption. */
function maxDrawingId(pkg: DocxPackage) {
  const ids: number[] = [];

  for (const path of Object.keys(pkg.files)) {
    if (!path.endsWith(".xml")) {
      continue;
    }

    const text = new TextDecoder().decode(pkg.files[path]);

    for (const match of text.matchAll(/docPr\b[^>]*?\sid="(\d+)"/g)) {
      ids.push(Number(match[1]));
    }
  }

  return maxOf(ids);
}

function createMergeContext(target: DocxPackage): DocxMergeContext {
  const document = requireXml(target, target.mainPath);
  const bookmarks = descendants(document, "bookmarkStart");

  return {
    target,
    document,
    body: requireBody(document),
    nextDrawingId: maxDrawingId(target) + 1,
    nextBookmarkId:
      maxOf(
        numericIds(bookmarks, (element) => getWordAttribute(element, "id")),
      ) + 1,
    bookmarkNames: new Set(
      bookmarks.map((element) => getWordAttribute(element, "name")),
    ),
    emptyHeaderFooterIds: {},
  };
}

/**
 * Returns the target's part of the source part's relationship type, creating it
 * from an empty copy of the source root (plus `keepChild` children) when the
 * base document has none.
 */
function ensureTargetPart(
  context: DocxMergeContext,
  source: DocxPackage,
  sourcePart: DocxRelatedPart,
  keepChild: (element: Element) => boolean = () => false,
) {
  const { target } = context;
  const existing = getRelatedPart(
    target,
    target.mainPath,
    sourcePart.type.split("/").pop() ?? "",
  );

  if (existing) {
    return { path: existing.path, document: requireXml(target, existing.path) };
  }

  const sourceRoot = requireXml(source, sourcePart.path).documentElement;
  const document = parseXml(serializeXml(sourceRoot.cloneNode(false)));

  for (const child of childElements(sourceRoot).filter(keepChild)) {
    document.documentElement.appendChild(document.importNode(child, true));
  }

  const path = siblingOfMainPart(target, partFileName(sourcePart.path));
  const contentType = getContentType(source, sourcePart.path);

  setXml(target, path, document);
  addRelationship(target, target.mainPath, sourcePart.type, { path });

  if (contentType) {
    registerContentType(target, path, contentType);
  }

  return { path, document };
}

/**
 * Copies the relationships of a source part into the matching target part and
 * returns old id -> new id. Internal targets are copied with their own
 * relationships.
 */
function copyRelationships(
  context: DocxMergeContext,
  source: DocxPackage,
  sourcePartPath: string,
  targetPartPath: string,
  copiedParts: Map<string, string>,
  skippedTypes = new Set<string>(),
) {
  const relationshipIds = new Map<string, string>();

  for (const relationship of getRelationships(source, sourcePartPath)) {
    const id = relationship.getAttribute("Id");
    const type = relationship.getAttribute("Type") ?? "";

    if (!id || skippedTypes.has(relationshipTypeName(relationship))) {
      continue;
    }

    if (isExternalRelationship(relationship)) {
      relationshipIds.set(
        id,
        addRelationship(context.target, targetPartPath, type, {
          external: relationship.getAttribute("Target") ?? "",
        }),
      );
      continue;
    }

    const sourcePath = getRelationshipTargetPath(sourcePartPath, relationship);

    if (!hasPart(source, sourcePath)) {
      continue;
    }

    const path = copyPart(
      context.target,
      source,
      sourcePath,
      copiedParts,
      (document) => {
        remapContent(context, document.documentElement, null);
      },
    );

    relationshipIds.set(
      id,
      addRelationship(context.target, targetPartPath, type, { path }),
    );
  }

  return relationshipIds;
}

/**
 * Rewrites ids inside copied content so they point at the merged parts.
 * `relationshipIds` null keeps relationship references as they are (used for
 * parts copied together with their own .rels file).
 */
function remapContent(
  context: DocxMergeContext,
  root: Element,
  relationshipIds: Map<string, string> | null,
  maps?: DocxContentMaps,
) {
  for (const element of [root, ...descendants(root)]) {
    for (const attribute of attributesOf(element)) {
      const isRelationshipReference =
        attribute.namespaceURI === NS.r ||
        (attribute.namespaceURI === NS.office &&
          attribute.localName === "relid");

      if (isRelationshipReference && relationshipIds) {
        const nextId = relationshipIds.get(attribute.value);

        if (nextId) {
          element.setAttributeNS(
            attribute.namespaceURI,
            attribute.name,
            nextId,
          );
        } else {
          element.removeAttributeNS(
            attribute.namespaceURI,
            attribute.localName,
          );
        }
      } else if (
        attribute.namespaceURI === NS.w14 &&
        (attribute.localName === "paraId" || attribute.localName === "textId")
      ) {
        element.removeAttributeNS(NS.w14, attribute.localName);
      }
    }

    if (element.namespaceURI === NS.wp && element.localName === "docPr") {
      element.setAttribute("id", String(context.nextDrawingId++));
      continue;
    }

    if (!maps || element.namespaceURI !== NS.w) {
      continue;
    }

    const name = element.localName;

    if (name === "numId") {
      remapWordAttribute(element, "val", maps.numIds);
    } else if (name in NOTE_REFERENCES) {
      remapWordAttribute(
        element,
        "id",
        maps.notes[NOTE_REFERENCES[name as keyof typeof NOTE_REFERENCES]],
      );
    } else if (name === "bookmarkStart" || name === "bookmarkEnd") {
      const id = getWordAttribute(element, "id");

      if (!maps.bookmarkIds.has(id)) {
        maps.bookmarkIds.set(id, String(context.nextBookmarkId++));
      }

      remapWordAttribute(element, "id", maps.bookmarkIds);
      remapWordAttribute(element, "name", maps.bookmarkNames);
    } else if (name === "hyperlink") {
      remapWordAttribute(element, "anchor", maps.bookmarkNames);
    }
  }
}

function remapWordAttribute(
  element: Element,
  localName: string,
  map: Map<string, string>,
) {
  const nextValue = map.get(getWordAttribute(element, localName));

  if (nextValue !== undefined) {
    setWordAttribute(element, localName, nextValue);
  }
}

/** Renames source bookmarks whose names already exist in the merged document. */
function renameConflictingBookmarks(
  context: DocxMergeContext,
  sourceDocument: Document,
) {
  const renamed = new Map<string, string>();

  for (const bookmark of descendants(sourceDocument, "bookmarkStart")) {
    const name = getWordAttribute(bookmark, "name");

    if (renamed.has(name)) {
      continue;
    }

    let nextName = name;
    let index = 2;

    while (context.bookmarkNames.has(nextName)) {
      const suffix = `_${index}`;
      nextName = `${name.slice(0, BOOKMARK_NAME_MAX_LENGTH - suffix.length)}${suffix}`;
      index += 1;
    }

    context.bookmarkNames.add(nextName);

    if (nextName !== name) {
      renamed.set(name, nextName);
    }
  }

  return renamed;
}

/** Appends the source list definitions with fresh ids; returns old numId -> new numId. */
function mergeNumbering(context: DocxMergeContext, source: DocxPackage) {
  const numIds = new Map<string, string>();
  const sourcePart = getRelatedPart(source, source.mainPath, "numbering");
  const sourceDocument = sourcePart ? getXml(source, sourcePart.path) : null;

  if (!sourcePart || !sourceDocument) {
    return numIds;
  }

  const { document: target } = ensureTargetPart(context, source, sourcePart);
  const targetRoot = target.documentElement;
  const sourceRoot = sourceDocument.documentElement;
  const abstractIds = new Map<string, string>();
  let nextAbstractId =
    maxOf(
      numericIds(childElements(targetRoot, "abstractNum"), (element) =>
        getWordAttribute(element, "abstractNumId"),
      ),
    ) + 1;
  let nextNumId =
    maxOf(
      numericIds(childElements(targetRoot, "num"), (element) =>
        getWordAttribute(element, "numId"),
      ),
    ) + 1;
  // Schema order is numPicBullet*, abstractNum*, num*, numIdMacAtCleanup?
  const [cleanup] = childElements(targetRoot, "numIdMacAtCleanup");
  const [firstNum] = childElements(targetRoot, "num");

  mergeRootNamespaces(target, sourceDocument);

  for (const abstractNum of childElements(sourceRoot, "abstractNum")) {
    const copy = target.importNode(abstractNum, true) as Element;
    const nextId = String(nextAbstractId++);

    abstractIds.set(getWordAttribute(abstractNum, "abstractNumId"), nextId);
    setWordAttribute(copy, "abstractNumId", nextId);

    // A fresh nsid keeps Word from treating both lists as one definition.
    for (const nsid of childElements(copy, "nsid")) {
      setWordAttribute(
        nsid,
        "val",
        Math.floor(Math.random() * 0xffffffff)
          .toString(16)
          .padStart(8, "0")
          .toUpperCase(),
      );
    }

    // Picture bullets live in numbering.xml's own images; fall back to the text bullet.
    for (const pictureBullet of descendants(copy, "lvlPicBulletId")) {
      pictureBullet.parentNode?.removeChild(pictureBullet);
    }

    targetRoot.insertBefore(copy, firstNum ?? cleanup ?? null);
  }

  for (const num of childElements(sourceRoot, "num")) {
    const copy = target.importNode(num, true) as Element;
    const nextId = String(nextNumId++);

    numIds.set(getWordAttribute(num, "numId"), nextId);
    setWordAttribute(copy, "numId", nextId);

    for (const abstractRef of childElements(copy, "abstractNumId")) {
      remapWordAttribute(abstractRef, "val", abstractIds);
    }

    targetRoot.insertBefore(copy, cleanup ?? null);
  }

  return numIds;
}

/** Adds source styles the base does not define. Same style ids keep the base look. */
function mergeStyles(
  context: DocxMergeContext,
  source: DocxPackage,
  numIds: Map<string, string>,
) {
  const sourcePart = getRelatedPart(source, source.mainPath, "styles");
  const sourceDocument = sourcePart ? getXml(source, sourcePart.path) : null;

  if (!sourcePart || !sourceDocument) {
    return;
  }

  const { document: target } = ensureTargetPart(context, source, sourcePart);
  const targetStyleIds = new Set(
    childElements(target.documentElement, "style").map((style) =>
      getWordAttribute(style, "styleId"),
    ),
  );

  mergeRootNamespaces(target, sourceDocument);

  for (const style of childElements(sourceDocument.documentElement, "style")) {
    const styleId = getWordAttribute(style, "styleId");

    if (targetStyleIds.has(styleId)) {
      continue;
    }

    const copy = target.importNode(style, true) as Element;

    for (const numId of descendants(copy, "numId")) {
      remapWordAttribute(numId, "val", numIds);
    }

    target.documentElement.appendChild(copy);
    targetStyleIds.add(styleId);
  }
}

/** Appends source footnotes, endnotes or comments with fresh ids; returns old id -> new id. */
function mergeNotes(
  context: DocxMergeContext,
  source: DocxPackage,
  kind: DocxNotesKind,
  maps: DocxContentMaps,
  copiedParts: Map<string, string>,
) {
  const ids = maps.notes[kind];
  const sourcePart = getRelatedPart(source, source.mainPath, kind);
  const sourceDocument = sourcePart ? getXml(source, sourcePart.path) : null;

  if (!sourcePart || !sourceDocument) {
    return;
  }

  const elementName = NOTE_ELEMENTS[kind];
  // Separator notes (w:type set) are document furniture, not content.
  const isSeparator = (element: Element) =>
    isWordElement(element, elementName) && element.hasAttributeNS(NS.w, "type");
  const { path: targetPath, document: target } = ensureTargetPart(
    context,
    source,
    sourcePart,
    isSeparator,
  );
  const relationshipIds = copyRelationships(
    context,
    source,
    sourcePart.path,
    targetPath,
    copiedParts,
  );
  let nextId =
    maxOf(
      numericIds(
        childElements(target.documentElement, elementName),
        (element) => getWordAttribute(element, "id"),
      ),
    ) + 1;

  mergeRootNamespaces(target, sourceDocument);

  for (const note of childElements(
    sourceDocument.documentElement,
    elementName,
  )) {
    if (isSeparator(note)) {
      continue;
    }

    const copy = target.importNode(note, true) as Element;
    const id = String(nextId++);

    ids.set(getWordAttribute(note, "id"), id);
    setWordAttribute(copy, "id", id);
    remapContent(context, copy, relationshipIds, maps);
    target.documentElement.appendChild(copy);
  }
}

/** Relationship id of a shared empty header or footer, created on first use. */
function emptyHeaderFooterId(
  context: DocxMergeContext,
  kind: DocxHeaderFooterKind,
) {
  const existing = context.emptyHeaderFooterIds[kind];

  if (existing) {
    return existing;
  }

  const { target } = context;
  const path = siblingOfMainPart(target, `${kind}.xml`);

  setXml(
    target,
    path,
    parseXml(
      `<w:${HEADER_FOOTER_ROOTS[kind]} xmlns:w="${NS.w}"><w:p/></w:${HEADER_FOOTER_ROOTS[kind]}>`,
    ),
  );
  registerContentType(target, path, {
    contentType: `application/vnd.openxmlformats-officedocument.wordprocessingml.${kind}+xml`,
    isOverride: true,
  });

  const id = addRelationship(
    target,
    target.mainPath,
    `${OFFICE_RELATIONSHIP_TYPE}/${kind}`,
    { path },
  );
  context.emptyHeaderFooterIds[kind] = id;

  return id;
}

/**
 * A section without a header or footer reference inherits the previous
 * section's. Point the appended document's first section at empty parts
 * instead, so it does not pick up the previous document's header.
 */
function blockInheritedHeadersAndFooters(
  context: DocxMergeContext,
  sectionProperties: Element,
) {
  for (const kind of ["header", "footer"] as const) {
    const referenceName = `${kind}Reference`;

    if (descendants(context.document, referenceName).length === 0) {
      continue;
    }

    const presentTypes = new Set(
      childElements(sectionProperties, referenceName).map(
        (reference) => getWordAttribute(reference, "type") || "default",
      ),
    );

    for (const type of HEADER_FOOTER_TYPES) {
      if (presentTypes.has(type)) {
        continue;
      }

      const reference = createWordElement(
        sectionProperties.ownerDocument,
        referenceName,
      );

      setWordAttribute(reference, "type", type);
      reference.setAttributeNS(
        NS.r,
        "r:id",
        emptyHeaderFooterId(context, kind),
      );
      // Header and footer references must come first in w:sectPr.
      sectionProperties.insertBefore(reference, sectionProperties.firstChild);
    }
  }
}

/** Makes the section start on a new page unless it already breaks to an odd/even page. */
function startSectionOnNewPage(sectionProperties: Element) {
  for (const type of childElements(sectionProperties, "type")) {
    const value = getWordAttribute(type, "val");

    if (value === "continuous" || value === "nextColumn") {
      setWordAttribute(type, "val", "nextPage");
    }
  }
}

/** Turns the body's final w:sectPr into a section break after the last paragraph. */
function endSectionAtLastParagraph(
  document: Document,
  body: Element,
  sectionProperties: Element,
) {
  const lastElement = childElements(body).at(-1) ?? null;

  if (isWordElement(lastElement, "p") && lastElement) {
    const [existing] = childElements(lastElement, "pPr");

    if (!existing || childElements(existing, "sectPr").length === 0) {
      const paragraphProperties =
        existing ?? createWordElement(document, "pPr");

      if (!existing) {
        lastElement.insertBefore(paragraphProperties, lastElement.firstChild);
      }

      // w:sectPr goes before w:pPrChange, the only element allowed after it.
      const [change] = childElements(paragraphProperties, "pPrChange");
      paragraphProperties.insertBefore(sectionProperties, change ?? null);
      return;
    }
  }

  const paragraph = createWordElement(document, "p");
  const paragraphProperties = createWordElement(document, "pPr");

  paragraphProperties.appendChild(sectionProperties);
  paragraph.appendChild(paragraphProperties);
  body.appendChild(paragraph);
}

function createPageBreakParagraph(document: Document) {
  const paragraph = createWordElement(document, "p");
  const run = createWordElement(document, "r");
  const pageBreak = createWordElement(document, "br");

  setWordAttribute(pageBreak, "type", "page");
  run.appendChild(pageBreak);
  paragraph.appendChild(run);

  return paragraph;
}

/** Moves the (already remapped) source body content into the merged body. */
function appendBody(context: DocxMergeContext, sourceBody: Element) {
  const { body, document } = context;
  const sourceChildren = childElements(sourceBody);
  const sourceFinal = sourceChildren.at(-1) ?? null;
  const targetFinal = childElements(body).at(-1) ?? null;
  const sourceSection = isWordElement(sourceFinal, "sectPr")
    ? sourceFinal
    : null;
  const targetSection = isWordElement(targetFinal, "sectPr")
    ? targetFinal
    : null;

  if (sourceSection && targetSection) {
    const [firstSection] = descendants(sourceBody, "sectPr");

    startSectionOnNewPage(firstSection);
    blockInheritedHeadersAndFooters(context, firstSection);
    body.removeChild(targetSection);
    endSectionAtLastParagraph(document, body, targetSection);

    for (const child of sourceChildren) {
      body.appendChild(document.importNode(child, true));
    }

    return;
  }

  // Without section properties on both sides, fall back to a page break.
  const incoming = targetSection
    ? sourceChildren.filter((child) => child !== sourceSection)
    : sourceChildren;

  body.insertBefore(createPageBreakParagraph(document), targetSection);

  for (const child of incoming) {
    body.insertBefore(document.importNode(child, true), targetSection);
  }
}

function appendDocument(context: DocxMergeContext, source: DocxPackage) {
  const sourceDocument = requireXml(source, source.mainPath);
  const sourceBody = requireBody(sourceDocument);
  const copiedParts = new Map<string, string>();
  const numIds = mergeNumbering(context, source);
  const maps: DocxContentMaps = {
    numIds,
    bookmarkIds: new Map(),
    bookmarkNames: renameConflictingBookmarks(context, sourceDocument),
    notes: { footnotes: new Map(), endnotes: new Map(), comments: new Map() },
  };

  mergeStyles(context, source, numIds);

  for (const kind of Object.keys(NOTE_ELEMENTS) as DocxNotesKind[]) {
    mergeNotes(context, source, kind, maps, copiedParts);
  }

  const relationshipIds = copyRelationships(
    context,
    source,
    source.mainPath,
    context.target.mainPath,
    copiedParts,
    MAIN_PART_SKIPPED_RELATIONSHIPS,
  );

  mergeRootNamespaces(context.document, sourceDocument);
  remapContent(context, sourceBody, relationshipIds, maps);
  appendBody(context, sourceBody);
}

/** Merges .docx files in order into one .docx. Throws if any file is not a Word document. */
export function mergeDocxFiles(files: Uint8Array[]) {
  const [first, ...rest] = files.map(readDocxPackage);

  if (!first) {
    throw new Error("No Word documents to merge.");
  }

  const context = createMergeContext(first);

  for (const source of rest) {
    appendDocument(context, source);
  }

  return saveDocxPackage(first);
}
