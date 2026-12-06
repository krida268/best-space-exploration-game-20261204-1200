// render.js — everything the captain sees through the viewport: parallax
// starfield and nebulae, each site drawn as a place worth reaching, the
// Meridian with her drive flare, scan rings, and the full sector chart.

import { makeRng, TAU, clamp } from "./rng.js";
import { CACHE_KINDS, FLAVOR_ART, SECTOR_RADIUS, heartSite } from "./world.js";
import { guidanceFor } from "./guidance.js";

export const VIEW_W = 1280;
export const VIEW_H = 720;

function worldToScreen(state, x, y) {
  const cam = state.camera;
  return {
    x: (x - cam.x) * cam.zoom + VIEW_W / 2,
    y: (y - cam.y) * cam.zoom + VIEW_H / 2,
  };
}

function onScreen(p, margin) {
  return p.x > -margin && p.x < VIEW_W + margin && p.y > -margin && p.y < VIEW_H + margin;
}

function drawAuroraVeils(ctx, state, t) {
  const cam = state.camera;
  const veils = [
    { y: 132, amp: 26, width: 16, color: "rgba(70,220,190,0.07)", speed: 0.10, drift: 0.018 },
    { y: 612, amp: 22, width: 14, color: "rgba(255,190,90,0.06)", speed: 0.13, drift: 0.025 },
    { y: 286, amp: 30, width: 10, color: "rgba(130,105,255,0.05)", speed: 0.07, drift: 0.011 },
  ];
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";
  for (const veil of veils) {
    ctx.strokeStyle = veil.color;
    ctx.shadowColor = veil.color;
    ctx.shadowBlur = 22;
    ctx.lineWidth = veil.width;
    ctx.beginPath();
    for (let x = -80; x <= VIEW_W + 80; x += 80) {
      const wave = Math.sin(x * 0.006 + t * veil.speed + cam.x * veil.drift) * veil.amp;
      const y = veil.y + wave + Math.cos(x * 0.0025 - cam.y * veil.drift) * 18;
      if (x === -80) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

// ---------- background ----------

function drawGalaxySmudge(ctx, state, t) {
  const backdrop = state.backdrop;
  if (!backdrop) return;
  const cam = state.camera;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  if (backdrop.heartGlow) {
    const p = worldToScreen(state, backdrop.heartGlow.x, backdrop.heartGlow.y);
    const r = backdrop.heartGlow.r * cam.zoom;
    if (onScreen(p, r)) {
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, "rgba(255,190,90,0.10)");
      g.addColorStop(1, "rgba(4,6,15,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, TAU);
      ctx.fill();
    }
  }
  const galaxy = backdrop.galaxy;
  const gp = worldToScreen(state, galaxy.x, galaxy.y);
  const gr = galaxy.r * cam.zoom;
  if (onScreen(gp, gr)) {
    ctx.translate(gp.x, gp.y);
    ctx.rotate(galaxy.tilt);
    for (let arm = 0; arm < 2; arm++) {
      ctx.strokeStyle = "rgba(190,205,255,0.10)";
      ctx.lineWidth = 7;
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) {
        const f = i / 24;
        const a = arm * Math.PI + f * 2.4 + t * 0.004;
        const rr = gr * (0.12 + f * 0.85);
        const x = Math.cos(a) * rr;
        const y = Math.sin(a) * rr * 0.42;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    const core = ctx.createRadialGradient(0, 0, 0, 0, 0, gr * 0.3);
    core.addColorStop(0, "rgba(255,244,214,0.35)");
    core.addColorStop(1, "rgba(255,244,214,0)");
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 0, gr * 0.3, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawBackground(ctx, state, t) {
  ctx.fillStyle = "#04060f";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const cam = state.camera;

  drawGalaxySmudge(ctx, state, t);

  for (const neb of state.nebulae) {
    const p = worldToScreen(state, neb.x, neb.y);
    const r = neb.r * cam.zoom;
    if (!onScreen(p, r)) continue;
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    g.addColorStop(0, neb.tint);
    g.addColorStop(1, "rgba(4,6,15,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, TAU);
    ctx.fill();
  }

  drawAuroraVeils(ctx, state, t);

  for (const layer of state.starLayers) {
    for (const star of layer.stars) {
      const span = 5200;
      let x = (star.x - cam.x * layer.parallax) % span;
      let y = (star.y - cam.y * layer.parallax) % span;
      if (x < -2600) x += span;
      if (x > 2600) x -= span;
      if (y < -2600) y += span;
      if (y > 2600) y -= span;
      const sx = x + VIEW_W / 2;
      const sy = y + VIEW_H / 2;
      if (sx < -4 || sx > VIEW_W + 4 || sy < -4 || sy > VIEW_H + 4) continue;
      const tw = 0.72 + 0.28 * Math.sin(t * 1.7 + star.tw);
      ctx.globalAlpha = layer.alpha * tw;
      ctx.fillStyle = star.warm ? "#ffe6b8" : "#dfe9ff";
      ctx.beginPath();
      ctx.arc(sx, sy, layer.size, 0, TAU);
      ctx.fill();
      if (layer.size > 2.2) {
        ctx.globalAlpha *= 0.35;
        ctx.fillRect(sx - layer.size * 3, sy - 0.6, layer.size * 6, 1.2);
        ctx.fillRect(sx - 0.6, sy - layer.size * 3, 1.2, layer.size * 6);
      }
    }
  }
  ctx.globalAlpha = 1;
}

// ---------- site bodies ----------

function shadeSphere(ctx, x, y, r, art, lightAngle) {
  const lx = x + Math.cos(lightAngle) * r * 0.55;
  const ly = y + Math.sin(lightAngle) * r * 0.55;
  const g = ctx.createRadialGradient(lx, ly, r * 0.1, x, y, r * 1.25);
  g.addColorStop(0, art.light);
  g.addColorStop(0.45, art.base);
  g.addColorStop(1, art.dark);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

function drawMoons(ctx, site, x, y, r, t) {
  for (const moon of site.moons || []) {
    const a = moon.phase + t * moon.speed;
    const mx = x + Math.cos(a) * r * moon.orbit;
    const my = y + Math.sin(a) * r * moon.orbit * 0.72;
    const mr = Math.max(3, r * moon.size);
    ctx.strokeStyle = "rgba(190,210,255,0.14)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(x, y, r * moon.orbit, r * moon.orbit * 0.72, 0, 0, TAU);
    ctx.stroke();
    const g = ctx.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, mr * 0.2, mx, my, mr * 1.2);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.5, moon.tint);
    g.addColorStop(1, "#3d4460");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, TAU);
    ctx.fill();
  }
}

// The night side: a soft terminator plus, on living worlds, the pinprick
// lights of whoever already calls the place home.
function drawTerminator(ctx, site, x, y, r, t) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.clip();
  const shadow = ctx.createLinearGradient(x - r, y - r * 0.4, x + r, y + r * 0.5);
  shadow.addColorStop(0, "rgba(2,4,12,0)");
  shadow.addColorStop(0.58, "rgba(2,4,12,0.12)");
  shadow.addColorStop(1, "rgba(2,4,12,0.52)");
  ctx.fillStyle = shadow;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  if (site.flavor === "verdant" || site.flavor === "ocean") {
    const rng = makeRng(site.seed + 77);
    ctx.fillStyle = "rgba(255,220,130,0.9)";
    for (let i = 0; i < 16; i++) {
      const lx = x + r * (0.18 + rng() * 0.68);
      const ly = y + (rng() - 0.5) * r * 1.3;
      if (Math.hypot(lx - x, ly - y) > r * 0.92) continue;
      ctx.globalAlpha = 0.5 + 0.5 * Math.abs(Math.sin(t * 1.3 + i * 1.7));
      ctx.beginPath();
      ctx.arc(lx, ly, 1.5, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  if (site.flavor === "ice") {
    ctx.strokeStyle = "rgba(124,242,211,0.5)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i <= 16; i++) {
      const f = i / 16;
      const ax = x - r * 0.8 + f * r * 1.6;
      const ay = y - r * 0.62 + Math.sin(f * 9 + t * 0.8) * r * 0.09;
      if (i === 0) ctx.moveTo(ax, ay);
      else ctx.lineTo(ax, ay);
    }
    ctx.stroke();
  }
  if (site.flavor === "crystal") {
    const rng = makeRng(site.seed + 31);
    ctx.fillStyle = "#ffffff";
    for (let i = 0; i < 7; i++) {
      const gx = x + (rng() - 0.5) * r * 1.5;
      const gy = y + (rng() - 0.5) * r * 1.5;
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 2.2 + i * 2.1));
      ctx.globalAlpha = tw;
      const s = 3 + tw * 3;
      ctx.beginPath();
      ctx.moveTo(gx, gy - s);
      ctx.lineTo(gx + s * 0.35, gy);
      ctx.lineTo(gx, gy + s);
      ctx.lineTo(gx - s * 0.35, gy);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawPlanetDetails(ctx, site, x, y, r, t) {
  const art = FLAVOR_ART[site.flavor];
  const rng = makeRng(site.seed);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.clip();

  if (site.flavor === "gas") {
    for (let i = 0; i < 7; i++) {
      const yy = y - r + (i / 6) * r * 2 + Math.sin(t * 0.1 + i) * 2;
      ctx.fillStyle = i % 2 ? "rgba(255,244,214,0.28)" : "rgba(110,79,34,0.30)";
      ctx.fillRect(x - r, yy, r * 2, r * 0.24);
    }
    ctx.fillStyle = "rgba(214,120,70,0.55)";
    ctx.beginPath();
    ctx.ellipse(x + r * 0.3, y + r * 0.25, r * 0.3, r * 0.16, 0, 0, TAU);
    ctx.fill();
  } else if (site.flavor === "verdant" || site.flavor === "ocean") {
    ctx.fillStyle = site.flavor === "verdant" ? "rgba(232,217,138,0.5)" : "rgba(124,242,211,0.4)";
    for (let i = 0; i < 5; i++) {
      const cx = x + (rng() - 0.5) * r * 1.5;
      const cy = y + (rng() - 0.5) * r * 1.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * (0.2 + rng() * 0.3), r * (0.12 + rng() * 0.2), rng() * TAU, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    for (let i = 0; i < 4; i++) {
      const cx = x + ((rng() + t * 0.004) % 1 - 0.5) * r * 2.2;
      const cy = y + (rng() - 0.5) * r * 1.4;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * 0.3, r * 0.09, 0, 0, TAU);
      ctx.fill();
    }
  } else if (site.flavor === "volcanic") {
    ctx.strokeStyle = "rgba(255,110,40,0.85)";
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      let px = x + (rng() - 0.5) * r * 1.4;
      let py = y + (rng() - 0.5) * r * 1.4;
      ctx.moveTo(px, py);
      for (let j = 0; j < 4; j++) {
        px += (rng() - 0.5) * r * 0.5;
        py += (rng() - 0.5) * r * 0.5;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  } else if (site.flavor === "crystal") {
    ctx.fillStyle = "rgba(255,154,213,0.5)";
    for (let i = 0; i < 8; i++) {
      const cx = x + (rng() - 0.5) * r * 1.5;
      const cy = y + (rng() - 0.5) * r * 1.5;
      const s = r * (0.08 + rng() * 0.12);
      ctx.beginPath();
      ctx.moveTo(cx, cy - s);
      ctx.lineTo(cx + s * 0.7, cy + s);
      ctx.lineTo(cx - s * 0.7, cy + s);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    // Desert and ice worlds: craters.
    for (let i = 0; i < 7; i++) {
      const cx = x + (rng() - 0.5) * r * 1.5;
      const cy = y + (rng() - 0.5) * r * 1.5;
      const cr = r * (0.07 + rng() * 0.14);
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.25)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, cr, Math.PI * 0.9, Math.PI * 1.7);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Atmosphere rim.
  ctx.strokeStyle = art.accent;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, r + 2, 0, TAU);
  ctx.stroke();
  ctx.globalAlpha = 1;

  if (site.ringed) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.32);
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = `rgba(242,227,187,${0.5 - i * 0.13})`;
      ctx.lineWidth = 5 - i;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * (1.45 + i * 0.16), r * (0.42 + i * 0.05), 0, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawStation(ctx, site, x, y, r, t) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(t * 0.12);
  ctx.strokeStyle = "#aebfe8";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.78, 0, TAU);
  ctx.stroke();
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.2, Math.sin(a) * r * 0.2);
    ctx.lineTo(Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.78);
    ctx.stroke();
  }
  ctx.fillStyle = "#dfe9ff";
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.24, 0, TAU);
  ctx.fill();
  ctx.fillStyle = Math.sin(t * 3) > 0 ? "#ffd23c" : "#8a6a1d";
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.1, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawAsteroids(ctx, site, x, y, r, t) {
  const rng = makeRng(site.seed);
  for (let i = 0; i < 26; i++) {
    const a = rng() * TAU + t * 0.02 * (rng() > 0.5 ? 1 : -1);
    const rr = Math.sqrt(rng()) * r;
    const rx = x + Math.cos(a) * rr;
    const ry = y + Math.sin(a) * rr * 0.8;
    const size = 4 + rng() * 13;
    ctx.fillStyle = rng() > 0.75 ? "#c8a86a" : "#8a7a68";
    ctx.beginPath();
    for (let j = 0; j < 6; j++) {
      const aa = (j / 6) * TAU + rng() * 0.5;
      const px = rx + Math.cos(aa) * size * (0.6 + rng() * 0.6);
      const py = ry + Math.sin(aa) * size * (0.6 + rng() * 0.6);
      if (j === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
}

function drawComet(ctx, site, x, y, t) {
  const tailAngle = (site.heading || 0) + Math.PI;
  const grad = ctx.createLinearGradient(x, y, x + Math.cos(tailAngle) * 150, y + Math.sin(tailAngle) * 150);
  grad.addColorStop(0, "rgba(174,227,255,0.75)");
  grad.addColorStop(1, "rgba(174,227,255,0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(tailAngle + 0.14) * 150, y + Math.sin(tailAngle + 0.14) * 150);
  ctx.lineTo(x + Math.cos(tailAngle - 0.14) * 150, y + Math.sin(tailAngle - 0.14) * 150);
  ctx.closePath();
  ctx.fill();
  shadeSphere(ctx, x, y, site.radius * 0.55, FLAVOR_ART.comet, -0.8);
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.beginPath();
  ctx.arc(x, y, 4 + Math.sin(t * 6) * 1.2, 0, TAU);
  ctx.fill();
}

function drawPulsar(ctx, site, x, y, t) {
  const beam = t * 1.4;
  for (const off of [0, Math.PI]) {
    const a = beam + off;
    const grad = ctx.createLinearGradient(x, y, x + Math.cos(a) * 320, y + Math.sin(a) * 320);
    grad.addColorStop(0, "rgba(160,210,255,0.55)");
    grad.addColorStop(1, "rgba(160,210,255,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a + 0.09) * 320, y + Math.sin(a + 0.09) * 320);
    ctx.lineTo(x + Math.cos(a - 0.09) * 320, y + Math.sin(a - 0.09) * 320);
    ctx.closePath();
    ctx.fill();
  }
  shadeSphere(ctx, x, y, site.radius * 0.6, FLAVOR_ART.pulsar, -0.8);
}

function drawWormhole(ctx, site, x, y, t, isTwin) {
  const r = site.radius * (isTwin ? 0.8 : 1);
  ctx.save();
  ctx.translate(x, y);
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = `rgba(124,242,211,${0.65 - i * 0.16})`;
    ctx.lineWidth = 3.5 - i * 0.6;
    ctx.beginPath();
    const start = t * (1.2 + i * 0.4) * (isTwin ? -1 : 1);
    ctx.arc(0, 0, r * (1 - i * 0.24), start, start + TAU * 0.78);
    ctx.stroke();
  }
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.7);
  g.addColorStop(0, "rgba(234,255,246,0.95)");
  g.addColorStop(0.5, "rgba(124,242,211,0.45)");
  g.addColorStop(1, "rgba(124,242,211,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.7, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawBlackHole(ctx, site, x, y, t) {
  const r = site.radius;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.4);
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = `rgba(255,${150 - i * 25},70,${0.75 - i * 0.18})`;
    ctx.lineWidth = 6 - i * 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * (1.7 + i * 0.3), r * (0.5 + i * 0.1), 0, t * 0.6 + i, t * 0.6 + i + TAU * 0.8);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = "#000000";
  ctx.beginPath();
  ctx.arc(x, y, r * 0.8, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,220,170,0.9)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.8, 0, TAU);
  ctx.stroke();
}

function drawHeart(ctx, site, x, y, t, unlocked) {
  const pulse = 1 + Math.sin(t * 1.6) * 0.06;
  const r = site.radius * pulse;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.6);
  g.addColorStop(0, unlocked ? "rgba(255,233,138,0.5)" : "rgba(160,170,220,0.25)");
  g.addColorStop(1, "rgba(255,233,138,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 2.6, 0, TAU);
  ctx.fill();
  shadeSphere(ctx, x, y, r * 0.72, FLAVOR_ART.heart, -0.9);
  ctx.strokeStyle = unlocked ? "#ffe98a" : "rgba(200,210,240,0.5)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.05, t * 0.5, t * 0.5 + TAU * 0.7);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r * 1.3, -t * 0.35, -t * 0.35 + TAU * 0.55);
  ctx.stroke();
}

function drawPlanetAura(ctx, site, x, y, r, t) {
  const art = FLAVOR_ART[site.flavor];
  const breathe = 1 + Math.sin(t * 1.3 + site.seed * 0.01) * 0.05;
  const glowR = r * 2.35 * breathe;
  const g = ctx.createRadialGradient(x, y, r * 0.4, x, y, glowR);
  g.addColorStop(0, site.scanned ? "rgba(124,242,211,0.20)" : "rgba(255,210,60,0.16)");
  g.addColorStop(0.55, art.accent + "22");
  g.addColorStop(1, "rgba(4,6,15,0)");
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, glowR, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawSignalPings(ctx, site, x, y, scanR, t) {
  if (site.scanned) {
    ctx.strokeStyle = "rgba(124,242,211,0.20)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, scanR * 0.82, 0, TAU);
    ctx.stroke();
    return;
  }
  const phase = (t * 0.42 + (site.seed % 97) / 97) % 1;
  const pingR = scanR * (0.30 + phase * 0.70);
  ctx.strokeStyle = "rgba(255,210,60," + (0.34 * (1 - phase)).toFixed(3) + ")";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(x, y, pingR, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,233,138,0.9)";
  ctx.beginPath();
  ctx.arc(x + Math.cos(phase * TAU) * pingR, y + Math.sin(phase * TAU) * pingR, 2.6, 0, TAU);
  ctx.fill();
}

function drawSite(ctx, state, site, t) {
  const p = worldToScreen(state, site.x, site.y);
  const r = site.radius * state.camera.zoom;
  if (!onScreen(p, r * 3 + 340)) {
    if (site.kind === "wormhole") drawWormholeTwin(ctx, state, site, t);
    return;
  }

  if (site.kind === "planet") {
    drawPlanetAura(ctx, site, p.x, p.y, r, t);
    drawMoons(ctx, site, p.x, p.y, r, t);
    shadeSphere(ctx, p.x, p.y, r, FLAVOR_ART[site.flavor], -0.85);
    drawPlanetDetails(ctx, site, p.x, p.y, r, t);
    drawTerminator(ctx, site, p.x, p.y, r, t);
  } else if (site.kind === "station") {
    drawStation(ctx, site, p.x, p.y, r, t);
  } else if (site.kind === "asteroids") {
    drawAsteroids(ctx, site, p.x, p.y, r, t);
  } else if (site.kind === "comet") {
    drawComet(ctx, site, p.x, p.y, t);
  } else if (site.kind === "pulsar") {
    drawPulsar(ctx, site, p.x, p.y, t);
  } else if (site.kind === "wormhole") {
    drawWormhole(ctx, site, p.x, p.y, t, false);
    drawWormholeTwin(ctx, state, site, t);
  } else if (site.kind === "blackhole") {
    drawBlackHole(ctx, site, p.x, p.y, t);
  } else if (site.kind === "heart") {
    drawHeart(ctx, site, p.x, p.y, t, state.heartUnlocked);
  }

  // Scan ring: the circle a captain must sit inside to survey the site.
  const scanR = (site.radius + 120) * state.camera.zoom;
  ctx.strokeStyle = site.scanned ? "rgba(124,242,211,0.28)" : "rgba(255,210,60,0.4)";
  ctx.setLineDash([8, 7]);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(p.x, p.y, scanR, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  drawSignalPings(ctx, site, p.x, p.y, scanR, t);

  if (state.mode === "title") return;

  // Name plate.
  ctx.font = "700 15px 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = "center";
  const label = site.scanned
    ? site.name
    : site.kind === "heart"
      ? state.heartUnlocked
        ? "Heart of the Unlit — OPEN"
        : "??? — sealed"
      : site.name + (site.intel ? " · " + site.intel : " ?");
  const w = ctx.measureText(label).width + 18;
  const ly = p.y - r - 26;
  ctx.fillStyle = "rgba(8,12,28,0.78)";
  ctx.beginPath();
  ctx.roundRect(p.x - w / 2, ly - 14, w, 24, 6);
  ctx.fill();
  ctx.fillStyle = site.scanned ? "#7cf2d3" : "#ffe98a";
  ctx.fillText(label, p.x, ly + 4);
}

function drawWormholeTwin(ctx, state, site, t) {
  const p = worldToScreen(state, site.twinX, site.twinY);
  if (!onScreen(p, 220)) return;
  drawWormhole(ctx, site, p.x, p.y, t, true);
  ctx.font = "700 13px 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "#7cf2d3";
  ctx.fillText("The Two Doors — far mouth", p.x, p.y - site.radius - 14);
}

// ---------- the ship ----------

function drawShip(ctx, state, t) {
  const ship = state.ship;
  const p = worldToScreen(state, ship.x, ship.y);

  // Engine ribbon: the last seconds of flight, fading astern.
  const ribbon = state.ribbon || [];
  if (ribbon.length > 2) {
    for (let i = 1; i < ribbon.length; i++) {
      const a = worldToScreen(state, ribbon[i - 1].x, ribbon[i - 1].y);
      const b = worldToScreen(state, ribbon[i].x, ribbon[i].y);
      const f = i / ribbon.length;
      ctx.strokeStyle = "rgba(255," + Math.round(150 + f * 70) + ",70," + (f * 0.4).toFixed(3) + ")";
      ctx.lineWidth = 1 + f * 4.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }

  // Speed streaks when the Meridian is really moving.
  const speed = state.shipSpeed || 0;
  if (speed > 230) {
    const back = Math.atan2(ship.vy, ship.vx) + Math.PI;
    ctx.strokeStyle = "rgba(210,230,255,0.35)";
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 7; i++) {
      const off = (i - 3) * 13;
      const ox = Math.cos(back + Math.PI / 2) * off;
      const oy = Math.sin(back + Math.PI / 2) * off;
      const len = 26 + (speed - 230) * 0.35 + Math.sin(t * 17 + i * 2.3) * 6;
      ctx.beginPath();
      ctx.moveTo(p.x + ox, p.y + oy);
      ctx.lineTo(p.x + ox + Math.cos(back) * len, p.y + oy + Math.sin(back) * len);
      ctx.stroke();
    }
  }

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(ship.heading);
  ctx.scale(1.42, 1.42);

  // Drive flare behind the hull.
  if (ship.flare > 0.03) {
    const len = 26 + ship.flare * 42 + Math.sin(t * 40) * 4;
    const g = ctx.createLinearGradient(-14, 0, -14 - len, 0);
    g.addColorStop(0, "rgba(255,240,190,0.95)");
    g.addColorStop(0.4, "rgba(255,160,60,0.75)");
    g.addColorStop(1, "rgba(255,90,40,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-13, -6);
    ctx.lineTo(-14 - len, 0);
    ctx.lineTo(-13, 6);
    ctx.closePath();
    ctx.fill();
  }

  // Hull: a survey arrow with swept survey wings.
  ctx.fillStyle = "#e8ecf7";
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(6, -7);
  ctx.lineTo(-6, -18);
  ctx.lineTo(-14, -9);
  ctx.lineTo(-14, 9);
  ctx.lineTo(-6, 18);
  ctx.lineTo(6, 7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ffd23c";
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(10, -4);
  ctx.lineTo(10, 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#2a3f7d";
  ctx.beginPath();
  ctx.arc(4, 0, 4.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#7cf2d3";
  ctx.beginPath();
  ctx.arc(4, 0, 2.2, 0, TAU);
  ctx.fill();

  // Blinking nav lights.
  const blink = Math.sin(t * 4.5) > 0.2;
  ctx.fillStyle = blink ? "#ff5a5a" : "#7a2a2a";
  ctx.beginPath();
  ctx.arc(-6, -17, 2.4, 0, TAU);
  ctx.fill();
  ctx.fillStyle = blink ? "#5aff8a" : "#2a7a3a";
  ctx.beginPath();
  ctx.arc(-6, 17, 2.4, 0, TAU);
  ctx.fill();

  // Survey dish on the spine, sweeping as she works.
  ctx.strokeStyle = "#aebfe8";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(-9, 0, 5.5, Math.PI * 0.7 + Math.sin(t * 1.8) * 0.3, Math.PI * 1.3 + Math.sin(t * 1.8) * 0.3);
  ctx.stroke();
  ctx.fillStyle = "#7cf2d3";
  ctx.beginPath();
  ctx.arc(-9, 0, 1.5, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Braking puffs.
  if (ship.braking) {
    ctx.strokeStyle = "rgba(174,227,255,0.6)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 36 + Math.sin(t * 10) * 3, 0, TAU);
    ctx.stroke();
  }

  // Her name, painted small under the hull.
  ctx.font = "800 11px 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(232,236,247,0.85)";
  ctx.fillText("SV MERIDIAN", p.x, p.y + 42);
}

// ---------- overlays in world space ----------

function drawTrail(ctx, state) {
  if (state.trail.length < 2) return;
  ctx.strokeStyle = "rgba(157,184,255,0.35)";
  ctx.lineWidth = 2;
  ctx.setLineDash([3, 7]);
  ctx.beginPath();
  state.trail.forEach((pt, i) => {
    const p = worldToScreen(state, pt.x, pt.y);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawScanRing(ctx, state, t) {
  const scan = state.scan;
  if (!scan.site) return;
  const p = worldToScreen(state, scan.site.x, scan.site.y);
  const r = (scan.site.radius + 120) * state.camera.zoom;
  const sweep = -Math.PI / 2 + TAU * scan.progress;
  const sp = worldToScreen(state, state.ship.x, state.ship.y);

  ctx.strokeStyle = "rgba(124,242,211,0.18)";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, -Math.PI / 2, sweep);
  ctx.stroke();

  ctx.strokeStyle = "#7cf2d3";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, -Math.PI / 2, sweep);
  ctx.stroke();

  ctx.strokeStyle = "rgba(234,255,246,0.85)";
  ctx.lineWidth = 2;
  for (let i = 0; i <= 12; i++) {
    const a = -Math.PI / 2 + (i / 12) * TAU;
    const lit = i / 12 <= scan.progress;
    ctx.globalAlpha = lit ? 0.95 : 0.25;
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(a) * (r - 9), p.y + Math.sin(a) * (r - 9));
    ctx.lineTo(p.x + Math.cos(a) * (r + 9), p.y + Math.sin(a) * (r + 9));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const beamEnd = { x: p.x + Math.cos(sweep) * r, y: p.y + Math.sin(sweep) * r };
  ctx.strokeStyle = "rgba(124,242,211,0.55)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sp.x, sp.y);
  ctx.lineTo(beamEnd.x, beamEnd.y);
  ctx.stroke();

  ctx.fillStyle = "#eafff6";
  for (let i = 0; i < 4; i++) {
    const frac = (t * 1.7 + i / 4) % 1;
    ctx.globalAlpha = 0.35 + frac * 0.6;
    ctx.beginPath();
    ctx.arc(sp.x + (beamEnd.x - sp.x) * frac, sp.y + (beamEnd.y - sp.y) * frac, 2.2 + frac * 2.2, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Sonar pulses leave the ship; the surface answers with lit survey marks.
  for (let i = 0; i < 3; i++) {
    const phase = (t * 0.9 + i / 3) % 1;
    ctx.strokeStyle = "rgba(124,242,211," + (0.4 * (1 - phase)).toFixed(3) + ")";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 18 + phase * 90, 0, TAU);
    ctx.stroke();
  }
  const rng = makeRng(scan.site.seed + 5);
  const lit = Math.floor(scan.progress * 14);
  ctx.fillStyle = "#eafff6";
  for (let i = 0; i < 14; i++) {
    const a = rng() * TAU;
    const rr = Math.sqrt(rng()) * scan.site.radius * state.camera.zoom * 0.92;
    ctx.globalAlpha = i < lit ? 0.95 : 0.18;
    ctx.beginPath();
    ctx.arc(p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr, i < lit ? 3 : 2, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.font = "800 16px 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "#eafff6";
  ctx.fillText("SCANNING " + Math.round(scan.progress * 100) + "%", p.x, p.y + r + 26);
}

// The planned route drawn on the world itself: dashed legs, a fuel price
// on each, refuel stops ringed teal — the decision, made visible.
function drawRouteLine(ctx, state) {
  if (state.mode !== "play" && state.mode !== "survey") return;
  const guide = guidanceFor(state);
  const legs = guide.routePlan.legs;
  if (!legs.length) return;
  let from = worldToScreen(state, state.ship.x, state.ship.y);
  legs.forEach((leg, index) => {
    const to = worldToScreen(state, leg.site.x, leg.site.y);
    const color = leg.kind === "heart" ? "rgba(255,233,138,0.85)" : leg.kind === "refuel" ? "rgba(124,242,211,0.8)" : "rgba(255,210,60,0.75)";
    ctx.strokeStyle = color;
    ctx.lineWidth = index === 0 ? 2.6 : 1.8;
    ctx.setLineDash([9, 8]);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.setLineDash([]);
    // Leg price at the midpoint, when the leg is on screen and long
    // enough for the price tag to sit clear of the ship and the ring.
    const mx = (from.x + to.x) / 2;
    const my = (from.y + to.y) / 2;
    if (leg.gap > 220 && mx > 30 && mx < VIEW_W - 30 && my > 30 && my < VIEW_H - 30) {
      const text = leg.fuel + " fuel";
      ctx.font = "800 12px 'Segoe UI', system-ui, sans-serif";
      const w = ctx.measureText(text).width + 14;
      ctx.fillStyle = "rgba(8,12,28,0.82)";
      ctx.beginPath();
      ctx.roundRect(mx - w / 2, my - 11, w, 22, 6);
      ctx.fill();
      ctx.textAlign = "center";
      ctx.fillStyle = color;
      ctx.fillText(text, mx, my + 4);
    }
    if (leg.kind === "refuel") {
      ctx.strokeStyle = "rgba(124,242,211,0.9)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(to.x, to.y, leg.site.radius * state.camera.zoom + 14, 0, TAU);
      ctx.stroke();
    }
    from = to;
  });
}

function drawCaches(ctx, state, t) {
  for (const cache of state.caches || []) {
    if (cache.taken) continue;
    const p = worldToScreen(state, cache.x, cache.y);
    if (!onScreen(p, 60)) continue;
    const spec = CACHE_KINDS[cache.kind];
    const pulse = 1 + Math.sin(t * 2.4 + cache.spin) * 0.12;
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 34 * pulse);
    g.addColorStop(0, spec.color + "55");
    g.addColorStop(1, "rgba(4,6,15,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 34 * pulse, 0, TAU);
    ctx.fill();
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(cache.spin);
    ctx.fillStyle = "#101a38";
    ctx.strokeStyle = spec.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-9, -7, 18, 14, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = spec.color;
    ctx.fillRect(-2, -4, 4, 8);
    ctx.restore();
    ctx.font = "800 10.5px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = spec.color;
    ctx.fillText(spec.label, p.x, p.y + 26);
  }
}

function drawSectorWeather(ctx, state, t) {
  const director = state.events;
  if (!director) return;
  if (director.wind) {
    const a = director.wind.angle;
    ctx.strokeStyle = "rgba(190,230,255,0.30)";
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 14; i++) {
      const seedX = ((i * 197 + Math.floor(t * 130)) % (VIEW_W + 240)) - 120;
      const seedY = (i * 89) % VIEW_H;
      const x = seedX + Math.cos(a) * 0;
      const y = seedY + Math.sin(a) * ((i * 37) % 60);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * 46, y + Math.sin(a) * 46);
      ctx.stroke();
    }
  }
  for (const meteor of director.meteors || []) {
    if (meteor.taken) continue;
    const p = worldToScreen(state, meteor.x, meteor.y);
    if (!onScreen(p, 60)) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(meteor.spin);
    ctx.fillStyle = "#c8a86a";
    ctx.beginPath();
    for (let j = 0; j < 6; j++) {
      const aa = (j / 6) * TAU;
      const rr = meteor.size * (0.7 + ((j * 37) % 10) / 22);
      const px = Math.cos(aa) * rr;
      const py = Math.sin(aa) * rr;
      if (j === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = "rgba(255,220,130,0.9)";
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.2, 0, TAU);
    ctx.fill();
  }
}

function drawCompass(ctx, state) {
  if (state.mode !== "play" || state.scan.site) return;
  const guide = guidanceFor(state);
  const target = guide.target;
  if (!target || guide.gap <= 2) return;
  const p = worldToScreen(state, state.ship.x, state.ship.y);
  const a = Math.atan2(target.y - state.ship.y, target.x - state.ship.x);
  const arrowX = p.x + Math.cos(a) * 78;
  const arrowY = p.y + Math.sin(a) * 78;
  ctx.save();
  ctx.translate(arrowX, arrowY);
  ctx.rotate(a);
  ctx.fillStyle = guide.unlocked ? "#ffe98a" : "#ffd23c";
  ctx.beginPath();
  ctx.moveTo(15, 0);
  ctx.lineTo(-9, -9);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-9, 9);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  const label = target.name + " · " + Math.round(guide.gap) + "u to ring";
  ctx.font = "700 13px 'Segoe UI', system-ui, sans-serif";
  const w = ctx.measureText(label).width + 16;
  ctx.fillStyle = "rgba(8,12,28,0.78)";
  ctx.beginPath();
  ctx.roundRect(arrowX - w / 2, arrowY - 42, w, 22, 6);
  ctx.fill();
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(255,233,138,0.98)";
  ctx.fillText(label, arrowX, arrowY - 27);
}

function drawEdgeGuide(ctx, state, site, label, color) {
  if (!site) return;
  const p = worldToScreen(state, site.x, site.y);
  if (onScreen(p, 70)) return;
  const inset = 58;
  const x = clamp(p.x, inset, VIEW_W - inset);
  const y = clamp(p.y, inset + 54, VIEW_H - inset);
  const a = Math.atan2(p.y - y, p.x - x);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-10, -10);
  ctx.lineTo(-5, 0);
  ctx.lineTo(-10, 10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.font = "800 12.5px 'Segoe UI', system-ui, sans-serif";
  const w = ctx.measureText(label).width + 16;
  ctx.fillStyle = "rgba(8,12,28,0.82)";
  ctx.beginPath();
  ctx.roundRect(clamp(x - w / 2, 8, VIEW_W - w - 8), clamp(y + 16, 8, VIEW_H - 34), w, 22, 6);
  ctx.fill();
  ctx.textAlign = "center";
  ctx.fillStyle = color;
  ctx.fillText(label, clamp(x, w / 2 + 8, VIEW_W - w / 2 - 8), clamp(y + 31, 24, VIEW_H - 18));
}

function drawEdgeGuides(ctx, state) {
  if (state.mode !== "play") return;
  const guide = guidanceFor(state);
  if (guide.target) {
    drawEdgeGuide(ctx, state, guide.target, guide.target.name + " · " + Math.round(guide.gap) + "u", guide.unlocked ? "#ffe98a" : "#ffd23c");
  }
  const heart = heartSite(state.sites);
  if (heart && state.heartUnlocked && guide.target !== heart) {
    drawEdgeGuide(ctx, state, heart, "Heart of the Unlit", "#ffe98a");
  }
}

function drawShockwaves(ctx, state) {
  for (const wave of state.shockwaves || []) {
    const p = worldToScreen(state, wave.x, wave.y);
    if (!onScreen(p, wave.radius + 40)) continue;
    const frac = clamp(wave.life / wave.maxLife, 0, 1);
    ctx.strokeStyle = wave.color;
    ctx.globalAlpha = frac * 0.75;
    ctx.lineWidth = 3 + frac * 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, wave.radius, 0, TAU);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawParticles(ctx, state) {
  for (const pt of state.particles) {
    const p = worldToScreen(state, pt.x, pt.y);
    if (!onScreen(p, 30)) continue;
    ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, pt.size, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(ctx, state) {
  ctx.font = "800 19px 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = "center";
  for (const f of state.floaters) {
    const p = worldToScreen(state, f.x, f.y);
    ctx.globalAlpha = clamp(f.life / f.maxLife, 0, 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;
}

// ---------- the sector chart (M) ----------

function chooseMapLabel(ctx, p, label, placedLabels, blockers) {
  const w = ctx.measureText(label).width;
  const candidates = [
    { x: p.x + 13, y: p.y + 4 },
    { x: p.x - w - 13, y: p.y + 4 },
    { x: p.x - w / 2, y: p.y - 14 },
    { x: p.x - w / 2, y: p.y + 24 },
    { x: p.x + 13, y: p.y - 12 },
    { x: p.x - w - 13, y: p.y + 22 },
    { x: p.x + 13, y: p.y + 24 },
    { x: p.x - w - 13, y: p.y - 12 },
  ];
  const boxes = placedLabels.concat(blockers || []);
  let best = candidates[0];
  let bestScore = Infinity;
  for (const spot of candidates) {
    const out = spot.x < 24 || spot.x + w > VIEW_W - 330 || spot.y < 88 || spot.y > VIEW_H - 24;
    let clashes = 0;
    for (const box of boxes) {
      const boxH = box.h || 16;
      if (spot.x < box.x + box.w && spot.x + w > box.x && spot.y - 12 < box.y + boxH && spot.y + 4 > box.y) clashes += 1;
    }
    const score = clashes * 10 + (out ? 4 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = spot;
    }
    if (score === 0) break;
  }
  return { x: clamp(best.x, 24, VIEW_W - 330 - w), y: clamp(best.y, 88, VIEW_H - 24), w };
}

export function drawStarchart(ctx, state, t) {
  ctx.fillStyle = "rgba(4,7,18,0.96)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const cx = VIEW_W / 2 - 90;
  const cy = VIEW_H / 2 + 16;
  const scale = 300 / SECTOR_RADIUS;
  const toMap = (x, y) => ({ x: cx + x * scale, y: cy + y * scale });

  ctx.font = "900 30px 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillStyle = "#f4f7ff";
  ctx.fillText("STARCHART — THE UNLIT REACHES", 36, 48);
  ctx.font = "600 15px 'Segoe UI', system-ui, sans-serif";
  ctx.fillStyle = "#9db8ff";
  ctx.fillText("Gold: uncharted · Teal: charted · Press M to return to the helm", 36, 72);

  // Range rings.
  ctx.strokeStyle = "rgba(140,170,255,0.22)";
  ctx.lineWidth = 1.4;
  for (const rr of [1450, 2650, 3850, 5050]) {
    ctx.beginPath();
    ctx.arc(cx, cy, rr * scale, 0, TAU);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(140,170,255,0.5)";
  ctx.beginPath();
  ctx.arc(cx, cy, SECTOR_RADIUS * scale, 0, TAU);
  ctx.stroke();

  // Course trail.
  if (state.trail.length > 1) {
    ctx.strokeStyle = "rgba(157,184,255,0.34)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    state.trail.forEach((pt, i) => {
      const p = toMap(pt.x, pt.y);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
  }

  // Wormhole link.
  const door = state.sites.find((s) => s.kind === "wormhole");
  if (door) {
    const a = toMap(door.x, door.y);
    const b = toMap(door.twinX, door.twinY);
    ctx.strokeStyle = "rgba(124,242,211,0.6)";
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // The planned route across the chart, priced leg by leg.
  const guide = guidanceFor(state);
  if (guide.routePlan.legs.length) {
    let from = toMap(state.ship.x, state.ship.y);
    ctx.font = "800 12px 'Segoe UI', system-ui, sans-serif";
    for (const leg of guide.routePlan.legs) {
      const to = toMap(leg.site.x, leg.site.y);
      ctx.strokeStyle = leg.kind === "heart" ? "rgba(255,233,138,0.95)" : leg.kind === "refuel" ? "rgba(124,242,211,0.9)" : "rgba(255,210,60,0.85)";
      ctx.lineWidth = 2.2;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
      ctx.setLineDash([]);
      const mx = (from.x + to.x) / 2 + 12;
      const my = (from.y + to.y) / 2 - 10;
      const text = leg.fuel + " fuel";
      const w = ctx.measureText(text).width + 12;
      ctx.fillStyle = "rgba(8,12,28,0.88)";
      ctx.beginPath();
      ctx.roundRect(mx - w / 2, my - 10, w, 20, 5);
      ctx.fill();
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffe98a";
      ctx.fillText(text, mx, my + 4);
      ctx.textAlign = "left";
      from = to;
    }
  }

  // Drifting caches on the chart.
  for (const cache of state.caches || []) {
    if (cache.taken) continue;
    const p = toMap(cache.x, cache.y);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = CACHE_KINDS[cache.kind].color;
    ctx.fillRect(-3.4, -3.4, 6.8, 6.8);
    ctx.restore();
  }

  // Entry beacon.
  const home = toMap(0, 260);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(home.x, home.y, 4, 0, TAU);
  ctx.fill();
  ctx.font = "700 12px 'Segoe UI', system-ui, sans-serif";
  ctx.fillStyle = "#b9c8ee";
  ctx.fillText("ENTRY BEACON", home.x + 9, home.y + 4);

  // Sites, with labels nudged apart where neighbours crowd.
  const placedLabels = [
    { x: home.x + 9, y: home.y - 8, w: 105, h: 16 },
  ];
  const labelBlockers = state.sites.map((site) => {
    const p = toMap(site.x, site.y);
    return { x: p.x - 11, y: p.y - 11, w: 22, h: 22 };
  });
  for (const site of state.sites) {
    const p = toMap(site.x, site.y);
    const art = FLAVOR_ART[site.flavor];
    ctx.fillStyle = site.scanned ? "#7cf2d3" : art.base;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(5, site.radius * scale * 2.2), 0, TAU);
    ctx.fill();
    ctx.strokeStyle = site.scanned ? "#7cf2d3" : "#ffd23c";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(8, site.radius * scale * 2.2 + 3), 0, TAU);
    ctx.stroke();
    ctx.font = "700 13.5px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = site.scanned ? "#c8fff0" : "#ffe98a";
    const label = site.kind === "heart" && !state.heartUnlocked
      ? "Heart of the Unlit (sealed)"
      : site.name + (site.firstLight && !site.scanned ? " · first light" : "") + (!site.scanned && site.intel ? " — " + site.intel : "");
    const spot = chooseMapLabel(ctx, p, label, placedLabels, labelBlockers);
    placedLabels.push({ x: spot.x, y: spot.y - 12, w: spot.w, h: 16 });
    ctx.strokeStyle = "rgba(190,210,255,0.35)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(spot.x < p.x ? spot.x + spot.w : spot.x, spot.y - 4);
    ctx.stroke();
    ctx.fillStyle = site.scanned ? "#c8fff0" : "#ffe98a";
    ctx.fillText(label, spot.x, spot.y);
  }

  // The Meridian.
  const sp = toMap(state.ship.x, state.ship.y);
  ctx.save();
  ctx.translate(sp.x, sp.y);
  ctx.rotate(state.ship.heading);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(11, 0);
  ctx.lineTo(-8, -6);
  ctx.lineTo(-5, 0);
  ctx.lineTo(-8, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.font = "800 13px 'Segoe UI', system-ui, sans-serif";
  ctx.fillStyle = "#ffffff";
  const shipLabel = chooseMapLabel(ctx, sp, "SV MERIDIAN", placedLabels, labelBlockers);
  ctx.strokeStyle = "rgba(255,255,255,0.4)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(sp.x, sp.y);
  ctx.lineTo(shipLabel.x < sp.x ? shipLabel.x + shipLabel.w : shipLabel.x, shipLabel.y - 4);
  ctx.stroke();
  ctx.fillText("SV MERIDIAN", shipLabel.x, shipLabel.y);

  // Legend panel.
  const lx = VIEW_W - 300;
  ctx.fillStyle = "rgba(8,12,28,0.85)";
  ctx.beginPath();
  ctx.roundRect(lx, 96, 268, 336, 10);
  ctx.fill();
  ctx.strokeStyle = "rgba(140,170,255,0.35)";
  ctx.stroke();
  ctx.font = "800 13px 'Segoe UI', system-ui, sans-serif";
  ctx.fillStyle = "#9db8ff";
  ctx.fillText("CHART LEGEND", lx + 16, 122);
  const rows = [
    ["#ffd23c", "Uncharted site — scan to survey"],
    ["#7cf2d3", "Charted site — yields may remain"],
    ["#ffffff", "SV Meridian — your ship"],
    ["#ffd23c", "Dashed gold — planned route, priced"],
    ["#7cf2d3", "Dashed teal — wormhole road"],
    ["#ffb36b", "Diamond — drifting supply cache"],
    ["#ff8a3c", "Outer rings — richer, riskier"],
  ];
  ctx.font = "600 13px 'Segoe UI', system-ui, sans-serif";
  rows.forEach((row, i) => {
    const y = 146 + i * 26;
    ctx.fillStyle = row[0];
    ctx.beginPath();
    ctx.arc(lx + 22, y - 4, 5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#dbe4fb";
    ctx.fillText(row[1], lx + 36, y);
  });
  ctx.fillStyle = "#ffe98a";
  ctx.font = "800 14px 'Segoe UI', system-ui, sans-serif";
  const charted = state.sites.filter((s) => s.scanned).length;
  ctx.fillText("CHARTED " + charted + " / " + state.sites.length + " SITES", lx + 16, 356);
  ctx.font = "600 13px 'Segoe UI', system-ui, sans-serif";
  ctx.fillStyle = "#b9c8ee";
  ctx.fillText(state.heartUnlocked ? "The Heart is open. Go and see it." : "Chart 8 sites to unseal the Heart.", lx + 16, 380);
  ctx.fillStyle = guide.margin.safe ? "#9dff8a" : "#ff8a7c";
  ctx.font = "800 12.5px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText(guide.marginText, lx + 16, 404);
}

// ---------- frame ----------

export function drawScene(ctx, state, t) {
  if (state.mode === "map") {
    drawStarchart(ctx, state, t);
    return;
  }
  drawBackground(ctx, state, t);
  if (state.mode !== "title") drawTrail(ctx, state);
  drawRouteLine(ctx, state);
  for (const site of state.sites) drawSite(ctx, state, site, t);
  drawCaches(ctx, state, t);
  drawSectorWeather(ctx, state, t);
  drawParticles(ctx, state);
  drawShockwaves(ctx, state);
  if (state.mode === "play" || state.mode === "survey") {
    drawScanRing(ctx, state, t);
    drawFloaters(ctx, state);
  }
  if (state.mode !== "title") drawShip(ctx, state, t);
  drawCompass(ctx, state);
  drawEdgeGuides(ctx, state);

  // Low-resource vignette pulse.
  const res = state.resources;
  if (res.hull < 30 || res.oxygen < 22 || res.fuel < 15) {
    const a = 0.1 + 0.07 * Math.sin(t * 5);
    const g = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.85);
    g.addColorStop(0, "rgba(255,60,40,0)");
    g.addColorStop(1, `rgba(255,60,40,${a})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}
