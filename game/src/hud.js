// hud.js — the bridge console: resource bars with big figures, the
// expedition objective, the discovery log, and the sector minimap.

import { TAU, clamp, dist } from "./rng.js";
import { SECTOR_RADIUS, chartedCount, HEART_UNLOCK, heartSite } from "./world.js";
import { guidanceFor } from "./guidance.js";

export function grabHud() {
  return {
    root: document.getElementById("hud"),
    fuel: document.querySelector("#res-fuel .res-fill"),
    fuelNum: document.querySelector("#res-fuel .res-num"),
    fuelRow: document.getElementById("res-fuel"),
    oxygen: document.querySelector("#res-oxygen .res-fill"),
    oxygenNum: document.querySelector("#res-oxygen .res-num"),
    oxygenRow: document.getElementById("res-oxygen"),
    hull: document.querySelector("#res-hull .res-fill"),
    hullNum: document.querySelector("#res-hull .res-num"),
    hullRow: document.getElementById("res-hull"),
    minerals: document.getElementById("count-minerals"),
    data: document.getElementById("count-data"),
    charted: document.getElementById("count-charted"),
    objective: document.getElementById("objective-text"),
    route: document.getElementById("objective-route"),
    plan: document.getElementById("objective-plan"),
    margin: document.getElementById("objective-margin"),
    pips: document.getElementById("heart-pips"),
    sol: document.getElementById("sol-clock"),
    logList: document.getElementById("log-list"),
    prompt: document.getElementById("prompt"),
    toast: document.getElementById("toast"),
    minimap: document.getElementById("minimap"),
  };
}

function setBar(fill, num, row, value, lowAt) {
  fill.style.width = clamp(value, 0, 100) + "%";
  num.textContent = String(Math.round(value));
  row.classList.toggle("low", value <= lowAt);
}

export function objectiveLine(state) {
  return guidanceFor(state).headline;
}

function renderHeartPips(hud, guide) {
  if (!hud.pips) return;
  hud.pips.innerHTML = "";
  for (let i = 0; i < HEART_UNLOCK; i++) {
    const pip = document.createElement("span");
    pip.className = "heart-pip" + (i < guide.pips ? " lit" : "") + (guide.unlocked ? " open" : "");
    hud.pips.appendChild(pip);
  }
}

export function updateHud(hud, state) {
  const res = state.resources;
  setBar(hud.fuel, hud.fuelNum, hud.fuelRow, res.fuel, 18);
  setBar(hud.oxygen, hud.oxygenNum, hud.oxygenRow, res.oxygen, 22);
  setBar(hud.hull, hud.hullNum, hud.hullRow, res.hull, 30);
  hud.minerals.textContent = String(Math.floor(res.minerals));
  hud.data.textContent = String(Math.floor(res.data));
  hud.charted.textContent = chartedCount(state.sites) + "/" + state.sites.length;
  const guide = guidanceFor(state);
  hud.objective.textContent = guide.headline;
  if (hud.route) hud.route.textContent = guide.route;
  if (hud.plan) hud.plan.textContent = guide.routePlan.summary;
  if (hud.margin) {
    hud.margin.textContent = guide.marginText;
    hud.margin.classList.toggle("risk", !guide.margin.safe);
  }
  renderHeartPips(hud, guide);
  hud.sol.textContent = "SOL " + state.sol + " · " + Math.round(state.shipSpeed) + " u/s";
}

export function showPrompt(hud, text) {
  if (text) {
    hud.prompt.textContent = text;
    hud.prompt.classList.remove("hidden");
  } else {
    hud.prompt.classList.add("hidden");
  }
}

export function showToast(hud, text) {
  hud.toast.textContent = text;
  hud.toast.classList.remove("hidden");
}

export function hideToast(hud) {
  hud.toast.classList.add("hidden");
}

// The log keeps the newest entries on top, capped so the panel stays tidy.
export function renderLog(hud, state) {
  hud.logList.innerHTML = "";
  const entries = state.log.slice(-6).reverse();
  for (const entry of entries) {
    const li = document.createElement("li");
    if (entry.warn) li.className = "warn";
    const sol = document.createElement("span");
    sol.className = "sol";
    sol.textContent = "Sol " + entry.sol + " — ";
    li.appendChild(sol);
    li.appendChild(document.createTextNode(entry.text));
    hud.logList.appendChild(li);
  }
}

export function drawMinimap(hud, state) {
  const canvas = hud.minimap;
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const cx = w / 2;
  const scale = (w / 2 - 6) / SECTOR_RADIUS;
  ctx.clearRect(0, 0, w, w);
  ctx.fillStyle = "rgba(6,10,24,0.9)";
  ctx.beginPath();
  ctx.arc(cx, cx, w / 2 - 2, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "rgba(140,170,255,0.4)";
  ctx.stroke();

  const guide = guidanceFor(state);
  // The planned route, leg by leg, so the minimap reads as an itinerary.
  if (guide.routePlan.legs.length) {
    ctx.strokeStyle = guide.unlocked ? "rgba(255,233,138,0.85)" : "rgba(255,210,60,0.7)";
    ctx.lineWidth = 1.7;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(cx + state.ship.x * scale, cx + state.ship.y * scale);
    for (const leg of guide.routePlan.legs) {
      ctx.lineTo(cx + leg.site.x * scale, cx + leg.site.y * scale);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    for (const leg of guide.routePlan.legs) {
      ctx.fillStyle = leg.kind === "refuel" ? "#7cf2d3" : leg.kind === "heart" ? "#ffe98a" : "#ffd23c";
      ctx.beginPath();
      ctx.arc(cx + leg.site.x * scale, cx + leg.site.y * scale, 2.2, 0, TAU);
      ctx.fill();
    }
  }

  // Drifting caches as small diamonds worth a detour.
  for (const cache of state.caches || []) {
    if (cache.taken) continue;
    const x = cx + cache.x * scale;
    const y = cx + cache.y * scale;
    ctx.fillStyle = "#ffffff";
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-2, -2, 4, 4);
    ctx.restore();
  }

  for (const site of state.sites) {
    const x = cx + site.x * scale;
    const y = cx + site.y * scale;
    ctx.fillStyle = site.scanned ? "#7cf2d3" : site.kind === "heart" ? "#ffe98a" : "#ffd23c";
    ctx.beginPath();
    ctx.arc(x, y, site.kind === "heart" ? 4 : 3, 0, TAU);
    ctx.fill();
    if (site.firstLight && !site.scanned) {
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(x, y, 6.5, 0, TAU);
      ctx.stroke();
    }
  }

  const heart = heartSite(state.sites);
  if (heart) {
    const hx = cx + heart.x * scale;
    const hy = cx + heart.y * scale;
    ctx.strokeStyle = state.heartUnlocked ? "rgba(255,233,138,0.9)" : "rgba(255,233,138,0.35)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(hx, hy, 7 + Math.sin(state.time * 3) * 1.4, 0, TAU);
    ctx.stroke();
  }

  const door = state.sites.find((s) => s.kind === "wormhole");
  if (door) {
    ctx.fillStyle = "#7cf2d3";
    ctx.beginPath();
    ctx.arc(cx + door.twinX * scale, cx + door.twinY * scale, 2.6, 0, TAU);
    ctx.fill();
  }

  // Viewport window and the ship herself.
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 1;
  ctx.strokeRect(
    cx + (state.camera.x - 640) * scale,
    cx + (state.camera.y - 360) * scale,
    1280 * scale,
    720 * scale
  );
  const sx = cx + state.ship.x * scale;
  const sy = cx + state.ship.y * scale;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(state.ship.heading);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(-4, -3.4);
  ctx.lineTo(-2.4, 0);
  ctx.lineTo(-4, 3.4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// Distance readout used by prompts: nearest site inside scan range.
export function siteInScanRange(state) {
  let best = null;
  let bestD = Infinity;
  for (const site of state.sites) {
    const d = dist(state.ship.x, state.ship.y, site.x, site.y);
    if (d < site.radius + 120 && d < bestD) {
      best = site;
      bestD = d;
    }
  }
  return best;
}
