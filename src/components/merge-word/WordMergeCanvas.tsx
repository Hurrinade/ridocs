import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { DragDropProvider, DragOverlay } from "@dnd-kit/react";
import { FilePlus2, Trash2 } from "lucide-react";
import Dropzone from "@/components/common/Dropzone";
import WordMergeQueueCard, {
  WordMergeQueueCardOverlay,
} from "@/components/merge-word/WordMergeQueueCard";
import { Button } from "@/components/ui/button";
import { useWordMergeWorkspace } from "@/hooks/merge-word/use-word-merge-workspace";
import { cn } from "@/lib/utils";

export default function WordMergeCanvas() {
  const {
    activeDragId,
    addFiles,
    canMerge,
    clearItems,
    exportMergedDocument,
    handleDragEnd,
    handleDragStart,
    items,
    message,
    removeItem,
    status,
  } = useWordMergeWorkspace();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragActive, setIsDragActive] = useState(false);

  const activeItem = items.find((item) => item.id === activeDragId) ?? null;

  function openFilePicker() {
    inputRef.current?.click();
  }

  async function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    const files = event.target.files;

    if (!files) {
      return;
    }

    await addFiles(files);
    event.target.value = "";
  }

  async function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragActive(false);

    if (event.dataTransfer.files.length === 0) {
      return;
    }

    await addFiles(event.dataTransfer.files);
  }

  return (
    <div className="relative min-h-svh overflow-hidden">
      <input
        accept=".docx,.doc,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword"
        className="sr-only"
        multiple
        onChange={(event) => void handleInputChange(event)}
        ref={inputRef}
        type="file"
      />

      <div
        className={cn(
          "relative flex min-h-svh flex-col transition-colors",
          isDragActive ? "bg-foreground/8" : "bg-transparent",
        )}
        onClick={() => {
          if (items.length === 0) {
            openFilePicker();
          }
        }}
        onDragEnter={() => {
          setIsDragActive(true);
        }}
        onDragLeave={() => {
          setIsDragActive(false);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragActive(true);
        }}
        onDrop={(event) => void handleDrop(event)}
      >
        {items.length === 0 ? (
          <Dropzone
            title="Drop Word documents here"
            description="Or click to upload .docx files."
          />
        ) : (
          <DragDropProvider
            onDragEnd={handleDragEnd}
            onDragStart={handleDragStart}
          >
            <div className="flex flex-wrap items-start justify-center gap-4 p-4 pt-20 pb-32 sm:justify-start sm:pt-4">
              {items.map((item) => (
                <WordMergeQueueCard
                  item={item}
                  key={item.id}
                  onRemove={removeItem}
                />
              ))}
            </div>

            <DragOverlay dropAnimation={null}>
              {activeItem ? (
                <div className="w-55">
                  <WordMergeQueueCardOverlay item={activeItem} />
                </div>
              ) : null}
            </DragOverlay>
          </DragDropProvider>
        )}

        {message ? (
          <p className="absolute bottom-4 left-4 right-32 z-20 text-sm text-destructive sm:bottom-6 sm:left-6">
            {message}
          </p>
        ) : null}

        {items.length > 0 ? (
          <>
            <div className="absolute top-4 right-4 z-20 flex items-center gap-2 sm:top-6 sm:right-6">
              <Button
                className="rounded-full shadow-[0_16px_32px_rgb(33_24_18/0.12)]"
                disabled={status === "loading-files" || status === "merging"}
                onClick={(event) => {
                  event.stopPropagation();
                  clearItems();
                }}
                size="icon"
                type="button"
                variant="outline"
              >
                <Trash2 className="size-4" />
                <span className="sr-only">Clear documents</span>
              </Button>

              <Button
                className="rounded-full shadow-[0_16px_32px_rgb(33_24_18/0.12)]"
                onClick={(event) => {
                  event.stopPropagation();
                  openFilePicker();
                }}
                size="icon"
                type="button"
                variant="outline"
              >
                <FilePlus2 className="size-4" />
                <span className="sr-only">Add documents</span>
              </Button>
            </div>

            {canMerge || status === "merging" ? (
              <Button
                className="absolute right-4 bottom-4 z-20 h-25 w-25 rounded-full bg-foreground text-xl text-background sm:right-6 sm:bottom-6"
                disabled={!canMerge}
                onClick={(event) => {
                  event.stopPropagation();
                  void exportMergedDocument();
                }}
                type="button"
                variant="default"
              >
                {status === "merging" ? "Merging..." : "Merge"}
              </Button>
            ) : null}
          </>
        ) : null}
      </div>
    </div>
  );
}
