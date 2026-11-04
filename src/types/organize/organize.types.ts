import type {
  PdfPageQuarterTurn,
  PdfPageSize,
} from "@/types/common/common.type";
import type { PointerEventHandler } from "react";

export type OrganizeStatus =
  | "idle"
  | "loading-file"
  | "ready"
  | "saving"
  | "error";

export type PdfOrganizePageRotation = PdfPageQuarterTurn;

export type PdfOrganizeDocument = {
  file: File;
  fileName: string;
  fileSize: number;
  pageCount: number;
  previewUrl: string;
};

export type PdfOrganizePageItem = {
  id: string;
  order: number;
  rotation: PdfOrganizePageRotation;
  sourcePageIndex: number;
  sourceWidth: number;
  sourceHeight: number;
  sourceRotation: PdfPageQuarterTurn;
  hasAnnotations: boolean;
  adjustment: PdfContentAdjustment;
};

export type PdfContentAdjustment = {
  rotation: number;
  scale: number;
  /** Position as a percentage of the output page, positive right/down. */
  x: number;
  y: number;
};

export type PdfContentMatrix = [number, number, number, number, number, number];

export type PdfContentPreviewProps = {
  item: PdfOrganizePageItem;
  pageSize: PdfPageSize;
  renderWidth?: number;
  showGuides?: boolean;
  onPointerDown?: PointerEventHandler<SVGSVGElement>;
  onPointerMove?: PointerEventHandler<SVGSVGElement>;
  onPointerUp?: PointerEventHandler<SVGSVGElement>;
  onPointerCancel?: PointerEventHandler<SVGSVGElement>;
  onLostPointerCapture?: PointerEventHandler<SVGSVGElement>;
};

export type OrganizeContentEditorProps = {
  document: PdfOrganizeDocument;
  pages: PdfOrganizePageItem[];
  selectedPageId: string;
  pageSize: PdfPageSize;
  onSelectPage: (pageId: string) => void;
  onChange: (pageId: string, adjustment: PdfContentAdjustment) => void;
  onDone: () => void;
};

export type PdfContentControlsProps = {
  adjustment: PdfContentAdjustment;
  hasAnnotations: boolean;
  onChange: (adjustment: PdfContentAdjustment) => void;
  showGuides: boolean;
  onShowGuidesChange: (show: boolean) => void;
};

export type PdfAdjustmentControlProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (value: number) => void;
};

export type PdfContentDrag = {
  pointerId: number;
  clientX: number;
  clientY: number;
  width: number;
  height: number;
  adjustment: PdfContentAdjustment;
};

export type OrganizePageCardProps = {
  item: PdfOrganizePageItem;
  pageSize: PdfPageSize;
  isOverlay?: boolean;
  disabled?: boolean;
  onRemove?: (itemId: string) => void;
  onRotate?: (itemId: string) => void;
  onAdjust?: (itemId: string) => void;
};
