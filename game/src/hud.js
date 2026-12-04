// hud.js — the bridge console: resource bars with big figures, the
// expedition objective, the discovery log, and the sector minimap.

import { TAU, clamp, dist } from "./rng.js";
import { SECTOR_RADIUS, chartedCount, HEART_UNLOCK } from "./world.js";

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
  const charted = chartedCount(state.sites);
  if (state.heartUnlocked) return "The Heart of the Unlit is open — fly to the sector's far edge and scan it.";
  const left = HEART_UNLOCK - charted;
  return "Chart " + left + " more site" + (left === 1 ? "" : "s") + " to unlock the Heart of the Unlit.";
}

export function updateHud(hud, state) {
  const res = state.resources;
  setBar(hud.fuel, hud.fuelNum, hud.fuelRow, res.fuel, 18);
  setBar(hud.oxygen, hud.oxygenNum, hud.oxygenRow, res.oxygen, 22);
  setBar(hud.hull, hud.hullNum, hud.hullRow, res.hull, 30);
  hud.minerals.textContent = String(Math.floor(res.minerals));
  hud.data.textContent = String(Math.floor(res.data));
  hud.charted.textContent = chartedCount(state.sites) + "/" + state.sites.length;
  hud.objective.textContent = objectiveLine(state);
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

  for (const site of state.sites) {
    const x = cx + site.x * scale;
    const y = cx + site.y * scale;
    ctx.fillStyle = site.scanned ? "#7cf2d3" : site.kind === "heart" ? "#ffe98a" : "#ffd23c";
    ctx.beginPath();
    ctx.arc(x, y, site.kind === "heart" ? 4 : 3, 0, TAU);
    ctx.fill();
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
