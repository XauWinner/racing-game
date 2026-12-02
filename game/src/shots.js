// Screenshot scenes behind ?shot=cover|corner|start|finish. Each one plays the
// real rules forward from a fresh race for a fixed number of steps, steered by
// an autopilot that drives the player car, so the frame is what a real race
// looks like and the same seed always gives the same frame.
import { SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_RACING, STEP, resetRace, stepRace } from './race.js';
import { stepAI } from './ai.js';
import { makeRng } from './config.js';

const SAMPLE = STEP;

/** Drive the player car like an AI rival would (same brain, same rules). */
function autopilotInput(driver, race, dt) {
  return stepAI(driver, race, dt);
}

/** Step the race `seconds` forward with every car on autopilot. */
function fastForward(race, seconds, drivePlayer) {
  const steps = Math.floor(seconds / SAMPLE);
  const playerDriver = { car: race.player, lane: 0, laneTarget: 0, laneTimer: 0, steerSmooth: 0 };
  for (let i = 0; i < steps; i += 1) {
    if (race.screen === SCREEN_COUNTDOWN) {
      // Skip the countdown lights: the race starts at GO.
      race.countdown = 0;
      stepRace(race, { throttle: 0, steer: 0, boost: false }, SAMPLE);
      continue;
    }
    const input = drivePlayer ? autopilotInput(playerDriver, race, SAMPLE) : { throttle: 1, steer: 0, boost: false };
    stepRace(race, input, SAMPLE);
    if (race.screen === SCREEN_FINISHED) break;
  }
}

/** Distance to the closest rival, along the track. */
function nearestRivalGap(race) {
  let best = Infinity;
  for (let i = 1; i < race.cars.length; i += 1) {
    const gap = Math.abs(race.cars[i].progress - race.player.progress);
    if (gap < best) best = gap;
  }
  return best;
}

/**
 * Set `race` to the named scene and return the camera and screen to draw.
 * Any unknown name stages the cover.
 */
export function stageShot(name, race, seed = 7) {
  // Deterministic wandering for the AI lane changes.
  const rng = makeRng(seed);
  const realRandom = Math.random;
  Math.random = rng;
  try {
    if (name === 'start') {
      resetRace(race);
      race.countdown = 2.35; // frozen on the "2" light
      race.countdownShown = 2;
      // The grid sits at the world's left edge: a follow camera looks past it
      // into the void, so the start shot uses its own framing (see startCamera).
      return { camera: 'start', zoom: 0.9, screen: SCREEN_COUNTDOWN };
    }
    if (name === 'finish') {
      resetRace(race);
      fastForward(race, 420, true);
      if (race.screen !== SCREEN_FINISHED) {
        // Never fabricate a result: if the autopilot cannot finish, fail loudly.
        throw new Error('finish shot: autopilot did not finish in 420 s');
      }
      return { camera: 'follow', zoom: 0.9, screen: SCREEN_FINISHED };
    }
    if (name === 'corner') {
      resetRace(race);
      fastForward(race, 20, true);
      // Keep going until the player is duelling a rival in the Twin Flick
      // S-curves (0.55–0.65 of the lap, mid-world so the camera shows asphalt,
      // not the world's edge). The hairpin is skipped: it sits at the world's
      // bottom edge and leaves dead space below the straight.
      const driver = { car: race.player, lane: 0, laneTarget: 0, laneTimer: 0, steerSmooth: 0 };
      let guard = 0;
      while (guard < 9000) {
        const frac = ((race.player.progress % race.track.length) + race.track.length) % race.track.length / race.track.length;
        const inCorner = frac > 0.55 && frac < 0.65;
        const nearest = nearestRivalGap(race);
        if (inCorner && nearest < 320) break;
        stepRace(race, stepAI(driver, race, SAMPLE), SAMPLE);
        guard += 1;
      }
      return { camera: 'duel', zoom: 0.85, screen: SCREEN_RACING };
    }
    // cover: a whole lap in, the field spread around the circuit.
    resetRace(race);
    fastForward(race, 42, true);
    return { camera: 'overview', zoom: 0, screen: SCREEN_RACING };
  } finally {
    Math.random = realRandom;
  }
}
