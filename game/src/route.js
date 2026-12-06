// route.js — the chart table's route planner: it chains the next useful
// sites into legs, prices each leg in fuel, and warns the captain before
// a burn strands the Meridian beyond reach of a refuel.

import { dist } from "./rng.js";
import { heartSite } from "./world.js";

// Fuel model fitted to the drive: a fixed spin-up and braking cost plus a
// per-unit cruise cost. Close enough that planning with it beats guessing.
const LEG_FIXED_FUEL = 5;
const LEG_FUEL_PER_UNIT = 0.0075;

export function fuelForLeg(distance) {
  return Math.round(LEG_FIXED_FUEL + Math.max(0, distance) * LEG_FUEL_PER_UNIT);
}

export function scanGapTo(site, x, y) {
  return Math.max(0, dist(x, y, site.x, site.y) - site.radius - 120);
}

// A site can put fuel back in the tanks if it holds a cache, or if a
// refuel there is actually payable: each +30 costs 4 minerals and can be
// bought again, and minerals still in the site's ground count toward
// the price. A dock with nothing to pay with restores nothing.
export function canRefuelAt(state, site) {
  if (site.fuelCache > 0) return true;
  if (!site.services && site.kind !== "planet") return false;
  return state.resources.minerals + site.mineralsLeft >= 4;
}

// Fuel one stop at this site truly restores: the cache draw, plus every
// 4-mineral refuel the captain can pay for, never past a full tank.
export function refuelYieldAt(state, site, fuelLeft) {
  let room = Math.max(0, 100 - fuelLeft);
  let gained = 0;
  if (site.fuelCache > 0) {
    const draw = Math.min(site.fuelCache, room);
    gained += draw;
    room -= draw;
  }
  if (site.services || site.kind === "planet") {
    const payable = Math.floor((state.resources.minerals + site.mineralsLeft) / 4);
    gained += Math.min(room, payable * 30);
  }
  return gained;
}

export function nearestRefuelSite(state, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const site of state.sites) {
    if (!canRefuelAt(state, site)) continue;
    const d = dist(x, y, site.x, site.y);
    if (d < bestD) {
      bestD = d;
      best = site;
    }
  }
  return best;
}

// Fuel left over after flying to the nearest refuel: the number that
// decides whether the next burn is brave or foolish.
export function returnMargin(state) {
  const haven = nearestRefuelSite(state, state.ship.x, state.ship.y);
  if (!haven) return { haven: null, need: Infinity, margin: -Infinity, safe: false };
  const need = fuelForLeg(scanGapTo(haven, state.ship.x, state.ship.y));
  const margin = Math.round(state.resources.fuel - need);
  return { haven, need, margin, safe: margin >= 0 };
}

function nearestFrom(sites, x, y, skip) {
  let best = null;
  let bestD = Infinity;
  for (const site of sites) {
    if (skip.has(site.id)) continue;
    const d = dist(x, y, site.x, site.y);
    if (d < bestD) {
      bestD = d;
      best = site;
    }
  }
  return best;
}

// Chain up to three uncharted legs, then the Heart. When the tanks cannot
// cover the chain, splice in the nearest refuel stop before the dry leg.
export function planRoute(state) {
  const heart = heartSite(state.sites);
  const uncharted = state.sites.filter((s) => !s.scanned && s.kind !== "heart");
  const legs = [];
  const visited = new Set();
  let x = state.ship.x;
  let y = state.ship.y;
  let fuelLeft = state.resources.fuel;
  let totalFuel = 0;
  let refuelStops = 0;

  const pushLeg = (site, kind) => {
    const gap = scanGapTo(site, x, y);
    const fuel = fuelForLeg(gap);
    legs.push({ site, kind, gap: Math.round(gap), fuel });
    totalFuel += fuel;
    fuelLeft -= fuel;
    x = site.x;
    y = site.y;
    visited.add(site.id);
    if (kind === "refuel") {
      fuelLeft = Math.min(100, fuelLeft + refuelYieldAt(state, site, fuelLeft));
      refuelStops += 1;
    }
  };

  const maxSurveyLegs = state.heartUnlocked ? 0 : 3;
  for (let i = 0; i < maxSurveyLegs; i++) {
    const next = nearestFrom(uncharted, x, y, visited);
    if (!next) break;
    // Splice refuel stops until the leg is covered; one stop may not be
    // enough when its yield is small, so allow up to three in a row.
    for (let splice = 0; splice < 3 && fuelForLeg(scanGapTo(next, x, y)) > fuelLeft; splice++) {
      const haven = nearestFrom(state.sites.filter((s) => canRefuelAt(state, s)), x, y, visited);
      if (!haven || haven === next) break;
      pushLeg(haven, "refuel");
    }
    pushLeg(next, "survey");
  }

  if (heart) {
    if (fuelForLeg(scanGapTo(heart, x, y)) > fuelLeft) {
      const haven = nearestFrom(state.sites.filter((s) => canRefuelAt(state, s)), x, y, visited);
      if (haven) pushLeg(haven, "refuel");
    }
    pushLeg(heart, "heart");
  }

  const surveyLegs = legs.filter((leg) => leg.kind === "survey");
  return {
    legs,
    totalFuel,
    refuelStops,
    feasible: fuelLeft >= -6,
    summary: summarizeRoute(legs, totalFuel),
    next: legs.length ? legs[0].site : null,
    surveyCount: surveyLegs.length,
  };
}

export function summarizeRoute(legs, totalFuel) {
  if (!legs.length) return "Route: chart complete";
  const names = legs.map((leg) => (leg.kind === "refuel" ? leg.site.name + " (fuel)" : leg.site.name));
  return "Route: " + names.join(" → ") + " · est. " + totalFuel + " fuel";
}

// What the chart knows about an uncharted site once intel is revealed:
// the tag that changes which leg a captain picks next.
export function intelTag(site) {
  if (!site || site.scanned) return null;
  if (site.hazard === "rocks") return "sharp rocks";
  if (site.hazard === "heat") return "heat hazard";
  if (site.hazard === "pulse") return "air-drinking pulse";
  if (site.hazard === "gravity") return "gravity well";
  if (site.fuelCache >= 20) return "big fuel cache";
  if (site.mineralsLeft >= 8) return "rich ore";
  if (site.dataLeft >= 5) return "deep data";
  if (site.breathable) return "breathable air";
  if (site.services) return "working dock";
  if (site.mineralsLeft <= 2 && site.dataLeft <= 2) return "lean pickings";
  return "quiet world";
}

export function revealIntel(state, count) {
  const revealed = [];
  const candidates = state.sites
    .filter((s) => !s.scanned && !s.intel && s.kind !== "heart")
    .sort((a, b) => dist(state.ship.x, state.ship.y, a.x, a.y) - dist(state.ship.x, state.ship.y, b.x, b.y));
  for (const site of candidates.slice(0, count)) {
    site.intel = intelTag(site);
    revealed.push(site);
  }
  return revealed;
}
