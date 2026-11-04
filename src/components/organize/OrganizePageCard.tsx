import { useSortable } from "@dnd-kit/react/sortable";
import { RotateCw, SlidersHorizontal, Trash2 } from "lucide-react";
import PdfContentPreview from "@/components/organize/PdfContentPreview";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { OrganizePageCardProps } from "@/types";
import { hasPdfContentAdjustment } from "@/utils/organize/pdf-content-utils";

function OrganizePageCardBody({
  item,
  pageSize,
  isOverlay = false,
  disabled,
  onRemove,
  onRotate,
  onAdjust,
}: OrganizePageCardProps) {
  const pageLabel = item.sourcePageIndex + 1;

  return (
    <div
      className={cn(
        "group relative flex w-full flex-col overflow-hidden rounded-[1.5rem] border border-border/75 bg-card/92 text-left  transition-colors h-full",
        "hover:border-foreground/40 hover:bg-card",
        isOverlay && "shadow-[0_24px_56px_rgb(36_27_21_/_0.14)]",
      )}
    >
      {!isOverlay ? (
        <div className="absolute top-2 right-2 z-10 flex gap-1">
          <Button
            disabled={disabled}
            onClick={(event) => {
              event.stopPropagation();
              onRotate?.(item.id);
            }}
            onPointerDown={(event) => {
              event.stopPropagation();
            }}
            size="icon-xs"
            type="button"
            variant="ghost"
            className="size-11 transition-none sm:size-8"
          >
            <RotateCw className="size-3.5" />
            <span className="sr-only">Rotate page {pageLabel}</span>
          </Button>
          <Button
            disabled={disabled}
            onClick={(event) => {
              event.stopPropagation();
              onRemove?.(item.id);
            }}
            onPointerDown={(event) => {
              event.stopPropagation();
            }}
            size="icon-xs"
            type="button"
            variant="ghost"
            className="size-11 transition-none sm:size-8"
          >
            <Trash2 className="size-3.5" />
            <span className="sr-only">Delete page {pageLabel}</span>
          </Button>
        </div>
      ) : null}

      <div className="flex min-h-16 items-center border-b border-border/60 px-3 pr-24">
        <div className="text-xs font-medium text-muted-foreground">
          Page {pageLabel}
        </div>
      </div>

      <div className="flex h-48 items-center justify-center overflow-hidden px-4 py-2">
        <div className="w-28">
          <PdfContentPreview
            item={item}
            pageSize={pageSize}
            renderWidth={180}
          />
        </div>
      </div>
      {!isOverlay ? (
        <Button
          type="button"
          variant="ghost"
          disabled={disabled}
          className="mx-2 mb-2 min-h-11 rounded-sm text-xs transition-none"
          onPointerDown={(event) => {
            event.stopPropagation();
          }}
          onClick={(event) => {
            event.stopPropagation();
            onAdjust?.(item.id);
          }}
          aria-label={`Adjust content on page ${item.order}`}
        >
          <SlidersHorizontal className="size-3.5" />
          {hasPdfContentAdjustment(item.adjustment)
            ? "Edit adjustments"
            : "Adjust content"}
        </Button>
      ) : null}
    </div>
  );
}

export function OrganizePageCardOverlay({
  item,
  pageSize,
}: Pick<OrganizePageCardProps, "item" | "pageSize">) {
  return <OrganizePageCardBody isOverlay item={item} pageSize={pageSize} />;
}

export default function OrganizePageCard({
  item,
  pageSize,
  disabled,
  onRemove,
  onRotate,
  onAdjust,
}: OrganizePageCardProps) {
  const { isDragSource, isDropTarget, ref } = useSortable({
    id: item.id,
    index: item.order - 1,
    group: "pdf-organize-pages",
    disabled,
  });

  return (
    <div
      className={cn(
        "h-full min-w-0 rounded-[1.6rem]",
        isDragSource && "opacity-60",
        isDropTarget &&
          "ring-2 ring-foreground/30 ring-offset-2 ring-offset-background",
      )}
      ref={ref}
    >
      <OrganizePageCardBody
        item={item}
        pageSize={pageSize}
        disabled={disabled}
        onRemove={onRemove}
        onRotate={onRotate}
        onAdjust={onAdjust}
      />
    </div>
  );
}
