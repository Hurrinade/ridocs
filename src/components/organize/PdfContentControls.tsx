import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import PdfAdjustmentControl from "@/components/organize/PdfAdjustmentControl";
import type { PdfContentControlsProps } from "@/types";
import {
  DEFAULT_PDF_CONTENT_ADJUSTMENT,
  hasPdfContentAdjustment,
} from "@/utils/organize/pdf-content-utils";

export default function PdfContentControls({
  adjustment,
  hasAnnotations,
  onChange,
  showGuides,
  onShowGuidesChange,
}: PdfContentControlsProps) {
  return (
    <aside
      className="col-span-2 space-y-6 border-t border-border p-4 lg:col-span-1 lg:border-t-0 lg:border-l lg:p-5"
      aria-label="Content adjustments"
    >
      <PdfAdjustmentControl
        label="Straighten"
        value={adjustment.rotation}
        min={-15}
        max={15}
        step={0.1}
        unit="°"
        onChange={(rotation) => {
          onChange({ ...adjustment, rotation });
        }}
      />
      <PdfAdjustmentControl
        label="Content scale"
        value={adjustment.scale * 100}
        min={50}
        max={200}
        step={1}
        unit="%"
        onChange={(scale) => {
          onChange({ ...adjustment, scale: scale / 100 });
        }}
      />
      <div className="space-y-4 border-t border-border pt-5">
        <p className="text-xs text-muted-foreground">
          Drag content or adjust its position.
        </p>
        <PdfAdjustmentControl
          label="Horizontal"
          value={adjustment.x}
          min={-100}
          max={100}
          step={0.1}
          unit="%"
          onChange={(x) => {
            onChange({ ...adjustment, x });
          }}
        />
        <PdfAdjustmentControl
          label="Vertical"
          value={adjustment.y}
          min={-100}
          max={100}
          step={0.1}
          unit="%"
          onChange={(y) => {
            onChange({ ...adjustment, y });
          }}
        />
      </div>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <Checkbox
          checked={showGuides}
          onCheckedChange={(checked) => {
            onShowGuidesChange(checked === true);
          }}
          className="rounded-none transition-none"
        />
        Alignment guides
      </label>
      <p className="text-xs leading-5 text-muted-foreground">
        Content outside the page edges is cropped in the saved PDF.
      </p>
      {hasAnnotations ? (
        <p className="text-xs leading-5 text-warning">
          Comments, links, and form fields are not retained on adjusted pages.
        </p>
      ) : null}
      <Button
        type="button"
        variant="outline"
        disabled={!hasPdfContentAdjustment(adjustment)}
        onClick={() => {
          onChange({ ...DEFAULT_PDF_CONTENT_ADJUSTMENT });
        }}
        className="min-h-11 rounded-none transition-none"
      >
        <RotateCcw className="size-4" /> Reset page
      </Button>
    </aside>
  );
}
