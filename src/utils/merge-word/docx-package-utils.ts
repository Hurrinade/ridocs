import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import type {
  DocxContentType,
  DocxPackage,
  DocxRelatedPart,
} from "@/types/merge-word/merge-word.types";

// Low-level helpers for reading and writing the zip + XML parts of a .docx (OPC package).

export const NS = {
  w: "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
  r: "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
  wp: "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing",
  w14: "http://schemas.microsoft.com/office/word/2010/wordml",
  mc: "http://schemas.openxmlformats.org/markup-compatibility/2006",
  office: "urn:schemas-microsoft-com:office:office",
  xmlns: "http://www.w3.org/2000/xmlns/",
  relationships: "http://schemas.openxmlformats.org/package/2006/relationships",
  contentTypes: "http://schemas.openxmlformats.org/package/2006/content-types",
} as const;

export const OFFICE_RELATIONSHIP_TYPE =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

const CONTENT_TYPES_PATH = "[Content_Types].xml";
const XML_DECLARATION =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n';

export function parseXml(text: string) {
  const document = new DOMParser().parseFromString(
    text.replace(/^\uFEFF/, ""),
    "application/xml",
  );

  if (document.getElementsByTagName("parsererror").length > 0) {
    throw new Error("Invalid XML part in Word document.");
  }

  return document;
}

export function serializeXml(node: Node) {
  const text = new XMLSerializer().serializeToString(node);

  return text.startsWith("<?xml") ? text : `${XML_DECLARATION}${text}`;
}

/** Elements in a NodeList/collection as a static array. */
function toArray(list: {
  length: number;
  item(index: number): Element | null;
}) {
  const result: Element[] = [];

  for (let index = 0; index < list.length; index += 1) {
    const element = list.item(index);

    if (element) {
      result.push(element);
    }
  }

  return result;
}

/** Descendants of `root` in document order, optionally filtered by WordprocessingML name. */
export function descendants(root: Element | Document, localName = "*") {
  return toArray(
    localName === "*"
      ? root.getElementsByTagName("*")
      : root.getElementsByTagNameNS(NS.w, localName),
  );
}

/** Direct element children, optionally filtered by WordprocessingML local name. */
export function childElements(parent: Element, localName?: string) {
  const result: Element[] = [];

  for (let node = parent.firstChild; node; node = node.nextSibling) {
    if (
      node.nodeType === 1 &&
      (!localName ||
        ((node as Element).namespaceURI === NS.w &&
          (node as Element).localName === localName))
    ) {
      result.push(node as Element);
    }
  }

  return result;
}

export function attributesOf(element: Element) {
  const result: Attr[] = [];

  for (let index = 0; index < element.attributes.length; index += 1) {
    const attribute = element.attributes.item(index);

    if (attribute) {
      result.push(attribute);
    }
  }

  return result;
}

export function isWordElement(node: Element | null, localName: string) {
  return node?.namespaceURI === NS.w && node.localName === localName;
}

/** WordprocessingML attribute value, "" when missing. */
export function getWordAttribute(element: Element, localName: string) {
  return element.getAttributeNS(NS.w, localName) ?? "";
}

export function setWordAttribute(
  element: Element,
  localName: string,
  value: string,
) {
  element.setAttributeNS(NS.w, `w:${localName}`, value);
}

export function createWordElement(document: Document, localName: string) {
  return document.createElementNS(NS.w, `w:${localName}`);
}

function partDirectory(path: string) {
  const index = path.lastIndexOf("/");

  return index === -1 ? "" : path.slice(0, index + 1);
}

export function partFileName(path: string) {
  return path.slice(path.lastIndexOf("/") + 1);
}

/** Path of the .rels part that belongs to `partPath` ("" is the package root). */
function relationshipsPath(partPath: string) {
  return `${partDirectory(partPath)}_rels/${partFileName(partPath)}.rels`;
}

/** Zip path that a relationship Target from `fromPartPath` points to. */
function resolveTarget(fromPartPath: string, target: string) {
  const joined = target.startsWith("/")
    ? target.slice(1)
    : `${partDirectory(fromPartPath)}${target}`;
  const segments: string[] = [];

  for (const segment of joined.split("/")) {
    if (segment === "..") {
      segments.pop();
    } else if (segment !== "." && segment !== "") {
      segments.push(segment);
    }
  }

  return segments.join("/");
}

/** Relationship Target from `fromPartPath` to `toPath`. */
function relativeTarget(fromPartPath: string, toPath: string) {
  const fromSegments = partDirectory(fromPartPath).split("/").filter(Boolean);
  const toSegments = toPath.split("/");
  let shared = 0;

  while (
    shared < fromSegments.length &&
    shared < toSegments.length - 1 &&
    fromSegments[shared] === toSegments[shared]
  ) {
    shared += 1;
  }

  return [
    ...fromSegments.slice(shared).map(() => ".."),
    ...toSegments.slice(shared),
  ].join("/");
}

export function hasPart(pkg: DocxPackage, path: string) {
  return path in pkg.files || pkg.xml.has(path);
}

export function getXml(pkg: DocxPackage, path: string) {
  const cached = pkg.xml.get(path);

  if (cached) {
    return cached;
  }

  const bytes = pkg.files[path];

  if (!bytes) {
    return null;
  }

  const document = parseXml(strFromU8(bytes));
  pkg.xml.set(path, document);

  return document;
}

export function requireXml(pkg: DocxPackage, path: string) {
  const document = getXml(pkg, path);

  if (!document) {
    throw new Error(`Missing Word document part: ${path}`);
  }

  return document;
}

export function setXml(pkg: DocxPackage, path: string, document: Document) {
  pkg.xml.set(path, document);
}

/** Unzips a .docx and locates its main document part. Throws for non-Word files. */
export function readDocxPackage(bytes: Uint8Array): DocxPackage {
  const pkg: DocxPackage = {
    files: unzipSync(bytes),
    xml: new Map(),
    mainPath: "",
  };
  const main = getRelatedPart(pkg, "", "officeDocument");

  if (!main || !hasPart(pkg, main.path)) {
    throw new Error("The file is not a Word document.");
  }

  pkg.mainPath = main.path;

  return pkg;
}

export function saveDocxPackage(pkg: DocxPackage) {
  for (const [path, document] of pkg.xml) {
    pkg.files[path] = strToU8(serializeXml(document));
  }

  return zipSync(pkg.files, { level: 6 });
}

export function getRelationships(pkg: DocxPackage, partPath: string) {
  const document = getXml(pkg, relationshipsPath(partPath));

  return document
    ? toArray(document.getElementsByTagNameNS(NS.relationships, "Relationship"))
    : [];
}

/** Last segment of a relationship type URI, e.g. "image" or "footnotes". */
export function relationshipTypeName(relationship: Element) {
  return relationship.getAttribute("Type")?.split("/").pop() ?? "";
}

export function isExternalRelationship(relationship: Element) {
  return relationship.getAttribute("TargetMode") === "External";
}

export function getRelationshipTargetPath(
  partPath: string,
  relationship: Element,
) {
  return resolveTarget(partPath, relationship.getAttribute("Target") ?? "");
}

/** First internal part related from `partPath` with the given relationship type name. */
export function getRelatedPart(
  pkg: DocxPackage,
  partPath: string,
  typeName: string,
): DocxRelatedPart | null {
  const relationship = getRelationships(pkg, partPath).find(
    (candidate) =>
      relationshipTypeName(candidate) === typeName &&
      !isExternalRelationship(candidate),
  );

  return relationship
    ? {
        path: getRelationshipTargetPath(partPath, relationship),
        type: relationship.getAttribute("Type") ?? "",
      }
    : null;
}

/** Adds a relationship to `partPath` and returns its new unique id. */
export function addRelationship(
  pkg: DocxPackage,
  partPath: string,
  type: string,
  target: { path: string } | { external: string },
) {
  const relsPath = relationshipsPath(partPath);
  let document = getXml(pkg, relsPath);

  if (!document) {
    document = parseXml(`<Relationships xmlns="${NS.relationships}"/>`);
    setXml(pkg, relsPath, document);
  }

  const usedIds = new Set(
    getRelationships(pkg, partPath).map((relationship) =>
      relationship.getAttribute("Id"),
    ),
  );
  let index = usedIds.size + 1;

  while (usedIds.has(`rId${index}`)) {
    index += 1;
  }

  const id = `rId${index}`;
  const relationship = document.createElementNS(
    NS.relationships,
    "Relationship",
  );

  relationship.setAttribute("Id", id);
  relationship.setAttribute("Type", type);

  if ("external" in target) {
    relationship.setAttribute("Target", target.external);
    relationship.setAttribute("TargetMode", "External");
  } else {
    relationship.setAttribute("Target", relativeTarget(partPath, target.path));
  }

  document.documentElement.appendChild(relationship);

  return id;
}

function partExtension(path: string) {
  const fileName = partFileName(path);
  const index = fileName.lastIndexOf(".");

  return index === -1 ? "" : fileName.slice(index + 1).toLowerCase();
}

export function getContentType(
  pkg: DocxPackage,
  path: string,
): DocxContentType | null {
  const types = requireXml(pkg, CONTENT_TYPES_PATH);
  const partName = `/${path}`.toLowerCase();
  const override = toArray(
    types.getElementsByTagNameNS(NS.contentTypes, "Override"),
  ).find(
    (element) => element.getAttribute("PartName")?.toLowerCase() === partName,
  );

  if (override) {
    return {
      contentType: override.getAttribute("ContentType") ?? "",
      isOverride: true,
    };
  }

  const extension = partExtension(path);
  const fallback = toArray(
    types.getElementsByTagNameNS(NS.contentTypes, "Default"),
  ).find(
    (element) => element.getAttribute("Extension")?.toLowerCase() === extension,
  );

  return fallback
    ? {
        contentType: fallback.getAttribute("ContentType") ?? "",
        isOverride: false,
      }
    : null;
}

export function registerContentType(
  pkg: DocxPackage,
  path: string,
  { contentType, isOverride }: DocxContentType,
) {
  const types = requireXml(pkg, CONTENT_TYPES_PATH);

  if (!isOverride && getContentType(pkg, path)) {
    return;
  }

  const element = types.createElementNS(
    NS.contentTypes,
    isOverride ? "Override" : "Default",
  );

  if (isOverride) {
    element.setAttribute("PartName", `/${path}`);
  } else {
    element.setAttribute("Extension", partExtension(path));
  }

  element.setAttribute("ContentType", contentType);
  types.documentElement.appendChild(element);
}

/** Free path in `pkg` based on `path`, e.g. word/media/image1_2.png. */
export function uniquePartPath(pkg: DocxPackage, path: string) {
  if (!hasPart(pkg, path)) {
    return path;
  }

  const extension = partExtension(path);
  const stem = extension ? path.slice(0, -(extension.length + 1)) : path;
  let index = 2;

  while (hasPart(pkg, `${stem}_${index}${extension ? `.${extension}` : ""}`)) {
    index += 1;
  }

  return `${stem}_${index}${extension ? `.${extension}` : ""}`;
}

/** Path for a new part that sits next to the main document part. */
export function siblingOfMainPart(pkg: DocxPackage, fileName: string) {
  return uniquePartPath(pkg, `${partDirectory(pkg.mainPath)}${fileName}`);
}

/**
 * Copies `sourcePath` and everything it relates to (recursively) from `source`
 * into `target` under free names. `copied` memoizes source path -> target path
 * so shared parts are copied once. `transform` can rewrite copied XML parts.
 */
export function copyPart(
  target: DocxPackage,
  source: DocxPackage,
  sourcePath: string,
  copied: Map<string, string>,
  transform?: (document: Document) => void,
): string {
  const existing = copied.get(sourcePath);

  if (existing) {
    return existing;
  }

  const targetPath = uniquePartPath(target, sourcePath);
  const contentType = getContentType(source, sourcePath);

  copied.set(sourcePath, targetPath);
  target.files[targetPath] = source.files[sourcePath];

  if (contentType) {
    registerContentType(target, targetPath, contentType);
  }

  if (transform && contentType?.contentType.endsWith("+xml")) {
    const document = requireXml(source, sourcePath);
    transform(document);
    setXml(target, targetPath, document);
  }

  const relsDocument = getXml(source, relationshipsPath(sourcePath));

  if (!relsDocument) {
    return targetPath;
  }

  for (const relationship of getRelationships(source, sourcePath)) {
    if (isExternalRelationship(relationship)) {
      continue;
    }

    const childPath = getRelationshipTargetPath(sourcePath, relationship);

    if (hasPart(source, childPath)) {
      const copiedChild = copyPart(
        target,
        source,
        childPath,
        copied,
        transform,
      );
      relationship.setAttribute(
        "Target",
        relativeTarget(targetPath, copiedChild),
      );
    }
  }

  setXml(target, relationshipsPath(targetPath), relsDocument);

  return targetPath;
}

/**
 * Declares on `target`'s root every namespace prefix the `source` root declares,
 * and merges mc:Ignorable. Needed because attribute values such as
 * mc:Choice/@Requires reference prefixes that must be in scope.
 */
export function mergeRootNamespaces(target: Document, source: Document) {
  const targetRoot = target.documentElement;
  const sourceRoot = source.documentElement;

  for (const attribute of attributesOf(sourceRoot)) {
    if (
      attribute.namespaceURI === NS.xmlns &&
      attribute.prefix === "xmlns" &&
      !targetRoot.hasAttributeNS(NS.xmlns, attribute.localName)
    ) {
      targetRoot.setAttributeNS(NS.xmlns, attribute.name, attribute.value);
    }
  }

  const sourceIgnorable = sourceRoot.getAttributeNS(NS.mc, "Ignorable");

  if (!sourceIgnorable || targetRoot.lookupNamespaceURI("mc") !== NS.mc) {
    return;
  }

  const prefixes = new Set(
    (targetRoot.getAttributeNS(NS.mc, "Ignorable") ?? "")
      .split(/\s+/)
      .filter(Boolean),
  );

  for (const prefix of sourceIgnorable.split(/\s+/).filter(Boolean)) {
    if (
      targetRoot.lookupNamespaceURI(prefix) ===
      sourceRoot.lookupNamespaceURI(prefix)
    ) {
      prefixes.add(prefix);
    }
  }

  targetRoot.setAttributeNS(NS.mc, "mc:Ignorable", [...prefixes].join(" "));
}
