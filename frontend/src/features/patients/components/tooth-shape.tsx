import { useId, type CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { isPrimary, isUpper, position, toothKind } from "@backend/features/dental-chart/teeth";
import type { ToothState } from "@backend/features/dental-chart/dental-chart.types";
import { STATE_STYLE } from "../dental-format";

interface Shape {
  width: number;
  /** Roots behind the crown, drawn in order (an upper molar's palatal root sits behind its buccal pair). */
  roots: string[];
  crown: string;
  /** Gum line, root canals, cusp ridges and grooves. */
  details: string;
}

// Facial view drawn as an upper tooth (roots up); lower teeth are mirrored so crowns meet at the bite line.
const UPPER_CENTRAL: Shape = {
  width: 36,
  roots: ["M10 74 C9 52 11 30 16 12 C17 7 19 7 20 12 C25 30 27 52 26 74 Z"],
  crown: "M9 70 C14 66 22 66 27 70 C31 82 34 96 33 110 C33 115 30 117 26 117 L10 117 C6 117 3 115 3 110 C2 96 5 82 9 70 Z",
  details: "M9 70 C14 74 22 74 27 70 M18 70 C18 50 18 30 18 14 M13 112 L13 103 M18 113 L18 103 M23 112 L23 103",
};
const UPPER_LATERAL: Shape = {
  width: 30,
  roots: ["M9 72 C8 52 10 32 14 14 C15 10 16 10 17 14 C21 32 22 52 21 72 Z"],
  crown: "M8 68 C12 65 18 65 22 68 C25 80 27 94 26 106 C25.5 112 23 114 20 114 L10 114 C7 114 4.5 112 4 106 C3 94 5 80 8 68 Z",
  details: "M8 68 C12 72 18 72 22 68 M15 68 L15 16 M12 109 L12 102 M18 109 L18 102",
};
const LOWER_INCISOR: Shape = {
  width: 26,
  roots: ["M8 72 C7 52 9 30 12 12 C12.6 8 13.4 8 14 12 C17 30 19 52 18 72 Z"],
  crown: "M7.5 68 C10.5 65.5 15.5 65.5 18.5 68 C20.5 80 22.5 94 22 108 C22 113 20.5 114 18 114 L8 114 C5.5 114 4 113 4 108 C3.5 94 5.5 80 7.5 68 Z",
  details: "M7.5 68 C10.5 71.5 15.5 71.5 18.5 68 M13 68 L13 14",
};
const CANINE: Shape = {
  width: 32,
  roots: ["M9 70 C7 46 10 22 15 4 C15.6 1 16.4 1 17 4 C22 22 25 46 23 70 Z"],
  crown: "M8 66 C12 62 20 62 24 66 C28 76 30 88 29 96 C28 102 22 110 16 118 C10 110 4 102 3 96 C2 88 4 76 8 66 Z",
  details: "M8 66 C12 70 20 70 24 66 M16 66 L16 8 M16 114 L16 90",
};
const UPPER_PREMOLAR: Shape = {
  width: 32,
  // Buccal and palatal roots, split near the apex.
  roots: ["M9 74 C8 56 9 40 11 26 C12 18 13 14 14.5 18 C15 22 15.5 26 16 30 C16.5 26 17 22 17.5 18 C19 14 20 18 21 26 C23 40 24 56 23 74 Z"],
  crown: "M8 70 C13 66 19 66 24 70 C29 78 31 90 30 100 C29 107 24 110 19 115 C17.5 116.5 14.5 116.5 13 115 C8 110 3 107 2 100 C1 90 3 78 8 70 Z",
  details: "M8 70 C13 74 19 74 24 70 M16 70 L16 32 M16 114 L16 94",
};
const LOWER_PREMOLAR: Shape = {
  width: 32,
  roots: ["M9 74 C8 54 10 34 14 16 C15 11 17 11 18 16 C22 34 24 54 23 74 Z"],
  crown: UPPER_PREMOLAR.crown,
  details: "M8 70 C13 74 19 74 24 70 M16 70 L16 20 M16 114 L16 94",
};
const UPPER_MOLAR: Shape = {
  width: 44,
  roots: [
    "M15 74 C14 50 17 28 21 12 C21.6 9 22.4 9 23 12 C27 28 30 50 29 74 Z",
    "M6 74 C4 56 4 38 7 24 C8 18 12 18 13 24 C14 36 16 48 19 56 C20 54 24 54 25 56 C28 48 30 36 31 24 C32 18 36 18 37 24 C40 38 40 56 38 74 Z",
  ],
  crown: "M5 70 C14 66 30 66 39 70 C43 80 44 92 42 104 C41 112 37 114 33 112 C31 116 26 116 24 112.5 C23 114 21 114 20 112.5 C18 116 13 116 11 112 C7 114 3 112 2 104 C0 92 1 80 5 70 Z",
  details: "M5 70 C14 75 30 75 39 70 M9 70 C9 56 8.5 42 9 28 M35 70 C35 56 35.5 42 35 28 M22 112 C22 104 22 96 22 88 M12 110 C13 104 14 100 15 96 M32 110 C31 104 30 100 29 96",
};
const LOWER_MOLAR: Shape = {
  width: 46,
  roots: ["M6 74 C4 56 5 36 8 18 C9 12 13 12 14 18 C15 32 17 46 20 54 C21.5 51 24.5 51 26 54 C29 46 31 32 32 18 C33 12 37 12 38 18 C41 36 42 56 40 74 Z"],
  crown: "M5 70 C15 66 31 66 41 70 C45 80 46 92 44 104 C43 112 39 114 35 112 C33 116 28 116 25.5 112.5 C24 114 22 114 20.5 112.5 C18 116 13 116 11 112 C7 114 3 112 2 104 C0 92 1 80 5 70 Z",
  details: "M5 70 C15 75 31 75 41 70 M11 70 C11 54 10.5 38 11 22 M35 70 C35 54 35.5 38 35 22 M23 112 C23 104 23 96 23 88 M13 110 C14 104 15 100 16 96 M33 110 C32 104 31 100 30 96",
};

function shapeFor(tooth: string): Shape {
  const upper = isUpper(tooth);
  switch (toothKind(tooth)) {
    case "incisor":
      if (!upper) return LOWER_INCISOR;
      return position(tooth) === 1 ? UPPER_CENTRAL : UPPER_LATERAL;
    case "canine":
      return CANINE;
    case "premolar":
      return upper ? UPPER_PREMOLAR : LOWER_PREMOLAR;
    case "molar":
      return upper ? UPPER_MOLAR : LOWER_MOLAR;
  }
}

const HEIGHT = 120;
const PRIMARY_SCALE = 0.78;
// Chart cards set --tooth-scale to fit their width; elsewhere a tooth draws at this size.
const DEFAULT_SCALE = 0.62;
const ROOT_FILL = "#FBF8F2";
const LINE = STATE_STYLE.healthy.stroke;
const CROWN_TOP = 78;
const CROWN_BOTTOM = 110;
const CROWN_MIDDLE = 94;

/** One whole tooth (crown and roots) with light shading; the crown carries its state's colours, extracted teeth get a cross so the state reads without colour. */
export function ToothShape({ tooth, state, className }: { tooth: string; state: ToothState; className?: string }) {
  // Per-tooth ids: a gradient shared by id stops rendering when its first copy sits in a hidden element.
  const id = useId();
  const shadeId = `${id}-shade`;
  const shineId = `${id}-shine`;
  const { width, roots, crown, details } = shapeFor(tooth);
  const s = STATE_STYLE[state];
  const gone = state === "extracted";
  const factor = isPrimary(tooth) ? PRIMARY_SCALE : 1;
  const size: CSSProperties = {
    width: `calc(var(--tooth-scale, ${DEFAULT_SCALE}) * ${width * factor}px)`,
    height: `calc(var(--tooth-scale, ${DEFAULT_SCALE}) * ${HEIGHT * factor}px)`,
  };
  const dash = gone ? "4 3" : undefined;
  return (
    <svg viewBox={`0 0 ${width} ${HEIGHT}`} style={size} aria-hidden className={cn("block shrink-0 overflow-visible", !isUpper(tooth) && "-scale-y-100", className)}>
      <defs>
        {/* Darker at the sides, so crowns and roots read as rounded. */}
        <linearGradient id={shadeId} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#0E2A47" stopOpacity="0.16" />
          <stop offset="0.35" stopColor="#0E2A47" stopOpacity="0" />
          <stop offset="0.7" stopColor="#0E2A47" stopOpacity="0" />
          <stop offset="1" stopColor="#0E2A47" stopOpacity="0.2" />
        </linearGradient>
        <linearGradient id={shineId} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0.25" stopColor="#FFFFFF" stopOpacity="0" />
          <stop offset="0.4" stopColor="#FFFFFF" stopOpacity="0.7" />
          <stop offset="0.55" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>
      {roots.map((d) => (
        <g key={d}>
          <path d={d} fill={gone ? s.fill : ROOT_FILL} />
          <path d={d} fill={`url(#${shadeId})`} stroke={gone ? s.stroke : LINE} strokeWidth={1.3} strokeDasharray={dash} strokeLinejoin="round" />
        </g>
      ))}
      <path d={crown} fill={s.fill} />
      <path d={crown} fill={`url(#${shadeId})`} />
      <path d={crown} fill={`url(#${shineId})`} />
      <path d={details} fill="none" stroke={gone ? s.stroke : LINE} strokeWidth={0.9} strokeLinecap="round" opacity={0.55} />
      <path d={crown} fill="none" stroke={s.stroke} strokeWidth={1.6} strokeDasharray={s.dashed ? "4 3" : undefined} strokeLinejoin="round" />
      {gone ? (
        <path
          d={`M${width * 0.28} ${CROWN_TOP} L${width * 0.72} ${CROWN_BOTTOM} M${width * 0.72} ${CROWN_TOP} L${width * 0.28} ${CROWN_BOTTOM}`}
          stroke={s.stroke}
          strokeWidth={2}
          strokeLinecap="round"
        />
      ) : null}
      {state === "attention" ? <circle cx={width / 2} cy={CROWN_MIDDLE} r={4} fill={s.stroke} /> : null}
    </svg>
  );
}
