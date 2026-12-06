// ship.js — the SV Meridian: thrust, drift, braking, and the hazards that
// push back. Fuel burns only while the drive is lit, so every burn is a
// routing decision the captain makes on purpose.

import { clamp, angleDelta, dist } from "./rng.js";

export const SHIP = {
  thrustAccel: 230, // world units per second squared
  maxSpeed: 330,
  driftDamping: 0.12, // per-second velocity kept: space is slippery
  brakeDamping: 2.6,
  fuelPerSecond: 3.4, // at full thrust
  turnRate: 7.5, // radians per second toward the velocity heading
  radius: 16,
};

// The Maw may tug hard, but never harder than the drive can answer: its
// pull is held under full thrust so a captain who finishes a survey scan
// inside the ring can always burn back out. While the survey panel is
// open, station-keeping thrusters cancel almost all of the tug.
const MAW_PULL_CEILING = 175;
const SURVEY_STATION_SHARE = 0.02;

export function createShip() {
  return {
    x: 0,
    y: 260,
    vx: 0,
    vy: 0,
    heading: -Math.PI / 2,
    thrust: 0, // 0..1, how hard the drive is lit this frame
    thrustDir: 0, // heading the drive pushes toward
    braking: false,
    flare: 0, // engine glow, eases toward thrust
  };
}

export function shipSpeed(ship) {
  return Math.sqrt(ship.vx * ship.vx + ship.vy * ship.vy);
}

// Advance the ship one step. `helm` carries the player's intent:
// { tx, ty } thrust vector (-1..1 each), brake flag. Returns events the
// caller may announce: hazard damage taken this step.
export function updateShip(state, helm, dt) {
  const ship = state.ship;
  const res = state.resources;
  const events = { hullDamage: 0, hazard: null, wormhole: false };

  let ax = 0;
  let ay = 0;
  const want = Math.sqrt(helm.tx * helm.tx + helm.ty * helm.ty);
  ship.thrust = 0;
  if (want > 0.01 && res.fuel > 0) {
    const nx = helm.tx / want;
    const ny = helm.ty / want;
    const burn = Math.min(1, want);
    ax += nx * SHIP.thrustAccel * burn;
    ay += ny * SHIP.thrustAccel * burn;
    ship.thrust = burn;
    ship.thrustDir = Math.atan2(ny, nx);
    res.fuel = clamp(res.fuel - SHIP.fuelPerSecond * burn * dt, 0, 100);
  }

  // Sector hazards lean on the hull and the helm.
  for (const site of state.sites) {
    const d = dist(ship.x, ship.y, site.x, site.y);
    if (site.kind === "blackhole" && d < 520) {
      const rawTug = 260 * (1 - d / 520) + 30;
      const cappedTug = Math.min(rawTug, MAW_PULL_CEILING);
      const surveying = state.mode === "survey";
      const pull = surveying ? cappedTug * SURVEY_STATION_SHARE : cappedTug;
      const a = Math.atan2(site.y - ship.y, site.x - ship.x);
      ax += Math.cos(a) * pull;
      ay += Math.sin(a) * pull;
      if (d < site.radius + 90 && !surveying) {
        events.hullDamage += 7 * dt;
        events.hazard = "gravity";
      }
    }
    if (site.kind === "asteroids" && d < site.radius + 26) {
      events.hullDamage += 5.5 * dt;
      events.hazard = "rocks";
    }
    if (site.kind === "pulsar" && d < 340) {
      res.oxygen = clamp(res.oxygen - 1.6 * dt, 0, 100);
      events.hazard = "pulse";
    }
    if (site.kind === "planet" && site.hazard === "heat" && d < site.radius + 46) {
      events.hullDamage += 2.2 * dt;
      events.hazard = "heat";
    }
  }

  ship.vx += ax * dt;
  ship.vy += ay * dt;

  const damping = helm.brake && res.fuel > 0 ? SHIP.brakeDamping : SHIP.driftDamping;
  const keep = Math.exp(-damping * dt);
  ship.vx *= keep;
  ship.vy *= keep;
  if (helm.brake && res.fuel > 0) {
    res.fuel = clamp(res.fuel - 0.7 * dt, 0, 100);
  }
  ship.braking = Boolean(helm.brake);

  const speed = shipSpeed(ship);
  if (speed > SHIP.maxSpeed) {
    const k = SHIP.maxSpeed / speed;
    ship.vx *= k;
    ship.vy *= k;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // The sector edge is a soft wall: the charts simply end.
  const edge = 5450;
  const r = Math.sqrt(ship.x * ship.x + ship.y * ship.y);
  if (r > edge) {
    ship.x *= edge / r;
    ship.y *= edge / r;
    ship.vx *= 0.4;
    ship.vy *= 0.4;
  }

  // The nose follows the drift, or the burn when the drive is lit.
  const face = ship.thrust > 0.05 ? ship.thrustDir : speed > 12 ? Math.atan2(ship.vy, ship.vx) : ship.heading;
  ship.heading += clamp(angleDelta(ship.heading, face), -SHIP.turnRate * dt, SHIP.turnRate * dt);
  ship.flare += (ship.thrust - ship.flare) * Math.min(1, dt * 9);

  // Wormhole transit: enter one mouth slowly, leave by the other.
  const door = state.sites.find((s) => s.kind === "wormhole");
  if (door && state.wormholeCooldown <= 0) {
    const dA = dist(ship.x, ship.y, door.x, door.y);
    const dB = dist(ship.x, ship.y, door.twinX, door.twinY);
    if (dA < door.radius * 0.75 || dB < door.radius * 0.75) {
      const fromA = dA < dB;
      ship.x = fromA ? door.twinX : door.x;
      ship.y = fromA ? door.twinY : door.y;
      ship.vx *= 0.35;
      ship.vy *= 0.35;
      res.fuel = clamp(res.fuel - 4, 0, 100);
      events.hullDamage += 3;
      events.wormhole = true;
      state.wormholeCooldown = 4;
    }
  }

  if (events.hullDamage > 0) {
    res.hull = clamp(res.hull - events.hullDamage, 0, 100);
  }
  return events;
}

// Comet Veyl wanders its ring; everything else holds station.
export function updateWorldMotion(state, t) {
  for (const site of state.sites) {
    if (site.kind === "comet") {
      const orbitR = Math.sqrt(site.homeX * site.homeX + site.homeY * site.homeY);
      const base = Math.atan2(site.homeY, site.homeX);
      const a = base + t * 0.008;
      site.x = Math.cos(a) * orbitR;
      site.y = Math.sin(a) * orbitR;
      site.heading = a + Math.PI / 2;
    }
  }
}
