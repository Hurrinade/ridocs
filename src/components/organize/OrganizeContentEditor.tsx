import { useRef, useState, type PointerEvent } from "react";
import { Check, Minus, Plus } from "lucide-react";
import { Document } from "react-pdf";
import { Button } from "@/components/ui/button";
import PdfContentPreview from "@/components/organize/PdfContentPreview";
import PdfContentControls from "@/components/organize/PdfContentControls";
import type { OrganizeContentEditorProps, PdfContentDrag } from "@/types";
import { cn } from "@/lib/utils";
import {
  constrainPdfContentAdjustment,
  getPdfContentLayout,
  hasPdfContentAdjustment,
} from "@/utils/organize/pdf-content-utils";

const ZOOM_WIDTHS = ["w-full", "w-[125%]", "w-[150%]", "w-[200%]"];
const ZOOM_LABELS = ["Fit", "125%", "150%", "200%"];

export default function OrganizeContentEditor({
  document,
  pages,
  selectedPageId,
  pageSize,
  onSelectPage,
  onChange,
  onDone,
}: OrganizeContentEditorProps) {
  const [showGuides, setShowGuides] = useState(true);
  const [zoom, setZoom] = useState(0);
  const dragRef = useRef<PdfContentDrag | null>(null);
  const selectedPage = pages.find((page) => page.id === selectedPageId);

  if (!selectedPage) {
    return null;
  }

  const layout = getPdfContentLayout(selectedPage, pageSize);

  function startDrag(event: PointerEvent<SVGSVGElement>) {
    if (!selectedPage || !event.isPrimary || event.button !== 0) {
      return;
    }
    event.preventDefault();
    const bounds = event.currentTarget.getBoundingClientRect();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      width: bounds.width,
      height: bounds.height,
      adjustment: selectedPage.adjustment,
    };
  }

  function moveContent(event: PointerEvent<SVGSVGElement>) {
    const drag = dragRef.current;
    if (!drag || !selectedPage || drag.pointerId !== event.pointerId) {
      return;
    }
    onChange(
      selectedPage.id,
      constrainPdfContentAdjustment({
        ...drag.adjustment,
        x:
          drag.adjustment.x +
          ((event.clientX - drag.clientX) / drag.width) * 100,
        y:
          drag.adjustment.y +
          ((event.clientY - drag.clientY) / drag.height) * 100,
      }),
    );
  }

  function endDrag(event: PointerEvent<SVGSVGElement>) {
    if (dragRef.current?.pointerId !== event.pointerId) {
      return;
    }
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  return (
    <section
      className="min-h-svh w-full bg-background text-foreground [--background:#000] [--foreground:#fff] [--card:#000] [--card-foreground:#fff] [--border:#262626] [--input:#262626] [--primary:#fff] [--primary-foreground:#000] [--accent:#171717] [--accent-foreground:#fff] [--muted:#262626] [--muted-foreground:#a3a3a3] [--ring:#fff]"
      aria-label="Adjust PDF content"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4 sm:px-6">
        <div className="min-w-0">
          <h1 className="text-base font-medium">
            Adjust content{" "}
            <span className="text-sm font-normal text-muted-foreground">
              / Page {selectedPage.order} of {pages.length}
            </span>
          </h1>
          <p className="mt-1 max-w-96 truncate text-xs text-muted-foreground">
            {document.fileName}
          </p>
        </div>
        <Button
          type="button"
          onClick={onDone}
          className="min-h-11 rounded-none text-background transition-none"
        >
          <Check className="size-4" />
          Done
        </Button>
      </header>
      <Document
        file={document.previewUrl}
        suspense={false}
        loading={
          <p className="p-4 text-sm text-muted-foreground">Loading PDF...</p>
        }
        error={
          <p className="p-4 text-sm text-destructive" role="alert">
            Preview unavailable. Return to the page grid to save your PDF.
          </p>
        }
      >
        <div className="grid grid-cols-[3.5rem_minmax(0,1fr)] lg:grid-cols-[5rem_minmax(0,1fr)_17rem]">
          <nav
            className="flex max-h-[36rem] flex-col gap-3 overflow-y-auto border-r border-border px-1 py-4 lg:px-2"
            aria-label="PDF pages"
          >
            {pages.map((page) => (
              <button
                key={page.id}
                type="button"
                aria-label={`Adjust page ${page.order}${hasPdfContentAdjustment(page.adjustment) ? ", adjusted" : ""}`}
                aria-current={page.id === selectedPageId ? "page" : undefined}
                onClick={() => {
                  dragRef.current = null;
                  onSelectPage(page.id);
                }}
                className={cn(
                  "flex min-h-11 shrink-0 flex-col items-center gap-1 border border-transparent p-1 text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  page.id === selectedPageId && "border-foreground",
                )}
              >
                <span className="pointer-events-none block w-full">
                  <PdfContentPreview
                    item={page}
                    pageSize={pageSize}
                    renderWidth={100}
                  />
                </span>
                <span>
                  {page.order}
                  {hasPdfContentAdjustment(page.adjustment) ? " ·" : ""}
                </span>
              </button>
            ))}
          </nav>
          <div className="min-w-0 p-3 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 text-xs text-muted-foreground">
              <span>
                {pageSize === "original"
                  ? "Original size"
                  : pageSize.toUpperCase()}{" "}
                · {((layout.width * 25.4) / 72).toFixed(1)} ×{" "}
                {((layout.height * 25.4) / 72).toFixed(1)} mm
              </span>
              <div className="flex items-center gap-1" aria-label="View zoom">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={zoom === 0}
                  onClick={() => {
                    setZoom((value) => value - 1);
                  }}
                  aria-label="Zoom out view"
                  className="size-11 rounded-none transition-none sm:size-8"
                >
                  <Minus className="size-4" />
                </Button>
                <span className="min-w-10 text-center tabular-nums">
                  {ZOOM_LABELS[zoom]}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={zoom === ZOOM_WIDTHS.length - 1}
                  onClick={() => {
                    setZoom((value) => value + 1);
                  }}
                  aria-label="Zoom in view"
                  className="size-11 rounded-none transition-none sm:size-8"
                >
                  <Plus className="size-4" />
                </Button>
              </div>
            </div>
            <div className="max-h-[36rem] overflow-auto">
              <div className="mx-auto max-w-sm">
                <div
                  className={cn(
                    "touch-none select-none cursor-move",
                    ZOOM_WIDTHS[zoom],
                  )}
                >
                  <PdfContentPreview
                    key={selectedPage.id}
                    item={selectedPage}
                    pageSize={pageSize}
                    showGuides={showGuides}
                    onPointerDown={startDrag}
                    onPointerMove={moveContent}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    onLostPointerCapture={endDrag}
                  />
                </div>
              </div>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              Drag to position. View zoom does not change the PDF.
            </p>
          </div>
          <PdfContentControls
            key={selectedPage.id}
            adjustment={selectedPage.adjustment}
            hasAnnotations={selectedPage.hasAnnotations}
            onChange={(adjustment) => {
              onChange(selectedPage.id, adjustment);
            }}
            showGuides={showGuides}
            onShowGuidesChange={setShowGuides}
          />
        </div>
      </Document>
    </section>
  );
}
