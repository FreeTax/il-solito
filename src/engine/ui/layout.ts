// Screen layout for the 9:16 portrait game (logical pixels; Phaser scales to fit).

import type { StationDef, ThemeDefinition } from '../core/types';

export const GAME_W = 1080;
export const GAME_H = 1920;

export const LAYOUT = {
  hudH: 100,
  counterTopY: 760, // top edge of the counter
  counterFrontY: 792,
  workTop: 842, // the barista's work surface starts under the counter
  spoutY: 862, // where pour streams start
  workCentreX: 540,
  customerY: 812, // customer's feet (hidden behind the counter)
} as const;

/** Grid cells per row of stations ("everything on one screen": rows of 3). */
const COLS = 3;
const GAP = 24;

export interface StationPlace {
  station: StationDef;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where the work spot, the station rows and the container shelf go, from the theme's stations. */
export interface StationsLayout {
  /** Top of the stations area (the work surface ends here). */
  stationsTop: number;
  places: StationPlace[];
  shelfY: number;
  shelfH: number;
  /** Bottom of the container on the work spot. */
  cupBottomY: number;
  /** Serve / Trash buttons. */
  actionY: number;
}

/**
 * Up to 3 grid cells of pour/tap/pick stations fit in one big row; more go in rows of 3 cells
 * (a station takes `span` cells), with smaller cards, and the shelf below. From three rows the
 * cards and the shelf get smaller still (GameScene shrinks tall containers to fit the work spot).
 */
export function stationsLayout(theme: ThemeDefinition): StationsLayout {
  const stations = theme.stations.filter((s) => s.interaction.kind !== 'select');
  const span = (s: StationDef) => Math.max(1, Math.min(COLS, s.span ?? 1));
  const cells = stations.reduce((a, s) => a + span(s), 0);
  const rows: StationDef[][] = [];
  if (cells <= COLS) {
    rows.push(stations);
  } else {
    let row: StationDef[] = [];
    let used = 0;
    for (const s of stations) {
      if (used + span(s) > COLS) {
        rows.push(row);
        row = [];
        used = 0;
      }
      row.push(s);
      used += span(s);
    }
    if (row.length) rows.push(row);
  }

  const two = rows.length > 1;
  const three = rows.length > 2; // three rows and more: smaller cards and shelf, containers shrink to fit
  const stationH = three ? 150 : two ? 180 : 230;
  const shelfH = three ? 150 : two ? 170 : 212;
  const rowGap = three ? 14 : two ? 18 : 51;
  const bottom = two ? 1900 : 1878;
  const shelfY = bottom - shelfH / 2;
  const firstRowTop = bottom - shelfH - rows.length * (stationH + rowGap);
  const stationsTop = firstRowTop - (two ? 20 : 13);

  const places: StationPlace[] = [];
  rows.forEach((row, r) => {
    const y = firstRowTop + r * (stationH + rowGap) + stationH / 2;
    // One big row keeps the cards up to 320 px wide; grid rows use a third of the width per cell.
    const cell = two || cells > COLS ? (GAME_W - GAP * (COLS + 1)) / COLS : Math.min(320, (GAME_W - GAP * (row.length + 1)) / row.length);
    const widths = row.map((s) => span(s) * cell + (span(s) - 1) * GAP);
    const total = widths.reduce((a, w) => a + w, 0) + GAP * (row.length - 1);
    let x = (GAME_W - total) / 2;
    row.forEach((station, i) => {
      places.push({ station, x: x + widths[i] / 2, y, w: Math.round(widths[i]), h: stationH });
      x += widths[i] + GAP;
    });
  });

  return {
    stationsTop,
    places,
    shelfY,
    shelfH,
    cupBottomY: stationsTop - (two ? 24 : 42),
    actionY: stationsTop - 220,
  };
}
