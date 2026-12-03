import { useState } from "react";
import { useReorderableDrag } from "@/hooks/use-reorderable-drag";
import {
  isDuplicateFile,
  moveQueueItem,
  normalizeQueueOrder,
} from "@/utils/common/file-queue-utils";
import type { PdfPageSize } from "@/types/common/common.type";
import type { MergeStatus, PdfMergeItem } from "@/types/merge/merge.types";
import {
  createPdfMergeItem,
  downloadMergedPdf,
  isPdfFile,
  mergePdfFiles,
  revokePdfMergeItem,
} from "@/utils/merge/pdf-merge";

export function usePdfMergeWorkspace() {
  const [items, setItems] = useState<PdfMergeItem[]>([]);
  const [status, setStatus] = useState<MergeStatus>("idle");
  const [pageSize, setPageSize] = useState<PdfPageSize>("original");

  const {
    activeDragId,
    endDrag,
    handleDragEnd,
    handleDragStart,
    reorderItems,
    startDrag,
  } = useReorderableDrag({
    onReorder(sourceIndex, targetIndex) {
      setItems((currentItems) =>
        moveQueueItem(currentItems, sourceIndex, targetIndex),
      );
    },
  });

  async function addFiles(nextFiles: File[] | FileList) {
    const incomingFiles = Array.from(nextFiles);

    if (incomingFiles.length === 0) {
      return;
    }

    const existingItems = items;
    const acceptedFiles: File[] = [];

    for (const file of incomingFiles) {
      if (!isPdfFile(file)) {
        continue;
      }

      if (
        isDuplicateFile(
          [...existingItems.map((item) => item.file), ...acceptedFiles],
          file,
        )
      ) {
        continue;
      }

      acceptedFiles.push(file);
    }

    if (acceptedFiles.length === 0) {
      setStatus(existingItems.length > 0 ? "ready" : "idle");
      return;
    }

    setStatus("loading-files");

    const createdItems: PdfMergeItem[] = [];

    for (const [index, file] of acceptedFiles.entries()) {
      try {
        const item = await createPdfMergeItem(
          file,
          existingItems.length + createdItems.length + index + 1,
        );
        createdItems.push(item);
      } catch (error) {
        console.error("Unable to prepare PDF for merge:", error);
      }
    }

    const nextItems = normalizeQueueOrder([...existingItems, ...createdItems]);

    setItems(nextItems);
    setStatus(nextItems.length > 0 ? "ready" : "idle");
  }

  function removeItem(itemId: string) {
    const itemToRemove = items.find((item) => item.id === itemId);

    if (!itemToRemove) {
      return;
    }

    revokePdfMergeItem(itemToRemove);

    const nextItems = normalizeQueueOrder(
      items.filter((item) => item.id !== itemId),
    );

    setItems(nextItems);
    setStatus(nextItems.length > 0 ? "ready" : "idle");
  }

  function clearItems() {
    items.forEach((item) => {
      revokePdfMergeItem(item);
    });

    setItems([]);
    setStatus("idle");
  }

  async function exportMergedDocument() {
    if (items.length < 2) {
      return;
    }

    setStatus("merging");

    try {
      const mergedBytes = await mergePdfFiles(items, pageSize);
      downloadMergedPdf(mergedBytes);
      setStatus("ready");
    } catch (error) {
      console.error("Unable to merge PDFs:", error);
      setStatus("error");
    }
  }

  return {
    activeDragId,
    addFiles,
    canMerge:
      items.length > 1 && status !== "loading-files" && status !== "merging",
    clearItems,
    exportMergedDocument,
    endDrag,
    handleDragEnd,
    handleDragStart,
    items,
    pageSize,
    removeItem,
    reorderItems,
    startDrag,
    status,
    updatePageSize: setPageSize,
  };
}
