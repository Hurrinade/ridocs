import dayjs from "dayjs";
import { PDFDocument } from "pdf-lib";
import type {
  PhotoToPdfItem,
  PhotoToPdfPageSize,
} from "@/types/photo-to-pdf/photo-to-pdf.types";
import { downloadMergedPdf } from "@/utils/merge/pdf-merge";
import { getPdfPageSize } from "@/utils/common/pdf-page-size";
import { getFileSignature } from "@/utils/common/file-queue-utils";

const JPG_MIME_TYPE = "image/jpeg";
const JPG_EXTENSIONS = [".jpg", ".jpeg"];
const PDF_MIME_TYPE = "application/pdf";

function getPhotoToPdfBaseName(fileName: string) {
  return fileName.replace(/\.jpe?g$/i, "");
}

async function createSinglePagePdf(
  file: File,
  pageSize: PhotoToPdfPageSize,
): Promise<{
  pdfFile: File;
  width: number;
  height: number;
}> {
  const bytes = await file.arrayBuffer();
  const pdfDocument = await PDFDocument.create();
  const embeddedImage = await pdfDocument.embedJpg(bytes);
  const { width, height } = embeddedImage.scale(1);
  const [pageWidth, pageHeight] = getPdfPageSize(pageSize, width, height);
  const page = pdfDocument.addPage([pageWidth, pageHeight]);
  const scale = Math.min(pageWidth / width, pageHeight / height);
  const drawWidth = width * scale;
  const drawHeight = height * scale;

  page.drawImage(embeddedImage, {
    x: (pageWidth - drawWidth) / 2,
    y: (pageHeight - drawHeight) / 2,
    width: drawWidth,
    height: drawHeight,
  });

  const pdfBytes = Uint8Array.from(await pdfDocument.save());
  const pdfFile = new File(
    [pdfBytes],
    `${getPhotoToPdfBaseName(file.name)}.pdf`,
    {
      type: PDF_MIME_TYPE,
      lastModified: file.lastModified,
    },
  );

  return {
    pdfFile,
    width,
    height,
  };
}

export function isJpgFile(file: File) {
  return (
    file.type === JPG_MIME_TYPE ||
    JPG_EXTENSIONS.some((extension) =>
      file.name.toLowerCase().endsWith(extension),
    )
  );
}

export async function createPhotoToPdfItem(
  file: File,
  order: number,
  pageSize: PhotoToPdfPageSize,
): Promise<PhotoToPdfItem> {
  const { pdfFile, width, height } = await createSinglePagePdf(file, pageSize);

  return {
    id: `${getFileSignature(file)}:${crypto.randomUUID()}`,
    file,
    pdfFile,
    fileName: file.name,
    fileSize: file.size,
    previewUrl: URL.createObjectURL(pdfFile),
    order,
    width,
    height,
  };
}

export async function regeneratePhotoToPdfItem(
  item: PhotoToPdfItem,
  pageSize: PhotoToPdfPageSize,
): Promise<PhotoToPdfItem> {
  const { pdfFile, width, height } = await createSinglePagePdf(
    item.file,
    pageSize,
  );

  return {
    ...item,
    pdfFile,
    previewUrl: URL.createObjectURL(pdfFile),
    width,
    height,
  };
}

export async function exportCombinedPhotoPdf(items: PhotoToPdfItem[]) {
  const mergedDocument = await PDFDocument.create();

  for (const item of items) {
    const sourceBytes = await item.pdfFile.arrayBuffer();
    const sourceDocument = await PDFDocument.load(sourceBytes);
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

export function downloadCombinedPhotoPdf(bytes: Uint8Array) {
  downloadMergedPdf(
    bytes,
    `ridocs-photo-to-pdf-${dayjs().format("YYYY-MM-DD-HHmm")}.pdf`,
  );
}

export async function downloadSeparatePhotoPdfs(items: PhotoToPdfItem[]) {
  const timestamp = dayjs().format("YYYY-MM-DD-HHmm");

  for (const item of items) {
    const pdfBytes = new Uint8Array(await item.pdfFile.arrayBuffer());

    downloadMergedPdf(
      pdfBytes,
      `${getPhotoToPdfBaseName(item.fileName)}-photo-to-pdf-${timestamp}.pdf`,
    );
  }
}

export function revokePhotoToPdfItem(item: PhotoToPdfItem) {
  URL.revokeObjectURL(item.previewUrl);
}
