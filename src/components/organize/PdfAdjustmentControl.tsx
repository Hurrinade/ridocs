import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import type { PdfAdjustmentControlProps } from "@/types";

export default function PdfAdjustmentControl({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}: PdfAdjustmentControlProps) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const displayValue = Number(value.toFixed(2));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm">
          {label}
        </label>
        <div className="flex items-center gap-1">
          <Input
            id={id}
            type="number"
            inputMode="decimal"
            min={min}
            max={max}
            step={step}
            value={draft ?? displayValue}
            onChange={(event) => {
              setDraft(event.target.value);
            }}
            onBlur={(event) => {
              const next = event.target.valueAsNumber;
              if (Number.isFinite(next)) {
                onChange(Math.min(max, Math.max(min, next)));
              }
              setDraft(null);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.currentTarget.blur();
              }
              if (event.key === "Escape") {
                event.preventDefault();
                setDraft(null);
              }
            }}
            className="h-11 w-20 rounded-none px-2 text-right tabular-nums transition-none sm:h-9"
          />
          <span className="w-4 text-xs text-muted-foreground">{unit}</span>
        </div>
      </div>
      <Slider
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={[value]}
        onValueChange={([next]) => {
          if (next !== undefined) {
            onChange(next);
          }
        }}
        className="min-h-11 py-2 sm:min-h-0"
      />
    </div>
  );
}
