import { useState } from "react";
import { useReorderableDrag } from "@/hooks/use-reorderable-drag";
import type {
  WordMergeItem,
  WordMergeStatus,
} from "@/types/merge-word/merge-word.types";
import {
  isDuplicateFile,
  moveQueueItem,
  normalizeQueueOrder,
} from "@/utils/common/file-queue-utils";
import {
  createWordMergeItem,
  downloadMergedWord,
  isDocxFile,
  isLegacyDocFile,
  mergeWordFiles,
} from "@/utils/merge-word/word-merge-utils";

const INVALID_FILE_MESSAGE = "Only Word .docx files are supported.";
const LEGACY_DOC_MESSAGE =
  "Old .doc files can't be merged. Open them in Word, Google Docs or LibreOffice, save as .docx, then add them here.";
const LOAD_ERROR_MESSAGE = "Some files could not be read as Word documents.";
const MERGE_ERROR_MESSAGE = "The Word documents could not be merged.";

/** State and actions for the Word merge queue: add, reorder, remove and merge .docx files. */
export function useWordMergeWorkspace() {
  const [items, setItems] = useState<WordMergeItem[]>([]);
  const [status, setStatus] = useState<WordMergeStatus>("idle");
  const [message, setMessage] = useState<string | null>(null);

  const { activeDragId, endDrag, handleDragEnd, handleDragStart } =
    useReorderableDrag({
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
    let hasInvalidFiles = false;
    let hasLegacyDocFiles = false;

    for (const file of incomingFiles) {
      if (!isDocxFile(file)) {
        hasLegacyDocFiles ||= isLegacyDocFile(file);
        hasInvalidFiles = true;
        continue;
      }

      if (
        !isDuplicateFile(
          [...existingItems.map((item) => item.file), ...acceptedFiles],
          file,
        )
      ) {
        acceptedFiles.push(file);
      }
    }

    setMessage(
      hasLegacyDocFiles
        ? LEGACY_DOC_MESSAGE
        : hasInvalidFiles
          ? INVALID_FILE_MESSAGE
          : null,
    );

    if (acceptedFiles.length === 0) {
      setStatus(existingItems.length > 0 ? "ready" : "idle");
      return;
    }

    setStatus("loading-files");

    const createdItems: WordMergeItem[] = [];

    for (const file of acceptedFiles) {
      try {
        createdItems.push(
          await createWordMergeItem(
            file,
            existingItems.length + createdItems.length + 1,
          ),
        );
      } catch (error) {
        console.error("Unable to read Word document:", error);
        setMessage(LOAD_ERROR_MESSAGE);
      }
    }

    const nextItems = normalizeQueueOrder([...existingItems, ...createdItems]);

    setItems(nextItems);
    setStatus(nextItems.length > 0 ? "ready" : "idle");
  }

  function removeItem(itemId: string) {
    const nextItems = normalizeQueueOrder(
      items.filter((item) => item.id !== itemId),
    );

    setItems(nextItems);
    setMessage(null);
    setStatus(nextItems.length > 0 ? "ready" : "idle");
  }

  function clearItems() {
    setItems([]);
    setMessage(null);
    setStatus("idle");
    endDrag();
  }

  async function exportMergedDocument() {
    if (items.length < 2) {
      return;
    }

    setStatus("merging");
    setMessage(null);

    try {
      downloadMergedWord(await mergeWordFiles(items));
      setStatus("ready");
    } catch (error) {
      console.error("Unable to merge Word documents:", error);
      setMessage(MERGE_ERROR_MESSAGE);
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
    handleDragEnd,
    handleDragStart,
    items,
    message,
    removeItem,
    status,
  };
}
