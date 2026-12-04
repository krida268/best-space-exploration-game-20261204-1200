// shots.js — deterministic scenes for the entry's screenshots. Each scene
// stages a real moment of the expedition — mid-flight with a scan running,
// a survey open, the sector chart, the final report — using the same state
// the game itself plays with, so every frame is the game's own render.

import { dist, clamp } from "./rng.js";

function stageLog(state, entries) {
  state.log = entries.map((e) => ({ sol: e[0], text: e[1], warn: Boolean(e[2]) }));
}

function stageResources(state, fuel, oxygen, hull, minerals, data) {
  state.resources = { fuel, oxygen, hull, minerals, data };
}

function markScanned(state, names) {
  for (const site of state.sites) {
    if (names.includes(site.name)) site.scanned = true;
  }
}

function exhaustTrail(state, count) {
  const ship = state.ship;
  for (let i = 0; i < count; i++) {
    const back = 16 + i * 9;
    state.particles.push({
      x: ship.x - Math.cos(ship.heading) * back + (i % 3 - 1) * 3,
      y: ship.y - Math.sin(ship.heading) * back + (i % 2) * 3,
      vx: -Math.cos(ship.heading) * 40,
      vy: -Math.sin(ship.heading) * 40,
      life: 0.9 - i * 0.05,
      maxLife: 0.9,
      size: 2.6 - i * 0.12,
      color: i < 4 ? "#ffd23c" : "#ff8a3c",
    });
  }
}

// The closest pair of sites with a planet in it: the cover frames both.
function closestPair(state) {
  let best = null;
  let bestD = Infinity;
  for (const a of state.sites) {
    for (const b of state.sites) {
      if (b.id <= a.id) continue;
      if (a.kind !== "planet" && b.kind !== "planet") continue;
      const d = dist(a.x, a.y, b.x, b.y);
      if (d < bestD) {
        bestD = d;
        best = [a, b];
      }
    }
  }
  return { pair: best, d: bestD };
}

function coverScene(state) {
  const { pair, d } = closestPair(state);
  const [a, b] = pair;
  const scanTarget = a.ringed ? a : b.ringed ? b : a.kind === "planet" ? a : b;
  const other = scanTarget === a ? b : a;
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  // The Meridian rides inside the scan ring, nose on the world she charts,
  // with the second world of the pair sharing the frame.
  const toward = Math.atan2(other.y - scanTarget.y, other.x - scanTarget.x);
  const ship = state.ship;
  ship.x = scanTarget.x + Math.cos(toward + 2.5) * (scanTarget.radius + 78);
  ship.y = scanTarget.y + Math.sin(toward + 2.5) * (scanTarget.radius + 78);
  ship.heading = Math.atan2(scanTarget.y - ship.y, scanTarget.x - ship.x);
  ship.vx = Math.cos(ship.heading) * 124;
  ship.vy = Math.sin(ship.heading) * 124;
  state.shipSpeed = 124;
  ship.flare = 0.85;
  ship.thrust = 0.85;
  state.camera.x = (mx + ship.x) / 2;
  state.camera.y = (my + ship.y) / 2;
  state.camera.zoom = clamp(1020 / d, 0.5, 0.95);
  state.scan.site = scanTarget;
  state.scan.progress = 0.62;
  state.sol = 9;
  state.time = 8 * 45 + 20;
  stageResources(state, 68, 81, 92, 17, 23);
  markScanned(state, ["Mirell", "Vesskar", "Thalune", "Pellume", "Hollow Lantern"]);
  stageLog(state, [
    [3, "surveyed Mirell — green rain forests, air sweet and free. +3 data"],
    [4, "mined 4 minerals at Vesskar's canyon walls."],
    [5, "drew 18 fuel from the cache at Pellume."],
    [7, "surveyed Hollow Lantern — the pumps still work. Refuelled (-4 minerals)."],
    [8, "the Shattered Choir scraped the hull (-6).", true],
    [9, "closing on " + scanTarget.name + " — scan under way."],
  ]);
  exhaustTrail(state, 10);
  state.floaters.push({ x: ship.x, y: ship.y - 60, text: "SCAN 62%", life: 2, maxLife: 2, color: "#7cf2d3" });
}

function surveyScene(state, hooks) {
  const site = state.sites.find((s) => s.name === "Qirath") || state.sites[0];
  const ship = state.ship;
  ship.x = site.x - site.radius - 95;
  ship.y = site.y + 55;
  ship.heading = Math.atan2(site.y - ship.y, site.x - ship.x);
  ship.vx = 0;
  ship.vy = 0;
  ship.flare = 0.15;
  state.camera.x = site.x - 40;
  state.camera.y = site.y + 30;
  state.camera.zoom = 0.92;
  state.sol = 14;
  state.time = 13 * 45 + 10;
  stageResources(state, 54, 63, 84, 21, 38);
  markScanned(state, ["Mirell", "Vesskar", "Thalune", "Pellume", "Hollow Lantern", "Cindervale", "Ondovar", "Qirath"]);
  state.heartUnlocked = true;
  stageLog(state, [
    [9, "surveyed Ondovar — a banded giant in a ring of ice. +4 data"],
    [11, "mined 5 minerals in Cindervale's lava braids."],
    [12, "repaired the hull at Hollow Lantern (-5 minerals)."],
    [13, "filled the air tanks at Thalune."],
    [14, "surveyed Qirath — crystal forests ring when struck. +5 data"],
  ]);
  hooks.openSurveyFor(site);
}

function mapScene(state) {
  const route = ["Mirell", "Thalune", "Vesskar", "Pellume", "Hollow Lantern", "Ondovar", "Cindervale"];
  markScanned(state, route);
  state.sol = 16;
  state.time = 15 * 45 + 5;
  stageResources(state, 47, 58, 79, 14, 41);
  state.trail = [{ x: 0, y: 260 }];
  for (const name of route) {
    const site = state.sites.find((s) => s.name === name);
    const last = state.trail[state.trail.length - 1];
    state.trail.push({ x: (last.x + site.x) / 2 + 90, y: (last.y + site.y) / 2 - 70 });
    state.trail.push({ x: site.x, y: site.y });
  }
  const cinder = state.sites.find((s) => s.name === "Cindervale");
  state.ship.x = cinder.x + 190;
  state.ship.y = cinder.y - 120;
  state.ship.heading = -0.5;
  state.mode = "map";
  stageLog(state, [
    [14, "surveyed Qirath — crystal forests ring when struck. +5 data"],
    [16, "charting the road outward — seven sites down."],
  ]);
}

function endScene(state, hooks) {
  markScanned(state, ["Mirell", "Vesskar", "Thalune", "Pellume", "Hollow Lantern", "Cindervale", "Ondovar", "The Shattered Choir", "Qirath", "Isolde", "Auriga Deep", "Heart of the Unlit"]);
  state.heartUnlocked = true;
  const heart = state.sites.find((s) => s.kind === "heart");
  state.ship.x = heart.x - heart.radius - 130;
  state.ship.y = heart.y + 90;
  state.ship.heading = Math.atan2(heart.y - state.ship.y, heart.x - state.ship.x);
  state.ship.flare = 0.25;
  state.camera.x = heart.x - 60;
  state.camera.y = heart.y + 40;
  state.camera.zoom = 0.85;
  state.sol = 27;
  state.time = 26 * 45 + 30;
  stageResources(state, 34, 57, 78, 12, 64);
  stageLog(state, [
    [18, "surveyed the Shattered Choir — rich rock, sharp edges. +3 data"],
    [21, "surveyed Isolde — something geometric glints under the ice. +5 data"],
    [24, "rode the Two Doors across the sector (-3 hull)."],
    [26, "filled the air tanks at Auriga Deep, the last kind shore."],
    [27, "surveyed the Heart of the Unlit. The chart is whole. +12 data"],
  ]);
  hooks.showEnd(true, "The Meridian came home with a chart of the whole dark — and the light at its heart, named at last.");
}

export function applyShot(state, shot, hooks) {
  state.shotMode = true;
  if (shot === "survey") surveyScene(state, hooks);
  else if (shot === "map") mapScene(state);
  else if (shot === "end") endScene(state, hooks);
  else coverScene(state);
  state.shotTime = 12.4;
}
