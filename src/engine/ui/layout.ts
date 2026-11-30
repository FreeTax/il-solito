// Screen layout for the 9:16 portrait game (logical pixels; Phaser scales to fit).

export const GAME_W = 1080;
export const GAME_H = 1920;

export const LAYOUT = {
  hudH: 110,
  counterTopY: 760, // top edge of the counter
  counterH: 70,
  customerBaseY: 770, // customer feet hidden behind the counter
  workTop: 840,
  workBottom: 1360,
  workCentreX: 540,
  stationRowY: 1500, // centre of the pour/tap station row
  stationRowH: 250,
  shelfRowY: 1770, // centre of the container shelf row
  shelfRowH: 230,
} as const;
