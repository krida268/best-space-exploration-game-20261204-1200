// world.js — builds the Unlit Reaches: sixteen chartable sites laid out in
// rings around the entry beacon, richer the further out they sit, plus the
// nebula tints, star layers and drifting supply caches the captain chases.

import { makeRng, range, intRange, pick, TAU } from "./rng.js";

export const SECTOR_RADIUS = 5400;
export const HEART_UNLOCK = 8;
export const SOL_SECONDS = 45;

// The fixed cast of the sector. Positions are seeded per expedition, but
// names, kinds and characters are the game's own.
const SITE_CAST = [
  { name: "Mirell", kind: "planet", flavor: "verdant", ring: 1,
    finding: "Rain forests breathe under a green-gold sky. The air is sweet and free for the taking.",
    minerals: 3, data: 2, breathable: true },
  { name: "Vesskar", kind: "planet", flavor: "desert", ring: 1,
    finding: "Dune seas roll to a copper horizon. Old prospectors scratched ore from the canyon walls.",
    minerals: 5, data: 1 },
  { name: "Thalune", kind: "planet", flavor: "ocean", ring: 1,
    finding: "One endless ocean, breathing in slow tides. Algae mats sweeten the air above the waves.",
    minerals: 2, data: 3, breathable: true },
  { name: "Pellume", kind: "planet", flavor: "ice", ring: 1,
    finding: "A quiet snowball of a world. Water ice glitters in every crater; the cold keeps its secrets.",
    minerals: 3, data: 2, fuelCache: 18 },
  { name: "Hollow Lantern", kind: "station", flavor: "station", ring: 2,
    finding: "A derelict waystation, its docking lights still blinking on reserve power. The pumps work. The crew is long gone.",
    minerals: 0, data: 2, breathable: true, services: true },
  { name: "Cindervale", kind: "planet", flavor: "volcanic", ring: 2,
    finding: "Rivers of lava braid black plains. Rich ore veins, if the heat lets you work them.",
    minerals: 7, data: 2, hazard: "heat" },
  { name: "Ondovar", kind: "planet", flavor: "gas", ring: 2, ringed: true,
    finding: "A banded giant wearing a bright ring of ice. Skimming its upper air could fill a tank — for a price in minerals traded to its moons.",
    minerals: 4, data: 4, fuelCache: 26 },
  { name: "The Shattered Choir", kind: "asteroids", flavor: "asteroids", ring: 2,
    finding: "A broken world, still humming in a thousand tumbling voices. Rich rock, sharp edges.",
    minerals: 9, data: 1, hazard: "rocks" },
  { name: "Comet Veyl", kind: "comet", flavor: "comet", ring: 3,
    finding: "A bright wanderer dragging a tail of frozen gas. Catch it gently and it pays in rare minerals.",
    minerals: 8, data: 3, fuelCache: 14 },
  { name: "Isolde", kind: "planet", flavor: "ice", ring: 3,
    finding: "Auroras crown a frozen ocean. Something geometric glints beneath the ice, far below.",
    minerals: 5, data: 5, fuelCache: 20 },
  { name: "Qirath", kind: "planet", flavor: "crystal", ring: 3,
    finding: "Crystal forests refract the starlight into slow rainbows. The ground itself rings when struck.",
    minerals: 10, data: 5 },
  { name: "The Widow's Pulse", kind: "pulsar", flavor: "pulsar", ring: 3,
    finding: "A dead star sweeping the dark with twin beams. Its rhythm encodes more data than a library — and it drinks your air.",
    minerals: 0, data: 8, hazard: "pulse" },
  { name: "Auriga Deep", kind: "planet", flavor: "ocean", ring: 4,
    finding: "The farthest ocean in the Reaches, warm and generous. Sailors' charts call it the last kind shore.",
    minerals: 6, data: 5, breathable: true, fuelCache: 22 },
  { name: "The Two Doors", kind: "wormhole", flavor: "wormhole", ring: 4,
    finding: "Two mouths of one folded road. Step through one door and the far side of the sector is a single breath away.",
    minerals: 0, data: 4, hazard: "door" },
  { name: "Maw of Sorrows", kind: "blackhole", flavor: "blackhole", ring: 4,
    finding: "Gravity with an appetite. Its accretion fire is beautiful, valuable to study, and very hard to leave.",
    minerals: 4, data: 9, hazard: "gravity" },
  { name: "Heart of the Unlit", kind: "heart", flavor: "heart", ring: 4,
    finding: "The thing every chart in the Reaches was quietly pointing at: a slow, patient light at the edge of the dark.",
    minerals: 0, data: 12, locked: true },
];

const RING_BANDS = {
  1: [650, 1450],
  2: [1650, 2650],
  3: [2850, 3850],
  4: [4050, 5050],
};

export const ENTRY_BEACON = { x: 0, y: 260 };

function placeFirstLight(sites, rng) {
  const candidates = sites.filter((site) => site.ring === 1 && site.kind === "planet");
  if (candidates.length === 0) return;
  const chosen = pick(rng, candidates);
  const offsets = [];
  for (const side of [-1, 1]) {
    for (const dx of [255, 305, 355]) {
      for (const dy of [215, 250, 285]) {
        offsets.push({ x: ENTRY_BEACON.x + side * (dx + range(rng, -12, 12)), y: ENTRY_BEACON.y + dy + range(rng, -8, 8) });
      }
    }
  }
  let best = offsets[0];
  let bestScore = -Infinity;
  for (const spot of offsets) {
    const nearest = Math.min(...sites.filter((site) => site !== chosen).map((site) => Math.hypot(site.x - spot.x, site.y - spot.y)));
    const beaconGap = Math.hypot(spot.x - ENTRY_BEACON.x, spot.y - ENTRY_BEACON.y);
    const screenX = 640 + (spot.x - ENTRY_BEACON.x);
    const screenY = 360 + (spot.y - ENTRY_BEACON.y);
    let hudPenalty = 0;
    if (screenY > 625) hudPenalty += (screenY - 625) * 1.4;
    if (screenX < 340 && screenY > 585) hudPenalty += 90;
    if (screenX > 945 && screenY > 450) hudPenalty += 90;
    const score = Math.min(nearest, 760) - Math.abs(beaconGap - 470) * 0.18 - hudPenalty;
    if (score > bestScore) {
      bestScore = score;
      best = spot;
    }
  }
  chosen.x = best.x;
  chosen.y = best.y;
  chosen.homeX = best.x;
  chosen.homeY = best.y;
  chosen.firstLight = true;
}

// Planet body sizes and palette seeds per flavor, read by the renderer.
export const FLAVOR_ART = {
  verdant: { radius: 64, base: "#3fae6a", light: "#b9f2c0", dark: "#14532d", accent: "#e8d98a" },
  desert: { radius: 58, base: "#d98a3c", light: "#ffd9a0", dark: "#7a3d12", accent: "#b4551f" },
  ocean: { radius: 62, base: "#2f7fd0", light: "#aee3ff", dark: "#123a6e", accent: "#7cf2d3" },
  ice: { radius: 54, base: "#bfe3f5", light: "#ffffff", dark: "#5d84a8", accent: "#7cc4ff" },
  volcanic: { radius: 60, base: "#5a2d20", light: "#ff9a3c", dark: "#1c0d08", accent: "#ff5a2a" },
  gas: { radius: 92, base: "#c9a86a", light: "#f2e3bb", dark: "#6e4f22", accent: "#a87c4f" },
  crystal: { radius: 58, base: "#7a5fd0", light: "#d9c8ff", dark: "#2c1a5e", accent: "#ff9ad5" },
  station: { radius: 46, base: "#8fa3c8", light: "#e8ecf7", dark: "#2a3550", accent: "#ffd23c" },
  asteroids: { radius: 120, base: "#9a8a7a", light: "#d8cbb8", dark: "#3d332a", accent: "#ffd23c" },
  comet: { radius: 30, base: "#cfeeff", light: "#ffffff", dark: "#5d84a8", accent: "#7cf2d3" },
  pulsar: { radius: 26, base: "#e8ecf7", light: "#ffffff", dark: "#4a5a8a", accent: "#7cc4ff" },
  wormhole: { radius: 54, base: "#7cf2d3", light: "#eafff6", dark: "#0d4a3a", accent: "#ffd23c" },
  blackhole: { radius: 44, base: "#05050c", light: "#ffb36b", dark: "#000000", accent: "#ff7c4d" },
  heart: { radius: 70, base: "#ffe98a", light: "#fffbe8", dark: "#8a6a1d", accent: "#ff9ad5" },
};

// Moons give the big worlds a silhouette of their own: gas giants carry
// two, ocean and verdant worlds one, everything else flies bare.
function makeMoons(rng, cast) {
  if (cast.kind !== "planet") return [];
  const count = cast.flavor === "gas" ? 2 : cast.flavor === "ocean" || cast.flavor === "verdant" ? 1 : 0;
  const moons = [];
  for (let i = 0; i < count; i++) {
    moons.push({
      orbit: 1.55 + i * 0.5 + range(rng, 0, 0.18),
      size: range(rng, 0.13, 0.2),
      phase: range(rng, 0, TAU),
      speed: range(rng, 0.25, 0.5) * (rng() < 0.5 ? 1 : -1),
      tint: pick(rng, ["#d8cbb8", "#bfe3f5", "#e8d98a", "#c8b8e8"]),
    });
  }
  return moons;
}

function placeSites(rng) {
  const sites = [];
  const usedAngles = { 1: [], 2: [], 3: [], 4: [] };
  SITE_CAST.forEach((cast, i) => {
    const [lo, hi] = RING_BANDS[cast.ring];
    let angle = range(rng, 0, TAU);
    // Keep same-ring neighbours from crowding each other.
    for (let tries = 0; tries < 24; tries++) {
      const crowded = usedAngles[cast.ring].some((a) => Math.abs(a - angle) < 0.55);
      if (!crowded) break;
      angle = range(rng, 0, TAU);
    }
    usedAngles[cast.ring].push(angle);
    const r = range(rng, lo, hi);
    const art = FLAVOR_ART[cast.flavor];
    sites.push({
      id: i,
      name: cast.name,
      kind: cast.kind,
      flavor: cast.flavor,
      ring: cast.ring,
      finding: cast.finding,
      x: Math.cos(angle) * r,
      y: Math.sin(angle) * r,
      homeX: Math.cos(angle) * r,
      homeY: Math.sin(angle) * r,
      radius: art.radius,
      ringed: Boolean(cast.ringed),
      breathable: Boolean(cast.breathable),
      services: Boolean(cast.services),
      hazard: cast.hazard || null,
      locked: Boolean(cast.locked),
      mineralsLeft: cast.minerals,
      dataLeft: cast.data,
      fuelCache: cast.fuelCache || 0,
      scanned: false,
      mined: 0,
      studied: 0,
      intel: null,
      seed: intRange(rng, 1, 999999),
      orbitPhase: range(rng, 0, TAU),
      moons: makeMoons(rng, cast),
    });
  });
  placeFirstLight(sites, rng);
  // The wormhole's far door: a second mouth mirrored across the sector.
  const door = sites.find((s) => s.kind === "wormhole");
  door.twinX = -door.x * 0.82;
  door.twinY = -door.y * 0.82;
  return sites;
}

function placeNebulae(rng) {
  const tints = [
    "rgba(88, 60, 180, 0.20)",
    "rgba(30, 110, 160, 0.18)",
    "rgba(170, 60, 110, 0.14)",
    "rgba(40, 140, 120, 0.15)",
    "rgba(200, 130, 50, 0.12)",
  ];
  const nebulae = [];
  for (let i = 0; i < 9; i++) {
    nebulae.push({
      x: range(rng, -SECTOR_RADIUS, SECTOR_RADIUS),
      y: range(rng, -SECTOR_RADIUS, SECTOR_RADIUS),
      r: range(rng, 700, 1600),
      tint: pick(rng, tints),
    });
  }
  return nebulae;
}

// Three parallax star layers, generated once per expedition.
function placeStars(rng) {
  const layers = [];
  const specs = [
    { count: 260, size: 1.1, parallax: 0.25, alpha: 0.55 },
    { count: 170, size: 1.8, parallax: 0.5, alpha: 0.8 },
    { count: 90, size: 2.6, parallax: 0.8, alpha: 1 },
  ];
  for (const spec of specs) {
    const stars = [];
    for (let i = 0; i < spec.count; i++) {
      stars.push({
        x: range(rng, -2600, 2600),
        y: range(rng, -2600, 2600),
        tw: range(rng, 0, TAU),
        warm: rng() < 0.25,
      });
    }
    layers.push({ ...spec, stars });
  }
  return layers;
}

// Drifting supply caches: canisters some earlier captain lost, still
// tumbling through the dark. One always drifts on the road to first light
// so a new captain learns to scoop cargo in the first minute.
export const CACHE_KINDS = {
  fuel: { label: "FUEL CACHE", amount: 22, color: "#ffd23c" },
  minerals: { label: "ORE POD", amount: 5, color: "#ffb36b" },
  oxygen: { label: "AIR CANISTER", amount: 30, color: "#7cf2d3" },
  hull: { label: "PATCH KIT", amount: 18, color: "#9dff8a" },
};

export function placeCaches(rng, sites) {
  const caches = [];
  const first = sites.find((s) => s.firstLight);
  if (first) {
    caches.push({
      id: 0,
      kind: "fuel",
      x: ENTRY_BEACON.x + (first.x - ENTRY_BEACON.x) * 0.45,
      y: ENTRY_BEACON.y + (first.y - ENTRY_BEACON.y) * 0.45 + 60,
      vx: range(rng, -9, 9),
      vy: range(rng, -9, 9),
      spin: range(rng, 0, TAU),
      taken: false,
    });
  }
  for (let i = caches.length; i < 10; i++) {
    const a = range(rng, 0, TAU);
    const r = range(rng, 900, 4800);
    caches.push({
      id: i,
      kind: pick(rng, ["fuel", "minerals", "oxygen", "hull", "fuel", "minerals"]),
      x: Math.cos(a) * r,
      y: Math.sin(a) * r,
      vx: range(rng, -12, 12),
      vy: range(rng, -12, 12),
      spin: range(rng, 0, TAU),
      taken: false,
    });
  }
  return caches;
}

// A far-off galaxy smudge and a brighter nebula shoulder near the Heart,
// so the edge of the sector reads as somewhere, not just far.
function placeBackdrop(rng, sites) {
  const heart = sites.find((s) => s.kind === "heart");
  return {
    galaxy: { x: range(rng, -3200, 3200), y: range(rng, -3200, 3200), r: range(rng, 420, 640), tilt: range(rng, 0, TAU) },
    heartGlow: heart ? { x: heart.x, y: heart.y, r: 1500 } : null,
  };
}

export function generateSector(seed) {
  const rng = makeRng(seed);
  const sites = placeSites(rng);
  return {
    sites,
    nebulae: placeNebulae(rng),
    starLayers: placeStars(rng),
    caches: placeCaches(rng, sites),
    backdrop: placeBackdrop(rng, sites),
    seed,
  };
}

export function siteById(sites, id) {
  return sites.find((s) => s.id === id) || null;
}

export function heartSite(sites) {
  return sites.find((s) => s.kind === "heart") || null;
}

export function chartedCount(sites) {
  return sites.filter((s) => s.scanned).length;
}

// The nearest site the captain can usefully chase next, for guidance.
export function nearestUncharted(sites, x, y, includeLocked = false) {
  let best = null;
  let bestD = Infinity;
  for (const s of sites) {
    if (s.scanned) continue;
    if (s.locked && !includeLocked) continue;
    const dx = s.x - x;
    const dy = s.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}
