// AI rivals: each one chases a point ahead on the racing line, brakes for the
// corner it can see coming, and rubber-bands a little so the field stays close.
import { curvatureAhead, pointAt } from './track.js';

/** A driver for one AI car: a slowly wandering lane offset keeps them apart. */
export function createAIDriver(car, laneSeed) {
  return { car, lane: laneSeed, laneTarget: laneSeed, laneTimer: 0, steerSmooth: 0 };
}

/** Steer toward a point: returns -1..1 for the wheel. */
function steerToward(car, tx, ty) {
  const dx = tx - car.x;
  const dy = ty - car.y;
  const want = Math.atan2(dy, dx);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  return Math.max(-1, Math.min(1, diff * 2.2));
}

/**
 * One step of AI driving. `race` gives the track and the player's race distance
 * for the rubber-band; returns the input { throttle, steer, boost }.
 */
export function stepAI(driver, race, dt) {
  const car = driver.car;
  const track = race.track;
  const def = car.def;
  const skill = def.skill ?? 1;

  // Wander the lane offset now and then, so rivals do not stack up.
  driver.laneTimer -= dt;
  if (driver.laneTimer <= 0) {
    driver.laneTarget = (Math.sin(car.progress * 0.004 + car.def.number) * 0.5 + (Math.random() - 0.5) * 0.4) * 30;
    driver.laneTimer = 2 + Math.random() * 3;
  }
  driver.lane += (driver.laneTarget - driver.lane) * Math.min(1, dt * 0.8);

  // Aim at a point ahead, further ahead the faster we go.
  const lookahead = 110 + Math.abs(car.speed) * 0.55;
  const target = pointAt(track, car.progress + lookahead);
  const nx = Math.cos(target.angle + Math.PI / 2);
  const ny = Math.sin(target.angle + Math.PI / 2);
  const tx = target.x + nx * driver.lane;
  const ty = target.y + ny * driver.lane;
  let steer = steerToward(car, tx, ty);

  // Brake for the corner ahead: the tighter it bends, the slower we go in.
  const curve = Math.abs(curvatureAhead(track, car.progress, lookahead));
  const cornerSpeed = 430 / (1 + curve * 900);
  let targetSpeed = Math.min(def.topSpeed, cornerSpeed) * skill;
  // Rubber-band: a rival far behind the player hurries, one far ahead eases off.
  // Both distances are monotonic totals, so the gap is a plain difference.
  const gap = race.playerDistance - car.progress;
  targetSpeed *= 1 + Math.max(-0.06, Math.min(0.07, gap / track.length * 0.9));

  const throttle = car.speed < targetSpeed ? 1 : (car.speed > targetSpeed + 40 ? -0.8 : 0);
  // Boost on a straight when the meter allows it — not a player-only trick.
  const boost = curve < 0.002 && car.speed > 300 && car.boost > 60;
  // Smooth the wheel so the car does not saw at the line.
  driver.steerSmooth += (steer - driver.steerSmooth) * Math.min(1, dt * 7);
  return { throttle, steer: driver.steerSmooth, boost };
}
