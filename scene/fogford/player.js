const keys = new Set(),
  pause = document.querySelector("#pause"),
  walk = document.querySelector("#walk");
let time = 0,
  clock = 0,
  travel = 0,
  x,
  z,
  face,
  heading,
  tilt,
  zoom,
  playing = !music,
  free = false,
  orbit = false,
  stride = 1,
  last = 0,
  timer;
// Seconds, horizontal angle, pitch and distance. No cuts or simulated shake.
const views = signal
  ? [
      [0, -0.48, 0.11, 10.5],
      [8, -0.34, 0.23, 9.45],
      [16, -0.22, 0.273, 8.56],
      [23, 0.072, 0.188, 9.56],
      [31, 0.31, 0.077, 10.43],
      [38, 0.22, 0.106, 15.68],
    ]
  : [
      [0, -0.48, 0.15, 14],
      [15, -0.14, 0.13, 9.8],
      [32, 0.1, 0.064, 9.2],
      [51, -0.43, 0.102, 12.4],
      [67, -0.3, 0.17, 10.2],
      [79, -0.57, 0.069, 7.65],
      [90, -0.39, 0.24, 8.5],
      [103, 0.255, 0.348, 8.92],
      [113, 0.37, 0.148, 10.2],
      [134, 0.055, 0.115, 15.4],
      [151, 0.326, 0.067, 9.12],
      [164, 0.23, 0.058, 10],
      [176, 0.107, 0.114, 20.8],
    ];
function camera() {
  const distance = 8.05 / zoom;
  const lensScale = 2.12;
  const A = cos(heading),
    B = sin(heading);
  let easeGround = 0;
  for (let j = -2; j <= 2; j++)
    for (let i = -2; i <= 2; i++)
      easeGround += (height(x + 0.43 * i, z + 0.43 * j) * (3 - abs(i)) * (3 - abs(j))) / 81;
  const aim = easeGround + 0.96;
  const angle = tilt + 0.153;
  let radius = distance * cos(angle);
  let cx = x + B * radius,
    cz = z + A * radius;
  let cy = aim + distance * sin(angle);
  if (free || orbit) {
    for (const b of hazards) {
      const u = (b.x - x) * B + (b.z - z) * A;
      if (u < 0.3 || u > radius + b.r || abs((b.x - x) * A - (b.z - z) * B) > b.r + 0.25) continue;
      if (aim + ((cy - aim) * u) / radius < b.y + b.h + 0.19)
        radius = min(radius, max(1.68, u - b.r - 0.28));
    }
    cx = x + B * radius;
    cz = z + A * radius;
    cy = aim + Math.tan(angle) * radius;
  }
  cy = max(cy, height(cx, cz) + 0.36);
  return [[cx, cy, cz], heading, atan2(cy - aim, radius) - 0.153, lensScale];
}
function automatic(t) {
  [x, z] = course(t);
  travel = metersAt(t);
  face = atan2(trail(z + 1) - trail(z - 1), 2);
  if (quiet) {
    stride = signal
      ? 1 - smooth(31.8, 34, t)
      : smooth(0, 2.1, t) * (1 - smooth(75.8, 78, t) + smooth(82, 84.2, t)) * (1 - smooth(164, 167, t));
    if (!orbit) {
      const k = max(
        1,
        views.findIndex((a) => a[0] >= t),
      );
      const a = views[k - 1],
        b = views[k],
        u = smooth(a[0], b[0], t);
      heading = mix(a[1], b[1], u);
      tilt = mix(a[2], b[2], u);
      if (!signal) tilt += 0.097 * exp(-(((t - 19) / 5) ** 2)) + 0.102 * exp(-(((t - 141) / 6) ** 2));
      zoom = 8.05 / mix(a[3], b[3], u);
    }
    return;
  }
  stride = 1 - smooth(36.15, 39, t);
  if (!orbit) {
    heading = -0.19 - 0.98 * (1 - smooth(0, 7.7, t)) + 0.55 * smooth(12, 21, t) - 0.22 * smooth(22, 33, t);
    tilt =
      0.085 +
      0.039 * smooth(2, 6, t) +
      0.312 * smooth(12.1, 18, t) -
      0.388 * smooth(19, 29, t) -
      0.067 * smooth(31, 40, t);
    zoom =
      0.94 +
      0.86 * (1 - smooth(0, 7, t)) +
      0.26 * smooth(12, 17, t) -
      0.22 * smooth(20, 26, t) +
      0.25 * smooth(29, 39, t);
  }
}
function draw(dt) {
  const prev = travel;
  if (playing) {
    clock += dt;
    if (!free) time = min(duration, time + dt);
    if (music && !free) {
      // End the walk at the last pose. Water, weather and idle animation
      // continue on the music clock until the full track finishes.
      time = music.ended ? duration : min(duration, music.currentTime);
      clock = fullPlayer ? music.currentTime : time;
    }
  }
  if (!free) {
    automatic(time);
    if (playing && (fullPlayer ? music.ended : time >= duration)) {
      playing = false;
      controls();
    }
  } else if (playing) {
    const has = (a, b) => Number(keys.has(a) || keys.has(b));
    const f = has("w", "arrowup") - has("s", "arrowdown"),
      l = has("a", "arrowleft") - has("d", "arrowright");
    stride = mix(stride, f || l ? 1 : 0, 1 - exp(-13 * dt));
    if (f || l) {
      const delta = heading + atan2(l, f) - face;
      face += atan2(sin(delta), cos(delta)) * (1 - exp(-13 * dt));
    }
    const pace = dt * stride * (quiet ? (edge(x, z) < 0 ? 0.62 : 0.96) : edge(x, z) < 0 ? 1.24 : 1.9);
    const [nx, nz] = block(
      clamp(x - pace * sin(face), -15, 15),
      clamp(z - pace * cos(face), quiet ? -65 : -46, quiet ? 78 : 35),
    );
    if (abs(height(nx, nz) - height(x, z)) < 0.25) {
      travel += hypot(nx - x, nz - z);
      x = nx;
      z = nz;
    }
  }
  pose();
  const view = camera();
  render(...view);
  if (fullPlayer) updateHints(...view);
  liveAudio(prev);
}
function controls() {
  if (fullPlayer) return;
  pause.textContent = playing ? "暂停" : "播放";
  if (music && !playing && !free && !time) pause.textContent = "播放 · Bones";
  walk.textContent = free ? "回到跟拍" : "自由行走";
  ui.classList.remove("hide");
  clearTimeout(timer);
  if (playing) timer = setTimeout(() => ui.classList.add("hide"), 3600);
}
function restart() {
  if (fullPlayer) keyGuide.hidden = true;
  time = clock = 0;
  free = orbit = false;
  automatic(0);
  playing = true;
  syncMusic(true);
  keys.clear();
  controls();
}
function explore() {
  playing = orbit = free = true;
  syncMusic();
  controls();
}
walk.onclick = () => (free ? restart() : explore());
document.getElementById("again").onclick = restart;
pause.onclick = () => {
  if (!free && (fullPlayer ? music.ended : time >= duration)) return restart();
  playing = !playing;
  syncMusic();
  controls();
};
onkeydown = (e) => {
  const k = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (fullPlayer && !e.repeat) {
    if (k === "?" || k === "/") keyGuide.hidden = !keyGuide.hidden;
    if (k === "escape" || k === "h") keyGuide.hidden = true;
    if (k === "m") {
      audioButton.click();
      showMuteHint();
    }
  }
  if (k === " " && e.target.tagName !== "BUTTON") {
    e.preventDefault();
    if (!e.repeat) pause.click();
  }
  if (k === "r" && !e.repeat) restart();
  if (quiet && k === "h" && !e.repeat) hudButton.click();
  if (signal && k === "g" && !e.repeat) {
    guideVisible = !guideVisible;
    controls();
  }
  if (["w", "s", "a", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
    e.preventDefault();
    if (!free || !playing) explore();
    keys.add(k);
  }
};
onkeyup = (e) => keys.delete(e.key.toLowerCase());
onblur = () => keys.clear();
if (music) {
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && playing) {
      playing = false;
      syncMusic();
      controls();
    }
  });
  ui.addEventListener("click", (e) => {
    if (e.detail) e.target.blur();
  });
}
if (fullPlayer) initHints();
let pointer;
screenCanvas.onpointerdown = (e) => {
  if (!e.isPrimary || e.button !== 0) return;
  pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, drag: false };
  screenCanvas.setPointerCapture(e.pointerId);
};
screenCanvas.onpointermove = (e) => {
  if (!fullPlayer) controls();
  if (pointer?.id !== e.pointerId || !screenCanvas.hasPointerCapture(e.pointerId)) return;
  const dx = e.clientX - pointer.x,
    dy = e.clientY - pointer.y;
  if (!pointer.drag && hypot(dx, dy) < 5) return;
  pointer.drag = orbit = true;
  heading -= dx * 0.005;
  tilt = clamp(tilt + dy * 0.003, -0.1, 1.08);
  pointer.x = e.clientX;
  pointer.y = e.clientY;
};
screenCanvas.onpointerup = (e) => {
  if (fullPlayer && pointer?.id === e.pointerId && !pointer.drag) {
    if (!keyGuide.hidden) keyGuide.hidden = true;
    else pause.click();
  }
};
screenCanvas.onlostpointercapture = () => {
  pointer = null;
};
screenCanvas.onwheel = (e) => {
  e.preventDefault();
  orbit = true;
  zoom = clamp(zoom * exp(-e.deltaY * 0.001), quiet ? 0.38 : 0.69, 2.9);
  controls();
};
function size() {
  const r = min(devicePixelRatio, 2160 / innerWidth, 1400 / innerHeight);
  screenCanvas.width = Math.round(innerWidth * r);
  screenCanvas.height = Math.round(innerHeight * r);
}
size();
draw(0);
document.querySelector("output").textContent = "";
if (location.hash === "#capture") {
  ui.style.display = "none";
  window.seek = (t) => {
    clock = time = t;
    draw(0);
  };
} else {
  onresize = size;
  ui.hidden = false;
  controls();
  requestAnimationFrame(function frame(t) {
    draw(last ? min(0.08, (t - last) / 1000) : 0);
    last = t;
    requestAnimationFrame(frame);
  });
}
