// Shared helpers for the ordered upload queues used by the merge and convert tools.

export function getFileSignature(file: File) {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

/** True when `file` matches one of `files` by name, size and last modified time. */
export function isDuplicateFile(files: File[], file: File) {
  const signature = getFileSignature(file);

  return files.some((existing) => getFileSignature(existing) === signature);
}

/** Rewrites `order` to match array position (1-based). */
export function normalizeQueueOrder<T extends { order: number }>(items: T[]) {
  return items.map((item, index) => ({ ...item, order: index + 1 }));
}

/** Moves one item and renumbers the queue. Out-of-range indexes return the queue unchanged. */
export function moveQueueItem<T extends { order: number }>(
  items: T[],
  sourceIndex: number,
  targetIndex: number,
) {
  if (
    sourceIndex < 0 ||
    targetIndex < 0 ||
    sourceIndex >= items.length ||
    targetIndex >= items.length ||
    sourceIndex === targetIndex
  ) {
    return items;
  }

  const nextItems = [...items];
  const [movedItem] = nextItems.splice(sourceIndex, 1);
  nextItems.splice(targetIndex, 0, movedItem);

  return normalizeQueueOrder(nextItems);
}

/** Human-readable size, e.g. "1.4 MB". */
export function formatFileSize(bytes: number) {
  if (bytes === 0) {
    return "0 B";
  }

  const units = ["B", "KB", "MB", "GB"];
  const exponent = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1,
  );
  const value = bytes / 1024 ** exponent;

  return `${new Intl.NumberFormat("en-US", {
    maximumFractionDigits: exponent === 0 ? 0 : 1,
  }).format(value)} ${units[exponent]}`;
}

/** Saves bytes as a file through a temporary object URL. */
export function downloadFile(
  bytes: Uint8Array,
  fileName: string,
  mimeType: string,
) {
  const blob = new Blob([Uint8Array.from(bytes).buffer], { type: mimeType });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = objectUrl;
  anchor.download = fileName;
  anchor.click();

  URL.revokeObjectURL(objectUrl);
}
