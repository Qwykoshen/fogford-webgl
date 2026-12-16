// Sample in world coordinates, independent of the camera. Dash pitch and
// countdown are measured along this same polyline, including the climb.
let guideVisible = true;
const endZ = -24,
  startZ = 24,
  arc = [];
const surface = (x, z) => max(level(z) + 0.105, height(x, z) + 0.094);
function ribbonMesh() {
  const rows = [],
    idx = [];
  let total = 0,
    last;
  for (let i = 0; i <= (startZ - endZ) * 16; i++) {
    const z = startZ - i / 16,
      x = trail(z),
      h = surface(x, z);
    if (last) total += hypot(x - last[0], h - last[1], z - last[2]);
    last = [x, h, z];
    arc.push(total);
    const rot = atan2(trail(z + 0.1) - trail(z - 0.1), 0.2);
    for (const offset of [-0.29, 0, 0.29]) {
      const X = x + offset * cos(rot),
        Z = z - offset * sin(rot);
      rows.push(X, surface(X, Z), Z, total, offset, 0, 0, 0);
    }
    if (i) for (const k of [3 * i, 3 * i + 1]) idx.push(k - 3, k - 2, k, k, k - 2, k + 1);
  }
  return mesh(rows, idx);
}
const ribbon = ribbonMesh();
function distanceOnGuide(z) {
  const i = clamp((startZ - z) * 16, 0, arc.length - 1);
  return mix(arc[floor(i)], arc[Math.ceil(i)], i % 1);
}
function signalFade() {
  return free ? 1 : smooth(0.25, 1.8, time) * (1 - smooth(31.1, 34.55, time));
}
const lineProgram = program(
  terrainV,
  `
in vec4 wp,info;
uniform vec2 progress;
float aa(float f){float w=max(.0005,fwidth(f));return 1.-smoothstep(-w*.5,w*.5,f);}
void main(){
 float range=length(eye-wp.xyz), along=wp.w-progress.x;
 float lateral=abs(info.x);
 // A leading chevron advances with the walker. Leave enough space around
 // the tip for its wings, while the underlying dashed route stays fixed.
 float tip=along-4.14;
 float chevron=max(lateral-.193,abs(tip+lateral*1.45)-.061);
 float phase=abs(fract(wp.w/1.32)-.5);
 float line=max(lateral-.042,max((phase-.31)*1.32,.41-abs(tip+.1)));
 float edge=min(line,chevron);
 float glow=exp(-abs(edge)*22.)*.29;
 vec3 lavender=mix(vec3(.55,.64,1.),vec3(.88,.965,1.),smoothstep(0.,6.,along));
 float sweep=exp(-abs(fract((wp.w-2.55*lens.w)/14.)-.5)*14.);
 vec3 color=mix(lavender,vec3(.52,1.,1.),max(aa(chevron),sweep*.43));
 float alpha=(max(aa(edge)*(.84+.13*sweep),glow))*
   smoothstep(1.,3.8,range)*(1.-.55*smoothstep(19.,41.,range));
 alpha*=.58+.42*smoothstep(-3.,1.,along);
 alpha*=1.-smoothstep(9.*lens.w,9.*lens.w+1.8,along);
 result=vec4(mix(vec3(.21,.65,1.),color,aa(edge)),alpha*progress.y);
}`,
);
const gateProgram = program(
  vert +
    `
void main(){
 // Stamp a screen-facing, depth-tested beacon on each river bank.
 vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*vec2(.32,1.21)-vec2(.16,.09);
 wp=pos;info=vec4(p,0,0);
 gl_Position=project(wp.xyz+right*p.x+vec3(0,p.y,0));
}`,
  `
uniform vec2 progress;
in vec4 wp,info;
void main(){
 vec2 p=info.xy;
 float lower=max(abs(p.x)-.012,abs(p.y-.17)-.17);
 float spine=max(abs(p.x)-.035,abs(p.y-.55)-.237);
 float tip=abs(p.x)+abs(p.y-.894)-.066;
 float edge=min(min(lower,spine),tip);
 float core=1.-smoothstep(-.5*fwidth(edge),.5*fwidth(edge)+.0001,edge);
 float alpha=max(core,exp(-abs(edge)*23.)*.55)*smoothstep(.22,1.75,wp.w-progress.x);
 vec3 amber=vec3(1.,.73,.19);
 vec3 color=mix(amber,vec3(1.,.94,.7),core*(.22+.68*smoothstep(.79,.825,p.y)));
 result=vec4(color,.89*alpha*progress.y);
}`,
);
const posts = mesh(
  [3.2, -3.55].flatMap((z) => {
    const x = trail(z);
    return [x, surface(x, z), z, distanceOnGuide(z), 0, 0, 0, 0];
  }),
  null,
  true,
);
for (const pr of [lineProgram, gateProgram]) pr.progress = gl.getUniformLocation(pr.pr, "progress");
function drawGuide(use) {
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.depthMask(false);
  const along = distanceOnGuide(z),
    fade = signalFade();
  use(lineProgram);
  gl.uniform2f(lineProgram.progress, along, fade);
  gl.bindVertexArray(ribbon.vao);
  gl.drawElements(gl.TRIANGLES, ribbon.count, gl.UNSIGNED_INT, 0);
  use(gateProgram);
  gl.uniform2f(gateProgram.progress, along, fade);
  gl.bindVertexArray(posts.vao);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, posts.count);
  gl.depthMask(true);
  gl.disable(gl.BLEND);
}
