import dayjs from "dayjs";
import { strFromU8 } from "fflate";
import type { WordMergeItem } from "@/types/merge-word/merge-word.types";
import {
  downloadFile,
  getFileSignature,
} from "@/utils/common/file-queue-utils";
import { mergeDocxFiles } from "@/utils/merge-word/docx-merge-utils";
import {
  getRelatedPart,
  readDocxPackage,
} from "@/utils/merge-word/docx-package-utils";

const DOCX_MIME_TYPE =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const DOCX_EXTENSION = ".docx";
const DOC_MIME_TYPE = "application/msword";
const DOC_EXTENSION = ".doc";

export function isDocxFile(file: File) {
  return (
    file.type === DOCX_MIME_TYPE ||
    file.name.toLowerCase().endsWith(DOCX_EXTENSION)
  );
}

/** Old binary Word 97-2003 file, which the merge cannot read. */
export function isLegacyDocFile(file: File) {
  return (
    file.type === DOC_MIME_TYPE ||
    file.name.toLowerCase().endsWith(DOC_EXTENSION)
  );
}

/** Reads a .docx into a queue item. Throws when the file is not a readable Word document. */
export async function createWordMergeItem(
  file: File,
  order: number,
): Promise<WordMergeItem> {
  const pkg = readDocxPackage(new Uint8Array(await file.arrayBuffer()));
  const appProperties = getRelatedPart(pkg, "", "extended-properties");
  const appXml = appProperties ? pkg.files[appProperties.path] : undefined;
  const pages = appXml
    ? Number(/<Pages>(\d+)<\/Pages>/.exec(strFromU8(appXml))?.[1])
    : Number.NaN;

  return {
    id: `${getFileSignature(file)}:${crypto.randomUUID()}`,
    file,
    fileName: file.name,
    fileSize: file.size,
    pageCount: Number.isFinite(pages) && pages > 0 ? pages : null,
    order,
  };
}

export async function mergeWordFiles(items: WordMergeItem[]) {
  const files = await Promise.all(
    items.map(async (item) => new Uint8Array(await item.file.arrayBuffer())),
  );

  return mergeDocxFiles(files);
}

export function downloadMergedWord(bytes: Uint8Array) {
  downloadFile(
    bytes,
    `ridocs-merge-${dayjs().format("YYYY-MM-DD-HHmm")}.docx`,
    DOCX_MIME_TYPE,
  );
}
