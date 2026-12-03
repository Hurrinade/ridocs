import { useSortable } from "@dnd-kit/react/sortable";
import { FileText, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { WordMergeItem } from "@/types/merge-word/merge-word.types";
import { formatFileSize } from "@/utils/common/file-queue-utils";

type WordMergeQueueCardProps = {
  item: WordMergeItem;
  isOverlay?: boolean;
  onRemove?: (itemId: string) => void;
};

function WordMergeQueueCardBody({
  item,
  isOverlay = false,
  onRemove,
}: WordMergeQueueCardProps) {
  return (
    <div
      className={cn(
        "group relative flex h-full w-full flex-col overflow-hidden rounded-[1.5rem] border border-border/75 bg-card/92 text-left transition-colors",
        "hover:border-foreground/40 hover:bg-card",
        isOverlay && "shadow-[0_22px_48px_rgb(28_20_13_/_0.16)]",
      )}
    >
      {!isOverlay ? (
        <Button
          className="absolute top-2 right-2 z-10 cursor-pointer opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100"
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
        >
          <Trash2 className="size-3.5" />
          <span className="sr-only">Remove {item.fileName}</span>
        </Button>
      ) : null}

      <div className="flex h-full flex-col items-center justify-between px-4 py-4">
        <div className="flex h-[150px] w-[110px] items-center justify-center rounded-lg border border-border/60 bg-background/70 text-muted-foreground">
          <FileText className="size-10" />
        </div>

        <div className="mt-2 w-full min-w-0 text-center">
          <p className="line-clamp-2 text-xs text-foreground">
            {item.fileName}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {formatFileSize(item.fileSize)}
            {item.pageCount
              ? ` · ${item.pageCount} ${item.pageCount === 1 ? "page" : "pages"}`
              : ""}
          </p>
        </div>
      </div>
    </div>
  );
}

export function WordMergeQueueCardOverlay({
  item,
}: Pick<WordMergeQueueCardProps, "item">) {
  return <WordMergeQueueCardBody isOverlay item={item} />;
}

export default function WordMergeQueueCard({
  item,
  onRemove,
}: WordMergeQueueCardProps) {
  const { isDragSource, isDropTarget, ref } = useSortable({
    id: item.id,
    index: item.order - 1,
    group: "word-merge-queue",
  });

  return (
    <div
      className={cn(
        "h-[250px] w-[200px] rounded-[1.5rem]",
        isDragSource && "opacity-60",
        isDropTarget &&
          "ring-2 ring-foreground/30 ring-offset-2 ring-offset-background",
      )}
      ref={ref}
    >
      <WordMergeQueueCardBody item={item} onRemove={onRemove} />
    </div>
  );
}
