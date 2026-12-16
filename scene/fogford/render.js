const screenCanvas = document.querySelector("canvas"),
  ui = document.querySelector("footer");
const gl = screenCanvas.getContext("webgl2", {
  alpha: false,
  antialias: true,
  powerPreference: "high-performance",
});
if (!gl) throw Error("请用支持 WebGL 2 的桌面浏览器打开");
function mesh(rows, idx, blade = false) {
  const vao = gl.createVertexArray(),
    vbo = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(rows), rows.length ? gl.STATIC_DRAW : gl.DYNAMIC_DRAW);
  for (let i = 0; i < 2; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16);
    if (blade) gl.vertexAttribDivisor(i, 1);
  }
  if (idx) {
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW);
  }
  return { vao, vbo, count: idx ? idx.length : rows.length / 8 };
}
function texture(i, w, data, repeat) {
  gl.activeTexture(gl.TEXTURE0 + i);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, w, 0, gl.RED, gl.UNSIGNED_BYTE, data);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, k, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
}
const base = `#version 300 es
precision highp float;
uniform sampler2D grains,shadows;
uniform vec3 eye,right,up,front,actor;
uniform vec4 lens,steps[2];
float n(vec2 p){return texture(grains,(p+.5)/256.).r;}
float fb(vec2 p){return .51*n(p)+.28*n(p*2.12)+.14*n(p*4.31)+.07*n(p*8.57);}
const bool quiet=${quiet};
vec4 project(vec3 p){
 vec3 q=p-eye;
 float d=dot(q,front);
 return vec4(dot(q,right)*lens.x-.082*d,dot(q,up)*lens.y,d*1.0004-.20,d);
}
float ao(vec2 p){return texture(shadows,p/156.+.5).r*(1.-smoothstep(76.,78.,max(abs(p.x),abs(p.y))));}
const vec3 L=vec3(.51,.69,-.51);
`;
const frag = `
out vec4 result;
float contact(vec3 p){
 vec2 d=(p.xz-actor.xz+vec2(.28,-.18))*vec2(1.,1.25);
 float occ=.31*exp(-dot(d,d)*1.94);
 for(int i=0;i<2;i++){
  vec3 q=steps[i].xyz-p;
  occ+=.62*exp(-19.*dot(q,q));
 }
 return 1.-min(.74,occ);
}
vec4 mist(vec3 c,vec3 p){
 float d=length(eye-p);
 float low=exp(-abs(p.y-14.)*.066);
 float clouds=smoothstep(.32,.7,fb(p.xz*.026+lens.w*.011));
 float fog=1.-exp(-max(0.,d-10.)*(.0059+.0051*low*clouds));
 vec3 air=mix(vec3(.54,.613,.66),vec3(.83,.831,.778),.38*low+.27*clouds);
 if(quiet){
   float bank=exp(-abs(p.y-6.-4.*sin(p.x*.15+lens.w*.12))*.205);
   float layer=smoothstep(.34,.68,fb(p.xz*vec2(.021,.046)+lens.w*.013));
   fog=1.-exp(-max(0.,d-6.)*(.0061+.0069*clouds*low+.013*bank*layer));
   c=mix(c,vec3(dot(c,vec3(.27,.59,.14))),.17)*vec3(.955,.983,1.044)+vec3(.006,.014,.021);
   air+=vec3(.012,.014,.02);
 }
 return vec4(mix(c,air,fog),1.);
}
`;
const vert = `
layout(location=0)in vec4 pos;
layout(location=1)in vec4 attr;
out vec4 wp,info;
`;
function program(v, f) {
  const pr = gl.createProgram();
  for (const [kind, src] of [
    [gl.VERTEX_SHADER, base + v],
    [gl.FRAGMENT_SHADER, base + frag + f],
  ]) {
    const s = gl.createShader(kind);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(pr, s);
  }
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(pr));
  const u = (name) => gl.getUniformLocation(pr, name);
  gl.useProgram(pr);
  gl.uniform1i(u("grains"), 0);
  gl.uniform1i(u("shadows"), 1);
  return { pr, u: ["eye", "right", "up", "front", "actor", "lens", "steps[0]"].map(u) };
}
const sky = program(
  `out vec2 uv;
void main(){
 uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;
 gl_Position=vec4(uv,1.,1.);
}`,
  `in vec2 uv;
void main(){
 vec3 ray=normalize(front+right*(uv.x+.082)/lens.x+up*uv.y/lens.y);
 vec2 p=ray.xz*(3.2/(.18+max(.0,ray.y)))+lens.w*.023;
 float a=fb(p+2.*fb(p*1.7))*.82+fb(p*4.)*.18;
 float clearing=pow(max(0.,dot(normalize(vec3(.24,.38,-1)),ray)),7.);
 vec3 color=mix(vec3(.58,.65,.67),vec3(.99,.971,.864),smoothstep(.19,.71,a+.23*clearing));
 result=vec4(mix(vec3(.834,.845,.808),color,smoothstep(0.,.26,ray.y)),1.);
}`,
);
const terrainV = vert + `void main(){wp=pos;info=attr;gl_Position=project(pos.xyz);}`;
const stoneFrag = `
in vec4 wp,info;
vec3 rockColor(vec3 p,vec3 N,float green){
 vec2 uv=p.xz+p.y*vec2(1.33,-.75);
 vec2 q=vec2(p.x*.8+p.z,p.y*2.1+p.x*.45+p.z*.32);
 float broad=fb(uv*2.1);
 float vein=abs(fb(q*5.4+broad*3.)-.49);
 float flecks=n(uv*55.);
 float ridges=fb(q*11.+broad*5.);
 float gx=fb(uv*12.);
 vec3 norm=normalize(N+vec3(ridges-.5,0.,gx-.5)*1.46);
 vec3 c=mix(vec3(.062,.080,.095),vec3(.245,.27,.265),smoothstep(.22,.79,broad));
 c*=.53+.47*smoothstep(.005,.077,vein)+.59*(flecks-.5);
 float lit=max(.0,dot(norm,L));
 c*=.76+.76*lit;
 c+=vec3(.12,.14,.14)*pow(max(0.,dot(norm,normalize(L+normalize(eye-p)))),12.);
 c+=.13*lit*smoothstep(.56,.68,ridges);
 float moss=smoothstep(.47,.61,broad+.34*(N.y-.86)+green);
 vec3 canopy=mix(vec3(.157,.194,.091),vec3(.371,.397,.175),ridges+flecks-.51);
 return mix(c,canopy*(.76+.5*lit),moss);
}
`;
const stones = program(
  terrainV,
  stoneFrag +
    `
void main(){
 vec3 p=wp.xyz,facet=normalize(cross(dFdx(p),dFdy(p)));
 vec3 N=normalize(.77*facet+.23*normalize(info.xyz));
 vec3 c=rockColor(p,N,info.w*.35-.27);
 c*=mix(.50,1.,smoothstep(-.22,.68,wp.w));
 result=mist(c,p);
}`,
);
const ground = program(
  terrainV,
  stoneFrag +
    `
void main(){
 vec3 p=wp.xyz,N=normalize(info.xyz);
 vec2 uv=p.xz;
 float field=fb(uv*.28),patches=fb(uv*3.1),grain=n(uv*72.);
 float lines=n(vec2(uv.x-uv.y*.37,uv.y*.32)*28.+patches);
 float tuft=fb(uv*13.+field);
 float dry=clamp(.55+(field-.55)*1.75+(patches-.5)*.57,0.,1.);
 vec3 c=mix(vec3(.151,.218,.112),vec3(.47,.487,.218),dry);
 c+=vec3(.031,.029,.009)*smoothstep(.51,.66,tuft);
 c*=1.+.33*(grain-.5)+.7*(tuft-.5)+.21*(lines-.5);
 float creek=1.-smoothstep(.64,.97,wp.w+(field-.5)*3.1+patches-.5);
 vec3 gravel=mix(vec3(.068,.095,.112),vec3(.26,.28,.263),smoothstep(.14,.86,n(uv*24.)));
 gravel+=.19*pow(grain,5.);
 c=mix(c,gravel,creek);
 float direct=dot(N,L);
 c*=.63+direct*.52;
 float cliff=smoothstep(.21,.51,1.-N.y+.47*(field-.35)+.25*smoothstep(19.,47.,p.y));
 if(cliff>.001){
   vec3 rock=rockColor(p*.45,N,-.13);
   rock*=.61+.63*fb(vec2(p.x+p.y*.19,p.z*.42)*.74);
   c=mix(c,rock,cliff);
 }
 c*=(1.-.81*ao(uv))*(1.-.76*info.w)*contact(p);
 c*=.92+.17*n(uv*.067+lens.w*.014);
 result=mist(c,p);
}`,
);
const river = program(
  vert +
    `
void main(){
 wp=pos;info=attr;
 vec2 p=vec2(attr.x,pos.z-lens.w*1.55);
 wp.y+=.073*(n(p*3.)-.5)+.031*sin(p.y*8.+9.*n(p*.77));
 gl_Position=project(wp.xyz);
}`,
  `
in vec4 wp,info;
void main(){
 vec3 p=wp.xyz;
 vec2 v=vec2(info.x,p.z-lens.w*1.56);
 float large=fb(v*1.63);
 vec2 flow=v*vec2(3.1,2.17)+1.7*large;
 float a=fb(flow),b=n(v*vec2(4.,21.)+large*5.);
 float lace=1.-smoothstep(.01,.06,abs(a-.486));
 float shelter=ao(p.xz);
 float wake=ao(p.xz-vec2(.0,.89));
 float shore=1.-smoothstep(.0,.11,abs(wp.w));
 float eddy=.15*shore+.25*wake+.21*shelter+.33*smoothstep(.05,.48,info.y);
 for(int i=0;i<2;i++){
   vec2 q=p.xz-steps[i].xz;
   float r=length(q)+.18*(a-.5);
   eddy+=.45*exp(-10.*r*r)+.42*exp(-.99*r)*pow(.5+.5*cos(22.*r-lens.w*9.),8.);
 }
 float ripple=fb(flow*vec2(4.9,8.7)+a*3.+vec2(0.,lens.w*3.1));
 float surge=.29+.93*(large-.35)+.46*(b-.5)+eddy+.37*(ripple-.5);
 float foam=smoothstep(.63,.94,surge+.16*lace);
 vec3 reflected=vec3(.622,.68,.686);
 float reflectance=smoothstep(.18,.79,a*.65+b*.35);
 vec3 c=mix(vec3(.096,.154,.169),reflected,reflectance*.5);
 c=mix(c,vec3(.833,.871,.847),foam*.92);
 c+=.32*(ripple-.48);
 c*=1.-shelter*.51;
 result=mist(c*contact(p),p);
}`,
);
const tussock = program(
  vert +
    `
void main(){
 float tip=float(gl_VertexID==2);
 vec3 p=pos.xyz;
 float wind=sin(p.z*1.17+p.x*.96-lens.w*2.88);
 p+=tip*vec3(attr.x+pos.w*(.22+wind*.14),pos.w,attr.y);
 p+=(1.-tip)*(float(gl_VertexID)-.5)*right*(.009+pos.w*.094);
 wp=vec4(p,tip);info=attr;
 gl_Position=project(p);
}`,
  `
in vec4 wp,info;
void main(){
 vec3 c=mix(vec3(.173,.233,.104),vec3(.45,.454,.198),info.z);
 c*=(.49+.66*wp.w+.35*info.w)*(1.-.71*ao(wp.xz))*contact(wp.xyz);
 result=mist(c,wp.xyz);
}`,
);
const ink = program(
  vert +
    `
void main(){
 wp=pos;info=attr;gl_Position=project(pos.xyz);
 gl_PointSize=max(1.39,lens.z*pos.w/max(.1,gl_Position.w));
}`,
  `
in vec4 wp,info;
void main(){
 vec2 q=gl_PointCoord*2.-1.;
 if(dot(q,q)>1.)discard;
 float grain=n((wp.xy+wp.z)*89.);
 float shade=mix(.73,.96,smoothstep(.04,1.6,wp.y-actor.y))+.04*grain;
 result=vec4(info.rgb/255.*shade,1.);
 if(quiet)result=mist(info.rgb/255.*shade,wp.xyz);
}`,
);
const terrain = groundMesh(),
  stream = riverMesh(),
  basalt = rockMesh(),
  tufts = grassMesh(),
  porter = mesh([]);
texture(0, 256, noiseData, true);
texture(1, mapSize, occlusion, false);
gl.enable(gl.DEPTH_TEST);
function render(camera, angle, look, lensScale) {
  const W = screenCanvas.width,
    H = screenCanvas.height;
  const A = cos(angle),
    B = sin(angle),
    P = sin(look),
    Q = cos(look);
  gl.viewport(0, 0, W, H);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  function use({ pr, u }) {
    gl.useProgram(pr);
    gl.uniform3fv(u[0], camera);
    gl.uniform3f(u[1], A, 0, -B);
    gl.uniform3f(u[2], -B * P, Q, -A * P);
    gl.uniform3f(u[3], -B * Q, -P, -A * Q);
    gl.uniform3f(u[4], x, height(x, z), z);
    gl.uniform4f(u[5], (lensScale * H) / W, lensScale, lensScale * H, clock);
    gl.uniform4fv(u[6], feet);
  }
  gl.disable(gl.DEPTH_TEST);
  use(sky);
  gl.bindVertexArray(null);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.enable(gl.DEPTH_TEST);
  for (const [shader, m] of [
    [ground, terrain],
    [stones, basalt],
    [river, stream],
  ]) {
    use(shader);
    gl.bindVertexArray(m.vao);
    gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0);
  }
  use(tussock);
  gl.bindVertexArray(tufts.vao);
  gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, tufts.count);
  use(ink);
  gl.bindVertexArray(porter.vao);
  gl.drawArrays(gl.POINTS, 0, porter.count);
  if (signal && guideVisible && hudVisible) drawGuide(use);
  if (quiet) overlay(camera, angle, look, lensScale);
}
