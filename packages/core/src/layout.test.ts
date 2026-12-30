import { expect, test } from "vitest";
import { layoutTicketMap, mostAtOnce, ticketRows } from "./layout";

const sizes = { width: 270, height: 90, columnGap: 60, rowGap: 72 };

/** A map written as each ticket's number and the numbers that block it. */
const lay = (map: Record<number, number[]>) =>
  layoutTicketMap(
    Object.entries(map).map(([number, blockedBy]) => ({
      number: Number(number),
      blockedBy,
    })),
    sizes,
  );

type Layout = ReturnType<typeof lay>;

const at = (layout: Layout, number: number) => {
  const ticket = layout.tickets.find((one) => one.number === number);
  if (!ticket) throw new Error(`#${number} was not placed`);
  return { x: ticket.x, y: ticket.y };
};

const linkNames = (layout: Layout) =>
  layout.links.map((link) => `${link.from}>${link.to}`).sort();

test("a chain of 8 tickets runs straight down in order", () => {
  const layout = lay({
    1: [],
    2: [1],
    3: [2],
    4: [3],
    5: [4],
    6: [5],
    7: [6],
    8: [7],
  });

  for (let number = 1; number <= 8; number++) {
    expect(at(layout, number)).toEqual({ x: 0, y: (number - 1) * 162 });
  }
  expect(layout.links[0].points).toEqual([
    { x: 135, y: 90 },
    { x: 135, y: 162 },
  ]);
  expect(layout).toMatchObject({ width: 270, height: 7 * 162 + 90 });
});

test("tickets with the same blocker sit side by side below it", () => {
  const layout = lay({ 13: [], 14: [13], 15: [13] });

  expect(at(layout, 13)).toEqual({ x: 165, y: 0 });
  expect(at(layout, 14)).toEqual({ x: 0, y: 162 });
  expect(at(layout, 15)).toEqual({ x: 330, y: 162 });
  expect(linkNames(layout)).toEqual(["13>14", "13>15"]);
});

test("a ticket with two blockers is below both and entered twice", () => {
  const layout = lay({ 13: [], 14: [13], 15: [13], 16: [14, 15], 17: [14] });

  // #17 goes under its only blocker, so #16 takes the other side.
  expect(at(layout, 17)).toEqual({ x: 0, y: 324 });
  expect(at(layout, 16)).toEqual({ x: 330, y: 324 });
  const ends = layout.links
    .filter((link) => link.to === 16)
    .map((link) => link.points.at(-1));
  expect(ends).toHaveLength(2);
  expect(new Set(ends.map((end) => end?.x)).size).toBe(2);
});

// GitHub should not allow it, but it must not take the app down.
test("tickets that block each other are still placed", () => {
  const layout = lay({ 1: [2], 2: [1] });

  expect(layout.tickets).toHaveLength(2);
});

type Point = { x: number; y: number };

const segments = (points: Point[]) =>
  points.slice(1).map((end, index) => [points[index], end] as const);

const range = (a: number, b: number) => [Math.min(a, b), Math.max(a, b)];

/** Whether two straight pieces run along each other, even for a short way. */
function shareLine(
  [a, b]: readonly [Point, Point],
  [c, d]: readonly [Point, Point],
): boolean {
  return (["x", "y"] as const).some((axis) => {
    const along = axis === "x" ? "y" : "x";
    if (a[axis] !== b[axis] || c[axis] !== d[axis]) return false;
    if (Math.abs(a[axis] - c[axis]) >= 4) return false;
    const [from, to] = range(a[along], b[along]);
    const [otherFrom, otherTo] = range(c[along], d[along]);
    return Math.min(to, otherTo) > Math.max(from, otherFrom);
  });
}

const awkwardMaps: Record<string, Record<number, number[]>> = {
  "one blocker is shared": { 1: [], 2: [], 3: [1], 4: [1, 2] },
  "two tickets share two blockers": { 1: [], 2: [], 3: [1, 2], 4: [1, 2] },
  "links swap sides": { 1: [], 2: [], 3: [1], 4: [2], 5: [2], 6: [1] },
  "a link skips a row": { 1: [], 2: [1], 3: [1, 2] },
  "links skip several rows": {
    1: [],
    2: [1],
    3: [2],
    4: [3, 1],
    5: [1],
    6: [5, 2],
  },
  "many blockers": { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [1, 2, 3, 4, 5] },
  "more turns than a gap has room for": {
    1: [],
    2: [1],
    3: [1],
    4: [2, 3],
    5: [1, 3],
    6: [1, 2, 4, 5],
    7: [1, 2, 3, 4, 5],
    8: [1, 2, 3, 4, 5, 7],
    9: [1, 2, 3, 4, 5, 7, 8],
  },
};

for (const [name, map] of Object.entries(awkwardMaps)) {
  test(`only links with a common end share a line: ${name}`, () => {
    const { links } = lay(map);
    for (const [index, link] of links.entries()) {
      for (const other of links.slice(index + 1)) {
        if (link.from === other.from || link.to === other.to) continue;
        const merged = segments(link.points).some((piece) =>
          segments(other.points).some((next) => shareLine(piece, next)),
        );
        expect(
          merged,
          `${link.from}>${link.to} ${other.from}>${other.to}`,
        ).toBe(false);
      }
    }
  });

  test(`no link passes through a ticket: ${name}`, () => {
    const layout = lay(map);
    for (const link of layout.links) {
      for (const [a, b] of segments(link.points)) {
        const [left, right] = range(a.x, b.x);
        const [top, bottom] = range(a.y, b.y);
        const crossed = layout.tickets.filter(
          (ticket) =>
            right > ticket.x &&
            left < ticket.x + sizes.width &&
            bottom > ticket.y &&
            top < ticket.y + sizes.height,
        );
        expect(crossed, `${link.from}>${link.to}`).toEqual([]);
      }
    }
  });
}

test("the rows of a map are what each ticket waits for", () => {
  const map = [
    { number: 16, blockedBy: [14, 15] },
    { number: 13, blockedBy: [] },
    { number: 17, blockedBy: [14] },
    { number: 15, blockedBy: [13] },
    { number: 14, blockedBy: [13] },
  ];
  expect(ticketRows(map)).toEqual([[13], [14, 15], [16, 17]]);
  expect(ticketRows([])).toEqual([]);
});

test("tickets of different rows can run at the same time", () => {
  const map = (...blockedBy: number[][]) =>
    blockedBy.map((blockers, index) => ({
      number: index + 1,
      blockedBy: blockers,
    }));
  expect(mostAtOnce(map([], [1], [2]))).toBe(1);
  expect(mostAtOnce(map([], [], [1]))).toBe(2);
  expect(mostAtOnce(map([], [1], [1], [2, 3], [2]))).toBe(2);
  // 2 and 5 share no row, and neither waits for the other.
  expect(mostAtOnce(map([], [1], [], [3], [4]))).toBe(2);
  // Blockers that are not among them are not waited for.
  expect(mostAtOnce([{ number: 2, blockedBy: [1] }])).toBe(1);
  expect(mostAtOnce([])).toBe(0);
});
