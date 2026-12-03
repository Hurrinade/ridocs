import dayjs from "dayjs";
import { PDFDocument } from "pdf-lib";
import { addNormalizedPdfPage } from "@/utils/common/pdf-page-size";
import {
  downloadFile,
  getFileSignature,
} from "@/utils/common/file-queue-utils";
import type { PdfPageSize } from "@/types/common/common.type";
import type { PdfMergeItem } from "@/types/merge/merge.types";

const PDF_MIME_TYPE = "application/pdf";
const PDF_EXTENSION = ".pdf";

export function isPdfFile(file: File) {
  return (
    file.type === PDF_MIME_TYPE ||
    file.name.toLowerCase().endsWith(PDF_EXTENSION)
  );
}

export async function createPdfMergeItem(
  file: File,
  order: number,
): Promise<PdfMergeItem> {
  const bytes = await file.arrayBuffer();
  const document = await PDFDocument.load(bytes);

  return {
    id: `${getFileSignature(file)}:${crypto.randomUUID()}`,
    file,
    fileName: file.name,
    fileSize: file.size,
    pageCount: document.getPageCount(),
    previewUrl: URL.createObjectURL(file),
    order,
  };
}

export async function mergePdfFiles(
  items: PdfMergeItem[],
  pageSize: PdfPageSize = "original",
) {
  const mergedDocument = await PDFDocument.create();

  for (const item of items) {
    const sourceBytes = await item.file.arrayBuffer();
    const sourceDocument = await PDFDocument.load(sourceBytes);

    if (pageSize !== "original") {
      for (const sourcePage of sourceDocument.getPages()) {
        await addNormalizedPdfPage(mergedDocument, sourcePage, pageSize);
      }
      continue;
    }

    const copiedPages = await mergedDocument.copyPages(
      sourceDocument,
      sourceDocument.getPageIndices(),
    );

    copiedPages.forEach((page) => {
      mergedDocument.addPage(page);
    });
  }

  return mergedDocument.save();
}

export function downloadMergedPdf(
  bytes: Uint8Array,
  fileName = `ridocs-merge-${dayjs().format("YYYY-MM-DD-HHmm")}.pdf`,
) {
  downloadFile(bytes, fileName, PDF_MIME_TYPE);
}

export function revokePdfMergeItem(item: PdfMergeItem) {
  URL.revokeObjectURL(item.previewUrl);
}
