// shots.js — deterministic scenes for the entry's screenshots. Each scene
// stages a real moment of the expedition — mid-flight with a scan running,
// a survey open, the sector chart, the Heart approach — using the same
// state the game itself plays with, so every frame is the game's own render.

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

// A frozen burst of discovery sparks for the staged frames.
function burstStaged(state, x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + i * 0.37;
    const speed = 60 + (i % 5) * 26;
    state.particles.push({
      x: x + Math.cos(a) * 18,
      y: y + Math.sin(a) * 18,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      life: 0.85,
      maxLife: 0.85,
      size: 2.4,
      color,
    });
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

function framePoints(points) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const point of points) {
    minX = Math.min(minX, point.x - point.pad);
    minY = Math.min(minY, point.y - point.pad);
    maxX = Math.max(maxX, point.x + point.pad);
    maxY = Math.max(maxY, point.y + point.pad);
  }
  const width = Math.max(1, maxX - minX);
  const height = Math.max(1, maxY - minY);
  return {
    x: (minX + maxX) / 2,
    y: (minY + maxY) / 2,
    zoom: clamp(Math.min(1040 / width, 560 / height), 0.54, 0.98),
  };
}

function coverScene(state) {
  const { pair, d } = closestPair(state);
  const [a, b] = pair;
  const scanTarget = a.ringed ? a : b.ringed ? b : a.kind === "planet" ? a : b;
  const other = scanTarget === a ? b : a;
  const toward = Math.atan2(other.y - scanTarget.y, other.x - scanTarget.x);
  const ship = state.ship;
  const orbit = scanTarget.radius + 92;
  ship.x = scanTarget.x + Math.cos(toward - 0.68) * orbit;
  ship.y = scanTarget.y + Math.sin(toward - 0.68) * orbit;
  ship.heading = Math.atan2(scanTarget.y - ship.y, scanTarget.x - ship.x);
  ship.vx = Math.cos(ship.heading) * 196;
  ship.vy = Math.sin(ship.heading) * 196;
  state.shipSpeed = 196;
  ship.flare = 0.85;
  ship.thrust = 0.85;
  const framed = framePoints([
    { x: a.x, y: a.y, pad: a.radius + 170 },
    { x: b.x, y: b.y, pad: b.radius + 170 },
    { x: ship.x, y: ship.y, pad: 120 },
  ]);
  state.camera.x = framed.x + 88;
  state.camera.y = framed.y - 14;
  state.camera.zoom = Math.max(0.72, framed.zoom);
  state.scan.site = scanTarget;
  state.scan.progress = 0.62;
  state.sol = 9;
  state.time = 8 * 45 + 20;
  stageResources(state, 68, 81, 92, 17, 23);
  markScanned(state, ["Mirell", "Vesskar", "Thalune", "Pellume", "Hollow Lantern"]);
  // The scan target stays uncharted — the ring is closing on it now.
  scanTarget.scanned = false;
  // Intel already resolved on the neighbour, so the route reads as a choice.
  other.intel = other.name === "Qirath" ? "rich ore" : "deep data";
  // A drifting cache off the stern quarter, clear of the planet.
  state.caches = state.caches || [];
  state.caches.unshift({
    id: 99, kind: "fuel",
    x: ship.x + Math.cos(ship.heading + 2.35) * 185,
    y: ship.y + Math.sin(ship.heading + 2.35) * 185,
    vx: 4, vy: -3, spin: 1.2, taken: false,
  });
  // Solar wind astern, streaks visible.
  state.events.wind = { angle: ship.heading, until: state.time + 30, strength: 46 };
  // Engine ribbon behind the ship.
  state.ribbon = [];
  for (let i = 0; i < 20; i++) {
    state.ribbon.push({
      x: ship.x - Math.cos(ship.heading) * i * 11,
      y: ship.y - Math.sin(ship.heading) * i * 11 + Math.sin(i * 0.7) * 3,
    });
  }
  stageLog(state, [
    [3, "surveyed Vesskar — canyon walls that ring like bells. +3 data"],
    [5, "scooped a drifting fuel cache (+22)."],
    [6, "long-range sweep resolved " + other.name + ": " + other.intel + "."],
    [7, "surveyed Hollow Lantern — the pumps still work. Refuelled (-4 minerals)."],
    [8, "the Shattered Choir scraped the hull (-6).", true],
    [9, "a solar wind rose astern — riding it toward " + scanTarget.name + "."],
  ]);
  exhaustTrail(state, 10);
  state.shockwaves.push({ x: scanTarget.x, y: scanTarget.y, color: "#7cf2d3", radius: (scanTarget.radius + 120) * 0.62, maxRadius: scanTarget.radius + 190, speed: 260, life: 0.7, maxLife: 0.85 });
}

function surveyScene(state, hooks) {
  const site = state.sites.find((s) => s.name === "Qirath") || state.sites[0];
  const ship = state.ship;
  ship.x = site.x - site.radius - 95;
  ship.y = site.y + 35;
  ship.heading = Math.atan2(site.y - ship.y, site.x - ship.x);
  ship.vx = 0;
  ship.vy = 0;
  ship.flare = 0.15;
  state.camera.x = site.x - 190;
  state.camera.y = site.y + 10;
  state.camera.zoom = 0.98;
  state.sol = 14;
  state.time = 13 * 45 + 10;
  stageResources(state, 54, 63, 84, 21, 38);
  markScanned(state, ["Mirell", "Vesskar", "Thalune", "Pellume", "Hollow Lantern", "Cindervale", "Ondovar", "Qirath"]);
  state.heartUnlocked = true;
  const isolde = state.sites.find((s) => s.name === "Isolde");
  if (isolde) isolde.intel = "big fuel cache";
  const maw = state.sites.find((s) => s.name === "Maw of Sorrows");
  if (maw) maw.intel = "gravity well";
  stageLog(state, [
    [9, "surveyed Ondovar — a banded giant in a ring of ice. +4 data"],
    [11, "mined 5 minerals in Cindervale's lava braids."],
    [12, "long-range sweep resolved Isolde: big fuel cache."],
    [13, "filled the air tanks at Thalune."],
    [14, "surveyed Qirath — crystal forests ring when struck. +5 data"],
  ]);
  state.shockwaves.push({ x: site.x, y: site.y, color: "#7cf2d3", radius: site.radius + 70, maxRadius: site.radius + 180, speed: 260, life: 0.62, maxLife: 0.85 });
  state.floaters.push({ x: site.x, y: site.y - site.radius - 56, text: "+5 DATA", life: 1.8, maxLife: 1.8, color: "#7cf2d3" });
  hooks.openSurveyFor(site);
}

function mapScene(state) {
  const route = ["Mirell", "Thalune", "Vesskar", "Pellume", "Hollow Lantern", "Ondovar", "Cindervale"];
  markScanned(state, route);
  const qirath = state.sites.find((s) => s.name === "Qirath");
  if (qirath) qirath.intel = "rich ore";
  const isolde = state.sites.find((s) => s.name === "Isolde");
  if (isolde) isolde.intel = "big fuel cache";
  const widow = state.sites.find((s) => s.name === "The Widow's Pulse");
  if (widow) widow.intel = "air-drinking pulse";
  state.sol = 16;
  state.time = 15 * 45 + 5;
  stageResources(state, 47, 58, 79, 14, 41);
  state.trail = [{ x: 0, y: 260 }];
  for (const name of route) {
    const site = state.sites.find((s) => s.name === name);
    const last = state.trail[state.trail.length - 1];
    state.trail.push({ x: (last.x + site.x) / 2 + 35, y: (last.y + site.y) / 2 - 25 });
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

// The fourth frame: the final approach. The Heart fills the bow view, the
// scan ring is nearly closed, fuel is thin, and the route line ends here.
function endScene(state, hooks) {
  markScanned(state, ["Mirell", "Vesskar", "Thalune", "Pellume", "Hollow Lantern", "Cindervale", "Ondovar", "The Shattered Choir", "Qirath", "Isolde", "Auriga Deep"]);
  state.heartUnlocked = true;
  const heart = state.sites.find((s) => s.kind === "heart");
  const ship = state.ship;
  const toward = Math.atan2(-heart.y, -heart.x);
  const orbit = heart.radius + 118;
  ship.x = heart.x + Math.cos(toward - 0.42) * orbit;
  ship.y = heart.y + Math.sin(toward - 0.42) * orbit;
  ship.heading = Math.atan2(heart.y - ship.y, heart.x - ship.x);
  ship.vx = Math.cos(ship.heading) * 158;
  ship.vy = Math.sin(ship.heading) * 158;
  state.shipSpeed = 158;
  ship.flare = 0.9;
  ship.thrust = 0.9;
  state.camera.x = (ship.x + heart.x) / 2 + 60;
  state.camera.y = (ship.y + heart.y) / 2 - 20;
  state.camera.zoom = 0.94;
  state.scan.site = heart;
  state.scan.progress = 0.88;
  state.sol = 27;
  state.time = 26 * 45 + 30;
  stageResources(state, 24, 38, 71, 9, 57);
  state.ribbon = [];
  for (let i = 0; i < 22; i++) {
    state.ribbon.push({
      x: ship.x - Math.cos(ship.heading) * i * 12,
      y: ship.y - Math.sin(ship.heading) * i * 12 + Math.sin(i * 0.6) * 4,
    });
  }
  stageLog(state, [
    [18, "surveyed the Shattered Choir — rich rock, sharp edges. +3 data"],
    [21, "surveyed Isolde — something geometric glints under the ice. +5 data"],
    [24, "rode the Two Doors across the sector (-3 hull)."],
    [26, "scooped a drifting fuel cache (+22) — enough for the Heart."],
    [27, "the Heart fills the bow view. Scan at 88% — hold her steady."],
  ]);
  state.shockwaves.push({ x: heart.x, y: heart.y, color: "#ffe98a", radius: (heart.radius + 200) * 0.7, maxRadius: heart.radius + 220, speed: 300, life: 0.8, maxLife: 0.85 });
  state.floaters.push({ x: ship.x, y: ship.y - 62, text: "HEART SCAN 88%", life: 2, maxLife: 2, color: "#ffe98a" });
  burstStaged(state, heart.x, heart.y, "#ffe98a", 16);
  burstStaged(state, heart.x, heart.y, "#ffb36b", 10);
}

export function applyShot(state, shot, hooks) {
  state.shotMode = true;
  if (shot === "survey") surveyScene(state, hooks);
  else if (shot === "map") mapScene(state);
  else if (shot === "end") endScene(state, hooks);
  else coverScene(state);
  state.shotTime = 12.4;
}
