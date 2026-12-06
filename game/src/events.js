// events.js — the sector pushes back: solar wind, meteor drift, signal
// echoes, and the supply caches that reward a captain who detours.

import { clamp, dist, range, pick, TAU } from "./rng.js";
import { CACHE_KINDS, SECTOR_RADIUS } from "./world.js";
import { revealIntel } from "./route.js";

const EVENT_GAP_MIN = 34;
const EVENT_GAP_MAX = 58;

export function createEventDirector(rng) {
  return {
    nextAt: range(rng, 26, 40),
    wind: null,
    meteors: [],
    banner: null,
  };
}

function startSolarWind(state, director) {
  const a = range(state.rng, 0, TAU);
  director.wind = { angle: a, until: state.time + 14, strength: 46 };
  return {
    text: "a solar wind rose astern — free speed for captains who ride it.",
    toast: "Solar wind rising — ride it outward",
    warn: false,
  };
}

function startMeteorDrift(state, director) {
  const base = range(state.rng, 0, TAU);
  director.meteors = [];
  for (let i = 0; i < 7; i++) {
    const a = base + range(state.rng, -0.5, 0.5);
    const r = range(state.rng, 260, 520);
    director.meteors.push({
      x: state.ship.x + Math.cos(a) * r,
      y: state.ship.y + Math.sin(a) * r,
      vx: range(state.rng, -26, 26),
      vy: range(state.rng, -26, 26),
      size: range(state.rng, 7, 14),
      spin: range(state.rng, 0, TAU),
      taken: false,
    });
  }
  return {
    text: "a meteor drift crossed the bow — ore for the quick, dents for the careless.",
    toast: "Meteor drift — scoop ore, mind your speed",
    warn: true,
  };
}

function startSignalEcho(state) {
  const revealed = revealIntel(state, 1);
  state.resources.data += 2;
  if (revealed.length) {
    return {
      text: "a signal echo resolved " + revealed[0].name + ": " + revealed[0].intel + ". +2 data",
      toast: "Signal echo: " + revealed[0].name + " — " + revealed[0].intel,
      warn: false,
    };
  }
  return {
    text: "a signal echo faded into static. +2 data",
    toast: "Signal echo logged (+2 data)",
    warn: false,
  };
}

export function updateEvents(state, dt, announce) {
  const director = state.events;
  if (!director) return;

  if (director.wind && state.time > director.wind.until) director.wind = null;
  if (director.wind) {
    const push = director.wind.strength * dt;
    state.ship.vx += Math.cos(director.wind.angle) * push;
    state.ship.vy += Math.sin(director.wind.angle) * push;
  }

  for (const meteor of director.meteors) {
    if (meteor.taken) continue;
    meteor.x += meteor.vx * dt;
    meteor.y += meteor.vy * dt;
    meteor.spin += dt * 1.4;
    const d = dist(state.ship.x, state.ship.y, meteor.x, meteor.y);
    if (d < meteor.size + 22) {
      meteor.taken = true;
      if (state.shipSpeed > 190) {
        state.resources.hull = clamp(state.resources.hull - 5, 0, 100);
        announce({ text: "clipped a meteor at speed (-5 hull).", toast: "Meteor clip — hull -5", warn: true, kind: "meteor-hit", x: meteor.x, y: meteor.y });
      } else {
        state.resources.minerals += 2;
        announce({ text: "scooped ore from the meteor drift (+2 minerals).", toast: "Ore scooped (+2 minerals)", warn: false, kind: "meteor-ore", x: meteor.x, y: meteor.y });
      }
    }
  }
  director.meteors = director.meteors.filter((m) => !m.taken && dist(state.ship.x, state.ship.y, m.x, m.y) < 1600);

  if (state.time >= director.nextAt && state.mode === "play") {
    director.nextAt = state.time + range(state.rng, EVENT_GAP_MIN, EVENT_GAP_MAX);
    const roll = state.rng();
    const event = roll < 0.38 ? startSolarWind(state, director) : roll < 0.72 ? startMeteorDrift(state, director) : startSignalEcho(state);
    announce({ ...event, kind: "sector-event", x: state.ship.x, y: state.ship.y });
  }
}

// Caches drift slowly and answer a gentle scoop: fly through one slowly
// enough to catch it, and another canister is lost somewhere else.
export function updateCaches(state, dt, announce) {
  for (const cache of state.caches) {
    if (cache.taken) continue;
    cache.x += cache.vx * dt;
    cache.y += cache.vy * dt;
    cache.spin += dt * 0.9;
    const r = Math.hypot(cache.x, cache.y);
    if (r > SECTOR_RADIUS - 200) {
      cache.vx *= -0.6;
      cache.vy *= -0.6;
      cache.x *= (SECTOR_RADIUS - 220) / r;
      cache.y *= (SECTOR_RADIUS - 220) / r;
    }
    if (dist(state.ship.x, state.ship.y, cache.x, cache.y) < 46) {
      cache.taken = true;
      const spec = CACHE_KINDS[cache.kind];
      const res = state.resources;
      if (cache.kind === "fuel") res.fuel = clamp(res.fuel + spec.amount, 0, 100);
      if (cache.kind === "minerals") res.minerals += spec.amount;
      if (cache.kind === "oxygen") res.oxygen = clamp(res.oxygen + spec.amount, 0, 100);
      if (cache.kind === "hull") res.hull = clamp(res.hull + spec.amount, 0, 100);
      announce({
        text: "scooped a drifting " + spec.label.toLowerCase() + " (+" + spec.amount + ").",
        toast: spec.label + " +" + spec.amount,
        warn: false,
        kind: "cache",
        x: cache.x,
        y: cache.y,
        color: spec.color,
      });
      respawnCache(state, cache);
    }
  }
}

function respawnCache(state, cache) {
  const a = range(state.rng, 0, TAU);
  const r = range(state.rng, 1200, 4600);
  cache.kind = pick(state.rng, ["fuel", "minerals", "oxygen", "hull"]);
  cache.x = Math.cos(a) * r;
  cache.y = Math.sin(a) * r;
  cache.vx = range(state.rng, -12, 12);
  cache.vy = range(state.rng, -12, 12);
  cache.taken = false;
}
