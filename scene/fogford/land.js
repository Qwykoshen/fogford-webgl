const { sin, cos, sqrt, abs, hypot, exp, max, min, floor, PI, atan2 } = Math;
const mix = (a, b, t) => a + (b - a) * t,
  clamp = (x, l = 0, h = 1) => min(h, max(l, x));
function smooth(a, b, x) {
  let t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
function rng(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
const rand = rng(321),
  noiseData = Uint8Array.from({ length: 65536 }, () => rand() * 256);
function noise(x, y) {
  const i = floor(x),
    j = floor(y),
    r = smooth(0, 1, x - i),
    s = smooth(0, 1, y - j);
  const ix = i & 255,
    kx = (i + 1) & 255,
    iy = (j & 255) * 256,
    ky = ((j + 1) & 255) * 256;
  return (
    mix(
      mix(noiseData[iy + ix], noiseData[iy + kx], r),
      mix(noiseData[ky + ix], noiseData[ky + kx], r),
      s,
    ) /
      127.5 -
    1
  );
}
const center = (z) =>
  4.8 * sin(0.094 * z) +
  2 * sin(0.19 * z) +
  0.24 * sin(0.71 * z) +
  (quiet ? 2 : 11) * sin(z * 0.046) * smooth(40, 80, abs(z));
const width = (z) =>
  3.08 +
  0.53 * cos(0.31 * z) +
  0.69 * sin(0.146 * z) +
  0.19 * noise(0, z * 1.18) -
  1.4 * smooth(40, 78, -z);
function level(z) {
  return (
    -0.023 * z +
    0.094 * sin(z * 0.195) +
    max(0, -z - 19) * 0.056 +
    1.12 * smooth(43, 48, -z) +
    2.3 * smooth(65, 78, -z) +
    3.2 * smooth(90, 103, -z) +
    6 * smooth(111, 126, -z)
  );
}
const edge = (x, z) => abs(x - center(z)) - width(z);
function height(x, z) {
  const d = edge(x, z),
    dist = abs(x);
  const micro = 0.04 * noise(x * 1.93, z * 1.93) + 0.17 * noise(0.71 * x, 0.71 * z);
  const h =
    0.94 +
    0.47 * sin(x * 0.344 + z * 0.09) +
    0.64 * noise(x * 0.14, z * 0.14) +
    0.25 * noise(x * 0.39, z * 0.39);
  const plateau = smooth(0, 5, d);
  const ground =
    mix(level(z), max(0, -z - 12) * 0.146, smooth(37, 75, -z) * smooth(2, 18, d)) +
    mix(-0.302, 0.354, smooth(-1.37, 1.48, d)) +
    max(0.12, h) * plateau +
    micro * (0.4 + 0.6 * plateau);
  const margin =
    dist + 8 * sin(0.082 * z + x * 0.013) + 4 * noise(x * 0.05, z * 0.052) + 13 * smooth(35, 112, -z);
  const near = smooth(13, 53, margin) * smooth(5, 18, d);
  const far = smooth(132, 201, abs(z));
  if (!near && !far) return ground;
  const folds = abs(noise(x * 0.021, z * 0.027) + 0.3 * noise(x * 0.076 + 3, z * 0.06));
  const mound =
    27 * noise(x * 0.014 + 9, z * 0.013 - 2) +
    4.8 * noise(x * 0.085, z * 0.07) +
    1.9 * noise(x * 0.24, z * 0.28) +
    0.97 * noise(x * 0.52, z * 0.61) +
    0.46 * noise(x * 1.1, z * 1.2);
  const range =
    near *
    max(
      0,
      0.36 * min(100, margin) -
        7 +
        11 * smooth(33, 70, margin) +
        mound -
        14 * folds +
        13 * smooth(45, 99, -z),
    );
  return ground + max(range, far * (9 + mound * 0.72 - 11 * folds + 8 * sin(0.044 * x)));
}
// Follow the inside of each bend and cut diagonally across the shallow reach.
function trail(z) {
  if (quiet) {
    const bank = center(z) - 0.24 * sin(0.71 * z);
    const side = mix(-1, 1, smooth(12, -12, z));
    const away = 7.6 + 1.32 * sin(z * 0.23) + 0.74 * sin(z * 0.101);
    return side * away + bank * (0.15 + 0.57 * smooth(12, 30, abs(z)));
  }
  return (
    mix(-6.7 + 2 * sin(0.16 * z), 5.9 + 1.68 * sin(0.13 * z), smooth(9, -9, z)) + 0.73 * sin(0.322 * z)
  );
}
const duration = signal ? 38 : quiet ? 176 : 40;
// Integral of a smooth velocity transition. The stop before the ford and
// gradual deceleration at the end leave the weather and music uninterrupted.
function ramp(a, b, t) {
  const v = clamp((t - a) / (b - a));
  return (b - a) * (v ** 3 - 0.5 * v ** 4) + max(t - b, 0);
}
function course(t) {
  if (signal) {
    const z =
      10.8 - 0.757 * t + 0.256 * ramp(7, 12, t) - 0.447 * ramp(21, 25, t) + 0.948 * ramp(31, 34, t);
    return [trail(z), z];
  }
  if (quiet) {
    const z =
      75 -
      0.866 * (ramp(0, 3, t) - ramp(75, 78, t)) -
      0.71 * ramp(82, 85, t) +
      0.25 * ramp(90, 94, t) -
      0.51 * ramp(110, 116, t) +
      0.97 * ramp(163, 167, t);
    return [trail(z), z];
  }
  // Reduce crossing speed and come gently to a stop on the far bank.
  const u = min(t, 35),
    v = clamp((t - 35) / 4);
  const z = 29 - 1.73 * (u + 4 * (v - v ** 3 + 0.5 * v ** 4)) + 4.3 * smooth(12, 24, t);
  return [trail(z), z];
}
// Tabulate the curve's arc length so gait and audio can use the same clock.
const lengths = [0];
for (let i = 1; i <= duration * 60; i++) {
  const [x, z] = course(i / 60),
    [a, b] = course((i - 1) / 60);
  lengths.push(lengths.at(-1) + hypot(x - a, z - b));
}
const metersAt = (t) =>
  mix(lengths[floor(t * 60)], lengths[min(lengths.length - 1, floor(t * 60) + 1)], (t * 60) % 1);
const rocks = [];
const mapSize = 1536,
  occlusion = new Uint8Array(mapSize ** 2);
function stain(x, z, r, s, opacity) {
  const scale = mapSize / 156;
  const cx = (x + 78) * scale,
    cz = (z + 78) * scale;
  r *= scale;
  s *= scale;
  for (let j = max(0, floor(cz - s)); j <= min(mapSize - 1, cz + s); j++) {
    for (let i = max(0, floor(cx - r)); i <= min(mapSize - 1, cx + r); i++) {
      const f = max(0, 1 - ((i + 0.5 - cx) / r) ** 2 - ((j + 0.5 - cz) / s) ** 2);
      const k = j * mapSize + i;
      occlusion[k] = max(occlusion[k], opacity * f * f);
    }
  }
}
function populate() {
  function rock(x, z, r) {
    if ((quiet ? z >= -64 && z <= 80 : z >= -38 && z <= 35) && abs(x - trail(z)) < r * 1.35 + 0.69) return;
    const y = height(x, z),
      h = r * (0.4 + rand() * 0.76);
    if (y + h < level(z) - 0.06) return;
    // Leave the long follow camera a clear line of sight around three bends.
    if (
      quiet &&
      r > 0.34 &&
      (hypot(x + 10.45, z - 68) < 1.15 ||
        hypot(x + 7.9, z - 17.5) < 0.69 ||
        hypot(x - 9.7, z + 37.8) < 1.3)
    )
      return;
    rocks.push({ x, z, y, r, h });
    stain(x - r * 0.21, z + r * 0.1, r * 1.94 + 0.1, r * 1.63 + 0.07, 242);
  }
  for (let i = 0; i < (quiet ? 1070 : 1010); i++) {
    const z = rand() * (quiet ? 190 : 149) - 98,
      x = rand() * 99 - 49;
    const r = 0.22 + rand() ** 3 * (abs(x) > 17 ? 3.2 : 1.34);
    rock(x, z, r);
    for (let j = 0; j < rand() * 11; j++) {
      rock(x + r * (rand() * 4 - 2), z + r * (rand() * 4 - 2), r * (rand() * 0.59 + 0.075));
    }
  }
  for (let i = 0; i < 1700; i++) {
    const z = rand() * (quiet ? 154 : 102) - 61,
      x = center(z) + (rand() * 2 - 1) * (width(z) + 2);
    rock(x, z, 0.06 + rand() ** 6 * 0.86);
  }
}
populate();
const hazards = rocks.filter((r) => r.r > 0.38 && abs(r.x) < 40 && abs(r.z) < (quiet ? 96 : 67));
function block(x, z) {
  for (const b of hazards) {
    const dx = x - b.x,
      dz = z - b.z,
      r = b.r * 0.87 + 0.21;
    if (abs(dx) > r || abs(dz) > r) continue;
    const d = hypot(dx, dz);
    if (d < r && d > 0.0001) {
      x = b.x + (dx * r) / d;
      z = b.z + (dz * r) / d;
    }
  }
  return [x, z];
}
function groundMesh() {
  function grid(fine, middle) {
    const a = [0];
    for (let x = 0; x < 235;) {
      x += x < fine ? 0.23 : x < middle ? 0.72 : 1.73;
      a.push(x);
    }
    return [
      ...a
        .slice(1)
        .reverse()
        .map((v) => -v),
      ...a,
    ];
  }
  const xs = grid(17, 66),
    zs = grid(quiet ? 78 : 44, 102);
  const w = xs.length,
    n = w * zs.length,
    rows = new Float32Array(8 * n),
    idx = [];
  for (let i = 0; i < n; i++) {
    const x = xs[i % w],
      z = zs[floor(i / w)];
    rows.set([x, height(x, z), z, edge(x, z), 0, 1, 0, 0], i * 8);
    if (i >= w && i % w) idx.push(i, i - w, i - 1, i - 1, i - w, i - 1 - w);
  }
  for (let i = w; i < n - w; i++) {
    if (!(i % w) || i % w === w - 1) continue;
    const diff = (d, k) => rows[(i + d) * 8 + k] - rows[(i - d) * 8 + k];
    rows[8 * i + 4] = -diff(1, 1) / diff(1, 0);
    rows[8 * i + 6] = -diff(w, 1) / diff(w, 2);
    let hollow = 0;
    for (const j of [1, 5, 12])
      if (i > j * w && i < n - j * w && i % w >= j && i % w < w - j) {
        for (const d of [j, w * j])
          hollow += max(
            0,
            (rows[(i + d) * 8 + 1] + rows[(i - d) * 8 + 1] - 2 * rows[8 * i + 1]) /
              diff(d, d === j ? 0 : 2),
          );
      }
    rows[8 * i + 7] = clamp(hollow * 0.21, 0, 0.75);
  }
  return mesh(rows, idx);
}
function riverMesh() {
  const rows = [],
    idx = [];
  for (let i = 0; i <= 1400; i++) {
    const z = -145 + i * 0.2,
      r = width(z) + 1;
    for (let j = 0; j <= 32; j++) {
      const u = (j / 16 - 1) * r,
        x = center(z) + u,
        k = i * 33 + j;
      rows.push(x, level(z), z, level(z) - height(x, z), u, level(z - 0.5) - level(z + 0.5), 0, 0);
      if (j && i) idx.push(k, k - 1, k - 33, k - 33, k - 1, k - 34);
    }
  }
  return mesh(rows, idx);
}
function rockMesh() {
  const rows = [],
    idx = [];
  // Broken outcrops with common planar strata and individually fractured edges.
  for (const b of rocks) {
    const { x, z, y, h, r } = b,
      turn = rand() * 6.28,
      tilt = 0.75 * rand() - 0.375;
    const w = r * (0.57 + rand() * 0.46),
      n = r > 0.52 ? 11 : 6,
      steps = r > 0.52 ? 6 : 3;
    const base = rows.length / 8,
      lichen = rand();
    for (let k = 0; k <= steps; k++) {
      for (let j = 0; j < n; j++) {
        const phi = (k / steps - 0.5) * 3.141,
          angle = ((j + 0.17 * sin(2 * k)) * 2 * PI) / n;
        const rough = 0.83 + 0.29 * rand();
        const power = (a) => Math.sign(a) * abs(a) ** 0.74;
        const u = power(cos(angle) * cos(phi)) * rough,
          v = power(sin(angle) * cos(phi)) * rough;
        const t = min(0.88, power(sin(phi)) * mix(1, rough, cos(phi))) + tilt * u - 0.12 * v;
        const dx = u * r * cos(turn) - v * w * sin(turn),
          dz = v * w * cos(turn) + u * r * sin(turn);
        rows.push(x + dx, y + (t - 0.08) * h, z + dz, t, dx / r, t, dz / r, lichen);
        if (k) {
          const a = base + k * n + j,
            c = base + k * n + ((j + 1) % n);
          idx.push(a, c, a - n, c, c - n, a - n);
        }
      }
    }
  }
  return mesh(rows, idx);
}
function grassMesh() {
  const rows = [];
  for (let i = 0; i < (quiet ? 47200 : 36500); i++) {
    const x = rand() * 49 - 24.5,
      z = quiet ? rand() * 150 - 66 : rand() * 89 - 49,
      d = edge(x, z);
    if (d < 1 || noise(x * 1.1, z * 0.96) + rand() * 0.6 < 0.05) continue;
    const r = rand() ** 3 * 0.26 + 0.08,
      shade = rand();
    stain(x, z, 0.21, 0.2, 63);
    for (let j = 0; j < 10; j++) {
      const dx = (rand() - 0.5) * 0.22,
        dz = (rand() - 0.5) * 0.22,
        h = r * (0.45 + rand() * 0.65);
      rows.push(x + dx, height(x + dx, z + dz) - 0.034, z + dz, h, dx, dz, shade, rand());
    }
  }
  return mesh(rows, null, true);
}
