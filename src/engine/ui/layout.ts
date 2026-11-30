// Screen layout for the 9:16 portrait game (logical pixels; Phaser scales to fit).

export const GAME_W = 1080;
export const GAME_H = 1920;

export const LAYOUT = {
  hudH: 100,
  counterTopY: 760, // top edge of the counter
  counterFrontY: 792,
  workTop: 842, // the barista's work surface starts under the counter
  spoutY: 862, // where pour streams start
  cupBottomY: 1330, // bottom of the container on the work spot
  workCentreX: 540,
  actionY: 1150, // Serve / Trash buttons
  stationsTop: 1372,
  stationRowY: 1500, // centre of the pour/tap station row
  stationH: 230,
  shelfRowY: 1772, // centre of the container shelf row
  shelfH: 212,
  customerX: 290,
  customerY: 812, // customer's feet (hidden behind the counter)
  bubbleX: 790,
  bubbleY: 330,
} as const;
