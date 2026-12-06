// audio.js — the Meridian's voice, synthesised live: drive hum, scan pings,
// discovery chimes and a hull alarm. No audio files, nothing to download;
// the context wakes on the captain's first gesture.

export function createAudio() {
  let ctx = null;
  let master = null;
  let thrustGain = null;
  let muted = false;
  let alarmAt = 0;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      // A low sawtooth through a soft filter is the drive hum.
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = 55;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 220;
      thrustGain = ctx.createGain();
      thrustGain.gain.value = 0;
      osc.connect(filter).connect(thrustGain).connect(master);
      osc.start();
      return true;
    } catch (err) {
      return false;
    }
  }

  function tone(freq, dur, type, vol, when, slideTo) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + (when || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol || 0.16, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  return {
    wake() {
      if (ensure() && ctx.state === "suspended") ctx.resume();
    },
    setThrust(level) {
      if (!ctx || !thrustGain) return;
      const target = muted ? 0 : level * 0.14;
      thrustGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
    },
    scanPing(progress) {
      tone(520 + progress * 620, 0.12, "sine", 0.1);
    },
    discovery() {
      tone(659, 0.22, "triangle", 0.18, 0);
      tone(880, 0.26, "triangle", 0.18, 0.09);
      tone(1318, 0.4, "sine", 0.14, 0.18);
    },
    action() {
      tone(392, 0.14, "triangle", 0.14, 0);
      tone(587, 0.2, "triangle", 0.12, 0.07);
    },
    cachePickup() {
      tone(784, 0.12, "triangle", 0.16, 0);
      tone(1046, 0.18, "triangle", 0.14, 0.06);
      tone(1568, 0.24, "sine", 0.1, 0.12);
    },
    sectorEvent() {
      tone(330, 0.3, "sawtooth", 0.05, 0, 495);
      tone(990, 0.22, "sine", 0.1, 0.1);
    },
    routeBlip() {
      tone(1175, 0.09, "sine", 0.07, 0);
    },
    denied() {
      tone(196, 0.2, "square", 0.07, 0, 147);
    },
    wormhole() {
      tone(220, 0.7, "sine", 0.2, 0, 1760);
      tone(1760, 0.5, "sine", 0.1, 0.55, 330);
    },
    alarm(now) {
      if (now - alarmAt < 1.6) return;
      alarmAt = now;
      tone(880, 0.16, "square", 0.06, 0);
      tone(880, 0.16, "square", 0.06, 0.22);
    },
    click() {
      tone(740, 0.06, "sine", 0.08);
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
  };
}
