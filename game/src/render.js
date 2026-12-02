// Rendering: the track and terrain are painted once to an offscreen canvas;
// each frame draws the visible slice, then the cars, particles and HUD.
import { CORNERS, GAME_SUBTITLE, GAME_TITLE, LAPS, ROAD_HALF, TRACK_NAME, TUNE, WORLD } from './config.js';
import { pointAt, wrapDistance } from './track.js';
import { CAR_LENGTH, CAR_WIDTH } from './physics.js';
import { positionOf } from './race.js';
import { makeRng } from './config.js';

const VIEW_W = 1280;
const VIEW_H = 720;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  return { canvas, ctx, bg: null, track: null };
}

/** Paint the whole world once: dusk terrain, the asphalt, kerbs and the line. */
export function buildBackground(renderer, track) {
  const bg = document.createElement('canvas');
  bg.width = WORLD.width;
  bg.height = WORLD.height;
  const c = bg.getContext('2d');
  // Dusk desert terrain.
  const g = c.createLinearGradient(0, 0, WORLD.width, WORLD.height);
  g.addColorStop(0, '#3a2b1e');
  g.addColorStop(0.55, '#4a3423');
  g.addColorStop(1, '#2e2118');
  c.fillStyle = g;
  c.fillRect(0, 0, WORLD.width, WORLD.height);
  // Speckle: deterministic, so the frame is stable.
  const rng = makeRng(20261202);
  for (let i = 0; i < 5200; i += 1) {
    const x = rng() * WORLD.width;
    const y = rng() * WORLD.height;
    c.fillStyle = rng() > 0.5 ? 'rgba(0,0,0,0.10)' : 'rgba(255,220,170,0.05)';
    c.fillRect(x, y, 2 + rng() * 3, 2 + rng() * 3);
  }
  // A few dunes for shape.
  c.strokeStyle = 'rgba(0,0,0,0.12)';
  c.lineWidth = 10;
  for (let i = 0; i < 9; i += 1) {
    c.beginPath();
    const y = 120 + i * 180 + rng() * 60;
    c.moveTo(0, y);
    c.bezierCurveTo(700, y - 90, 1800, y + 90, WORLD.width, y - 40);
    c.stroke();
  }
  const pts = track.pts;
  const path = () => {
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) c.lineTo(pts[i][0], pts[i][1]);
    c.closePath();
  };
  // Runoff: pale gravel shoulders.
  path();
  c.strokeStyle = '#8a6f4d';
  c.lineWidth = ROAD_HALF * 2 + 34;
  c.lineJoin = 'round';
  c.stroke();
  // Asphalt.
  path();
  c.strokeStyle = '#33363d';
  c.lineWidth = ROAD_HALF * 2;
  c.stroke();
  // Centre dashes.
  path();
  c.strokeStyle = 'rgba(240,240,220,0.5)';
  c.lineWidth = 3;
  c.setLineDash([26, 34]);
  c.stroke();
  c.setLineDash([]);
  // Edge lines.
  path();
  c.strokeStyle = '#e8e4d2';
  c.lineWidth = 4;
  c.stroke();
  // Kerbs on the corners: red/white blocks along the outer edge.
  for (const corner of CORNERS) {
    const s = corner.at * track.length;
    for (let d = -70; d < 70; d += 14) {
      const p = pointAt(track, s + d);
      const nx = Math.cos(p.angle + Math.PI / 2);
      const ny = Math.sin(p.angle + Math.PI / 2);
      c.fillStyle = (Math.floor(d / 14) % 2 === 0) ? '#d23b2e' : '#f2ede0';
      c.fillRect(p.x + nx * (ROAD_HALF + 2) - 7, p.y + ny * (ROAD_HALF + 2) - 7, 14, 14);
    }
  }
  // Start/finish: a checkered band across the road.
  const start = pointAt(track, 0);
  const nx = Math.cos(start.angle + Math.PI / 2);
  const ny = Math.sin(start.angle + Math.PI / 2);
  for (let row = -2; row < 2; row += 1) {
    for (let col = -7; col < 7; col += 1) {
      c.fillStyle = (row + col) % 2 === 0 ? '#111111' : '#f5f2e8';
      const cx = start.x + Math.cos(start.angle) * row * 7 + nx * col * 8;
      const cy = start.y + Math.sin(start.angle) * row * 7 + ny * col * 8;
      c.save();
      c.translate(cx, cy);
      c.rotate(start.angle);
      c.fillRect(-4, -4, 8, 8);
      c.restore();
    }
  }
  // Corner names painted beside the road.
  c.font = 'bold 26px sans-serif';
  c.fillStyle = 'rgba(255,235,200,0.75)';
  c.textAlign = 'center';
  for (const corner of CORNERS) {
    const p = pointAt(track, corner.at * track.length);
    const ox = Math.cos(p.angle + Math.PI / 2) * (ROAD_HALF + 64);
    const oy = Math.sin(p.angle + Math.PI / 2) * (ROAD_HALF + 64);
    c.fillText(corner.name, p.x + ox, p.y + oy);
  }
  // Track name on the infield.
  c.font = 'bold 64px sans-serif';
  c.fillStyle = 'rgba(255,220,160,0.16)';
  c.fillText(TRACK_NAME.toUpperCase(), 1300, 850);
  renderer.bg = bg;
  renderer.track = track;
}

/** Camera: centre in world units and zoom. */
export function followCamera(race, zoom) {
  const p = race.player;
  const look = 130;
  return {
    x: p.x + Math.cos(p.angle) * look,
    y: p.y + Math.sin(p.angle) * look,
    zoom,
  };
}

/** Zoom the whole track into view (the cover shot). */
export function overviewCamera(track) {
  return { x: 1300, y: 850, zoom: Math.min(VIEW_W / 2700, VIEW_H / 1800) };
}

/** Frame the player and the nearest rival together (the duel shot). */
export function duelCamera(race, zoom) {
  const p = race.player;
  let best = null;
  let bestD = Infinity;
  for (let i = 1; i < race.cars.length; i += 1) {
    const d = Math.abs(race.cars[i].progress - p.progress);
    if (d < bestD) { bestD = d; best = race.cars[i]; }
  }
  const other = best || p;
  // Clamp so the whole view stays inside the world (no out-of-world black).
  const halfW = VIEW_W / zoom / 2;
  const halfH = VIEW_H / zoom / 2;
  return {
    x: Math.max(halfW, Math.min((p.x + other.x) / 2, WORLD.width - halfW)),
    y: Math.max(halfH, Math.min((p.y + other.y) / 2, WORLD.height - halfH)),
    zoom,
  };
}

/**
 * Frame the start straight (the start shot): centred a way ahead of the grid
 * along the straight, so the asphalt fills the frame. The grid sits at the
 * world's left edge, so a plain follow camera looks past it into the void;
 * this one is clamped so the whole view stays inside the world.
 */
export function startCamera(race, zoom) {
  const ahead = pointAt(race.track, 400);
  const halfW = VIEW_W / zoom / 2;
  const halfH = VIEW_H / zoom / 2;
  return {
    x: Math.max(ahead.x, halfW),
    y: Math.min(ahead.y, WORLD.height - halfH),
    zoom,
  };
}

function drawCar(c, car, time) {
  const def = car.def;
  c.save();
  c.translate(car.x, car.y);
  c.rotate(car.angle);
  // Shadow.
  c.fillStyle = 'rgba(0,0,0,0.35)';
  c.beginPath();
  c.ellipse(2, 4, CAR_LENGTH / 2 + 2, CAR_WIDTH / 2 + 2, 0, 0, Math.PI * 2);
  c.fill();
  // Body: a rounded wedge, nose to the right.
  c.fillStyle = def.color;
  c.beginPath();
  c.moveTo(CAR_LENGTH / 2, 0);
  c.lineTo(CAR_LENGTH / 2 - 10, -CAR_WIDTH / 2);
  c.lineTo(-CAR_LENGTH / 2 + 6, -CAR_WIDTH / 2);
  c.lineTo(-CAR_LENGTH / 2, -CAR_WIDTH / 2 + 6);
  c.lineTo(-CAR_LENGTH / 2, CAR_WIDTH / 2 - 6);
  c.lineTo(-CAR_LENGTH / 2 + 6, CAR_WIDTH / 2);
  c.lineTo(CAR_LENGTH / 2 - 10, CAR_WIDTH / 2);
  c.closePath();
  c.fill();
  // Dark outline and nose stripe.
  c.strokeStyle = def.dark;
  c.lineWidth = 2;
  c.stroke();
  c.fillStyle = def.accent;
  c.fillRect(CAR_LENGTH / 2 - 12, -3, 10, 6);
  // Cockpit and windshield.
  c.fillStyle = '#101418';
  c.beginPath();
  c.ellipse(2, 0, 11, 7, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = 'rgba(180,220,255,0.75)';
  c.beginPath();
  c.ellipse(8, 0, 5, 6, 0, 0, Math.PI * 2);
  c.fill();
  // Rear wing / body detail — a different silhouette per car (def.wing).
  c.fillStyle = def.dark;
  if (def.wing === 'fin') {
    // VEX: a long centre spine fin from the rear to the cockpit.
    c.fillRect(-CAR_LENGTH / 2 - 2, -2.5, CAR_LENGTH / 2 + 2, 5);
  } else if (def.wing === 'split') {
    // JUNO: twin rear winglets at the corners, open centre.
    c.fillRect(-CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 - 1, 6, 7);
    c.fillRect(-CAR_LENGTH / 2 - 2, CAR_WIDTH / 2 - 6, 6, 7);
  } else if (def.wing === 'nose') {
    // ROOK: no rear wing; a front splitter bar across the nose instead.
    c.fillRect(CAR_LENGTH / 2 - 4, -CAR_WIDTH / 2 - 1, 5, CAR_WIDTH + 2);
  } else {
    // EMBER (and default): a full-width rear wing.
    c.fillRect(-CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 - 1, 5, CAR_WIDTH + 2);
  }
  // Number on the flank.
  c.fillStyle = '#ffffff';
  c.font = 'bold 13px sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(String(def.number), -6, 0);
  // Boost flame.
  if (car.boosting) {
    const flick = 14 + Math.sin(time * 40) * 5;
    c.fillStyle = 'rgba(255,150,40,0.9)';
    c.beginPath();
    c.moveTo(-CAR_LENGTH / 2 - 2, -6);
    c.lineTo(-CAR_LENGTH / 2 - 2 - flick, 0);
    c.lineTo(-CAR_LENGTH / 2 - 2, 6);
    c.closePath();
    c.fill();
  }
  c.restore();
  // Player marker: a small chevron above the car.
  if (def.isPlayer) {
    c.save();
    c.translate(car.x, car.y - 34);
    c.fillStyle = '#ffd23f';
    c.beginPath();
    c.moveTo(0, 8);
    c.lineTo(-8, -4);
    c.lineTo(8, -4);
    c.closePath();
    c.fill();
    c.restore();
  }
}

function drawParticles(c, race) {
  for (const p of race.particles) {
    const a = Math.max(0, p.life / p.maxLife);
    c.fillStyle = p.color.replace(/[\d.]+\)$/, `${(a * 0.6).toFixed(2)})`);
    c.beginPath();
    c.arc(p.x, p.y, p.size * (1.6 - a * 0.6), 0, Math.PI * 2);
    c.fill();
  }
}

function drawMinimap(c, race) {
  const w = 190;
  const h = 118;
  const x = VIEW_W - w - 16;
  const y = VIEW_H - h - 16;
  c.save();
  c.fillStyle = 'rgba(10,12,16,0.72)';
  c.beginPath();
  c.roundRect(x, y, w, h, 10);
  c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.25)';
  c.lineWidth = 1;
  c.stroke();
  const sx = w / WORLD.width;
  const sy = h / WORLD.height;
  c.strokeStyle = '#9a938a';
  c.lineWidth = 5;
  c.beginPath();
  race.track.pts.forEach((p, i) => {
    const px = x + p[0] * sx;
    const py = y + p[1] * sy;
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  });
  c.closePath();
  c.stroke();
  for (const car of race.cars) {
    c.fillStyle = car.def.color;
    c.beginPath();
    c.arc(x + car.x * sx, y + car.y * sy, car.def.isPlayer ? 5 : 4, 0, Math.PI * 2);
    c.fill();
    if (car.def.isPlayer) {
      c.strokeStyle = '#ffffff';
      c.lineWidth = 1.5;
      c.stroke();
    }
  }
  c.restore();
}

function drawHud(c, race) {
  const player = race.player;
  const pos = positionOf(race, 0);
  const lap = Math.min(player.lap, LAPS);
  const kmh = Math.round(Math.abs(player.speed) * TUNE.kmh);
  c.save();
  c.textBaseline = 'middle';
  // Top-left: lap and position.
  c.fillStyle = 'rgba(10,12,16,0.72)';
  c.beginPath();
  c.roundRect(14, 14, 250, 64, 10);
  c.fill();
  c.fillStyle = '#ffd23f';
  c.font = 'bold 30px sans-serif';
  c.textAlign = 'left';
  c.fillText(`LAP ${lap}/${LAPS}`, 28, 34);
  c.fillStyle = '#ffffff';
  c.font = 'bold 22px sans-serif';
  c.fillText(`POS ${pos}/4`, 28, 62);
  // Top-centre: race time and best lap.
  c.fillStyle = 'rgba(10,12,16,0.72)';
  c.beginPath();
  c.roundRect(VIEW_W / 2 - 130, 14, 260, 64, 10);
  c.fill();
  c.fillStyle = '#ffffff';
  c.font = 'bold 24px sans-serif';
  c.textAlign = 'center';
  const t = race.screen === 'racing' || race.screen === 'paused' || race.screen === 'finished' ? race.raceTime : 0;
  c.fillText(formatTimeOf(t), VIEW_W / 2, 34);
  c.fillStyle = '#b8c0cc';
  c.font = '16px sans-serif';
  c.fillText(`BEST ${player.bestLap === null ? '--:--.---' : formatTimeOf(player.bestLap)}`, VIEW_W / 2, 62);
  // Top-right: speed and boost.
  c.fillStyle = 'rgba(10,12,16,0.72)';
  c.beginPath();
  c.roundRect(VIEW_W - 264, 14, 250, 64, 10);
  c.fill();
  c.fillStyle = '#ffffff';
  c.font = 'bold 34px sans-serif';
  c.textAlign = 'right';
  c.fillText(`${kmh}`, VIEW_W - 66, 36);
  c.fillStyle = '#b8c0cc';
  c.font = '16px sans-serif';
  c.fillText('km/h', VIEW_W - 28, 38);
  c.fillStyle = '#22262e';
  c.fillRect(VIEW_W - 250, 62, 120, 8);
  c.fillStyle = player.boost > 25 ? '#ff8c28' : '#ff5a1f';
  c.fillRect(VIEW_W - 250, 62, 120 * (player.boost / 100), 8);
  c.fillStyle = '#b8c0cc';
  c.font = '13px sans-serif';
  c.textAlign = 'left';
  c.fillText('BOOST [SPACE]', VIEW_W - 122, 66);
  // Bottom-left: last laps.
  c.fillStyle = 'rgba(10,12,16,0.6)';
  c.beginPath();
  c.roundRect(14, VIEW_H - 92, 210, 78, 10);
  c.fill();
  c.fillStyle = '#b8c0cc';
  c.font = '14px sans-serif';
  c.textAlign = 'left';
  player.lapTimes.slice(-3).forEach((t, i) => {
    c.fillText(`LAP ${player.lapTimes.length - player.lapTimes.slice(-3).length + i + 1}  ${formatTimeOf(t)}`, 26, VIEW_H - 68 + i * 22);
  });
  if (player.lapTimes.length === 0) c.fillText('No lap yet — go!', 26, VIEW_H - 46);
  drawMinimap(c, race);
  c.restore();
}

function formatTimeOf(seconds) {
  if (seconds === null || seconds === undefined) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}

function drawCountdown(c, race) {
  const n = race.countdownShown;
  c.save();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  // Start lights.
  const lights = [0, 1, 2].map((i) => (3 - n) > i);
  for (let i = 0; i < 3; i += 1) {
    c.fillStyle = '#14181f';
    c.beginPath();
    c.arc(VIEW_W / 2 - 70 + i * 70, 150, 30, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = lights[i] ? '#ff3b30' : '#3a2020';
    c.beginPath();
    c.arc(VIEW_W / 2 - 70 + i * 70, 150, 22, 0, Math.PI * 2);
    c.fill();
  }
  c.font = 'bold 150px sans-serif';
  c.fillStyle = n === 0 ? '#37d67a' : '#ffffff';
  c.shadowColor = 'rgba(0,0,0,0.6)';
  c.shadowBlur = 24;
  c.fillText(n === 0 ? 'GO!' : String(n), VIEW_W / 2, VIEW_H / 2 - 20);
  c.shadowBlur = 0;
  c.font = '22px sans-serif';
  c.fillStyle = '#e8e4d2';
  c.fillText('Hold UP to launch — brake early for the hairpin', VIEW_W / 2, VIEW_H / 2 + 90);
  c.restore();
}

function drawTitle(c, race, time) {
  c.save();
  c.fillStyle = 'rgba(8,10,14,0.55)';
  c.fillRect(0, 0, VIEW_W, VIEW_H);
  c.textAlign = 'center';
  c.fillStyle = '#ffd23f';
  c.font = 'bold 84px sans-serif';
  c.shadowColor = 'rgba(0,0,0,0.7)';
  c.shadowBlur = 30;
  c.fillText(GAME_TITLE, VIEW_W / 2, 210);
  c.shadowBlur = 0;
  c.fillStyle = '#ffffff';
  c.font = 'bold 30px sans-serif';
  c.fillText(GAME_SUBTITLE, VIEW_W / 2, 268);
  c.fillStyle = '#e8e4d2';
  c.font = '20px sans-serif';
  c.fillText(`${TRACK_NAME} — 3 laps, 4 cars, one hairpin that bites`, VIEW_W / 2, 312);
  // Start button.
  const pulse = 1 + Math.sin(time * 3) * 0.04;
  const bw = 300 * pulse;
  const bh = 64;
  const bx = VIEW_W / 2 - bw / 2;
  const by = 380;
  c.fillStyle = '#ff5a1f';
  c.beginPath();
  c.roundRect(bx, by, bw, bh, 12);
  c.fill();
  c.fillStyle = '#ffffff';
  c.font = 'bold 28px sans-serif';
  c.textBaseline = 'middle';
  c.fillText('START RACE', VIEW_W / 2, by + bh / 2 + 1);
  c.fillStyle = '#b8c0cc';
  c.font = '18px sans-serif';
  c.fillText('Arrows / WASD to drive · SPACE boost · P pause · R restart · M mute', VIEW_W / 2, 490);
  c.fillText('Click START or press Enter', VIEW_W / 2, 524);
  c.fillStyle = '#8a94a3';
  c.font = '15px sans-serif';
  c.fillText('You are EMBER 07 — last on the grid. Hunt them down.', VIEW_W / 2, 580);
  c.restore();
  race.titleButton = { x: bx, y: by, w: bw, h: bh };
}

function drawPaused(c) {
  c.save();
  c.fillStyle = 'rgba(8,10,14,0.6)';
  c.fillRect(0, 0, VIEW_W, VIEW_H);
  c.textAlign = 'center';
  c.fillStyle = '#ffffff';
  c.font = 'bold 64px sans-serif';
  c.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 10);
  c.font = '20px sans-serif';
  c.fillStyle = '#e8e4d2';
  c.fillText('P to resume · R to restart', VIEW_W / 2, VIEW_H / 2 + 50);
  c.restore();
}

function drawResults(c, race) {
  c.save();
  c.fillStyle = 'rgba(8,10,14,0.62)';
  c.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 560;
  const h = 420;
  const x = VIEW_W / 2 - w / 2;
  const y = VIEW_H / 2 - h / 2;
  c.fillStyle = '#14181f';
  c.beginPath();
  c.roundRect(x, y, w, h, 16);
  c.fill();
  c.strokeStyle = '#ffd23f';
  c.lineWidth = 2;
  c.stroke();
  c.textAlign = 'center';
  const pos = positionOf(race, 0);
  c.fillStyle = pos === 1 ? '#ffd23f' : '#ffffff';
  c.font = 'bold 44px sans-serif';
  c.fillText(pos === 1 ? 'YOU WIN!' : `FINISHED ${pos}${pos === 2 ? 'nd' : pos === 3 ? 'rd' : 'th'}`, VIEW_W / 2, y + 62);
  c.fillStyle = '#e8e4d2';
  c.font = '18px sans-serif';
  c.fillText(`${TRACK_NAME} · ${LAPS} laps · ${formatTimeOf(race.player.finishTime)}`, VIEW_W / 2, y + 100);
  c.textAlign = 'left';
  c.font = 'bold 20px sans-serif';
  race.results.forEach((r, i) => {
    const ry = y + 140 + i * 44;
    c.fillStyle = r.color;
    c.fillRect(x + 28, ry - 9, 18, 18);
    c.fillStyle = r.isPlayer ? '#ffd23f' : '#ffffff';
    c.fillText(`${i + 1}.  ${r.name} ${r.number}`, x + 56, ry);
    c.fillStyle = '#b8c0cc';
    c.font = '18px sans-serif';
    c.textAlign = 'right';
    c.fillText(r.total, x + w - 28, ry);
    c.textAlign = 'left';
    c.font = 'bold 20px sans-serif';
  });
  c.textAlign = 'center';
  c.fillStyle = '#ffd23f';
  c.font = 'bold 22px sans-serif';
  c.fillText('Press R to race again', VIEW_W / 2, y + h - 34);
  c.restore();
  race.restartButton = { x: x + 130, y: y + h - 62, w: 300, h: 52 };
}

/** Draw one frame. `camera` is { x, y, zoom } in world units. */
export function drawFrame(renderer, race, camera, time) {
  const c = renderer.ctx;
  c.save();
  c.fillStyle = '#1a1410';
  c.fillRect(0, 0, VIEW_W, VIEW_H);
  c.translate(VIEW_W / 2, VIEW_H / 2);
  c.scale(camera.zoom, camera.zoom);
  c.translate(-camera.x, -camera.y);
  if (renderer.bg) c.drawImage(renderer.bg, 0, 0);
  drawParticles(c, race);
  // Cars furthest first so the leader draws on top.
  const order = [...race.positions].reverse();
  for (const idx of order) drawCar(c, race.cars[idx], time);
  c.restore();
  if (race.screen === 'title') drawTitle(c, race, time);
  else if (race.screen === 'countdown') { drawHud(c, race); drawCountdown(c, race); }
  else if (race.screen === 'paused') { drawHud(c, race); drawPaused(c); }
  else if (race.screen === 'finished') { drawHud(c, race); drawResults(c, race); }
  else drawHud(c, race);
}
