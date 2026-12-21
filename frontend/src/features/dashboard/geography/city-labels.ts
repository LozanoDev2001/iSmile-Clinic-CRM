import type { Box, Point } from "./map-viewport";

export interface LabelRequest {
  id: string;
  text: string;
  size: number;
  /** Where the name belongs: a pin's tip or the city's centre. */
  at: Point;
  /** Gap below `at` before the name, to clear a pin; 0 centres the name on `at`. */
  below: number;
}

export interface PlacedLabel {
  id: string;
  text: string;
  size: number;
  x: number;
  y: number;
  /** Start of a leader line back to the city, when the name had to move away from it. */
  from: Point | null;
}

const CHAR_WIDTH = 0.56;
const LEADER_DISTANCES = [22, 38, 56, 78];
const DIRECTIONS: Point[] = [[0, -1], [1, -0.6], [-1, -0.6], [1, 0.5], [-1, 0.5], [0, 1], [1, 0], [-1, 0]];

const overlaps = (a: Box, b: Box) => !(a[2] < b[0] || a[0] > b[2] || a[3] < b[1] || a[1] > b[3]);

/** Places every name it can: first each on its own spot, in request order, then the rest beside it on a leader line. */
export function placeLabels(requests: LabelRequest[], obstacles: Box[], bounds: Box): PlacedLabel[] {
  const taken = [...obstacles];
  const sized = requests.map((r) => ({ ...r, w: r.text.length * r.size * CHAR_WIDTH + 6, h: r.size + 4 }));
  const claim = (x: number, y: number, w: number, h: number) => {
    const box: Box = [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
    if (box[0] < bounds[0] || box[1] < bounds[1] || box[2] > bounds[2] || box[3] > bounds[3] || taken.some((o) => overlaps(box, o))) return false;
    taken.push(box);
    return true;
  };
  const placed: PlacedLabel[] = [];
  const left = sized.filter((r) => {
    const y = r.below ? r.at[1] + r.below + r.h / 2 : r.at[1];
    if (!claim(r.at[0], y, r.w, r.h)) return true;
    placed.push({ id: r.id, text: r.text, size: r.size, x: r.at[0], y, from: null });
    return false;
  });
  for (const r of left) {
    const reach = r.below + 4;
    for (const d of LEADER_DISTANCES) {
      const spot = DIRECTIONS.map(([dx, dy]): Point => [r.at[0] + dx * (reach + d), r.at[1] + dy * (reach + d * 0.7)]).find(([x, y]) => claim(x, y, r.w, r.h));
      if (!spot) continue;
      placed.push({ id: r.id, text: r.text, size: r.size, x: spot[0], y: spot[1], from: r.at });
      break;
    }
  }
  return placed;
}
