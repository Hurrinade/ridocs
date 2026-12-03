import RouteMeta from "@/components/common/RouteMeta";
import WordMergeCanvas from "@/components/merge-word/WordMergeCanvas";
import { getPdfToolNavItem } from "@/config/navigation/pdf-tools-nav";

const tool = getPdfToolNavItem("merge-word");

export default function MergeWord() {
  return (
    <>
      <RouteMeta title={tool.label} path={tool.path} />
      <WordMergeCanvas />
    </>
  );
}
