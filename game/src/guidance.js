// guidance.js — the captain's next useful move, stated plainly: the
// objective, the planned route with its fuel price, and the return margin
// that says whether the next burn is brave or foolish.
import { dist } from "./rng.js";
import { HEART_UNLOCK, chartedCount, heartSite, nearestUncharted } from "./world.js";
import { planRoute, returnMargin } from "./route.js";

export function firstLightSite(sites) {
  return sites.find((site) => site.firstLight) || sites.find((site) => site.ring === 1 && site.kind === "planet") || null;
}

export function scanGap(site, x, y) {
  if (!site) return Infinity;
  return Math.max(0, dist(x, y, site.x, site.y) - site.radius - 120);
}

export function routeWord(gap) {
  if (!Number.isFinite(gap)) return "no route";
  if (gap <= 0) return "inside the ring";
  if (gap < 90) return "almost in the ring";
  if (gap < 300) return "a short hop";
  if (gap < 950) return "one clean burn";
  if (gap < 2200) return "a planned leg";
  return "a deep run";
}

function openTarget(state) {
  if (state.heartUnlocked) return heartSite(state.sites);
  return nearestUncharted(state.sites, state.ship.x, state.ship.y, false);
}

export function guidanceFor(state) {
  const charted = chartedCount(state.sites);
  const target = openTarget(state);
  const gap = target ? scanGap(target, state.ship.x, state.ship.y) : Infinity;
  const left = Math.max(0, HEART_UNLOCK - charted);
  const routePlan = planRoute(state);
  const margin = returnMargin(state);
  let headline;
  let route;
  if (state.heartUnlocked) {
    headline = "The Heart is open — scan the light at the sector edge.";
    route = target ? "Heart route: " + Math.round(gap) + "u to its ring · " + routeWord(gap) : "Heart route: chart complete";
  } else if (charted === 0) {
    const first = firstLightSite(state.sites);
    headline = first ? "First light: reach " + first.name + " and hold E inside its ring." : "First light: follow the gold compass to the nearest world.";
    route = target ? "Next: " + target.name + " · " + Math.round(gap) + "u to scan range · " + routeWord(gap) : "Next: open the sector chart with M";
  } else {
    headline = "Chart " + left + " more site" + (left === 1 ? "" : "s") + " to unseal the Heart.";
    route = target ? "Nearest uncharted: " + target.name + " · " + Math.round(gap) + "u · " + routeWord(gap) : "Nearest uncharted: none in reach";
  }
  if (target && target.intel && !target.scanned) {
    route += " · intel: " + target.intel;
  }
  if (state.scan && state.scan.site) {
    route = "Scanning " + state.scan.site.name + " · " + Math.round(state.scan.progress * 100) + "%";
  }
  const marginText = margin.haven
    ? margin.safe
      ? "Return margin +" + margin.margin + " fuel via " + margin.haven.name
      : "STRANDED RISK — " + margin.haven.name + " needs " + margin.need + " fuel"
    : "No refuel in reach";
  return {
    charted,
    left,
    target,
    gap,
    headline,
    route,
    routePlan,
    margin,
    marginText,
    pips: Math.min(charted, HEART_UNLOCK),
    unlocked: state.heartUnlocked,
  };
}

export function milestoneText(charted, unlockedNow) {
  if (unlockedNow) return "Eight sites charted — the Heart of the Unlit stands open.";
  if (charted === 1) return "First light charted. The sector has a route now.";
  if (charted === 4) return "Half the seal is lit — four sites charted.";
  if (charted === 7) return "One site from the Heart. Choose the last burn carefully.";
  return null;
}

export function firstLightBrief(state) {
  const first = firstLightSite(state.sites);
  if (!first) return "Follow the gold compass to the nearest uncharted world.";
  const gap = Math.round(scanGap(first, state.ship.x, state.ship.y));
  return "First light: " + first.name + ", " + gap + "u to its scan ring. Hold E when the ring turns teal.";
}
