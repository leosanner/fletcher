import type { Ticket } from "./run";

export type Point = { x: number; y: number };

export type TicketMapSizes = {
  /** Of one ticket's card. */
  width: number;
  height: number;
  columnGap: number;
  rowGap: number;
};

export type TicketMapLayout = {
  width: number;
  height: number;
  /** The top left corner of each ticket's card. */
  tickets: ({ number: number } & Point)[];
  /** The line from a blocker to the ticket it blocks, in right angles. */
  links: { from: number; to: number; points: Point[] }[];
};

/** How far apart two ports of one card are, when there is room. */
const portStep = 60;
/** Verticals of unrelated links are kept at least this far apart. */
const clearance = 8;

type Link = {
  from: number;
  to: number;
  /**
   * The place the link takes in each row, from its blocker to its ticket. A row
   * in between gets an empty one, so that the line passes beside the cards.
   */
  slots: Slot[];
  /** Where it runs down each gap between two of its rows: at top and bottom. */
  hops: { top: number; bottom: number }[];
};

type Slot = { x: number; above: Slot[]; order: number };

/** The numbers in each row of the map, from the top down. */
export function ticketRows(
  tickets: Pick<Ticket, "number" | "blockedBy">[],
): number[][] {
  const rows: number[][] = [];
  for (const [number, row] of rank(withoutCircles(blockersOf(tickets)))) {
    rows[row] ??= [];
    rows[row].push(number);
  }
  return rows.map((row) => row.sort((a, b) => a - b));
}

/**
 * The most of these tickets that can ever run at the same time: as many as
 * there are of which none waits for another, however far apart on the map.
 */
export function mostAtOnce(
  tickets: Pick<Ticket, "number" | "blockedBy">[],
): number {
  const blockers = withoutCircles(blockersOf(tickets));
  /** All that a ticket waits for, directly or through others. */
  const waitsFor = (number: number, found = new Set<number>()) => {
    for (const blocker of blockers.get(number) ?? []) {
      if (!found.has(blocker)) waitsFor(blocker, found.add(blocker));
    }
    return found;
  };
  const above = new Map(
    [...blockers.keys()].map((number) => [number, waitsFor(number)]),
  );
  // The fewest chains that hold every ticket are as many as that (Dilworth):
  // each ticket matched with one it waits for makes one chain fewer.
  const after = new Map<number, number>();
  const match = (number: number, tried: Set<number>): boolean => {
    for (const blocker of above.get(number) ?? []) {
      if (tried.has(blocker)) continue;
      tried.add(blocker);
      const taken = after.get(blocker);
      if (taken === undefined || match(taken, tried)) {
        after.set(blocker, number);
        return true;
      }
    }
    return false;
  };
  for (const number of above.keys()) match(number, new Set());
  return above.size - after.size;
}

/**
 * Places the tickets from the top to the bottom, each below all its blockers,
 * and routes the blocking links so that two of them only run along each other
 * when they have a blocker or a blocked ticket in common.
 */
export function layoutTicketMap(
  tickets: Pick<Ticket, "number" | "blockedBy">[],
  sizes: TicketMapSizes,
): TicketMapLayout {
  const blockers = withoutCircles(blockersOf(tickets));
  const ranks = rank(blockers);
  const { slots, links, width } = placeInRows(blockers, ranks, sizes);
  assignPorts(links, ranks, sizes);
  const lanes = assignLanes(links, ranks);
  const tops = rowTops(Math.max(0, ...ranks.values()) + 1, lanes, sizes);
  const top = (number: number) => tops[ranks.get(number) as number];

  return {
    width,
    height: (tops.at(-1) as number) + sizes.height,
    tickets: [...slots].map(([number, slot]) => ({
      number,
      x: slot.x - sizes.width / 2,
      y: top(number),
    })),
    links: links.map((link) => ({
      from: link.from,
      to: link.to,
      points: line(link, ranks, lanes, tops, sizes),
    })),
  };
}

/** Each ticket's blockers that are on the map, in the order of the numbers. */
function blockersOf(tickets: Pick<Ticket, "number" | "blockedBy">[]) {
  const numbers = new Set(tickets.map((ticket) => ticket.number));
  return new Map(
    [...tickets]
      .sort((a, b) => a.number - b.number)
      .map((ticket) => [
        ticket.number,
        ticket.blockedBy.filter((blocker) => numbers.has(blocker)),
      ]),
  );
}

/**
 * Leaves out the link that closes a circle of blockers: in a circle no ticket
 * could be placed below all its blockers.
 */
function withoutCircles(blockers: Map<number, number[]>) {
  const kept = new Map<number, number[]>();
  const following = new Set<number>();
  const follow = (number: number) => {
    if (kept.has(number)) return;
    following.add(number);
    const above = (blockers.get(number) ?? []).filter(
      (blocker) => !following.has(blocker),
    );
    for (const blocker of above) follow(blocker);
    following.delete(number);
    kept.set(number, above);
  };
  for (const number of blockers.keys()) follow(number);
  // In the order of the numbers again.
  return new Map(
    [...blockers.keys()].map((number) => [number, kept.get(number) ?? []]),
  );
}

/** The row of each ticket: the one after its lowest blocker. */
function rank(blockers: Map<number, number[]>) {
  const ranks = new Map<number, number>();
  const of = (number: number): number => {
    let found = ranks.get(number);
    if (found === undefined) {
      found = 1 + Math.max(-1, ...(blockers.get(number) ?? []).map(of));
      ranks.set(number, found);
    }
    return found;
  };
  for (const number of blockers.keys()) of(number);
  return ranks;
}

/** Orders each row under what it hangs from, and centers it. */
function placeInRows(
  blockers: Map<number, number[]>,
  ranks: Map<number, number>,
  sizes: TicketMapSizes,
) {
  const slots = new Map<number, Slot>(
    [...blockers.keys()].map((number) => [
      number,
      { x: 0, above: [], order: number },
    ]),
  );
  const rows: Slot[][] = [];
  const addToRow = (row: number, slot: Slot) => {
    rows[row] ??= [];
    rows[row].push(slot);
  };
  for (const [number, slot] of slots) addToRow(ranks.get(number) ?? 0, slot);

  const links: Link[] = [];
  for (const [to, froms] of blockers) {
    for (const from of froms) {
      const link: Link = { from, to, slots: [], hops: [] };
      let above = slots.get(from) as Slot;
      link.slots.push(above);
      const last = ranks.get(to) as number;
      for (let row = (ranks.get(from) as number) + 1; row < last; row++) {
        const passage = { x: 0, above: [above], order: to };
        addToRow(row, passage);
        link.slots.push(passage);
        above = passage;
      }
      const end = slots.get(to) as Slot;
      end.above.push(above);
      link.slots.push(end);
      links.push(link);
    }
  }

  const pitch = sizes.width + sizes.columnGap;
  const width = Math.max(0, ...rows.map((row) => row.length)) * pitch;
  const middle = (slot: Slot) =>
    slot.above.reduce((sum, one) => sum + one.x, 0) / slot.above.length;
  for (const [index, row] of rows.entries()) {
    if (index > 0) {
      row.sort((a, b) => middle(a) - middle(b) || a.order - b.order);
    }
    for (const [column, slot] of row.entries()) {
      slot.x =
        (width - sizes.columnGap) / 2 + (column - (row.length - 1) / 2) * pitch;
    }
  }

  return { slots, links, width: Math.max(0, width - sizes.columnGap) };
}

/**
 * Where links that leave or enter the same card do so: `anchor` stays in the
 * middle and the others spread around it, in the order of their other ends.
 */
function spread<T>(
  items: T[],
  otherEnd: (item: T) => number,
  anchor: (item: T) => boolean,
  sizes: TicketMapSizes,
): [T, number][] {
  const sorted = [...items].sort((a, b) => otherEnd(a) - otherEnd(b));
  const found = sorted.findIndex(anchor);
  const center = found === -1 ? (sorted.length - 1) / 2 : found;
  const step = Math.min(
    portStep,
    (sizes.width / 2 - clearance) / Math.max(1, sorted.length - 1),
  );
  return sorted.map((item, index) => [item, (index - center) * step]);
}

/** Such links leave their blocker together, as one trunk. */
function isOnlyBlocker(link: Link, links: Link[]) {
  return links.filter((other) => other.to === link.to).length === 1;
}

/** The gap, counted from the top, that a link's nth hop goes down. */
function gapOf(link: Link, hop: number, ranks: Map<number, number>) {
  return (ranks.get(link.from) as number) + hop;
}

/** Gives every vertical piece of line its own place across. */
function assignPorts(
  links: Link[],
  ranks: Map<number, number>,
  sizes: TicketMapSizes,
) {
  const taken: { gap: number; x: number; link: Link }[] = [];
  /** The free place nearest to `x` for links that share it, in these gaps. */
  const claim = (x: number, gaps: number[], sharing: Link[]) => {
    const isFree = (at: number) =>
      !taken.some(
        (other) =>
          gaps.includes(other.gap) &&
          Math.abs(other.x - at) < clearance &&
          sharing.some(
            (link) =>
              link.from !== other.link.from && link.to !== other.link.to,
          ),
      );
    let at = x;
    for (let step = 1; !isFree(at); step++) {
      at = x + (step % 2 ? 1 : -1) * Math.ceil(step / 2) * clearance;
    }
    for (const link of sharing) {
      for (const gap of gaps) taken.push({ gap, x: at, link });
    }
    return at;
  };
  const tops = new Map<Link, number>();
  for (const from of new Set(links.map((link) => link.from))) {
    const outgoing = links.filter((link) => link.from === from);
    const trunk = outgoing.filter((link) => isOnlyBlocker(link, links));
    const ports = outgoing
      .filter((link) => !trunk.includes(link))
      .map((link) => [link]);
    if (trunk.length > 0) ports.push(trunk);
    const center = outgoing[0].slots[0].x;
    const end = (port: Link[]) =>
      port.reduce((sum, link) => sum + link.slots[1].x, 0) / port.length;
    const anchor = (port: Link[]) => port === trunk || end(port) === center;
    for (const [port, offset] of spread(
      ports,
      end,
      trunk.length > 0 ? (port) => port[0] === trunk[0] : anchor,
      sizes,
    )) {
      const x = claim(center + offset, [gapOf(port[0], 0, ranks)], port);
      for (const link of port) tops.set(link, x);
    }
  }

  // The lines that pass beside cards, then the ports the links enter by.
  for (const link of links) {
    let top = tops.get(link) as number;
    for (let hop = 0; hop < link.slots.length - 2; hop++) {
      const gaps = [gapOf(link, hop, ranks), gapOf(link, hop + 1, ranks)];
      const bottom = claim(link.slots[hop + 1].x, gaps, [link]);
      link.hops.push({ top, bottom });
      top = bottom;
    }
    link.hops.push({ top, bottom: top });
  }
  for (const to of new Set(links.map((link) => link.to))) {
    const incoming = links.filter((link) => link.to === to);
    const center = incoming[0].slots.at(-1)?.x as number;
    const start = (link: Link) => link.hops.at(-1)?.top as number;
    for (const [link, offset] of spread(
      incoming,
      start,
      (one) => start(one) === center,
      sizes,
    )) {
      const last = link.hops.length - 1;
      link.hops[last].bottom = claim(
        center + offset,
        [gapOf(link, last, ranks)],
        [link],
      );
    }
  }
}

/**
 * The turns of each gap, from the top down. Each trunk and each other link turns
 * at a height of its own, so that no two run along each other sideways.
 */
function assignLanes(links: Link[], ranks: Map<number, number>) {
  /** Keyed by the blocker for a trunk, by the link itself otherwise. */
  const lanes = new Map<number, Map<number | Link, Set<Link>>>();
  for (const link of links) {
    for (const [index, hop] of link.hops.entries()) {
      if (hop.top === hop.bottom) continue;
      const gap = gapOf(link, index, ranks);
      const inGap = lanes.get(gap) ?? new Map<number | Link, Set<Link>>();
      lanes.set(gap, inGap);
      const key = index === 0 && isOnlyBlocker(link, links) ? link.from : link;
      inGap.set(key, (inGap.get(key) ?? new Set()).add(link));
    }
  }
  return new Map([...lanes].map(([gap, inGap]) => [gap, [...inGap.values()]]));
}

/** Where each row starts. A gap with many turns is made taller to hold them. */
function rowTops(
  rows: number,
  lanes: Map<number, Set<Link>[]>,
  sizes: TicketMapSizes,
) {
  const tops = [0];
  for (let gap = 0; gap < rows - 1; gap++) {
    const needed = ((lanes.get(gap)?.length ?? 0) + 1) * clearance;
    tops.push(tops[gap] + sizes.height + Math.max(sizes.rowGap, needed));
  }
  return tops;
}

/** A link's line: down its verticals, turning in its lane of each gap. */
function line(
  link: Link,
  ranks: Map<number, number>,
  lanes: Map<number, Set<Link>[]>,
  tops: number[],
  sizes: TicketMapSizes,
): Point[] {
  const points: Point[] = [
    {
      x: link.hops[0].top,
      y: tops[ranks.get(link.from) as number] + sizes.height,
    },
  ];
  for (const [index, hop] of link.hops.entries()) {
    if (hop.top === hop.bottom) continue;
    const gap = gapOf(link, index, ranks);
    const inGap = lanes.get(gap) as Set<Link>[];
    const lane = inGap.findIndex((turning) => turning.has(link));
    const start = tops[gap] + sizes.height;
    const y =
      start + ((tops[gap + 1] - start) * (lane + 1)) / (inGap.length + 1);
    points.push({ x: hop.top, y }, { x: hop.bottom, y });
  }
  points.push({
    x: link.hops.at(-1)?.bottom as number,
    y: tops[ranks.get(link.to) as number],
  });
  return points;
}
