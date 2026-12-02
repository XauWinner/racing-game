// The race: states (title, countdown, racing, paused, finished), laps,
// positions, timing and particles. One fixed step so replays are exact.
import { CARS, COUNTDOWN_SECONDS, LAPS, TUNE } from './config.js';
import { buildTrack, pointAt } from './track.js';
import { createCar, raceDistance, stepCar } from './physics.js';
import { createAIDriver, stepAI } from './ai.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACING = 'racing';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FINISHED = 'finished';
export const STEP = 1 / 60;
export const GRID_SPACING = 70;

export function createRace() {
  const track = buildTrack();
  const cars = [];
  // Grid: rivals ahead, the player at the back — fighting through the field is
  // the fun. Slot order: VEX, JUNO, ROOK, then EMBER last.
  const gridSlot = [3, 0, 1, 2]; // slot per car index (player is cars[0])
  CARS.forEach((def, i) => {
    const slot = gridSlot[i];
    const row = Math.floor(slot / 2);
    const lane = (slot % 2 === 0 ? -26 : 26);
    // The player starts one unit behind ROOK (same back row) so the tie in
    // race distance cannot put the player ahead of ROOK at the green light.
    const car = createCar(def, track, -row * GRID_SPACING - 40 - (i === 0 ? 1 : 0), lane);
    car.lapEndsAt = track.length; // progress where lap 1 ends (the start line is at 0)
    cars.push(car);
  });
  const race = {
    track,
    cars,
    player: cars[0],
    drivers: cars.slice(1).map((car, i) => createAIDriver(car, (i - 1) * 22)),
    screen: SCREEN_TITLE,
    countdown: COUNTDOWN_SECONDS,
    countdownShown: COUNTDOWN_SECONDS,
    raceTime: 0,
    playerDistance: 0,
    positions: [0, 1, 2, 3],
    particles: [],
    events: { beep: 0, go: false, fanfare: false, scrape: false },
    winner: null,
    results: null,
    muted: false,
  };
  updatePositions(race);
  return race;
}

/** Grid the cars again for a fresh race. */
export function resetRace(race) {
  const fresh = createRace();
  race.cars = fresh.cars;
  race.player = fresh.cars[0];
  race.drivers = fresh.drivers;
  race.screen = SCREEN_COUNTDOWN;
  race.countdown = COUNTDOWN_SECONDS;
  race.countdownShown = COUNTDOWN_SECONDS;
  race.raceTime = 0;
  race.playerDistance = 0;
  race.particles = [];
  race.events = { beep: 0, go: false, fanfare: false, scrape: false };
  race.winner = null;
  race.results = null;
  updatePositions(race);
}

/** Order the cars by race distance; finished cars rank by finish time first. */
export function updatePositions(race) {
  const order = race.cars
    .map((car, i) => ({ i, d: raceDistance(car, race.track), f: car.finished, t: car.finishTime ?? Infinity }))
    .sort((a, b) => {
      if (a.f && b.f) return a.t - b.t;
      if (a.f) return -1;
      if (b.f) return 1;
      return b.d - a.d;
    });
  race.positions = order.map((o) => o.i);
  race.playerDistance = raceDistance(race.player, race.track);
}

/** Position (1..4) of a car index. */
export function positionOf(race, carIndex) {
  return race.positions.indexOf(carIndex) + 1;
}

function formatTime(seconds) {
  if (seconds === null || seconds === undefined) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}

function addParticle(race, x, y, vx, vy, life, size, color) {
  if (race.particles.length > 420) race.particles.shift();
  race.particles.push({ x, y, vx, vy, life, maxLife: life, size, color });
}

function emitCarParticles(race, car, events) {
  const bx = car.x - Math.cos(car.angle) * 20;
  const by = car.y - Math.sin(car.angle) * 20;
  if (events.drift) {
    addParticle(race, bx, by, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30, 0.7, 7 + Math.random() * 5, 'rgba(220,220,220,0.55)');
    addParticle(race, bx, by, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20, 0.5, 5, 'rgba(255,255,255,0.5)');
  }
  if (events.offTrack && Math.abs(car.speed) > 60) {
    addParticle(race, bx, by, (Math.random() - 0.5) * 40, (Math.random() - 0.5) * 40 - 10, 0.6, 6 + Math.random() * 4, 'rgba(194,164,110,0.6)');
  }
  if (events.scrape) {
    addParticle(race, bx, by, (Math.random() - 0.5) * 120, (Math.random() - 0.5) * 120, 0.35, 3, 'rgba(255,214,80,0.9)');
  }
  if (events.boost) {
    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    addParticle(race, bx, by, -fx * 90 + (Math.random() - 0.5) * 30, -fy * 90 + (Math.random() - 0.5) * 30, 0.3, 6, 'rgba(255,140,40,0.9)');
    addParticle(race, bx, by, -fx * 60, -fy * 60, 0.25, 4, 'rgba(255,220,90,0.9)');
  }
}

/**
 * Lap bookkeeping on monotonic progress: a lap ends when progress passes
 * lapEndsAt, but only after the halfway checkpoint of that lap, so driving
 * backwards over the line cannot cheat a lap.
 */
function checkLap(race, car, now) {
  const track = race.track;
  if (!car.checkpoint && car.progress >= car.lapEndsAt - track.length / 2) car.checkpoint = true;
  if (car.progress >= car.lapEndsAt && car.checkpoint) {
    car.checkpoint = false;
    const lapTime = now - car.lapStart;
    car.lapTimes.push(lapTime);
    if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
    car.lap += 1;
    car.lapStart = now;
    car.lapEndsAt += track.length;
    if (car.lap > LAPS && !car.finished) {
      car.finished = true;
      car.finishTime = now;
      car.finishProgress = car.progress; // freeze the ranking distance at the line
    }
    return true;
  }
  return false;
}

/** One fixed step of the race. `playerInput` drives the player car. */
export function stepRace(race, playerInput, dt) {
  if (race.screen === SCREEN_COUNTDOWN) {
    const before = Math.ceil(race.countdown);
    race.countdown -= dt;
    const after = Math.ceil(race.countdown);
    if (after !== before && after > 0) race.events.beep = after;
    race.countdownShown = Math.max(0, Math.ceil(race.countdown));
    if (race.countdown <= 0) {
      race.screen = SCREEN_RACING;
      race.events.go = true;
      race.cars.forEach((car) => { car.lapStart = 0; });
    }
    return;
  }
  if (race.screen !== SCREEN_RACING) return;
  race.raceTime += dt;
  race.cars.forEach((car, i) => {
    let input;
    if (car.finished) {
      // A finished car coasts; its ranking distance is frozen at the line.
      input = { throttle: 0, steer: 0, boost: false };
    } else if (i === 0) {
      input = playerInput;
    } else {
      input = stepAI(race.drivers[i - 1], race, dt);
    }
    const events = stepCar(car, input, dt, race.track);
    emitCarParticles(race, car, events);
    if (i === 0 && events.scrape) race.events.scrape = true;
    checkLap(race, car, race.raceTime);
  });
  updatePositions(race);
  // Particles age.
  for (let i = race.particles.length - 1; i >= 0; i -= 1) {
    const p = race.particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.life <= 0) race.particles.splice(i, 1);
  }
  // The player finishing ends the race with a results table.
  if (race.player.finished && !race.results) {
    race.screen = SCREEN_FINISHED;
    race.events.fanfare = true;
    const order = race.positions.map((idx) => race.cars[idx]);
    race.results = order.map((car) => ({
      name: car.def.name,
      number: car.def.number,
      color: car.def.color,
      lapTimes: car.lapTimes.map((t) => formatTime(t)),
      best: formatTime(car.bestLap),
      total: car.finished ? formatTime(car.finishTime) : `LAP ${Math.min(car.lap, LAPS)}/${LAPS}`,
      isPlayer: car.def.isPlayer,
    }));
    race.winner = order[0];
  }
}

export { formatTime };
