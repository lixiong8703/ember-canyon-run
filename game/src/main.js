// EMBER CANYON RUN — main.js
// One job: wire the pilot to the plane. Keyboard and mouse input, the
// animation loop, screen changes (title, play, win, lose, pause, help),
// turning engine events into sound and particle bursts, best score, and
// the ?screen= deep links used for screenshots.

import { FlightAudio } from "./audio.js";
import { FlightEngine, clamp } from "./engine.js";
import { FlightView } from "./view.js";

const canvas = document.getElementById("game-canvas");
const engine = new FlightEngine(20261219);
const view = new FlightView(canvas);
const audio = new FlightAudio();

const ui = {
  paused: false,
  help: false,
  muted: false,
  frozen: false,
  bestScore: 0,
};

const keys = new Set();
const mouse = {
  active: false,
  x: 0.5,
  y: 0.5,
  down: false,
  lastMoveAt: 0,
};

let lastTimestamp = 0;
let warningBeepAt = 0;

function readDeepLink() {
  const params = new URLSearchParams(window.location.search);
  const screen = params.get("screen");
  if (screen === "play" || screen === "title" || screen === "win" || screen === "lose") {
    engine.showcase(screen);
  }
  if (params.get("freeze") === "1") {
    ui.frozen = true;
  }
}

function startFlight() {
  audio.ensureStarted();
  engine.startRun();
  ui.paused = false;
  ui.help = false;
  ui.frozen = false;
}

function keyIsDown(...codes) {
  return codes.some((code) => keys.has(code));
}

function readInput(now) {
  let turn = 0;
  let climb = 0;
  if (keyIsDown("ArrowLeft", "KeyA")) turn -= 1;
  if (keyIsDown("ArrowRight", "KeyD")) turn += 1;
  if (keyIsDown("ArrowUp", "KeyW")) climb += 1;
  if (keyIsDown("ArrowDown", "KeyS")) climb -= 1;
  // Mouse steering takes over while the mouse is moving: the plane banks
  // and climbs toward the cursor, gently near the centre.
  if (mouse.active && now - mouse.lastMoveAt < 2600 && turn === 0 && climb === 0) {
    const dx = (mouse.x - 0.5) * 2;
    const dy = (0.5 - mouse.y) * 2;
    turn = clamp(dx * 1.5, -1, 1);
    climb = clamp(dy * 1.35, -1, 1);
    if (Math.abs(turn) < 0.08) turn = 0;
    if (Math.abs(climb) < 0.08) climb = 0;
  }
  let throttleDelta = 0;
  if (keyIsDown("KeyE", "ShiftLeft", "ShiftRight")) throttleDelta += 1;
  if (keyIsDown("KeyQ", "ControlLeft", "ControlRight")) throttleDelta -= 1;
  const boost = keyIsDown("Space") || mouse.down;
  return { turn, climb, throttleDelta, boost };
}

function handleEngineEvents() {
  for (const event of engine.drainEvents()) {
    if (event.kind === "ring") {
      audio.playRingChime(engine.combo);
      view.burstAt(event.detail, engine, "#ffd34d", 22);
    } else if (event.kind === "star") {
      audio.playStarSparkle();
      view.burstAt(event.detail, engine, "#ffe97a", 16);
    } else if (event.kind === "fuel") {
      audio.playFuelPickup();
      view.burstAt(event.detail, engine, "#ff8a5c", 14);
    } else if (event.kind === "hit") {
      audio.playThud();
      view.burstAt(event.detail, engine, "#ff6a4d", 20);
    } else if (event.kind === "nearMiss") {
      audio.playNearMiss();
    } else if (event.kind === "legComplete") {
      audio.playLegComplete();
    } else if (event.kind === "landing") {
      audio.playLanding();
      ui.bestScore = Math.max(ui.bestScore, engine.score);
    } else if (event.kind === "crash") {
      audio.playCrash();
      ui.bestScore = Math.max(ui.bestScore, engine.score);
    } else if (event.kind === "goAround") {
      audio.playWarningBeep();
    }
  }
}

function maybeWarningBeep(now) {
  if (engine.screen !== "play") return;
  const warningActive =
    engine.stalled || engine.overspeed || engine.fuel < 18 || engine.hull < 26;
  if (warningActive && now - warningBeepAt > 950) {
    warningBeepAt = now;
    audio.playWarningBeep();
  }
}

function frame(timestamp) {
  const dt = lastTimestamp ? Math.min((timestamp - lastTimestamp) / 1000, 0.05) : 0.016;
  lastTimestamp = timestamp;
  if (!ui.frozen && !ui.paused && !ui.help) {
    engine.update(dt, readInput(timestamp));
    handleEngineEvents();
    maybeWarningBeep(timestamp);
  }
  audio.updateFlightSound(
    engine.throttle,
    engine.speedKt,
    engine.screen === "play" && !ui.paused,
  );
  view.render(engine, ui);
  window.requestAnimationFrame(frame);
}

function onKeyDown(event) {
  const code = event.code;
  if (
    ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(code)
  ) {
    event.preventDefault();
  }
  keys.add(code);
  audio.ensureStarted();
  if (code === "Enter") {
    if (engine.screen === "title" || engine.screen === "win" || engine.screen === "lose") {
      startFlight();
    }
  } else if (code === "KeyR") {
    if (engine.screen !== "title") startFlight();
  } else if (code === "KeyP") {
    if (engine.screen === "play") ui.paused = !ui.paused;
  } else if (code === "KeyH") {
    ui.help = !ui.help;
  } else if (code === "Escape") {
    if (ui.help) ui.help = false;
    else if (engine.screen === "play") ui.paused = !ui.paused;
  } else if (code === "KeyM") {
    ui.muted = audio.toggleMute();
  }
}

function onKeyUp(event) {
  keys.delete(event.code);
}

function updateMouse(event) {
  const rect = canvas.getBoundingClientRect();
  mouse.x = clamp((event.clientX - rect.left) / rect.width, 0, 1);
  mouse.y = clamp((event.clientY - rect.top) / rect.height, 0, 1);
  mouse.active = true;
  mouse.lastMoveAt = performance.now();
}

function onMouseDown(event) {
  updateMouse(event);
  audio.ensureStarted();
  if (engine.screen === "title" || engine.screen === "win" || engine.screen === "lose") {
    startFlight();
    return;
  }
  mouse.down = true;
}

function onMouseUp() {
  mouse.down = false;
}

window.addEventListener("keydown", onKeyDown);
window.addEventListener("keyup", onKeyUp);
canvas.addEventListener("mousemove", updateMouse);
canvas.addEventListener("mousedown", onMouseDown);
window.addEventListener("mouseup", onMouseUp);
canvas.addEventListener("mouseleave", () => {
  mouse.down = false;
});
window.addEventListener("blur", () => {
  keys.clear();
  mouse.down = false;
  if (engine.screen === "play" && !ui.frozen) ui.paused = true;
});

readDeepLink();
window.requestAnimationFrame(frame);
