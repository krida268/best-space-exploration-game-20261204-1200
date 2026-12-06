// survey.js — scanning a site and spending what it offers. A finished scan
// charts the site and opens its survey; each action then trades time,
// minerals or hull for the things a longer expedition needs.

import { clamp } from "./rng.js";
import { chartedCount, HEART_UNLOCK } from "./world.js";
import { revealIntel } from "./route.js";

export const SCAN_SECONDS = 1.7;
export const ACTION_OXYGEN_COST = 2.5; // every survey action takes time

const KIND_LABELS = {
  planet: "Planet",
  station: "Derelict station",
  asteroids: "Asteroid field",
  comet: "Comet",
  pulsar: "Pulsar",
  wormhole: "Wormhole",
  blackhole: "Black hole",
  heart: "Anomaly",
};

// Advance an in-progress scan. Returns "done" on the frame it completes.
export function updateScan(state, helm, site, dt) {
  const scan = state.scan;
  if (!site || !helm.scan) {
    if (scan.site && scan.progress > 0) {
      scan.progress = clamp(scan.progress - dt / (SCAN_SECONDS * 1.5), 0, 1);
      if (scan.progress <= 0) {
        scan.site = null;
        return null;
      }
      return "fading";
    }
    scan.site = null;
    scan.progress = 0;
    return null;
  }
  if (site.kind === "heart" && !state.heartUnlocked) {
    scan.site = null;
    scan.progress = 0;
    return "sealed";
  }
  if (scan.site !== site) {
    scan.site = site;
    scan.progress = 0;
  }
  scan.progress = clamp(scan.progress + dt / SCAN_SECONDS, 0, 1);
  if (scan.progress >= 1) {
    scan.site = null;
    scan.progress = 0;
    return "done";
  }
  return "scanning";
}

// Chart a site: log the discovery, pay the first-scan data, unseal the Heart
// when the chart is deep enough. A fresh chart also resolves the nearest
// uncharted neighbour's character, so each discovery bends the next leg.
export function completeScan(state, site) {
  const first = !site.scanned;
  site.scanned = true;
  let gained = 0;
  let intel = [];
  if (first) {
    gained = 2 + site.ring;
    state.resources.data += gained;
    intel = revealIntel(state, 1);
  }
  const charted = chartedCount(state.sites);
  let unlockedNow = false;
  if (!state.heartUnlocked && charted >= HEART_UNLOCK) {
    state.heartUnlocked = true;
    unlockedNow = true;
  }
  return { first, gained, charted, unlockedNow, intel };
}

// The actions a site's survey offers, with live costs and availability.
export function surveyActions(state, site) {
  const res = state.resources;
  const actions = [];
  if (site.mineralsLeft > 0) {
    actions.push({
      id: "mine",
      label: "Mine minerals",
      cost: site.hazard === "rocks" ? "risk: hull scrapes" : site.hazard === "heat" ? "risk: heat" : "takes time",
      enabled: true,
    });
  }
  if (site.dataLeft > 0) {
    actions.push({
      id: "study",
      label: "Study for data",
      cost: site.hazard === "pulse" ? "risk: air drain" : "takes time",
      enabled: true,
    });
  }
  if (site.fuelCache > 0) {
    actions.push({
      id: "cache",
      label: "Draw fuel cache",
      cost: "free · " + Math.round(site.fuelCache) + " fuel left",
      enabled: res.fuel < 100,
    });
  }
  if (site.services || site.kind === "planet") {
    actions.push({
      id: "refuel",
      label: "Refuel +30",
      cost: "costs 4 minerals",
      enabled: res.minerals >= 4 && res.fuel < 100,
    });
  }
  if (site.services) {
    actions.push({
      id: "repair",
      label: "Repair hull +25",
      cost: "costs 5 minerals",
      enabled: res.minerals >= 5 && res.hull < 100,
    });
  }
  if (site.breathable) {
    actions.push({
      id: "air",
      label: "Replenish air",
      cost: "free · fills oxygen",
      enabled: res.oxygen < 100,
    });
  }
  return actions;
}

// Apply one survey action. Returns { text, warn } for the log, or null when
// the action could not be taken.
export function applyAction(state, site, actionId, rng) {
  const res = state.resources;
  const spendTime = () => {
    res.oxygen = clamp(res.oxygen - ACTION_OXYGEN_COST, 0, 100);
  };

  if (actionId === "mine" && site.mineralsLeft > 0) {
    const take = Math.min(site.mineralsLeft, 2 + Math.floor(rng() * 3));
    site.mineralsLeft -= take;
    site.mined += take;
    res.minerals += take;
    spendTime();
    let warn = false;
    let extra = "";
    if (site.hazard === "rocks" && rng() < 0.45) {
      res.hull = clamp(res.hull - 6, 0, 100);
      warn = true;
      extra = " A tumbling rock kissed the hull (-6).";
    }
    if (site.hazard === "heat" && rng() < 0.4) {
      res.hull = clamp(res.hull - 4, 0, 100);
      warn = true;
      extra = " The heat warped a panel (-4 hull).";
    }
    return { text: "mined " + take + " minerals at " + site.name + "." + extra, warn, floater: "+" + take + " ◆" };
  }

  if (actionId === "study" && site.dataLeft > 0) {
    const take = Math.min(site.dataLeft, 2 + Math.floor(rng() * 3));
    site.dataLeft -= take;
    site.studied += take;
    res.data += take;
    spendTime();
    let warn = false;
    let extra = "";
    if (site.hazard === "pulse") {
      res.oxygen = clamp(res.oxygen - 4, 0, 100);
      warn = true;
      extra = " The pulse sipped extra air (-4).";
    }
    if (site.hazard === "gravity" && rng() < 0.5) {
      res.hull = clamp(res.hull - 5, 0, 100);
      warn = true;
      extra = " Tidal stress creaked the frame (-5 hull).";
    }
    const intel = revealIntel(state, 1);
    if (intel.length) extra += " Long-range sweep resolved " + intel[0].name + ": " + intel[0].intel + ".";
    return { text: "studied " + site.name + " for " + take + " data." + extra, warn, floater: "+" + take + " ✦" };
  }

  if (actionId === "cache" && site.fuelCache > 0) {
    const take = Math.min(site.fuelCache, 100 - res.fuel);
    site.fuelCache -= take;
    res.fuel = clamp(res.fuel + take, 0, 100);
    spendTime();
    return { text: "drew " + Math.round(take) + " fuel from the cache at " + site.name + ".", warn: false, floater: "+" + Math.round(take) + " FUEL" };
  }

  if (actionId === "refuel" && res.minerals >= 4) {
    res.minerals -= 4;
    res.fuel = clamp(res.fuel + 30, 0, 100);
    spendTime();
    return { text: "refuelled at " + site.name + " (-4 minerals).", warn: false, floater: "+30 FUEL" };
  }

  if (actionId === "repair" && res.minerals >= 5) {
    res.minerals -= 5;
    res.hull = clamp(res.hull + 25, 0, 100);
    spendTime();
    return { text: "patched the hull at " + site.name + " (-5 minerals).", warn: false, floater: "+25 HULL" };
  }

  if (actionId === "air" && site.breathable) {
    res.oxygen = 100;
    return { text: "filled the air tanks at " + site.name + ".", warn: false, floater: "AIR FULL" };
  }

  return null;
}

export function kindLabel(site) {
  const base = KIND_LABELS[site.kind] || "Site";
  if (site.kind === "planet") return base + " · " + site.flavor + " world";
  return base;
}

// Fill the survey panel DOM for a site and wire its buttons.
export function openSurvey(state, site, els, onAction, onClose) {
  els.name.textContent = site.name;
  els.type.textContent = kindLabel(site) + " · ring " + site.ring;
  els.finding.textContent = site.finding;

  els.yields.innerHTML = "";
  const chips = [];
  if (site.mineralsLeft > 0) chips.push("◆ " + site.mineralsLeft + " minerals to mine");
  if (site.dataLeft > 0) chips.push("✦ " + site.dataLeft + " data to study");
  if (site.fuelCache > 0) chips.push("Fuel cache " + Math.round(site.fuelCache));
  if (site.breathable) chips.push("Breathable air");
  if (site.services) chips.push("Refuel + repair dock");
  if (site.hazard) chips.push("Hazard: " + site.hazard);
  const nextIntel = state.sites.find((s) => s.intel && !s.scanned);
  if (nextIntel) chips.push("Intel: " + nextIntel.name + " — " + nextIntel.intel);
  if (chips.length === 0) chips.push("Nothing left to take");
  for (const text of chips) {
    const chip = document.createElement("span");
    chip.className = "yield-chip";
    chip.textContent = text;
    els.yields.appendChild(chip);
  }

  els.actions.innerHTML = "";
  surveyActions(state, site).forEach((action, index) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.disabled = !action.enabled;
    btn.textContent = (index + 1) + " · " + action.label;
    const cost = document.createElement("span");
    cost.className = "cost";
    cost.textContent = action.cost;
    btn.appendChild(cost);
    btn.addEventListener("click", () => onAction(action.id));
    els.actions.appendChild(btn);
  });

  els.note.textContent = "Keys 1–6 choose an action. Each action passes time — oxygen slips by " + ACTION_OXYGEN_COST + ".";
  els.close.onclick = onClose;
  els.panel.classList.remove("hidden");
}

export function closeSurvey(els) {
  els.panel.classList.add("hidden");
}
