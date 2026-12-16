// Effects run on the gait clock. The optional music stays out of the source
// tree and is embedded in the private local player only by score.py.
const effectsGain = quiet ? 0.53 : 0.85,
  music = document.querySelector("#score");
const fullPlayer = Boolean(music?.hasAttribute("data-full-player"));
// Contact at phase 0, lift during the upswing and entry at the same
// phase as the visible spray. Never play missed contacts after a seek.
function bootEvents(previous, emit) {
  if (stride <= 0.16 || travel <= previous || travel - previous > gait * 0.45) return;
  for (const side of [-1, 1]) {
    const offset = side > 0 ? 0.5 : 0;
    for (const [kind, p] of [
      ["lift", 0.66],
      ["entry", 0.89],
      ["land", 0],
    ]) {
      if (floor(previous / gait + offset - p) === floor(travel / gait + offset - p)) continue;
      const { u, w } = bootOffset(side, p, 1 - smooth(-0.64, 1, edge(x, z)));
      const bx = x + cos(face) * u + sin(face) * w,
        bz = z - sin(face) * u + cos(face) * w;
      const depth = level(bz) - height(bx, bz);
      const wet = smooth(-0.022, 0.092, depth);
      if (kind !== "land" && wet <= 0.01) continue;
      const gravel = 1 - smooth(0.43, 1.22, edge(bx, bz));
      emit({ side, kind, wet, gravel, depth });
    }
  }
}
function soundscape(
  ctx,
  soft = Boolean(music?.hasAttribute("data-soft")),
  stepDb = Number(music?.dataset.stepDb ?? 0),
) {
  const stepGain = 10 ** (stepDb / 20);
  const random = rng(713),
    hz = ctx.sampleRate,
    len = hz * 7;
  const noise = ctx.createBuffer(2, len, hz);
  for (let i = 0; i < 2; i++) {
    const ch = noise.getChannelData(i);
    for (let j = 0; j < len; j++) ch[j] = random() * 2 - 1;
  }
  function gain(out, value) {
    const node = ctx.createGain();
    node.gain.value = value;
    node.connect(out);
    return node;
  }
  let bus = ctx.destination;
  if (quiet) {
    for (const [kind, f, q, db] of [
      ["lowpass", 3800, 0.01, 0],
      ["peaking", 1600, 0.7, -3.4],
      ["highpass", 62, 0.01, 0],
    ]) {
      const node = ctx.createBiquadFilter();
      node.type = kind;
      node.frequency.value = f;
      node.Q.value = q;
      node.gain.value = db;
      node.connect(bus);
      bus = node;
    }
  }
  const master = gain(bus, effectsGain);
  const wind = gain(master, 0),
    pan = ctx.createStereoPanner();
  pan.connect(master);
  const water = gain(pan, 0);
  function band(out, f, q, amp, start = 0, dur = 0, attack = 0) {
    const src = ctx.createBufferSource(),
      filt = ctx.createBiquadFilter(),
      level = gain(out, amp);
    src.buffer = noise;
    src.loop = true;
    src.connect(filt);
    filt.type = "bandpass";
    filt.frequency.value = f;
    filt.Q.value = q;
    filt.connect(level);
    src.start(start, random() * 6);
    if (dur) {
      level.gain.setValueAtTime(0, start);
      level.gain.linearRampToValueAtTime(amp, start + (attack || min(quiet ? 0.029 : 0.015, dur * 0.19)));
      if (attack) level.gain.linearRampToValueAtTime(amp * 0.48, start + attack + (dur - attack) * 0.24);
      level.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      src.stop(start + dur);
    }
    return filt.frequency;
  }
  band(wind, 137, 1.15, 0.34);
  const gust = band(wind, 329, 1.7, 0.101);
  band(water, 646, 0.71, 0.27);
  band(water, 3342, 0.93, quiet ? 0.035 : 0.069);
  band(water, 191, 1.4, 0.3);
  function click(out, start, amp, f1, f2, dur) {
    const osc = ctx.createOscillator(),
      env = gain(out, 0.0001);
    osc.frequency.setValueAtTime(f1, start);
    osc.frequency.exponentialRampToValueAtTime(f2, start + dur * 0.65);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(amp, start + (quiet ? 0.013 : 0.005));
    env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(env);
    osc.start(start);
    osc.stop(start + dur);
  }
  function distance(now, t, x, z, yaw) {
    const near = 1 / (1 + max(0, edge(x, z)) * 0.36);
    const swell = 0.5 + 0.23 * sin(t * 0.85) + 0.21 * sin(t * 1.13 + 3.4);
    wind.gain.setTargetAtTime(0.31 + 0.53 * swell, now, 0.16);
    gust.setTargetAtTime(281 + 261 * swell, now, 0.33);
    pan.pan.setTargetAtTime(clamp((center(z) - x) / 6, -1, 1) * 0.52 * cos(yaw), now, 0.28);
    water.gain.setTargetAtTime((0.07 + 0.49 * near) * (0.923 + 0.077 * sin(2.9 * t)), now, 0.16);
  }
  function foot(now, x, z, k, strength) {
    const d = edge(x, z),
      wet = d < -0.15,
      grit = d < 1.15;
    const outlet = ctx.createStereoPanner();
    outlet.pan.value = k % 2 ? 0.12 : -0.12;
    outlet.connect(master);
    const out = gain(outlet, (0.82 + 0.24 * random()) * strength * (quiet ? 0.49 : 1));
    // Short sole impact followed by loose material settling.
    band(out, 132 + 83 * random(), 0.84, wet ? 0.53 : 1.43, now, 0.246);
    click(out, now, quiet ? 0.06 : 0.14, 119 + 22 * random(), 47, 0.174);
    if (wet) {
      const pitch = band(out, 753, 0.67, 0.52, now, 0.55);
      pitch.setValueAtTime(620, now);
      pitch.linearRampToValueAtTime(2250, now + 0.25);
      for (let i = 0; i < (quiet ? 4 : 10); i++) {
        const f = 390 + random() ** 2 * 1780;
        click(out, now + 0.32 * random(), 0.013 + random() * 0.023, f, f * 1.68, 0.04 + random() * 0.059);
      }
    } else {
      band(out, grit ? 1457 : 911, 0.85, grit ? 0.266 : 0.158, now + 0.026, 0.287);
      for (let i = 0; i < (grit ? 7 : 3); i++)
        band(out, 1120 + 3110 * random(), 2, 0.09 * random(), now + 0.151 * random(), 0.044);
    }
    band(out, 1180, 0.85, 0.062, now + 0.2, 0.168);
  }
  function softFoot(now, { side, kind, wet, gravel, depth }) {
    const stereo = ctx.createStereoPanner();
    stereo.pan.value = side * 0.13 * cos(face - heading);
    stereo.connect(master);
    const out = gain(stereo, stepGain * 0.26 * stride * (0.91 + random() * 0.18));
    const tone = 0.88 + random() * 0.24;
    if (kind === "land") {
      // Sole compresses, then rolls forward. Submerged contacts are muffled.
      band(out, 173 * tone, 0.9, mix(0.78, 0.14, wet), now, 0.225, 0.038);
      const dry = 1 - wet;
      if (dry > 0.01) {
        band(out, mix(748, 1180, gravel) * tone, 0.84, 0.165 * dry, now + 0.02, 0.234, 0.049);
        band(out, 380 * tone, 1.05, 0.24 * dry, now + 0.106, 0.183, 0.039);
        if (gravel > 0.05) {
          for (let j = 0; j < 6; j++)
            band(
              out,
              910 + random() * 1800,
              2.3,
              (0.08 + random() * 0.16) * gravel * dry,
              now + 0.018 + random() ** 1.6 * 0.172,
              0.068,
              0.006,
            );
        }
      }
    } else {
      // Spread the water movement over the lift and re-entry. A few quiet
      // resonances under the spray keep it distinct from dry gravel.
      const lift = kind === "lift",
        amount = wet * (0.75 + 0.25 * smooth(0.05, 0.29, depth));
      const f0 = (lift ? 460 : 940) * tone;
      const wash = band(
        out,
        f0,
        0.88,
        (lift ? 0.173 : 0.38) * amount,
        now,
        lift ? 0.33 : 0.421,
        lift ? 0.095 : 0.031,
      );
      wash.setValueAtTime(f0, now);
      wash.exponentialRampToValueAtTime((lift ? 1510 : 401) * tone, now + 0.21);
      for (let j = 0; j < (lift ? 3 : 5); j++) {
        const f = (lift ? 565 : 335) + random() ** 1.7 * 934;
        click(
          out,
          now + (lift ? 0.106 : 0.027) + random() * 0.164,
          (0.024 + random() * 0.028) * amount,
          f,
          f * (1.14 + random() * 0.23),
          0.051 + random() * 0.056,
        );
      }
    }
  }
  function steps(now, previous) {
    if (soft) return bootEvents(previous, (event) => softFoot(now, event));
    const k = floor((travel * 2) / gait);
    if (k > floor((previous * 2) / gait) && stride > 0.16) foot(now, x, z, k, stride);
  }
  return { ctx, master, distance, steps };
}
const audioButton = document.getElementById("audio");
let soundtrack,
  enabled = Boolean(music);
if (music) {
  music.volume = 0;
  audioButton.textContent = "静音";
}
function syncMusic(reset = false) {
  if (!music) return;
  if (reset) music.currentTime = 0;
  music.loop = free;
  music.muted = !enabled;
  if (!playing) {
    music.pause();
    return;
  }
  if (!soundtrack) soundtrack = soundscape(new AudioContext());
  if (enabled) soundtrack.ctx.resume();
  if (music.paused)
    music.play().catch((e) => {
      if (e.name !== "AbortError") {
        playing = false;
        controls();
        pause.textContent = "点击播放";
      }
    });
}
audioButton.onclick = async () => {
  if (!soundtrack) soundtrack = soundscape(new AudioContext());
  enabled = !enabled;
  if (music) {
    music.muted = !enabled;
    if (!enabled) soundtrack.master.gain.value = 0;
  }
  audioButton.textContent = enabled ? "静音" : "开声音";
  if (enabled) await soundtrack.ctx.resume();
  else await soundtrack.ctx.suspend();
  controls();
};
function liveAudio(prev) {
  const remaining =
    fullPlayer && Number.isFinite(music.duration)
      ? music.duration - music.currentTime
      : duration - (music ? music.currentTime : time);
  if (music) {
    const u = music.currentTime;
    music.volume = (signal ? 0.5 : 0.67) * min(1, u / (signal ? 2.1 : 1.3), clamp(remaining / 4.2));
  }
  if (!enabled || !soundtrack) return;
  const t = soundtrack.ctx.currentTime;
  const end = quiet && !free ? clamp(remaining / 3) : 1;
  soundtrack.master.gain.setTargetAtTime(playing ? effectsGain * end : 0, t, 0.13);
  if (!playing) return;
  soundtrack.distance(t, clock, x, z, heading);
  soundtrack.steps(t, prev);
}
// This offline path advances the same automatic route without drawing frames.
async function filmSound(soft = false, stepsOnly = false, stepDb = 0) {
  const rate = 48000,
    context = new OfflineAudioContext(2, rate * duration, rate);
  const score = soundscape(context, soft, stepDb);
  let previous = 0;
  for (let i = 0; i < duration * 60; i++) {
    const t = i / 60;
    automatic(t);
    if (!stepsOnly && i % 4 === 0) score.distance(t, t, x, z, heading);
    score.steps(t, previous);
    previous = travel;
  }
  score.master.gain.setValueAtTime(effectsGain, duration - (quiet ? 3 : 1.54));
  score.master.gain.linearRampToValueAtTime(0, duration);
  const mix = await context.startRendering();
  const stereo = new Int16Array(mix.length * 2);
  let peak = 0;
  for (let c = 0; c < 2; c++) {
    const data = mix.getChannelData(c);
    for (let i = 0; i < data.length; i++) {
      peak = max(peak, abs(data[i]));
      stereo[2 * i + c] = Math.round(32767 * clamp(data[i], -1, 1));
    }
  }
  const minPeak = 0.01 * (stepsOnly && soft ? 10 ** (stepDb / 20) : 1);
  if (peak > 1 || peak < minPeak) throw Error("Unexpected mix level " + peak);
  const bytes = new Uint8Array(stereo.buffer),
    chunks = [];
  for (let i = 0; i < bytes.length; i += 8192)
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
  return btoa(chunks.join(""));
}
