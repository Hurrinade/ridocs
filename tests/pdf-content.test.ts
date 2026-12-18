import { describe, expect, test } from "bun:test";
import { fileURLToPath } from "node:url";
import { degrees, PDFDocument } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import {
  createPdfOrganizeDocument,
  saveOrganizedPdf,
} from "@/utils/organize/pdf-organize";
import {
  constrainPdfContentAdjustment,
  getPdfContentLayout,
} from "@/utils/organize/pdf-content-utils";

async function createWorkspace(rotation = 0, cropped = false) {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([600, 800]);
  page.drawText("Searchable scan text", { x: 100, y: 600, size: 18 });
  page.setRotation(degrees(rotation));
  if (cropped) {
    page.setCropBox(50, 100, 400, 500);
  }
  const bytes = await pdf.save();
  return createPdfOrganizeDocument(
    new File([bytes], "scan.pdf", { type: "application/pdf" }),
  );
}

describe("PDF content adjustments", () => {
  test("exports clockwise rotation and offsets in the preview's directions", async () => {
    const workspace = await createWorkspace(90);
    try {
      workspace.pages[0].adjustment = {
        rotation: 10,
        scale: 0.5,
        x: 10,
        y: -5,
      };
      const bytes = await saveOrganizedPdf(workspace.document, workspace.pages);
      const parsed = await getDocument({
        data: bytes,
        standardFontDataUrl: fileURLToPath(
          new URL(
            "../node_modules/pdfjs-dist/standard_fonts/",
            import.meta.url,
          ),
        ),
      }).promise;
      try {
        const content = await (await parsed.getPage(1)).getTextContent();
        const text = content.items.find(
          (item) => "str" in item && item.str === "Searchable scan text",
        );
        if (!text || !("transform" in text)) {
          throw new Error("Exported text is missing");
        }
        // Known baseline placement after source rotation, centered scale, then fine rotation.
        expect(text.transform[4]).toBeCloseTo(595.845593, 3);
        expect(text.transform[5]).toBeCloseTo(411.115957, 3);
        expect(text.transform[0]).toBeCloseTo(-1.562834, 3);
        expect(text.transform[1]).toBeCloseTo(-8.86327, 3);
      } finally {
        await parsed.loadingTask.destroy();
      }
    } finally {
      URL.revokeObjectURL(workspace.document.previewUrl);
    }
  });
  test("rotates around the center of a fixed page and moves in page percentages", async () => {
    const workspace = await createWorkspace();
    try {
      const item = workspace.pages[0];
      item.adjustment = { rotation: 10, scale: 1.2, x: 5, y: -10 };
      const layout = getPdfContentLayout(item, "original");
      const [a, b, c, d, e, f] = layout.matrix;
      // The source center must remain the pivot, regardless of angle or scale.
      expect(a * 300 + c * 400 + e).toBeCloseTo(330);
      expect(b * 300 + d * 400 + f).toBeCloseTo(320);
      expect(Math.hypot(a, b)).toBeCloseTo(1.2);
      expect(layout.width).toBe(600);
      expect(layout.height).toBe(800);
    } finally {
      URL.revokeObjectURL(workspace.document.previewUrl);
    }
  });

  test("uses the visible CropBox and combines source and organizer rotations", async () => {
    const workspace = await createWorkspace(90, true);
    try {
      const item = workspace.pages[0];
      expect(item.sourceWidth).toBe(400);
      expect(item.sourceHeight).toBe(500);
      expect(getPdfContentLayout(item, "original")).toMatchObject({
        width: 500,
        height: 400,
        rotation: 90,
      });
      item.rotation = 270;
      expect(getPdfContentLayout(item, "original")).toMatchObject({
        width: 400,
        height: 500,
        rotation: 0,
      });
    } finally {
      URL.revokeObjectURL(workspace.document.previewUrl);
    }
  });

  test("exports adjustments at the selected page size and retains searchable text", async () => {
    const workspace = await createWorkspace(270, true);
    try {
      workspace.pages[0].adjustment = {
        rotation: -2.3,
        scale: 1.05,
        x: 2,
        y: -1,
      };
      for (const size of ["original", "a4", "letter"] as const) {
        const bytes = await saveOrganizedPdf(
          workspace.document,
          workspace.pages,
          size,
        );
        const exported = await PDFDocument.load(bytes);
        const page = exported.getPage(0);
        const expected =
          size === "original"
            ? [500, 400]
            : size === "a4"
              ? [841.89, 595.28]
              : [792, 612];
        expect(page.getWidth()).toBeCloseTo(expected[0]);
        expect(page.getHeight()).toBeCloseTo(expected[1]);
        expect(page.getRotation().angle).toBe(0);
        const parsed = await getDocument({
          data: bytes,
          standardFontDataUrl: fileURLToPath(
            new URL(
              "../node_modules/pdfjs-dist/standard_fonts/",
              import.meta.url,
            ),
          ),
        }).promise;
        try {
          const content = await (await parsed.getPage(1)).getTextContent();
          expect(
            content.items
              .flatMap((item) => ("str" in item ? [item.str] : []))
              .join(" "),
          ).toContain("Searchable scan text");
        } finally {
          await parsed.loadingTask.destroy();
        }
      }
    } finally {
      URL.revokeObjectURL(workspace.document.previewUrl);
    }
  });

  test("keeps unadjusted original pages on the copy path", async () => {
    const workspace = await createWorkspace(90, true);
    try {
      workspace.pages[0].rotation = 90;
      const exported = await PDFDocument.load(
        await saveOrganizedPdf(workspace.document, workspace.pages),
      );
      const page = exported.getPage(0);
      expect(page.getRotation().angle).toBe(180);
      expect(page.getMediaBox()).toMatchObject({ width: 600, height: 800 });
      expect(page.getCropBox()).toMatchObject({
        x: 50,
        y: 100,
        width: 400,
        height: 500,
      });
    } finally {
      URL.revokeObjectURL(workspace.document.previewUrl);
    }
  });

  test("can export an adjusted blank page", async () => {
    const source = await PDFDocument.create();
    source.addPage([600, 800]);
    const workspace = await createPdfOrganizeDocument(
      new File([await source.save()], "blank.pdf"),
    );
    try {
      workspace.pages[0].adjustment.rotation = 1;
      const exported = await PDFDocument.load(
        await saveOrganizedPdf(workspace.document, workspace.pages),
      );
      expect(exported.getPageCount()).toBe(1);
      expect(exported.getPage(0).getSize()).toEqual({
        width: 600,
        height: 800,
      });
    } finally {
      URL.revokeObjectURL(workspace.document.previewUrl);
    }
  });

  test("constrains invalid and out-of-range input", () => {
    expect(
      constrainPdfContentAdjustment({
        rotation: NaN,
        scale: Infinity,
        x: -200,
        y: 150,
      }),
    ).toEqual({ rotation: 0, scale: 1, x: -100, y: 100 });
  });
});
