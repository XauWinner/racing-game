// Cinder Circuit — bootstrap: wire input, audio, rendering and the race loop.
// ?shot=cover|corner|start|finish stages one deterministic frame for a
// screenshot and freezes it; ?selftest=1 runs checks and reports in the DOM.
import { createInput, endFrame, readDrive, wasPressed } from './input.js';
import { AudioEngine } from './audio.js';
import { buildBackground, createRenderer, drawFrame, duelCamera, followCamera, overviewCamera, startCamera } from './render.js';
import { SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_PAUSED, SCREEN_RACING, SCREEN_TITLE, STEP, createRace, resetRace, stepRace } from './race.js';
import { stepAI } from './ai.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const selftest = params.get('selftest') === '1';
const seed = Number(params.get('seed') || 7);

const renderer = createRenderer(canvas);
const race = createRace();
buildBackground(renderer, race.track);
const input = createInput(canvas);
const audio = new AudioEngine();

let camera = { x: 1300, y: 850, zoom: 0.9 };
let time = 0;
let accumulator = 0;
let last = performance.now();

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

/** Buttons on the title and results screens, in canvas CSS pixels. */
function buttonAt(race, input) {
  if (!input.clicked) return null;
  const c = input.clicked;
  const scaleX = canvas.width / c.w;
  const scaleY = canvas.height / c.h;
  const x = c.x * scaleX;
  const y = c.y * scaleY;
  if (race.screen === SCREEN_TITLE && race.titleButton) {
    const b = race.titleButton;
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return 'start';
  }
  if (race.screen === SCREEN_FINISHED && race.restartButton) {
    const b = race.restartButton;
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return 'restart';
  }
  return null;
}

function handleMetaKeys() {
  if (wasPressed(input, 'KeyM')) {
    race.muted = audio.toggleMute();
    announce(race.muted ? 'Sound off' : 'Sound on');
  }
  if (wasPressed(input, 'KeyR') && race.screen !== SCREEN_TITLE) {
    resetRace(race);
    announce('Race restarted');
  }
  if (wasPressed(input, 'KeyP', 'Escape') && (race.screen === SCREEN_RACING || race.screen === SCREEN_PAUSED)) {
    race.screen = race.screen === SCREEN_RACING ? SCREEN_PAUSED : SCREEN_RACING;
    announce(race.screen === SCREEN_PAUSED ? 'Paused' : 'Resumed');
  }
  if (wasPressed(input, 'Enter') && race.screen === SCREEN_TITLE) {
    audio.ensure();
    resetRace(race);
    announce('Race started');
  }
}

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  time += dt;
  handleMetaKeys();
  const button = buttonAt(race, input);
  if (button === 'start') {
    audio.ensure();
    resetRace(race);
    announce('Race started');
  } else if (button === 'restart') {
    audio.ensure();
    resetRace(race);
    announce('Race restarted');
  }
  // Any key or click wakes the audio on the title screen.
  if (input.pressed.size > 0 || input.clicked) audio.ensure();

  if (race.screen === SCREEN_COUNTDOWN) {
    const before = race.events.beep;
    accumulator += dt;
    while (accumulator >= STEP) {
      stepRace(race, { throttle: 0, steer: 0, boost: false }, STEP);
      accumulator -= STEP;
    }
    if (race.events.beep && race.events.beep !== before) audio.beep(880, 0.14, 0.4);
    if (race.events.go) {
      audio.beep(1320, 0.3, 0.5);
      race.events.go = false;
      announce('Go!');
    }
  } else if (race.screen === SCREEN_RACING) {
    accumulator += dt;
    while (accumulator >= STEP) {
      stepRace(race, readDrive(input), STEP);
      accumulator -= STEP;
    }
    const p = race.player;
    audio.setEngine(Math.min(1, Math.abs(p.speed) / 430), readDrive(input).throttle > 0 ? 1 : 0.3);
    audio.setSkid(p.drifting ? 0.8 : (p.scraping ? 0.5 : 0));
    if (race.events.scrape) {
      race.events.scrape = false;
    }
    if (race.events.fanfare) {
      audio.fanfare();
      race.events.fanfare = false;
    }
  } else if (race.screen === SCREEN_FINISHED) {
    if (race.events.fanfare) {
      audio.fanfare();
      race.events.fanfare = false;
    }
  }

  if (race.screen === SCREEN_RACING || race.screen === SCREEN_COUNTDOWN || race.screen === SCREEN_PAUSED || race.screen === SCREEN_FINISHED) {
    camera = followCamera(race, 0.9);
  } else {
    camera = overviewCamera(race.track);
  }
  drawFrame(renderer, race, camera, time);
  endFrame(input);
  requestAnimationFrame(frame);
}

// ---- screenshot staging: one deterministic frame, then freeze ----
if (shotName) {
  const staged = stageShot(shotName, race, seed);
  if (staged.camera === 'overview') camera = overviewCamera(race.track);
  else if (staged.camera === 'duel') camera = duelCamera(race, staged.zoom || 0.85);
  else if (staged.camera === 'start') camera = startCamera(race, staged.zoom || 0.9);
  else camera = followCamera(race, staged.zoom || 0.9);
  race.screen = staged.screen;
  drawFrame(renderer, race, camera, 0);
  document.title = `Cinder Circuit — shot ${shotName}`;
} else if (selftest) {
  runSelfTest();
  drawFrame(renderer, race, camera, 0);
  requestAnimationFrame(frame);
} else {
  requestAnimationFrame(frame);
}

/** Headless checks: the game loads, the car moves, laps count, the race ends. */
function runSelfTest() {
  const out = [];
  const check = (name, ok, detail) => out.push({ name, ok: !!ok, detail: String(detail ?? '') });
  try {
    check('track built', race.track.length > 4000, `length=${Math.round(race.track.length)}`);
    check('four cars', race.cars.length === 4, race.cars.map((c) => c.def.name).join(','));
    // Drive the player with the same AI brain the rivals use, so the test
    // measures the real racing line, not a test-only driver.
    resetRace(race);
    const driver = { car: race.player, lane: 0, laneTarget: 0, laneTimer: 0, steerSmooth: 0 };
    let simSeconds = 0;
    const startProgress = race.player.progress;
    while (simSeconds < 200 && race.screen !== SCREEN_FINISHED) {
      if (race.screen === SCREEN_COUNTDOWN) {
        race.countdown = 0;
        stepRace(race, { throttle: 0, steer: 0, boost: false }, STEP);
      } else {
        stepRace(race, stepAI(driver, race, STEP), STEP);
      }
      simSeconds += STEP;
    }
    check('car moved', race.player.progress > startProgress + 1000, `progress=${Math.round(race.player.progress)}`);
    check('laps counted', race.player.lapTimes.length >= 1, `laps=${race.player.lapTimes.length} best=${race.player.bestLap}`);
    check('race finished', race.screen === SCREEN_FINISHED, `screen=${race.screen} pos=${race.positions.indexOf(0) + 1}`);
    check('results built', Array.isArray(race.results) && race.results.length === 4, `results=${race.results ? race.results.length : 0}`);
    check('no NaN in cars', race.cars.every((c) => Number.isFinite(c.x) && Number.isFinite(c.y) && Number.isFinite(c.speed)), 'all finite');
  } catch (err) {
    check('selftest ran', false, String(err && err.message));
  }
  const passed = out.filter((o) => o.ok).length;
  const report = { passed, total: out.length, checks: out };
  const el = document.createElement('pre');
  el.id = 'selftest';
  el.textContent = JSON.stringify(report);
  document.body.appendChild(el);
  document.title = `selftest ${passed}/${out.length}`;
}

export { race, renderer };
