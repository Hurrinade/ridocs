import { degrees, type PDFDocument, type PDFPage } from "pdf-lib";
import type {
  PdfContentAdjustment,
  PdfContentMatrix,
  PdfOrganizePageItem,
  PdfPageSize,
} from "@/types";
import {
  getFixedPdfPageSize,
  normalizePdfPageRotation,
} from "@/utils/common/pdf-page-size";

export const DEFAULT_PDF_CONTENT_ADJUSTMENT: PdfContentAdjustment = {
  rotation: 0,
  scale: 1,
  x: 0,
  y: 0,
};

export function constrainPdfContentAdjustment(
  adjustment: PdfContentAdjustment,
) {
  function clamp(value: number, min: number, max: number, fallback: number) {
    return Number.isFinite(value)
      ? Math.min(max, Math.max(min, value))
      : fallback;
  }

  return {
    rotation: clamp(adjustment.rotation, -15, 15, 0),
    scale: clamp(adjustment.scale, 0.5, 2, 1),
    x: clamp(adjustment.x, -100, 100, 0),
    y: clamp(adjustment.y, -100, 100, 0),
  };
}

export function hasPdfContentAdjustment(adjustment: PdfContentAdjustment) {
  return (
    adjustment.rotation !== 0 ||
    adjustment.scale !== 1 ||
    adjustment.x !== 0 ||
    adjustment.y !== 0
  );
}

/** Match PDF.js's visible page bounds, including offset CropBoxes. */
export function getPdfVisibleBounds(page: PDFPage) {
  const crop = page.getCropBox();
  const media = page.getMediaBox();
  const left = Math.max(crop.x, media.x);
  const bottom = Math.max(crop.y, media.y);
  const right = Math.min(crop.x + crop.width, media.x + media.width);
  const top = Math.min(crop.y + crop.height, media.y + media.height);

  if (right <= left || top <= bottom) {
    return {
      left: media.x,
      bottom: media.y,
      right: media.x + media.width,
      top: media.y + media.height,
    };
  }

  return { left, bottom, right, top };
}

/** SVG coordinates use a top-left origin. Export uses this same placement. */
export function getPdfContentLayout(
  item: PdfOrganizePageItem,
  pageSize: PdfPageSize,
) {
  const rotation = normalizePdfPageRotation(
    item.sourceRotation + item.rotation,
  );
  const sideways = rotation === 90 || rotation === 270;
  const contentWidth = sideways ? item.sourceHeight : item.sourceWidth;
  const contentHeight = sideways ? item.sourceWidth : item.sourceHeight;
  const fixedSize = getFixedPdfPageSize(pageSize);
  const landscape = contentWidth > contentHeight;
  const width = fixedSize ? fixedSize[landscape ? 1 : 0] : contentWidth;
  const height = fixedSize ? fixedSize[landscape ? 0 : 1] : contentHeight;
  const adjustment = constrainPdfContentAdjustment(item.adjustment);
  const scale =
    Math.min(width / contentWidth, height / contentHeight) * adjustment.scale;
  const radians = (adjustment.rotation * Math.PI) / 180;
  const a = Math.cos(radians) * scale;
  const b = Math.sin(radians) * scale;
  const c = -b;
  const d = a;
  const e =
    width * (0.5 + adjustment.x / 100) -
    (a * contentWidth + c * contentHeight) / 2;
  const f =
    height * (0.5 + adjustment.y / 100) -
    (b * contentWidth + d * contentHeight) / 2;
  const matrix: PdfContentMatrix = [a, b, c, d, e, f];

  return {
    width,
    height,
    contentWidth,
    contentHeight,
    rotation,
    scale,
    matrix,
  };
}

/** Preserve the original PDF artwork instead of rasterizing it on export. */
export async function addAdjustedPdfPage(
  target: PDFDocument,
  source: PDFPage,
  item: PdfOrganizePageItem,
  pageSize: PdfPageSize,
) {
  const layout = getPdfContentLayout(item, pageSize);
  const page = target.addPage([layout.width, layout.height]);
  if (!source.node.Contents()) {
    return;
  }
  const embedded = await target.embedPage(source, getPdfVisibleBounds(source));
  const [a, b, c, d, e, f] = layout.matrix;
  // Locate the embedded page's bottom-left corner in the rotated preview.
  const originX = layout.rotation >= 180 ? layout.contentWidth : 0;
  const originY =
    layout.rotation === 0 || layout.rotation === 270 ? layout.contentHeight : 0;

  page.drawPage(embedded, {
    x: a * originX + c * originY + e,
    y: layout.height - (b * originX + d * originY + f),
    width: embedded.width * layout.scale,
    height: embedded.height * layout.scale,
    rotate: degrees(
      -(
        layout.rotation +
        constrainPdfContentAdjustment(item.adjustment).rotation
      ),
    ),
  });
}
