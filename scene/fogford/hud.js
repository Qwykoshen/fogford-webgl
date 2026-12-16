// Small independent plates stay crisp at movie resolution. No source art
// or game textures are included. Everything is composited into the GL canvas.
const hudButton = document.createElement("button");
let hudVisible = true;
hudButton.textContent = "隐藏界面";
ui.querySelector("span").before(hudButton);
hudButton.onclick = () => {
  hudVisible = !hudVisible;
  hudButton.textContent = hudVisible ? "隐藏界面" : "显示界面";
  controls();
};
function plate(w, h, draw) {
  const sheet = document.createElement("canvas");
  sheet.width = w * 2;
  sheet.height = h * 2;
  const c = sheet.getContext("2d");
  c.scale(2, 2);
  c.fillStyle = c.strokeStyle = "#b8f3f6";
  c.shadowColor = "rgba(3,24,39,.91)";
  c.shadowBlur = 10;
  draw(c);
  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  return { w, h, tex };
}
const gear = plate(212, 186, (c) => {
  function icon(x, y, p, stroke = 0, a = 1) {
    c.save();
    c.translate(x, y);
    c.globalAlpha = a;
    if (stroke) {
      c.lineWidth = stroke;
      c.stroke(new Path2D(p));
    } else c.fill(new Path2D(p), "evenodd");
    c.restore();
  }
  icon(
    45,
    84,
    "M-21-18 L21-18 L20 7 Q18 16 0 23 Q-18 16-20 7Z M-4-11 h8 v8 h8 v8 h-8 v8 h-8 v-8 h-8 v-8 h8Z",
  );
  icon(
    106,
    32,
    "M-24-7 L-5-9 L0-6 L5-9 L24-7 L22 6 L10 10 L4 4 L-4 4 L-10 10 L-22 6Z M-19-3 L-16 4 L-10 5 L-5-3Z M19-3 L16 4 L10 5 L5-3Z",
  );
  icon(
    166,
    83,
    "M-19 15 L4-9 Q2-20 15-22 L11-14 L16-10 L22-17 Q25-4 11-3 L-13 21 Q-20 23-19 15Z M-17 16 l3-3 3 3-3 3Z",
  );
  icon(166, 83, "M-23-11 L-12-22 L-6-16 L-9-13 L19 15 L14 20 L-13-9 L-17-5Z");
  icon(106, 131, "M-20-20 L-5-5 M20-20 L5-5 M-20 20 L-5 5 M20 20 L5 5", 3.3, 0.81);
  icon(106, 131, "M0-2.3 L2.3 0 0 2.3-2.3 0Z");
});
const track = plate(318, 148, (c) => {
  c.fillStyle = "#d7ffff";
  c.font = '38px "Segoe UI",sans-serif';
  c.fillText("“Bones”", 12, 47);
  c.letterSpacing = "1.1px";
  c.font = '25px "Segoe UI",sans-serif';
  c.fillText("LOW ROAR", 27, 83);
  c.letterSpacing = "0.4px";
  c.fillStyle = "#c0edf2";
  c.font = '18px "Segoe UI",sans-serif';
  c.fillText(signal ? "feat. Jófríður Ákadóttir" : "Nevado Music", 27, 116);
});
const rangePlates = new Map();
function waypoint(m) {
  if (!rangePlates.has(m))
    rangePlates.set(
      m,
      plate(94, 100, (c) => {
        c.textAlign = "center";
        c.font = 'bold 20px "Segoe UI"';
        c.fillStyle = "#b4e6ff";
        c.fillText("C5", 47, 24);
        c.lineWidth = 1.35;
        c.stroke(new Path2D("M47 29 L47 52 M47 54 l5 5 -5 5 -5 -5Z"));
        c.font = '18px "Segoe UI"';
        c.fillText(m + " m", 47, 86);
      }),
    );
  return rangePlates.get(m);
}
const blit = program(
  `
uniform vec4 rect;
out vec2 uv;
void main(){
 uv=vec2(gl_VertexID&1,gl_VertexID>>1);
 gl_Position=vec4((rect.xy+rect.zw*uv-.5)*vec2(2.,-2.),0.,1.);
}`,
  `
uniform sampler2D graphic;
uniform float opacity;
in vec2 uv;
void main(){result=opacity<0.?vec4(0.,0.,0.,-opacity):opacity*texture(graphic,uv);}
`,
);
const loc = (k) => gl.getUniformLocation(blit.pr, k);
const rect = loc("rect"),
  opacity = loc("opacity");
gl.uniform1i(loc("graphic"), 2);
function overlay(camera, angle, look, lensScale) {
  const aspect = screenCanvas.width / screenCanvas.height;
  gl.useProgram(blit.pr);
  gl.bindVertexArray(null);
  gl.activeTexture(gl.TEXTURE2);
  gl.disable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  function draw(tex, x, y, a) {
    if (a < 0.001) return;
    gl.bindTexture(gl.TEXTURE_2D, tex.tex);
    gl.uniform4f(rect, x, y, tex.w / 1080 / aspect, tex.h / 1080);
    gl.uniform1f(opacity, a);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  if (hudVisible) {
    draw(
      gear,
      0.033,
      0.759,
      0.69 * (free ? 1 : signal ? signalFade() : smooth(1, 5, time) * (1 - smooth(154, 164, time))),
    );
    draw(
      track,
      min(signal ? 0.705 : 0.742, 1 - 0.23 / aspect),
      signal ? 0.432 : 0.345,
      signal
        ? smooth(1.75, 3.55, clock) * (1 - smooth(10.5, 12.8, clock))
        : smooth(4.5, 7.7, clock) * (1 - smooth(21, 24.8, clock)),
    );
    // Single survey point on the far bank, in world space.
    const strength = signal
      ? guideVisible
        ? signalFade() * smooth(endZ - 1, endZ + 1, z)
        : 0
      : smooth(25, 19, z) * (1 - smooth(2, -4, z));
    if (strength > 0.01) {
      const targetZ = signal ? endZ : -9;
      const dx = trail(targetZ) - camera[0],
        dy = height(trail(targetZ), targetZ) + (signal ? 1.1 : 0.36) - camera[1],
        dz = targetZ - camera[2];
      const axis = sin(angle) * dx + cos(angle) * dz,
        depth = -sin(look) * dy - cos(look) * axis;
      if (depth > 1) {
        const u = 0.459 + (0.5 * lensScale * (dx * cos(angle) - dz * sin(angle))) / depth / aspect;
        const v = 0.5 - (0.5 * lensScale * (dy * cos(look) - sin(look) * axis)) / depth;
        const clear = smooth(0.046, 0.099, hypot((u - 0.459) * aspect, v - 0.559));
        draw(
          waypoint(
            Math.round(
              signal ? arc.at(-1) - distanceOnGuide(z) + abs(trail(z) - x) : hypot(x - trail(-9), z + 9),
            ),
          ),
          u - 47 / 1080 / aspect,
          v - 59 / 1080,
          0.79 * strength * clear,
        );
      }
    }
  }
  // Leave an illuminated last frame in the player so the valley stays explorable.
  const fade =
    location.hash === "#capture"
      ? 0.22 * (1 - smooth(0, 2.5, time)) + smooth(signal ? 36 : 171.8, duration, time)
      : 0;
  if (fade > 0.0001) {
    gl.uniform4f(rect, 0, 0, 1, 1);
    gl.uniform1f(opacity, -fade);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  gl.disable(gl.BLEND);
  gl.enable(gl.DEPTH_TEST);
}
