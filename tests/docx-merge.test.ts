import { describe, expect, test } from "bun:test";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { mergeDocxFiles } from "@/utils/merge-word/docx-merge-utils";

// The merger uses the browser XML DOM; xmldom stands in for it under bun.
Object.assign(globalThis, { DOMParser, XMLSerializer });

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const REL = "http://schemas.openxmlformats.org/package/2006/relationships";
const ROOT_NS = `xmlns:w="${W}" xmlns:r="${R}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"`;
const CT = "application/vnd.openxmlformats-officedocument";

type Fixture = {
  body: string;
  rels: string[];
  files: Record<string, string | Uint8Array>;
  overrides: Record<string, string>;
};

function relationship(
  id: string,
  type: string,
  target: string,
  external = false,
) {
  return `<Relationship Id="${id}" Type="${R}/${type}" Target="${target}"${external ? ' TargetMode="External"' : ""}/>`;
}

function image(relationshipId: string, drawingId: number) {
  return `<w:r><w:drawing><wp:inline><wp:docPr id="${drawingId}" name="Picture"/><a:graphic><a:graphicData><a:blip r:embed="${relationshipId}"/></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
}

function buildDocx({ body, rels, files, overrides }: Fixture) {
  const contentTypes = `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="${CT}.wordprocessingml.document.main+xml"/>${Object.entries(
    overrides,
  )
    .map(
      ([path, type]) =>
        `<Override PartName="/${path}" ContentType="${CT}.wordprocessingml.${type}+xml"/>`,
    )
    .join("")}</Types>`;
  const entries: Record<string, string | Uint8Array> = {
    "[Content_Types].xml": contentTypes,
    "_rels/.rels": `<Relationships xmlns="${REL}">${relationship("rId1", "officeDocument", "word/document.xml")}</Relationships>`,
    "word/document.xml": `<w:document ${ROOT_NS}><w:body>${body}</w:body></w:document>`,
    "word/_rels/document.xml.rels": `<Relationships xmlns="${REL}">${rels.join("")}</Relationships>`,
    ...files,
  };

  return zipSync(
    Object.fromEntries(
      Object.entries(entries).map(([path, value]) => [
        path,
        typeof value === "string" ? strToU8(value) : value,
      ]),
    ),
  );
}

function numbering() {
  return `<w:numbering xmlns:w="${W}"><w:abstractNum w:abstractNumId="0"><w:nsid w:val="11111111"/><w:lvl w:ilvl="0"><w:numFmt w:val="decimal"/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;
}

const first = buildDocx({
  body: `<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:bookmarkStart w:id="0" w:name="Intro"/><w:r><w:t>Alpha</w:t></w:r><w:bookmarkEnd w:id="0"/></w:p><w:p>${image("rId10", 1)}</w:p><w:sectPr><w:headerReference w:type="default" r:id="rId11"/><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>`,
  rels: [
    relationship("rId1", "styles", "styles.xml"),
    relationship("rId2", "numbering", "numbering.xml"),
    relationship("rId10", "image", "media/image1.png"),
    relationship("rId11", "header", "header1.xml"),
  ],
  files: {
    "word/styles.xml": `<w:styles xmlns:w="${W}"><w:style w:type="paragraph" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`,
    "word/numbering.xml": numbering(),
    "word/media/image1.png": new Uint8Array([1, 1, 1]),
    "word/header1.xml": `<w:hdr xmlns:w="${W}"><w:p><w:r><w:t>Header A</w:t></w:r></w:p></w:hdr>`,
  },
  overrides: {
    "word/styles.xml": "styles",
    "word/numbering.xml": "numbering",
    "word/header1.xml": "header",
  },
});

const second = buildDocx({
  body: `<w:p w14:paraId="1A2B3C4D"><w:pPr><w:pStyle w:val="ListB"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:bookmarkStart w:id="0" w:name="Intro"/><w:r><w:t>Bravo</w:t></w:r><w:bookmarkEnd w:id="0"/><w:r><w:footnoteReference w:id="1"/></w:r><w:hyperlink r:id="rId7"><w:r><w:t>Site</w:t></w:r></w:hyperlink><w:hyperlink w:anchor="Intro"><w:r><w:t>Back</w:t></w:r></w:hyperlink></w:p><w:p>${image("rId5", 1)}</w:p><w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/></w:sectPr>`,
  rels: [
    relationship("rId1", "styles", "styles.xml"),
    relationship("rId2", "numbering", "numbering.xml"),
    relationship("rId3", "footnotes", "footnotes.xml"),
    relationship("rId5", "image", "media/image1.png"),
    relationship("rId7", "hyperlink", "https://example.com", true),
  ],
  files: {
    "word/styles.xml": `<w:styles xmlns:w="${W}"><w:style w:type="paragraph" w:styleId="Normal"><w:name w:val="Normal B"/></w:style><w:style w:type="paragraph" w:styleId="ListB"><w:name w:val="List B"/><w:pPr><w:numPr><w:numId w:val="1"/></w:numPr></w:pPr></w:style></w:styles>`,
    "word/numbering.xml": numbering(),
    "word/footnotes.xml": `<w:footnotes xmlns:w="${W}"><w:footnote w:type="separator" w:id="-1"><w:p/></w:footnote><w:footnote w:type="continuationSeparator" w:id="0"><w:p/></w:footnote><w:footnote w:id="1"><w:p><w:r><w:t>Note B</w:t></w:r></w:p></w:footnote></w:footnotes>`,
    "word/media/image1.png": new Uint8Array([2, 2, 2]),
  },
  overrides: {
    "word/styles.xml": "styles",
    "word/numbering.xml": "numbering",
    "word/footnotes.xml": "footnotes",
  },
});

function parse(files: Record<string, Uint8Array>, path: string) {
  const bytes = files[path];
  expect(bytes).toBeDefined();
  return new DOMParser().parseFromString(strFromU8(bytes), "application/xml");
}

function elements(document: Document | Element, localName: string, ns = W) {
  return Array.from(
    document.getElementsByTagNameNS(ns, localName) as unknown as Element[],
  );
}

function wordValue(element: Element, localName: string) {
  return element.getAttributeNS(W, localName) ?? "";
}

describe("Word merge", () => {
  const files = unzipSync(mergeDocxFiles([first, second]));
  const document = parse(files, "word/document.xml");
  const relationships = new Map(
    elements(
      parse(files, "word/_rels/document.xml.rels"),
      "Relationship",
      REL,
    ).map((element) => [element.getAttribute("Id"), element]),
  );

  function targetOf(id: string) {
    const relationshipElement = relationships.get(id);
    expect(relationshipElement).toBeDefined();
    return `word/${relationshipElement?.getAttribute("Target")}`;
  }

  test("appends content in order with each document's own section", () => {
    const body = elements(document, "body")[0];
    const text = elements(body, "t").map((node) => node.textContent);
    const sections = elements(body, "sectPr");

    expect(text.indexOf("Alpha")).toBeLessThan(text.indexOf("Bravo"));
    expect(sections).toHaveLength(2);
    // First document's section now ends at its last paragraph and keeps its header.
    expect(sections[0].parentNode?.parentNode?.parentNode).toBe(body);
    const [firstHeader] = elements(sections[0], "headerReference");
    expect(
      strFromU8(files[targetOf(firstHeader.getAttributeNS(R, "id") ?? "")]),
    ).toContain("Header A");
    // Second document keeps landscape and does not inherit the first header.
    expect(sections[1].parentNode).toBe(body);
    expect(wordValue(elements(sections[1], "pgSz")[0], "orient")).toBe(
      "landscape",
    );
    const secondHeaders = elements(sections[1], "headerReference");
    expect(secondHeaders.length).toBeGreaterThan(0);
    for (const header of secondHeaders) {
      expect(
        strFromU8(files[targetOf(header.getAttributeNS(R, "id") ?? "")]),
      ).not.toContain("Header A");
    }
  });

  test("keeps both images and every relationship reference resolvable", () => {
    const blips = elements(
      document,
      "blip",
      "http://schemas.openxmlformats.org/drawingml/2006/main",
    );
    const imageBytes = blips.map((blip) =>
      Array.from(files[targetOf(blip.getAttributeNS(R, "embed") ?? "")]),
    );

    expect(imageBytes).toEqual([
      [1, 1, 1],
      [2, 2, 2],
    ]);

    for (const element of elements(document, "*", "*")) {
      for (const attribute of Array.from(element.attributes)) {
        if (attribute.namespaceURI === R) {
          const target = relationships.get(attribute.value);
          expect(target).toBeDefined();
          if (target?.getAttribute("TargetMode") !== "External") {
            expect(
              files[`word/${target?.getAttribute("Target")}`],
            ).toBeDefined();
          }
        }
      }
    }

    const ids = elements(
      document,
      "docPr",
      "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing",
    ).map((element) => element.getAttribute("id"));
    expect(new Set(ids).size).toBe(ids.length);
  });

  test("gives the second document its own list and keeps its list style", () => {
    const numberingDocument = parse(files, "word/numbering.xml");
    const nums = new Map(
      elements(numberingDocument, "num").map((num) => [
        wordValue(num, "numId"),
        wordValue(elements(num, "abstractNumId")[0], "val"),
      ]),
    );
    const abstractIds = elements(numberingDocument, "abstractNum").map(
      (element) => wordValue(element, "abstractNumId"),
    );
    const [firstNumId, secondNumId] = elements(document, "numId").map(
      (element) => wordValue(element, "val"),
    );

    expect(firstNumId).not.toBe(secondNumId);
    expect(nums.get(firstNumId)).not.toBe(nums.get(secondNumId));
    expect(abstractIds).toContain(nums.get(secondNumId) ?? "missing");

    const styles = parse(files, "word/styles.xml");
    const listStyle = elements(styles, "style").find(
      (style) => wordValue(style, "styleId") === "ListB",
    );
    expect(listStyle).toBeDefined();
    expect(wordValue(elements(listStyle as Element, "numId")[0], "val")).toBe(
      secondNumId,
    );
    // The base document's styles win for shared ids.
    const normal = elements(styles, "style").filter(
      (style) => wordValue(style, "styleId") === "Normal",
    );
    expect(normal).toHaveLength(1);
    expect(wordValue(elements(normal[0], "name")[0], "val")).toBe("Normal");
  });

  test("moves footnotes and keeps bookmarks unique", () => {
    const footnoteId = wordValue(
      elements(document, "footnoteReference")[0],
      "id",
    );
    const footnotes = parse(files, "word/footnotes.xml");
    const footnote = elements(footnotes, "footnote").find(
      (element) => wordValue(element, "id") === footnoteId,
    );

    expect(footnote?.textContent).toBe("Note B");
    expect(relationships.size).toBeGreaterThan(0);
    expect(
      [...relationships.values()].some((element) =>
        element.getAttribute("Type")?.endsWith("/footnotes"),
      ),
    ).toBe(true);
    expect(strFromU8(files["[Content_Types].xml"])).toContain(
      'PartName="/word/footnotes.xml"',
    );

    const names = elements(document, "bookmarkStart").map((element) =>
      wordValue(element, "name"),
    );
    const anchor = wordValue(
      elements(document, "hyperlink").find((element) =>
        wordValue(element, "anchor"),
      ) as Element,
      "anchor",
    );
    expect(new Set(names).size).toBe(names.length);
    expect(names).toContain(anchor);
    expect(anchor).not.toBe("Intro");
  });

  test("registers a content type for every part", () => {
    const types = strFromU8(files["[Content_Types].xml"]);

    for (const path of Object.keys(files)) {
      if (path === "[Content_Types].xml" || path.endsWith(".rels")) {
        continue;
      }
      const extension = path.split(".").pop();
      expect(
        types.includes(`PartName="/${path}"`) ||
          types.includes(`Extension="${extension}"`),
      ).toBe(true);
    }
  });
});
