// main.js — boots the expedition and runs the helm: game state, the frame
// loop, mode changes (title, flight, survey, chart, pause, help, report),
// resource pressure, and the win and loss the sector hands out.

import { makeRng, clamp, dist } from "./rng.js";
import { generateSector, SOL_SECONDS, HEART_UNLOCK, chartedCount } from "./world.js";
import { createShip, updateShip, updateWorldMotion, shipSpeed } from "./ship.js";
import { createInput, readHelm, wasPressed, endFrame } from "./input.js";
import { drawScene } from "./render.js";
import { grabHud, updateHud, renderLog, drawMinimap, showPrompt, showToast, hideToast, siteInScanRange } from "./hud.js";
import { updateScan, completeScan, applyAction, openSurvey, closeSurvey, surveyActions } from "./survey.js";
import { firstLightBrief, guidanceFor, milestoneText } from "./guidance.js";
import { createEventDirector, updateCaches, updateEvents } from "./events.js";
import { createAudio } from "./audio.js";
import { applyShot } from "./shots.js";

const OXYGEN_PER_SECOND = 0.55;
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const hud = grabHud();
const input = createInput(canvas);
const audio = createAudio();

const surveyEls = {
  panel: document.getElementById("survey"),
  name: document.getElementById("survey-name"),
  type: document.getElementById("survey-type"),
  finding: document.getElementById("survey-finding"),
  yields: document.getElementById("survey-yields"),
  actions: document.getElementById("survey-actions"),
  note: document.getElementById("survey-note"),
  close: document.getElementById("survey-close"),
};
const titleScreen = document.getElementById("title-screen");
const endScreen = document.getElementById("end-screen");
const helpScreen = document.getElementById("help-screen");
const pauseScreen = document.getElementById("pause-screen");

const query = new URLSearchParams(location.search);
const shotName = query.get("shot");
const seedParam = parseInt(query.get("seed") || "1", 10);

let state = null;
let toastUntil = 0;
let scanPingAt = 0;
let trailAt = 0;

function newExpedition(seed) {
  const sector = generateSector(seed);
  const rng = makeRng(seed * 7919 + 13);
  return {
    mode: "title",
    seed,
    rng,
    sites: sector.sites,
    nebulae: sector.nebulae,
    starLayers: sector.starLayers,
    caches: sector.caches,
    backdrop: sector.backdrop,
    events: createEventDirector(rng),
    ship: createShip(),
    shipSpeed: 0,
    resources: { fuel: 100, oxygen: 100, hull: 100, minerals: 6, data: 0 },
    camera: { x: 0, y: 260, zoom: 1 },
    time: 0,
    sol: 1,
    log: [],
    particles: [],
    floaters: [],
    shockwaves: [],
    trail: [],
    ribbon: [],
    scan: { site: null, progress: 0 },
    surveySite: null,
    heartUnlocked: false,
    wormholeCooldown: 0,
    outcome: null,
    shotMode: false,
    shotTime: 0,
  };
}

function logEvent(text, warn) {
  state.log.push({ sol: state.sol, text, warn: Boolean(warn) });
  if (state.log.length > 40) state.log.shift();
  renderLog(hud, state);
}

function addFloater(x, y, text, color) {
  state.floaters.push({ x, y, text, color: color || "#ffe98a", life: 1.8, maxLife: 1.8 });
}

function burst(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const a = state.rng() * Math.PI * 2;
    const sp = 40 + state.rng() * 130;
    state.particles.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 0.7 + state.rng() * 0.6,
      maxLife: 1.2,
      size: 2 + state.rng() * 2.4,
      color,
    });
  }
}

function addShockwave(x, y, color, maxRadius) {
  state.shockwaves.push({
    x,
    y,
    color: color || "#7cf2d3",
    radius: 18,
    maxRadius: maxRadius || 180,
    speed: 260,
    life: 0.85,
    maxLife: 0.85,
  });
}

// Sector weather and cache scoops speak through here: log, banner, sound.
function announceEvent(event) {
  logEvent(event.text, event.warn);
  if (event.toast) {
    showToast(hud, event.toast);
    toastUntil = state.time + 3.0;
  }
  if (event.kind === "cache") {
    audio.cachePickup();
    addFloater(event.x, event.y - 34, event.toast, event.color || "#ffe98a");
    burst(event.x, event.y, event.color || "#ffd23c", 16);
  } else if (event.kind === "meteor-ore") {
    audio.action();
    addFloater(event.x, event.y - 30, "+2 ◆", "#ffd23c");
    burst(event.x, event.y, "#ffd23c", 10);
  } else if (event.kind === "meteor-hit") {
    audio.denied();
    burst(event.x, event.y, "#ff8a7c", 12);
  } else {
    audio.sectorEvent();
  }
}

function setMode(mode) {
  state.mode = mode;
  titleScreen.classList.toggle("hidden", mode !== "title");
  endScreen.classList.toggle("hidden", mode !== "end");
  helpScreen.classList.toggle("hidden", mode !== "help");
  pauseScreen.classList.toggle("hidden", mode !== "pause");
  hud.root.classList.toggle("hidden", mode === "title" || mode === "end" || mode === "map");
  if (mode !== "survey") closeSurvey(surveyEls);
}

function openSurveyFor(site) {
  state.surveySite = site;
  setMode("survey");
  openSurvey(state, site, surveyEls, onSurveyAction, () => {
    audio.click();
    setMode("play");
  });
}

function onSurveyAction(actionId) {
  const site = state.surveySite;
  const result = applyAction(state, site, actionId, state.rng);
  if (!result) {
    audio.denied();
    return;
  }
  audio.action();
  logEvent(result.text, result.warn);
  addFloater(site.x, site.y - site.radius - 30, result.floater, result.warn ? "#ff8a7c" : "#7cf2d3");
  burst(site.x, site.y, result.warn ? "#ff8a7c" : "#ffd23c", 12);
  addShockwave(site.x, site.y, result.warn ? "#ff8a7c" : "#7cf2d3", site.radius + 96);
  openSurvey(state, site, surveyEls, onSurveyAction, () => {
    audio.click();
    setMode("play");
  });
  checkEndings();
}

function computeScore() {
  const res = state.resources;
  let score = Math.floor(res.data) * 15 + Math.floor(res.minerals) * 8 + chartedCount(state.sites) * 60;
  score += Math.round(res.hull) + Math.round(res.fuel / 2);
  if (state.outcome === "win") score += 500;
  return score;
}

function captainRank(score, won) {
  if (won && score >= 2200) return "CHARTMASTER OF THE UNLIT";
  if (won) return "CAPTAIN OF THE REACHES";
  if (score >= 1400) return "SEASONED SURVEYOR";
  if (score >= 800) return "DEEP-CHART PILOT";
  if (score >= 350) return "ROUTE FINDER";
  return "GREENHORN OF THE DARK";
}

function showEnd(won, cause) {
  state.outcome = won ? "win" : "lose";
  setMode("end");
  document.getElementById("end-title").textContent = won ? "Expedition Complete" : "Expedition Lost";
  document.getElementById("end-cause").textContent = cause;
  const stats = [
    [computeScore(), "SCORE"],
    [chartedCount(state.sites) + "/" + state.sites.length, "SITES CHARTED"],
    [Math.floor(state.resources.data), "DATA"],
    [state.sol, "SOLS FLOWN"],
  ];
  const statsEl = document.getElementById("end-stats");
  statsEl.innerHTML = "";
  for (const [value, label] of stats) {
    const div = document.createElement("div");
    div.className = "stat";
    const b = document.createElement("b");
    b.textContent = String(value);
    const span = document.createElement("span");
    span.textContent = label;
    div.appendChild(b);
    div.appendChild(span);
    statsEl.appendChild(div);
  }
  const logEl = document.getElementById("end-log");
  logEl.innerHTML = "";
  const rankLi = document.createElement("li");
  const rankSol = document.createElement("span");
  rankSol.className = "sol";
  rankSol.textContent = "Rank — ";
  rankLi.appendChild(rankSol);
  rankLi.appendChild(document.createTextNode(captainRank(computeScore(), won) + "."));
  logEl.appendChild(rankLi);
  for (const entry of state.log.slice(-6)) {
    const li = document.createElement("li");
    const sol = document.createElement("span");
    sol.className = "sol";
    sol.textContent = "Sol " + entry.sol + " — ";
    li.appendChild(sol);
    li.appendChild(document.createTextNode(entry.text));
    logEl.appendChild(li);
  }
  audio.setThrust(0);
}

function checkEndings() {
  if (state.mode === "end" || state.shotMode) return;
  const res = state.resources;
  if (res.hull <= 0) {
    showEnd(false, "The Meridian broke apart in the dark. Her last chart drifted home without her.");
    return;
  }
  if (res.oxygen <= 0) {
    showEnd(false, "The air ran out between worlds. The Reaches keep what they are given.");
    return;
  }
  if (res.fuel <= 0 && state.shipSpeed < 12) {
    const near = siteInScanRange(state);
    const canRefuel = near && (near.fuelCache > 0 || (res.minerals >= 4 && (near.services || near.kind === "planet")));
    if (!canRefuel) {
      showEnd(false, "Out of fuel and out of reach, the Meridian drifted into the long quiet between stars.");
    }
  }
}

function onScanDone(site) {
  const result = completeScan(state, site);
  audio.discovery();
  burst(site.x, site.y, "#7cf2d3", 30);
  burst(site.x, site.y, "#ffd23c", 14);
  addShockwave(site.x, site.y, site.kind === "heart" ? "#ffe98a" : "#7cf2d3", site.radius + 190);
  if (result.gained) {
    addFloater(site.x, site.y - site.radius - 56, "+" + result.gained + " DATA", "#7cf2d3");
  }
  if (result.intel && result.intel.length) {
    const found = result.intel[0];
    logEvent("long-range sweep resolved " + found.name + ": " + found.intel + ".", false);
    audio.routeBlip();
  }
  if (site.kind === "heart") {
    logEvent("surveyed the Heart of the Unlit. The chart is whole. +" + result.gained + " data");
    showEnd(true, "The Meridian came home with a chart of the whole dark — and the light at its heart, named at last.");
    return;
  }
  if (result.first) {
    logEvent("surveyed " + site.name + " — " + site.finding.split(".")[0].toLowerCase() + ". +" + result.gained + " data");
    const mile = milestoneText(result.charted, result.unlockedNow);
    if (mile) logEvent(mile, false);
    if (result.unlockedNow) {
      showToast(hud, "The Heart of the Unlit is open!");
      toastUntil = state.time + 3.4;
    } else if (result.charted === 7 && mile) {
      showToast(hud, mile);
      toastUntil = state.time + 3.2;
    } else {
      showToast(hud, "Charted: " + site.name + "  (+" + result.gained + " data)");
      toastUntil = state.time + 2.6;
    }
  } else {
    showToast(hud, "Surveying " + site.name);
    toastUntil = state.time + 1.6;
  }
  openSurveyFor(site);
}

function updateFlight(dt) {
  const helm = state.mode === "survey"
    ? { tx: 0, ty: 0, brake: true, scan: false }
    : readHelm(input);

  const events = updateShip(state, helm, dt);
  state.shipSpeed = shipSpeed(state.ship);
  updateWorldMotion(state, state.time);
  if (state.mode === "play") {
    updateEvents(state, dt, announceEvent);
    updateCaches(state, dt, announceEvent);
  }

  if (events.wormhole) {
    audio.wormhole();
    logEvent("rode the Two Doors across the sector (-4 fuel, -3 hull).", true);
    burst(state.ship.x, state.ship.y, "#7cf2d3", 30);
    state.camera.x = state.ship.x;
    state.camera.y = state.ship.y;
  }
  if (state.wormholeCooldown > 0) state.wormholeCooldown -= dt;

  // Engine exhaust.
  if (state.ship.flare > 0.1) {
    const ship = state.ship;
    state.particles.push({
      x: ship.x - Math.cos(ship.heading) * 18,
      y: ship.y - Math.sin(ship.heading) * 18,
      vx: -Math.cos(ship.heading) * 90 + ship.vx * 0.4,
      vy: -Math.sin(ship.heading) * 90 + ship.vy * 0.4,
      life: 0.5,
      maxLife: 0.5,
      size: 2.4,
      color: "#ff9a3c",
    });
  }

  // Scanning.
  const near = siteInScanRange(state);
  if (state.mode === "play") {
    const scanState = updateScan(state, helm, near, dt);
    if (scanState === "scanning" && state.time - scanPingAt > 0.28) {
      scanPingAt = state.time;
      audio.scanPing(state.scan.progress);
    }
    if (scanState === "done") onScanDone(near);
    if (scanState === "sealed") {
      showPrompt(hud, "The Heart is sealed — chart " + (HEART_UNLOCK - chartedCount(state.sites)) + " more sites");
    } else if (scanState === "fading" && state.scan.site) {
      showPrompt(hud, "Scan fading — return to " + state.scan.site.name + "'s ring");
    } else if (state.mode === "play" && near && state.scan.progress === 0) {
      const verb = near.scanned ? "survey" : "scan";
      showPrompt(hud, state.shipSpeed > 95 ? "Brake with Space, then hold E to " + verb + " " + near.name : "Hold E to " + verb + " " + near.name);
    } else if (state.mode === "play") {
      showPrompt(hud, null);
    }
  } else {
    showPrompt(hud, null);
  }

  // Air pressure: the expedition clock never stops.
  state.resources.oxygen = clamp(state.resources.oxygen - OXYGEN_PER_SECOND * dt, 0, 100);

  // Trail for the chart, ribbon for the eye.
  if (state.time - trailAt > 0.6) {
    trailAt = state.time;
    state.trail.push({ x: state.ship.x, y: state.ship.y });
    if (state.trail.length > 500) state.trail.shift();
  }
  state.ribbon.push({ x: state.ship.x, y: state.ship.y });
  if (state.ribbon.length > 26) state.ribbon.shift();

  // Camera follows with a soft lag, leans into the drift, and breathes
  // out a touch at speed so the next world enters the frame sooner.
  const k = Math.min(1, dt * 3.2);
  const lookX = state.ship.x + state.ship.vx * 0.32;
  const lookY = state.ship.y + state.ship.vy * 0.32;
  state.camera.x += (lookX - state.camera.x) * k;
  state.camera.y += (lookY - state.camera.y) * k;
  const targetZoom = state.shipSpeed > 240 ? 0.9 : 1;
  state.camera.zoom += (targetZoom - state.camera.zoom) * Math.min(1, dt * 1.6);

  const res = state.resources;
  if (res.hull < 30 || res.oxygen < 22) audio.alarm(state.time);
  audio.setThrust(state.ship.flare);
  if (state.time > toastUntil) hideToast(hud);

  checkEndings();
}

function updateParticles(dt) {
  for (const pt of state.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
  for (const wave of state.shockwaves) {
    wave.radius = Math.min(wave.maxRadius, wave.radius + wave.speed * dt);
    wave.life -= dt;
  }
  state.shockwaves = state.shockwaves.filter((wave) => wave.life > 0);
  for (const f of state.floaters) {
    f.y -= 22 * dt;
    f.life -= dt;
  }
  state.floaters = state.floaters.filter((f) => f.life > 0);
}

function handleKeys() {
  if (input.anyGesture) audio.wake();

  if (state.mode === "title") {
    if (wasPressed(input, "enter") || input.clicked) startFlight();
    return;
  }
  if (state.mode === "end") {
    if (wasPressed(input, "r") || wasPressed(input, "enter")) restart();
    return;
  }
  if (state.mode === "survey" && state.surveySite) {
    const actions = surveyActions(state, state.surveySite);
    for (let i = 0; i < actions.length && i < 6; i++) {
      if (wasPressed(input, String(i + 1)) && actions[i].enabled) {
        onSurveyAction(actions[i].id);
        break;
      }
    }
  }
  if (wasPressed(input, "m")) {
    if (state.mode === "play") setMode("map");
    else if (state.mode === "map") setMode("play");
  }
  if (wasPressed(input, "p")) {
    if (state.mode === "play") setMode("pause");
    else if (state.mode === "pause") setMode("play");
  }
  if (wasPressed(input, "escape")) {
    if (state.mode === "survey" || state.mode === "map" || state.mode === "pause" || state.mode === "help") setMode("play");
  }
  if (wasPressed(input, "h")) {
    if (state.mode === "play") setMode("help");
    else if (state.mode === "help") setMode("play");
  }
  if (wasPressed(input, "n")) {
    const muted = audio.toggleMute();
    showToast(hud, muted ? "Sound off" : "Sound on");
    toastUntil = state.time + 1.4;
  }
}

function startFlight() {
  audio.wake();
  audio.click();
  state.camera.x = state.ship.x;
  state.camera.y = state.ship.y;
  state.camera.zoom = 1;
  setMode("play");
  const guide = guidanceFor(state);
  logEvent("the Meridian crossed the entry beacon. " + firstLightBrief(state));
  logEvent("a lost fuel cache drifts on the road to first light — scoop it on the way.", false);
  showToast(hud, guide.target ? "First light: " + guide.target.name + " — scoop the cache, hold E in its ring" : "Chart 8 sites to unlock the Heart of the Unlit");
  toastUntil = state.time + 3.4;
}

function restart() {
  const seed = state.shotMode ? state.seed : Math.floor(Math.random() * 100000) + 1;
  state = newExpedition(seed);
  renderLog(hud, state);
  startFlight();
}

document.getElementById("launch").addEventListener("click", () => {
  if (state.mode === "title") startFlight();
});
document.getElementById("again").addEventListener("click", () => {
  if (state.mode === "end") restart();
});
document.getElementById("help-close").addEventListener("click", () => {
  if (state.mode === "help") setMode("play");
});

// ---------- boot ----------

state = newExpedition(Number.isFinite(seedParam) ? seedParam : 1);
// A quiet handle for the maker's own playtests; the game never reads it.
window.__starchartState = () => state;
renderLog(hud, state);
if (shotName) {
  setMode("play");
  applyShot(state, shotName, {
    openSurveyFor,
    showEnd,
  });
  renderLog(hud, state);
  if (state.mode === "map") setMode("map");
  if (shotName === "end" && state.mode === "end") setMode("end");
} else {
  // Frame the title over the sector's closest pair of worlds.
  let pairMid = { x: 0, y: 260 };
  let pairD = Infinity;
  for (const a of state.sites) {
    for (const b of state.sites) {
      if (b.id <= a.id || (a.kind !== "planet" && b.kind !== "planet")) continue;
      const d = dist(a.x, a.y, b.x, b.y);
      if (d < pairD) {
        pairD = d;
        pairMid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      }
    }
  }
  state.titleCam = pairMid;
  state.camera.x = pairMid.x;
  state.camera.y = pairMid.y;
  state.camera.zoom = clamp(1050 / pairD, 0.5, 0.9);
  setMode("title");
}

let lastNow = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastNow) / 1000);
  lastNow = now;

  if (!state.shotMode) {
    handleKeys();
    if (state.mode === "title" && state.titleCam) {
      // A slow drift across the title backdrop worlds.
      state.camera.x = state.titleCam.x + Math.sin(now / 9000) * 60;
      state.camera.y = state.titleCam.y + Math.cos(now / 11000) * 40;
    }
    if (state.mode === "play" || state.mode === "survey") {
      state.time += dt;
      state.sol = Math.floor(state.time / SOL_SECONDS) + 1;
      updateFlight(dt);
      updateParticles(dt);
    }
  }

  const t = state.shotMode ? state.shotTime + now / 1000 : state.time;
  drawScene(ctx, state, t);
  if (state.mode !== "title" && state.mode !== "end" && state.mode !== "map") {
    updateHud(hud, state);
    drawMinimap(hud, state);
  }
  endFrame(input);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
