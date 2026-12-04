// input.js — keyboard and mouse, gathered into one small object the game
// loop reads each frame. Edge-triggered presses are queued so a tap between
// frames is never lost.

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    pressed: new Set(),
    mouseX: 640,
    mouseY: 360,
    mouseDown: false,
    clicked: false,
    anyGesture: false,
  };

  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
    if (!input.keys.has(k)) input.pressed.add(k);
    input.keys.add(k);
    input.anyGesture = true;
  });
  window.addEventListener("keyup", (e) => {
    input.keys.delete(e.key.toLowerCase());
  });
  window.addEventListener("blur", () => {
    input.keys.clear();
    input.mouseDown = false;
  });

  function toCanvas(e) {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((e.clientX - rect.left) / rect.width) * canvas.width;
    input.mouseY = ((e.clientY - rect.top) / rect.height) * canvas.height;
  }
  canvas.addEventListener("mousemove", toCanvas);
  canvas.addEventListener("mousedown", (e) => {
    toCanvas(e);
    input.mouseDown = true;
    input.clicked = true;
    input.anyGesture = true;
  });
  window.addEventListener("mouseup", () => {
    input.mouseDown = false;
  });

  return input;
}

// Thrust intent from WASD / arrows, as a -1..1 vector plus the brake flag.
export function readHelm(input) {
  const k = input.keys;
  let tx = 0;
  let ty = 0;
  if (k.has("a") || k.has("arrowleft")) tx -= 1;
  if (k.has("d") || k.has("arrowright")) tx += 1;
  if (k.has("w") || k.has("arrowup")) ty -= 1;
  if (k.has("s") || k.has("arrowdown")) ty += 1;
  return {
    tx,
    ty,
    brake: k.has(" ") || k.has("shift"),
    scan: k.has("e") || input.mouseDown,
  };
}

// True once per press; the queue clears at the end of each frame.
export function wasPressed(input, key) {
  return input.pressed.has(key);
}

export function endFrame(input) {
  input.pressed.clear();
  input.clicked = false;
}
