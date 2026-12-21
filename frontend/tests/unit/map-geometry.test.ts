import { describe, expect, it } from "vitest";
import { placeLabels, type LabelRequest } from "@/features/dashboard/geography/city-labels";
import { DEFAULT_ANGLE, boundsOf, fitTurned, fromWorld, startAngle, toWorld, turn, type Point } from "@/features/dashboard/geography/map-viewport";

const close = (a: Point, b: Point) => {
  expect(a[0]).toBeCloseTo(b[0], 6);
  expect(a[1]).toBeCloseTo(b[1], 6);
};

describe("map viewport", () => {
  it("turns clockwise on screen and back", () => {
    close(turn([1, 0], 90), [0, 1]);
    close(turn(turn([3, -2], 37), -37), [3, -2]);
  });

  it("starts turned in a wide box and north-up in a tall one", () => {
    expect(startAngle(800, 500)).toBe(DEFAULT_ANGLE);
    expect(startAngle(390, 440)).toBe(0);
  });

  it("fits a turned outline inside the padded box, centred", () => {
    const outline: Point[] = [[0, 0], [10, 0], [10, 40], [0, 40]];
    const [w, h] = [800, 500];
    const { scale, pivot } = fitTurned(outline, DEFAULT_ANGLE, w, h, [20, 10]);
    const [x0, y0, x1, y1] = boundsOf(outline.map((p) => toWorld([p[0] * scale, p[1] * scale], DEFAULT_ANGLE, pivot, w, h)));
    expect(x0).toBeGreaterThanOrEqual(20 - 1e-6);
    expect(x1).toBeLessThanOrEqual(w - 20 + 1e-6);
    expect(y0).toBeGreaterThanOrEqual(10 - 1e-6);
    expect(y1).toBeLessThanOrEqual(h - 10 + 1e-6);
    expect(Math.max(x1 - x0 - (w - 40), y1 - y0 - (h - 20))).toBeCloseTo(0, 6);
    close([(x0 + x1) / 2, (y0 + y1) / 2], [w / 2, h / 2]);
  });

  it("maps world points back to map space", () => {
    const pivot: Point = [12, -7];
    close(fromWorld(toWorld([5, 9], -57, pivot, 640, 420), -57, pivot, 640, 420), [5, 9]);
  });
});

describe("city labels", () => {
  const bounds: [number, number, number, number] = [0, 0, 400, 300];
  const label = (id: string, at: Point, below = 0): LabelRequest => ({ id, text: id, size: 11, at, below });

  it("keeps a name on its own spot when it is free", () => {
    const [placed] = placeLabels([label("Pasig", [200, 150])], [], bounds);
    expect(placed).toMatchObject({ x: 200, y: 150, from: null });
  });

  it("puts a pin's name under its tip", () => {
    const [placed] = placeLabels([label("Makati", [200, 150], 5)], [], bounds);
    expect(placed.y).toBeGreaterThan(155);
    expect(placed.from).toBeNull();
  });

  it("moves a crowded name aside on a leader line instead of dropping it", () => {
    const placed = placeLabels([label("Quezon City", [200, 150]), label("San Juan", [202, 151])], [], bounds);
    expect(placed.map((p) => p.id)).toEqual(["Quezon City", "San Juan"]);
    expect(placed[1].from).toEqual([202, 151]);
  });

  it("avoids obstacles and stays inside the map", () => {
    const placed = placeLabels([label("Navotas", [5, 150])], [[0, 140, 60, 160]], bounds);
    expect(placed).toHaveLength(1);
    expect(placed[0].x - (placed[0].text.length * 11 * 0.56 + 6) / 2).toBeGreaterThanOrEqual(0);
    expect(placed[0].from).not.toBeNull();
  });
});
