import dayjs from "dayjs";
import { degrees, PDFDocument } from "pdf-lib";
import { downloadMergedPdf, isPdfFile } from "@/utils/merge/pdf-merge";
import { normalizePdfPageRotation } from "@/utils/common/pdf-page-size";
import {
  addAdjustedPdfPage,
  DEFAULT_PDF_CONTENT_ADJUSTMENT,
  getPdfVisibleBounds,
  hasPdfContentAdjustment,
} from "@/utils/organize/pdf-content-utils";
import type { PdfPageSize } from "@/types/common/common.type";
import type {
  PdfOrganizeDocument,
  PdfOrganizePageItem,
} from "@/types/organize/organize.types";

function buildPdfOrganizePageItems(
  document: PDFDocument,
): PdfOrganizePageItem[] {
  return document.getPages().map((page, index) => {
    const bounds = getPdfVisibleBounds(page);

    return {
      id: crypto.randomUUID(),
      order: index + 1,
      rotation: 0,
      sourcePageIndex: index,
      sourceWidth: bounds.right - bounds.left,
      sourceHeight: bounds.top - bounds.bottom,
      sourceRotation: normalizePdfPageRotation(page.getRotation().angle),
      hasAnnotations: (page.node.Annots()?.size() ?? 0) > 0,
      adjustment: { ...DEFAULT_PDF_CONTENT_ADJUSTMENT },
    };
  });
}

export function normalizePdfOrganizePages(items: PdfOrganizePageItem[]) {
  return items.map((item, index) => ({
    ...item,
    order: index + 1,
  }));
}

export async function createPdfOrganizeDocument(file: File): Promise<{
  document: PdfOrganizeDocument;
  pages: PdfOrganizePageItem[];
}> {
  const bytes = await file.arrayBuffer();
  const pdfDocument = await PDFDocument.load(bytes);
  const pageCount = pdfDocument.getPageCount();

  return {
    document: {
      file,
      fileName: file.name,
      fileSize: file.size,
      pageCount,
      previewUrl: URL.createObjectURL(file),
    },
    pages: buildPdfOrganizePageItems(pdfDocument),
  };
}

export function isSupportedOrganizeFile(file: File) {
  return isPdfFile(file);
}

export function movePdfOrganizePages(
  items: PdfOrganizePageItem[],
  sourceIndex: number,
  targetIndex: number,
) {
  if (
    sourceIndex < 0 ||
    targetIndex < 0 ||
    sourceIndex >= items.length ||
    targetIndex >= items.length ||
    sourceIndex === targetIndex
  ) {
    return items;
  }

  const nextItems = [...items];
  const [movedItem] = nextItems.splice(sourceIndex, 1);
  nextItems.splice(targetIndex, 0, movedItem);

  return normalizePdfOrganizePages(nextItems);
}

export function removePdfOrganizePage(
  items: PdfOrganizePageItem[],
  itemId: string,
) {
  return normalizePdfOrganizePages(items.filter((item) => item.id !== itemId));
}

export function rotatePdfOrganizePage(
  items: PdfOrganizePageItem[],
  itemId: string,
) {
  return items.map((item) =>
    item.id === itemId
      ? {
          ...item,
          rotation: normalizePdfPageRotation(item.rotation + 90),
        }
      : item,
  );
}

export async function saveOrganizedPdf(
  document: PdfOrganizeDocument,
  pages: PdfOrganizePageItem[],
  pageSize: PdfPageSize = "original",
) {
  const sourceBytes = await document.file.arrayBuffer();
  const sourceDocument = await PDFDocument.load(sourceBytes);
  const nextDocument = await PDFDocument.create();

  for (const pageItem of pages) {
    if (
      pageSize !== "original" ||
      hasPdfContentAdjustment(pageItem.adjustment)
    ) {
      await addAdjustedPdfPage(
        nextDocument,
        sourceDocument.getPage(pageItem.sourcePageIndex),
        pageItem,
        pageSize,
      );
      continue;
    }

    const [copiedPage] = await nextDocument.copyPages(sourceDocument, [
      pageItem.sourcePageIndex,
    ]);

    copiedPage.setRotation(
      degrees(
        normalizePdfPageRotation(
          copiedPage.getRotation().angle + pageItem.rotation,
        ),
      ),
    );
    nextDocument.addPage(copiedPage);
  }

  return nextDocument.save();
}

export function downloadOrganizedPdf(
  bytes: Uint8Array,
  originalFileName: string,
) {
  downloadMergedPdf(bytes, getOrganizedPdfFileName(originalFileName));
}

export function getOrganizedPdfFileName(originalFileName: string) {
  const trimmedName = originalFileName.replace(/\.pdf$/i, "");

  return `${trimmedName}-organized-${dayjs().format("YYYY-MM-DD-HHmm")}.pdf`;
}

export function revokePdfOrganizeDocument(document: PdfOrganizeDocument) {
  URL.revokeObjectURL(document.previewUrl);
}
