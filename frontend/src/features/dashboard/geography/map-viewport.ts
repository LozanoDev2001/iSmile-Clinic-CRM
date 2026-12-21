export type Point = [number, number];
export type Box = [x0: number, y0: number, x1: number, y1: number];

/** Turned so Metro Manila runs across a wide box, with Caloocan at the left and Muntinlupa at the lower right. */
export const DEFAULT_ANGLE = -57;
export const ANGLE_STEP = 15;

/** Rotates a point about the origin by `degrees`, clockwise on screen. */
export function turn([x, y]: Point, degrees: number): Point {
  const r = (degrees * Math.PI) / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  return [x * cos - y * sin, x * sin + y * cos];
}

/** The starting angle: turned in a wide box, north-up in a tall one such as a phone's. */
export const startAngle = (width: number, height: number) => (width > height ? DEFAULT_ANGLE : 0);

export function boundsOf(points: Point[]): Box {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return [x0, y0, x1, y1];
}

/** Scale and pivot that fit points projected at scale 1, turned by `angle`, inside the box less its padding. */
export function fitTurned(unitPoints: Point[], angle: number, width: number, height: number, pad: Point): { scale: number; pivot: Point } {
  const [x0, y0, x1, y1] = boundsOf(unitPoints.map((p) => turn(p, angle)));
  const scale = Math.min((width - 2 * pad[0]) / (x1 - x0), (height - 2 * pad[1]) / (y1 - y0));
  // The pivot is the turned outline's centre, taken back to unturned map space, so the fitted view sits in the middle.
  return { scale, pivot: turn([((x0 + x1) / 2) * scale, ((y0 + y1) / 2) * scale], -angle) };
}

/** From projected map space to the zoomable world: turned about the pivot, which lands in the middle of the box. */
export function toWorld(p: Point, angle: number, pivot: Point, width: number, height: number): Point {
  const [x, y] = turn([p[0] - pivot[0], p[1] - pivot[1]], angle);
  return [x + width / 2, y + height / 2];
}

export function fromWorld(p: Point, angle: number, pivot: Point, width: number, height: number): Point {
  const [x, y] = turn([p[0] - width / 2, p[1] - height / 2], -angle);
  return [x + pivot[0], y + pivot[1]];
}
