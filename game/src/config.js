// Cinder Circuit — configuration: the track, the cars, the race.
// All original: track shape, car names, colours and tuning are ours.
export const GAME_TITLE = 'CINDER CIRCUIT';
export const GAME_SUBTITLE = 'Ember Grand Prix · 3 laps · 4 cars';
export const TRACK_NAME = 'Cinder Circuit';
export const LAPS = 3;
export const ROAD_HALF = 56; // half the road width, world units
export const WORLD = { width: 2600, height: 1700 };
// Track centreline control points, clockwise from the start straight (y down).
// A long main straight, a tight hairpin, a fast sweeper and an S-curve.
export const TRACK_POINTS = [
  [350, 1420], [1100, 1420], [1900, 1420], [2250, 1380],
  [2400, 1150], [2350, 880], [2150, 640], [1850, 460],
  [1450, 390], [1050, 360], [700, 420], [480, 560],
  [330, 780], [270, 1080], [300, 1330],
];
// Named corners, by the fraction of the lap where they sit (for the HUD flavour).
export const CORNERS = [
  { at: 0.16, name: 'Ember Hairpin' },
  { at: 0.38, name: 'Sable Sweeper' },
  { at: 0.58, name: 'Twin Flick' },
  { at: 0.78, name: 'Dusk Bend' },
];
// The four cars. Player is EMBER; the rest are AI rivals with different strengths.
// `wing` gives each car a different rear silhouette (see drawCar).
export const CARS = [
  { id: 'ember', name: 'EMBER', number: 7, color: '#ff5a1f', dark: '#b23408', accent: '#ffd23f', topSpeed: 430, accel: 300, grip: 1.0, steer: 1.0, isPlayer: true, wing: 'full' },
  { id: 'vex', name: 'VEX', number: 22, color: '#19c2b8', dark: '#0a6e68', accent: '#d8fffb', topSpeed: 438, accel: 285, grip: 0.96, steer: 0.98, skill: 0.97, wing: 'fin' },
  { id: 'juno', name: 'JUNO', number: 13, color: '#9b5cff', dark: '#4d1f9e', accent: '#e6d6ff', topSpeed: 415, accel: 320, grip: 1.02, steer: 1.02, skill: 0.99, wing: 'split' },
  { id: 'rook', name: 'ROOK', number: 41, color: '#7ed321', dark: '#3f6d08', accent: '#f2ffd6', topSpeed: 425, accel: 295, grip: 0.98, steer: 1.0, skill: 0.95, wing: 'nose' },
];
// Tuning shared by every car.
export const TUNE = {
  brake: 520, // deceleration while braking, units/s^2
  reverseTop: 90, // fastest reverse, units/s
  drag: 0.22, // air drag coefficient (per second, scaled by speed)
  offTrackDrag: 1.9, // extra drag on the grass
  offTrackTop: 0.45, // top-speed factor on the grass
  wallSlow: 0.55, // speed kept after a wall scrape
  maxYaw: 2.7, // steering rate, rad/s at best speed
  driftSteer: 0.72, // steering past this at speed starts a drift
  driftGrip: 0.35, // lateral grip factor while drifting (1 = full grip)
  boostAccel: 1.45, // acceleration factor while boosting
  boostTop: 1.12, // top-speed factor while boosting
  boostDrain: 55, // boost meter drained per second
  boostRegen: 7, // boost meter regained per second
  kmh: 0.55, // world units/s -> km/h shown on the HUD
};
export const COUNTDOWN_SECONDS = 3;
// Deterministic random numbers (mulberry32) so staged screenshots repeat.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
