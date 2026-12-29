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

/**
 * Places the tickets from the top to the bottom, each below all its blockers,
 * and routes the blocking links so that two of them only run along each other
 * when they have a blocker or a blocked ticket in common.
 */
export function layoutTicketMap(
  tickets: Pick<Ticket, "number" | "blockedBy">[],
  sizes: TicketMapSizes,
): TicketMapLayout {
  const blockers = blockersOf(tickets);
  const ranks = rank(blockers);
  const { slots, links, width } = placeInRows(blockers, ranks, sizes);
  assignPorts(links, ranks, sizes);
  const rowPitch = sizes.height + sizes.rowGap;

  return {
    width,
    height: Math.max(0, ...ranks.values()) * rowPitch + sizes.height,
    tickets: [...slots].map(([number, slot]) => ({
      number,
      x: slot.x - sizes.width / 2,
      y: (ranks.get(number) ?? 0) * rowPitch,
    })),
    links: route(links, ranks, sizes),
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

/** Links to tickets with one blocker leave it together, as one trunk. */
function isTrunk(link: Link, links: Link[]) {
  return links.filter((other) => other.to === link.to).length === 1;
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
  const gapOf = (link: Link, hop: number) =>
    (ranks.get(link.from) as number) + hop;

  const tops = new Map<Link, number>();
  for (const from of new Set(links.map((link) => link.from))) {
    const outgoing = links.filter((link) => link.from === from);
    const trunk = outgoing.filter((link) => isTrunk(link, links));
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
      const x = claim(center + offset, [gapOf(port[0], 0)], port);
      for (const link of port) tops.set(link, x);
    }
  }

  // The lines that pass beside cards, then the ports the links enter by.
  for (const link of links) {
    let top = tops.get(link) as number;
    for (let hop = 0; hop < link.slots.length - 2; hop++) {
      const gaps = [gapOf(link, hop), gapOf(link, hop + 1)];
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
        [gapOf(link, last)],
        [link],
      );
    }
  }
}

/**
 * Turns each link's verticals into a line, with its turns in the gaps between
 * rows. Every trunk and every other link turns at its own height.
 */
function route(
  links: Link[],
  ranks: Map<number, number>,
  sizes: TicketMapSizes,
): TicketMapLayout["links"] {
  const turns = links.flatMap((link) =>
    link.hops.flatMap((hop, index) =>
      hop.top === hop.bottom
        ? []
        : [
            {
              gap: (ranks.get(link.from) as number) + index,
              lane:
                index === 0 && isTrunk(link, links)
                  ? `from ${link.from}`
                  : `${link.from} to ${link.to}`,
              link,
              index,
            },
          ],
    ),
  );
  const rowPitch = sizes.height + sizes.rowGap;
  const heightOfTurn = (link: Link, index: number) => {
    const turn = turns.find((one) => one.link === link && one.index === index);
    if (!turn) return undefined;
    const lanes = [
      ...new Set(
        turns.filter((one) => one.gap === turn.gap).map((one) => one.lane),
      ),
    ];
    return (
      turn.gap * rowPitch +
      sizes.height +
      (sizes.rowGap * (lanes.indexOf(turn.lane) + 1)) / (lanes.length + 1)
    );
  };

  return links.map((link) => {
    const points: Point[] = [
      {
        x: link.hops[0].top,
        y: (ranks.get(link.from) as number) * rowPitch + sizes.height,
      },
    ];
    for (const [index, hop] of link.hops.entries()) {
      const y = heightOfTurn(link, index);
      if (y !== undefined) {
        points.push({ x: hop.top, y }, { x: hop.bottom, y });
      }
    }
    points.push({
      x: link.hops.at(-1)?.bottom as number,
      y: (ranks.get(link.to) as number) * rowPitch,
    });
    return { from: link.from, to: link.to, points };
  });
}
