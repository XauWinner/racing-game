// Car physics: an arcade model with acceleration, speed-sensitive steering,
// drift (the rear steps out when you steer hard at speed), off-track drag and
// wall scrapes. Velocity is a vector; the heading lags it while drifting.
import { ROAD_HALF, TUNE } from './config.js';
import { nearestOnTrack, pointAt } from './track.js';

export const CAR_LENGTH = 46;
export const CAR_WIDTH = 22;

/** A fresh car on the grid at track distance s, lane offset across the road. */
export function createCar(def, track, s, lane) {
  const at = pointAt(track, s);
  const nx = Math.cos(at.angle + Math.PI / 2);
  const ny = Math.sin(at.angle + Math.PI / 2);
  return {
    def,
    x: at.x + nx * lane,
    y: at.y + ny * lane,
    angle: at.angle,
    vx: 0,
    vy: 0,
    speed: 0, // signed forward speed, units/s
    slip: 0, // lateral velocity kept while drifting, units/s
    trackIndex: at.index,
    lastS: track.cum[at.index], // cumulative distance of the nearest sample, [0, length)
    progress: s, // distance along the track this lap
    lap: 1,
    lapStart: 0, // race time when this lap started
    lapTimes: [],
    bestLap: null,
    finished: false,
    finishTime: null,
    finishProgress: undefined,
    lapEndsAt: 0, // progress where the current lap ends; set by the race
    offTrack: false,
    drifting: false,
    scraping: false,
    boost: 100, // boost meter 0..100
    boosting: false,
    checkpoint: false, // passed the halfway checkpoint this lap
  };
}

/**
 * Step one car. `input` is { throttle: -1..1, steer: -1..1, boost: boolean }.
 * Returns events for sound and particles: { drift, scrape, offTrack, boost }.
 */
export function stepCar(car, input, dt, track) {
  const def = car.def;
  const events = { drift: false, scrape: false, offTrack: false, boost: false };
  const boosting = input.boost && car.boost > 0 && car.speed > 40;
  car.boosting = boosting;
  if (boosting) {
    car.boost = Math.max(0, car.boost - TUNE.boostDrain * dt);
    events.boost = true;
  } else {
    car.boost = Math.min(100, car.boost + TUNE.boostRegen * dt);
  }

  // Where the car sits relative to the road.
  const near = nearestOnTrack(track, car.x, car.y, car.trackIndex);
  car.trackIndex = near.index;
  car.offTrack = Math.abs(near.lateral) > ROAD_HALF;
  events.offTrack = car.offTrack;
  const top = def.topSpeed * (boosting ? TUNE.boostTop : 1) * (car.offTrack ? TUNE.offTrackTop : 1);

  // Longitudinal: throttle, brake, drag.
  if (input.throttle > 0) {
    const falloff = Math.max(0, 1 - car.speed / top);
    car.speed += input.throttle * def.accel * (boosting ? TUNE.boostAccel : 1) * falloff * dt;
  } else if (input.throttle < 0) {
    if (car.speed > 5) car.speed -= TUNE.brake * dt;
    else car.speed = Math.max(-TUNE.reverseTop, car.speed + def.accel * 0.45 * dt);
  }
  const drag = TUNE.drag + (car.offTrack ? TUNE.offTrackDrag : 0);
  car.speed -= car.speed * drag * dt * Math.min(1, Math.abs(car.speed) / 120 + 0.25);
  if (car.speed > top) car.speed = Math.max(top, car.speed - 260 * dt);
  if (Math.abs(car.speed) < 2 && input.throttle === 0) car.speed = 0;

  // Steering: less yaw at high speed, and a drift when steering hard at speed.
  const speedFactor = Math.min(1, Math.abs(car.speed) / 70);
  const highSpeedCut = 1 / (1 + Math.abs(car.speed) / 260);
  const yaw = input.steer * TUNE.maxYaw * def.steer * speedFactor * (0.35 + 0.65 * highSpeedCut);
  car.angle += yaw * dt * (car.speed < 0 ? -1 : 1);
  const wantDrift = Math.abs(input.steer) > TUNE.driftSteer && Math.abs(car.speed) > 130;
  car.drifting = wantDrift;
  events.drift = wantDrift;

  // Velocity: forward plus a lateral slip that grip bleeds away.
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const rx = -fy;
  const ry = fx;
  const forwardSpeed = car.speed;
  const lateralTarget = wantDrift ? input.steer * Math.abs(car.speed) * 0.22 : 0;
  const gripRate = (wantDrift ? TUNE.driftGrip : 1) * def.grip * 6;
  car.slip += (lateralTarget - car.slip) * Math.min(1, gripRate * dt);
  if (wantDrift) car.speed *= 1 - 0.12 * dt; // drifting scrubs a little speed
  car.vx = fx * forwardSpeed + rx * car.slip;
  car.vy = fy * forwardSpeed + ry * car.slip;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Walls: past the shoulder the car is pushed back and scrubbed.
  const after = nearestOnTrack(track, car.x, car.y, car.trackIndex);
  car.trackIndex = after.index;
  const limit = ROAD_HALF + 26;
  if (Math.abs(after.lateral) > limit) {
    const p = track.pts[after.index];
    const nx = Math.cos(track.angle[after.index] + Math.PI / 2);
    const ny = Math.sin(track.angle[after.index] + Math.PI / 2);
    const sign = after.lateral > 0 ? 1 : -1;
    car.x = p[0] + nx * sign * limit;
    car.y = p[1] + ny * sign * limit;
    car.speed *= TUNE.wallSlow;
    car.slip *= 0.4;
    car.scraping = true;
    events.scrape = true;
  } else {
    car.scraping = false;
  }

  // Progress along the track (for laps and positions): accumulate the wrapped
  // step between consecutive nearest samples, so progress stays monotonic
  // across laps and the start-line wrap.
  const s = track.cum[car.trackIndex];
  let delta = s - car.lastS;
  if (delta > track.length / 2) delta -= track.length;
  if (delta < -track.length / 2) delta += track.length;
  car.lastS = s;
  car.progress += delta;
  return events;
}

/**
 * Distance covered in the race so far, for positions. Progress is monotonic
 * along the track, so it already encodes the lap; a finished car's distance
 * is frozen at the finish line.
 */
export function raceDistance(car, track) {
  if (car.finished && car.finishProgress !== undefined) return car.finishProgress;
  return car.progress;
}
