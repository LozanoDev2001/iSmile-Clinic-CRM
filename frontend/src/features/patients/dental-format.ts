import type { EndReason, FindingStatus } from "@backend/features/dental-chart/dental-chart.schema";
import type { ToothMark, ToothState } from "@backend/features/dental-chart/dental-chart.types";
import type { Dentition, Surface } from "@backend/features/dental-chart/teeth";

/** Tooth colours from the demo chart; each state also has a pattern or symbol so colour is never the only cue. */
export const STATE_STYLE: Record<
  ToothState,
  {
    label: string;
    fill: string;
    stroke: string;
    text: string;
    dashed?: boolean;
  }
> = {
  healthy: {
    label: "Healthy",
    fill: "#FFFFFF",
    stroke: "#8A97A8",
    text: "#46566B",
  },
  treated: {
    label: "Treated",
    fill: "#D9E7F8",
    stroke: "#2F64A8",
    text: "#0E2A47",
  },
  crown: {
    label: "Crown",
    fill: "#FDE3C2",
    stroke: "#E08A10",
    text: "#7A4300",
  },
  implant: {
    label: "Implant",
    fill: "#D7F2E5",
    stroke: "#1F7A4D",
    text: "#0B3D26",
  },
  planned: {
    label: "Planned",
    fill: "#EFE7FB",
    stroke: "#8E5BD0",
    text: "#5B3A9A",
    dashed: true,
  },
  attention: {
    label: "Needs care",
    fill: "#FBD9D4",
    stroke: "#C2402C",
    text: "#A1301F",
  },
  extracted: {
    label: "Extracted / missing",
    fill: "#E7EAEF",
    stroke: "#B5BFCC",
    text: "#9AA6B5",
    dashed: true,
  },
};

export const CONDITION_LABEL: Record<ToothMark["condition"], string> = {
  caries: "Caries",
  fracture: "Fracture",
  filling: "Filling",
  root_canal: "Root canal treatment",
  crown: "Crown",
  implant: "Implant",
  missing: "Missing",
  extracted: "Extraction",
  treated: "Treatment",
};

/** Short codes printed under each tooth number. */
export const CONDITION_CODE: Record<ToothMark["condition"], string> = {
  caries: "Ca",
  fracture: "Fx",
  filling: "F",
  root_canal: "RCT",
  crown: "Cr",
  implant: "Imp",
  missing: "M",
  extracted: "X",
  treated: "Tx",
};

export const STATUS_LABEL: Record<FindingStatus, string> = {
  existing: "Found on exam",
  planned: "Planned",
  completed: "Done here",
};

export const SURFACE_LABEL: Record<Surface, string> = {
  mesial: "Mesial",
  distal: "Distal",
  occlusal: "Occlusal",
  incisal: "Incisal",
  buccal: "Buccal",
  labial: "Labial",
  lingual: "Lingual",
  palatal: "Palatal",
};

export const SURFACE_CODE: Record<Surface, string> = {
  mesial: "M",
  distal: "D",
  occlusal: "O",
  incisal: "I",
  buccal: "B",
  labial: "La",
  lingual: "L",
  palatal: "P",
};

export const END_REASON_LABEL: Record<EndReason, string> = {
  completed: "Marked done",
  resolved: "Resolved",
  error: "Entered in error",
};

export const DENTITION_LABEL: Record<Dentition, string> = {
  permanent: "Permanent",
  mixed: "Mixed",
  primary: "Primary",
};

/** "Filling · M, O (planned)" — one line per mark, for tooltips and screen readers. */
export function describeMark(m: ToothMark) {
  const surfaces = m.surfaces.length ? ` · ${m.surfaces.map((s) => SURFACE_CODE[s]).join(", ")}` : "";
  const status = m.status === "planned" ? " (planned)" : "";
  return `${m.label ?? CONDITION_LABEL[m.condition]}${surfaces}${status}`;
}

/** Codes under the tooth number; planned ones are prefixed with "P·". */
export const markCodes = (marks: ToothMark[]) => [...new Set(marks.map((m) => `${m.status === "planned" ? "P·" : ""}${CONDITION_CODE[m.condition]}`))].join(" ");
