import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { DragDropProvider, DragOverlay } from "@dnd-kit/react";
import { RefreshCw, Save, Trash2 } from "lucide-react";
import { Document } from "react-pdf";
import {
  OrganizePageCardOverlay,
  default as OrganizePageCard,
} from "@/components/organize/OrganizePageCard";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { usePdfOrganizerWorkspace } from "@/hooks/organize/use-pdf-organizer-workspace";
import { formatFileSize } from "@/utils/common/file-queue-utils";
import Dropzone from "@/components/common/Dropzone";
import PdfPageSizeSelect from "@/components/common/PdfPageSizeSelect";
import WorkspaceStat from "@/components/common/WorkspaceStat";
import OrganizeContentEditor from "@/components/organize/OrganizeContentEditor";

export default function OrganizeCanvas() {
  const {
    activeDragId,
    adjustPage,
    canSave,
    clearDocument,
    document,
    handleDragEnd,
    handleDragStart,
    loadFile,
    message,
    pageSize,
    pages,
    removePage,
    rotatePage,
    saveDocument,
    status,
    updatePageSize,
  } = usePdfOrganizerWorkspace();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragActive, setIsDragActive] = useState(false);
  const [editingPageId, setEditingPageId] = useState<string | null>(null);

  const activeItem = pages.find((item) => item.id === activeDragId) ?? null;

  function openFilePicker() {
    inputRef.current?.click();
  }

  async function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    const nextFile = event.target.files?.[0] ?? null;

    await loadFile(nextFile);
    event.target.value = "";
  }

  async function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragActive(false);

    const nextFile = event.dataTransfer.files[0] ?? null;

    await loadFile(nextFile);
  }

  if (
    document &&
    editingPageId &&
    pages.some((page) => page.id === editingPageId)
  ) {
    return (
      <OrganizeContentEditor
        document={document}
        pages={pages}
        selectedPageId={editingPageId}
        pageSize={pageSize}
        onSelectPage={setEditingPageId}
        onChange={adjustPage}
        onDone={() => {
          setEditingPageId(null);
        }}
      />
    );
  }

  return (
    <div className="relative min-h-svh overflow-hidden">
      <input
        accept="application/pdf,.pdf"
        className="sr-only"
        onChange={(event) => void handleInputChange(event)}
        ref={inputRef}
        type="file"
      />

      <div
        className={cn(
          "relative flex min-h-svh flex-col",
          isDragActive ? "bg-foreground/8" : "bg-transparent",
        )}
        onClick={() => {
          if (!document) {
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
        {!document ? (
          <Dropzone title="Drop PDF here" description="Or click to upload." />
        ) : (
          <DragDropProvider
            onDragEnd={handleDragEnd}
            onDragStart={handleDragStart}
          >
            <div className="mx-auto flex min-h-svh w-full max-w-7xl flex-col px-4 py-4 sm:px-6 sm:py-6 lg:px-8">
              <div className="rounded-[2rem] border border-border/70 bg-card/92 p-5 shadow-[0_30px_70px_rgb(36_27_21/0.08)] sm:p-6">
                <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <p className="text-[0.72rem] uppercase tracking-[0.26em] text-muted-foreground">
                        PDF Organizer
                      </p>
                      <h1 className="font-heading text-3xl leading-none tracking-[-0.04em] text-foreground sm:text-4xl">
                        {document.fileName}
                      </h1>
                      <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
                        Reorder, rotate, and straighten pages. Adjust content
                        before saving your PDF.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-stretch gap-3">
                      <div className="w-full max-w-52 rounded-[1.35rem] border border-border/60 bg-background/75 p-4">
                        <p className="text-[0.68rem] uppercase tracking-[0.22em] text-muted-foreground">
                          Page size
                        </p>
                        <PdfPageSizeSelect
                          className="mt-3"
                          disabled={
                            status === "loading-file" || status === "saving"
                          }
                          onChange={updatePageSize}
                          value={pageSize}
                        />
                      </div>
                      <WorkspaceStat
                        label="Original pages"
                        value={document.pageCount}
                      />
                      <WorkspaceStat label="Pages kept" value={pages.length} />
                      <WorkspaceStat
                        label="File size"
                        value={formatFileSize(document.fileSize)}
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row xl:flex-col">
                    <Button
                      className="rounded-full text-background px-5"
                      disabled={!canSave}
                      onClick={(event) => {
                        event.stopPropagation();
                        void saveDocument();
                      }}
                      type="button"
                    >
                      <Save className="size-4" />
                      {status === "saving" ? "Saving..." : "Save PDF"}
                    </Button>
                    <Button
                      className="rounded-full px-4"
                      onClick={(event) => {
                        event.stopPropagation();
                        openFilePicker();
                      }}
                      type="button"
                      variant="outline"
                    >
                      <RefreshCw className="size-4" />
                      Replace PDF
                    </Button>
                    <Button
                      className="rounded-full px-4"
                      onClick={(event) => {
                        event.stopPropagation();
                        clearDocument();
                      }}
                      type="button"
                      variant="outline"
                    >
                      <Trash2 className="size-4" />
                      Clear
                    </Button>
                  </div>
                </div>

                {message ? (
                  <p className="mt-4 text-sm text-destructive">{message}</p>
                ) : null}
              </div>

              <Document
                file={document.previewUrl}
                suspense={false}
                loading={
                  <p className="p-4 text-sm text-muted-foreground">
                    Loading PDF...
                  </p>
                }
                error={
                  <p className="p-4 text-sm text-destructive" role="alert">
                    PDF previews could not be loaded. You can still save or
                    replace this PDF.
                  </p>
                }
              >
                {pages.length > 0 ? (
                  <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-3 py-4 sm:py-6">
                    {pages.map((item) => (
                      <OrganizePageCard
                        item={item}
                        key={item.id}
                        pageSize={pageSize}
                        disabled={
                          status === "saving" || status === "loading-file"
                        }
                        onRemove={removePage}
                        onRotate={rotatePage}
                        onAdjust={setEditingPageId}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="mt-4 flex min-h-60 items-center justify-center rounded-[2rem] border border-dashed border-border/80 bg-card/70 px-6 text-center">
                    <div className="max-w-md space-y-3">
                      <p className="font-heading text-3xl leading-none tracking-[-0.03em] text-foreground">
                        No pages left to export
                      </p>
                      <p className="text-sm leading-6 text-muted-foreground">
                        Replace this PDF to start over, or keep this file open
                        and restore pages by uploading it again.
                      </p>
                    </div>
                  </div>
                )}
                <DragOverlay dropAnimation={null}>
                  {activeItem ? (
                    <div className="w-full max-w-76">
                      <OrganizePageCardOverlay
                        item={activeItem}
                        pageSize={pageSize}
                      />
                    </div>
                  ) : null}
                </DragOverlay>
              </Document>
            </div>
          </DragDropProvider>
        )}
      </div>
    </div>
  );
}
