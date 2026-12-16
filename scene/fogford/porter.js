const gait = quiet ? 1.24 : 1.46,
  feet = new Float32Array(8);
const motion = new Float32Array(
  8 * (1024 + 2 * Object.values(parts).reduce((a, b) => a + b.length / 4, 0)),
);
const splashes = Array.from({ length: 46 }, () => [rand() * 2 * PI, rand(), rand()]);
// Both posing and audio need the boot position, not the centre of the pelvis.
function bootOffset(side, p, wet) {
  const u = side * (0.105 + wet * 0.033);
  const swing = clamp((p - 0.52) / 0.48);
  const w = gait * (p - 0.26 - smooth(0, 1, swing)) * stride;
  return { u, w, swing };
}
function pose() {
  const y = height(x, z),
    a = cos(face),
    b = sin(face);
  const cycle = travel / gait,
    phase = cycle * 2 * PI;
  const wet = 1 - smooth(-0.64, 1, edge(x, z));
  const groundAt = (u, w) => height(x + a * u + b * w, z - b * u + a * w) - y;
  let n = 0;
  function dot(u, h, w, color, r = 0.012) {
    motion[n++] = x + a * u + b * w;
    motion[n++] = y + h;
    motion[n++] = z - b * u + a * w;
    motion[n++] = r;
    motion[n++] = color & 255;
    motion[n++] = (color >> 8) & 255;
    motion[n++] = (color >> 16) & 255;
    motion[n++] = 0;
  }
  function bone(k, u, h, w, alpha = 0, yaw = 0, roll = 0) {
    const c = cos(alpha),
      s = sin(alpha),
      A = cos(yaw),
      B = sin(yaw),
      C = cos(roll),
      S = sin(roll);
    const rows = parts[k];
    for (let j = 0; j < rows.length; j += 4) {
      const px = rows[j] * 0.001,
        py = rows[j + 1] * 0.001,
        pz = rows[j + 2] * 0.001;
      const tx = px * C - py * S,
        ty = px * S + py * C,
        tz = pz * c - ty * s;
      dot(u + tx * A + tz * B, h + ty * c + pz * s, w + tz * A - tx * B, rows[j + 3]);
    }
  }
  const legs = [-1, 1].map((side) => {
    const p = (cycle + (side > 0 ? 0.5 : 0)) % 1;
    const { u, w, swing } = bootOffset(side, p, wet);
    const lift = sin(swing * PI) ** 1.6 * stride;
    return {
      side,
      p,
      u,
      w,
      lift,
      h: groundAt(u, w) + 0.087 + ((quiet ? 0.102 : 0.167) + 0.2 * wet) * lift,
    };
  });
  const hip = min(
    0.942 -
      (quiet ? 0.035 + 0.019 * cos(phase * 2) : 0.047 + 0.029 * cos(phase * 2)) * stride -
      wet * 0.025,
    ...legs.map((l) => l.h + sqrt(0.887 ** 2 - l.w ** 2)),
  );
  const twist = 0.102 * cos(phase) * stride,
    shift = 0.028 * sin(phase) * stride;
  const incline = 0.115 + (0.078 + 0.026 * sin(phase * 2)) * stride + 0.04 * wet;
  bone("torso", shift, hip, 0, incline, twist);
  bone("pack", shift, hip + 0.013 * sin(2 * phase - 1) * stride, 0, incline, twist);
  bone(
    "hood",
    shift,
    hip + 0.665,
    -0.66 * incline - 0.018,
    0.14 * wet,
    quiet
      ? 0.08 * sin(clock * 0.62) + 0.14 * sin(clock * 0.25) - 0.26 * (1 - stride)
      : 0.18 * sin(clock * 1.34) + 0.21 * sin(clock * 0.53),
  );
  for (const { side, p, u, w, h, lift } of legs) {
    const off = (side + 1) * 2;
    feet[off] = x + a * u + b * w;
    feet[off + 1] = y + h;
    feet[off + 2] = z - b * u + a * w;
    feet[off + 3] = p;
    const yaw = atan2(w, hip - h),
      bend = Math.acos(clamp(hypot(w, hip - h) / 0.89));
    bone("thigh", u, hip, 0, yaw - bend);
    bone("calf", u, hip - 0.445 * cos(yaw - bend), 0.445 * sin(yaw - bend), yaw + bend);
    bone("boot", u, h, w, Math.atan((groundAt(u, w + 0.1) - groundAt(u, w - 0.1)) / 0.2) + 0.44 * lift);
    const arm = 0.21 - (quiet ? 0.71 : 0.93) * w,
      reach = side * (0.14 + 0.45 * wet + 0.09 * sin(phase) * stride);
    const shoulder = shift + side * 0.213,
      hh = hip + 0.438,
      ww = -0.44 * incline - side * 0.213 * twist;
    bone("upper", shoulder, hh, ww, arm, 0, reach);
    bone(
      "lower",
      shoulder + 0.31 * sin(reach),
      hh - 0.31 * cos(arm) * cos(reach),
      ww + 0.31 * sin(arm) * cos(reach),
      arm - (quiet ? 0.39 : 0.45) - (quiet ? 0.13 : 0.31) * stride,
      0,
      reach * 0.68,
    );
    // Two loose lengths of orange webbing move below the rigid frame.
    for (let j = 0; j < 32; j++) {
      const s = j / 31;
      dot(
        shift + 0.132 * side + twist * 0.3 + s * (0.061 * sin(phase - s * 4) + 0.045 * side),
        hip + 0.03 - 0.29 * s,
        0.338 + s * 0.06 * sin(clock * 6.1 - s * 4),
        j < 26 ? 0x266bef : 0xb6e4f6,
        0.014,
      );
    }
    if (wet > 0.6 && stride > 0.35) {
      for (const [theta, speed, v] of splashes) {
        const t = quiet ? ((p + 0.11) % 1) * 1.85 : ((p + 0.15) % 0.5) * 0.92;
        const up = t * (1.32 + 1.15 * v) - 4.9 * t * t;
        if (up > 0)
          dot(
            u + sin(theta) * t * (0.37 + speed),
            level(z) - y + up,
            w + t * cos(theta) * speed,
            0xdacfc5,
            0.007 + v * 0.011,
          );
      }
    }
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, porter.vbo);
  gl.bufferData(gl.ARRAY_BUFFER, motion.subarray(0, n), gl.DYNAMIC_DRAW);
  porter.count = n / 8;
}
