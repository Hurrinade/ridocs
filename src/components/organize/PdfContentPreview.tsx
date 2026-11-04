import { useState } from "react";
import { Page } from "react-pdf";
import type { PdfContentPreviewProps } from "@/types";
import { getPdfContentLayout } from "@/utils/organize/pdf-content-utils";
import "@/utils/merge/pdf-preview";

/** Render inside a shared react-pdf Document so thumbnails reuse the loaded PDF. */
export default function PdfContentPreview({
  item,
  pageSize,
  renderWidth = 900,
  showGuides = false,
  ...pointerHandlers
}: PdfContentPreviewProps) {
  const [hasError, setHasError] = useState(false);
  const layout = getPdfContentLayout(item, pageSize);
  const previewScale = Math.min(renderWidth / layout.contentWidth, 1);

  if (hasError) {
    return (
      <p className="p-3 text-center text-xs text-muted-foreground" role="alert">
        Preview unavailable
      </p>
    );
  }

  return (
    <svg
      {...pointerHandlers}
      aria-label={`Page ${item.order} preview`}
      role="img"
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      width={layout.width}
      height={layout.height}
      className="block h-auto w-full overflow-hidden"
    >
      <rect
        width={layout.width}
        height={layout.height}
        className="fill-white"
      />
      <g transform={`matrix(${layout.matrix.join(" ")})`}>
        <g transform={`scale(${1 / previewScale})`}>
          <foreignObject
            width={layout.contentWidth * previewScale}
            height={layout.contentHeight * previewScale}
            className="pointer-events-none"
          >
            <Page
              pageIndex={item.sourcePageIndex}
              width={layout.contentWidth * previewScale}
              rotate={layout.rotation}
              renderAnnotationLayer={false}
              renderTextLayer={false}
              loading=""
              onLoadError={() => {
                setHasError(true);
              }}
              onRenderError={() => {
                setHasError(true);
              }}
            />
          </foreignObject>
        </g>
      </g>
      {showGuides ? (
        <g className="pointer-events-none stroke-sky-500/60" strokeWidth={1}>
          <line
            x1={layout.width / 2}
            x2={layout.width / 2}
            y1={0}
            y2={layout.height}
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1={0}
            x2={layout.width}
            y1={layout.height / 2}
            y2={layout.height / 2}
            vectorEffect="non-scaling-stroke"
          />
        </g>
      ) : null}
    </svg>
  );
}
