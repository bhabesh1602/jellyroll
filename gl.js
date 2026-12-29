// Jellyroll renderer (WebGL2). Two stages:
//  1. develop: photo + film settings + paper settings + handwriting -> one print texture
//  2. draw: bent, lit, glossy prints with thickness, soft shadows and motion blur
'use strict';

const NOISE = `
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ return vnoise(p)*.5 + vnoise(p*2.1+7.)*.3 + vnoise(p*4.3+3.)*.2; }`;

const FULL_VS = `#version 300 es
layout(location=0) in vec2 q; uniform vec4 uBox; out vec2 v;
void main(){ v = vec2(q.x, 1. - q.y); vec2 p = mix(uBox.xy, uBox.zw, v); gl_Position = vec4(p.x*2.-1., 1.-p.y*2., 0., 1.); }`;

const COPY_FS = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D uTex; uniform float uGain, uFlip;
void main(){ o = texture(uTex, vec2(v.x, mix(v.y, 1.-v.y, uFlip))) * uGain; }`;

const DEVELOP_FS = `#version 300 es
precision highp float; in vec2 v; out vec4 o;
uniform sampler2D uPhoto, uInk;
uniform vec4 uCrop, uRect; uniform vec2 uSize; uniform vec3 uPaper; uniform float uSeed;
uniform float uF[13]; // strength exposure contrast colour warmth tint fade flash vignette soft glow grain chemistry
uniform float uP[6];  // texture dust yellow wear torn corners
${NOISE}
float box(vec2 p, vec2 b, float r){ vec2 d = abs(p) - b + r; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r; }
vec3 film(vec2 pv){
  vec2 uv = uCrop.xy + pv * uCrop.zw;
  vec3 raw = textureLod(uPhoto, uv, 0.).rgb;
  vec3 c = textureLod(uPhoto, uv, uF[9] * 2.4).rgb;
  vec3 halo = vec3(0.);
  for (int i = 0; i < 10; i++) { float a = float(i) * 2.4, r = .018 + .009 * float(i); halo += textureLod(uPhoto, uv + vec2(cos(a), sin(a)) * r * uCrop.zw, 4.).rgb; }
  halo *= .1;
  c = 1. - (1. - c) * (1. - max(halo - .42, 0.) * uF[10] * 1.3);
  c = mix(c, halo, uF[10] * .10);
  vec2 q = pv - .5; float r2 = dot(q, q);
  c *= exp2(uF[1] * 1.4);
  c *= 1. + uF[7] * (.75 - 2.6 * r2);
  c = mix(c, c * (1.7 - c * .7), uF[7] * .4);
  c = clamp(c, 0., 1.6);
  c = (c - .46) * (1. + uF[2] * .8) + .46;
  float g = dot(c, vec3(.3, .59, .11));
  c = mix(vec3(g), c, 1. + uF[3]);
  c *= vec3(1. + uF[4] * .22, 1. + uF[4] * .03, 1. - uF[4] * .26);
  c *= vec3(1. + uF[5] * .10, 1. - uF[5] * .14, 1. + uF[5] * .10);
  c = max(c, 0.); c = c / (1. + max(c - .75, 0.) * .55);         // soft shoulder, like film
  c = mix(c, c * vec3(.80, .775, .725) + vec3(.120, .140, .145), uF[6]); // instant film: creamy whites, cool lifted blacks
  c *= 1. - uF[8] * smoothstep(.12, .62, r2) * 1.1;
  float blot = fbm(pv * 3.2 + uSeed), edge = min(min(pv.x, 1. - pv.x), min(pv.y, 1. - pv.y));
  float ch = uF[12];
  c = mix(c, vec3(.93, .80, .55), ch * .75 * (1. - smoothstep(0., .02 + .13 * blot, edge)));
  c += ch * (blot - .5) * vec3(.22, .10, -.12);
  c = mix(c, vec3(.96, .90, .74), ch * smoothstep(.86, 1., pv.y + (fbm(vec2(pv.x * 7., uSeed)) - .5) * .22) * .8);
  float lum = dot(c, vec3(.33));
  float n = (hash(gl_FragCoord.xy + uSeed * 91.) - .5) * .25 + (vnoise(gl_FragCoord.xy * .42 + uSeed * 37.) - .5);
  c += n * uF[11] * .20 * (1.15 - lum * .7);
  return mix(raw, clamp(c, 0., 1.), uF[0]);
}
void main(){
  vec2 p = (v - .5) * uSize;                                    // print width is 1 unit
  float d = -box(p, uSize * .5 - .003, uP[5] * .11 + .004);     // distance in from the outer edge
  float rough = fbm(p * 16. + uSeed * 5.), fine = vnoise(p * 90. + uSeed);
  float rip = uP[4] * (.004 + .055 * rough * rough + .010 * fine);
  float a = smoothstep(-.0012, .0022, d - rip);
  vec3 paper = uPaper;
  float fibre = vnoise(p * vec2(210., 260.) + uSeed) * .5 + hash(gl_FragCoord.xy) * .5 - .5;
  float mottle = fbm(p * 7. + uSeed * 3.) - .5;
  paper *= 1. + uP[0] * (fibre * .055 + mottle * .045);
  paper = mix(paper, paper * vec3(1., .91, .70), uP[2] * (.45 + .75 * fbm(p * 2.5 + uSeed) + .5 * (1. - smoothstep(0., .10, d))));
  paper *= 1. - .07 * (1. - smoothstep(0., .0035, d));          // clean die-cut edge
  vec2 pv = (v - uRect.xy) / (uRect.zw - uRect.xy);
  vec2 half2 = (uRect.zw - uRect.xy) * uSize * .5, mid = ((uRect.xy + uRect.zw) * .5 - .5) * uSize;
  float w = box(p - mid, half2, .003);                          // < 0 inside the picture
  vec2 in0 = p - mid + half2, in1 = mid + half2 - p;            // distance in from the top left and the bottom right of the opening
  // The pod of chemistry sealed under the wide bottom border makes it swell very slightly
  float t = (v.y - uRect.w) / (1. - uRect.w), pod = smoothstep(.06, .30, t) * smoothstep(1., .82, t);
  paper *= 1. + .022 * pod * cos(3.1416 * t) - .028 * exp(-pow((t - .90) * 60., 2.));
  // The white border is a thin sheet laid over the picture: its cut edge catches light at the bottom right
  float lit = step(min(in1.x, in1.y), min(in0.x, in0.y));
  paper *= 1. + mix(-.10, .05, lit) * exp(-max(w, 0.) * 620.);
  vec3 c = paper;
  if (w < .002) {
    vec3 f = film(clamp(pv, 0., 1.));
    f *= 1. - .50 * exp(-max(in0.y, 0.) * 210.) - .30 * exp(-max(in0.x, 0.) * 240.); // and it throws a thin shadow from the top left
    f *= 1. - .16 * exp(w * 420.);
    c = mix(f, paper, smoothstep(-.0009, .0009, w));
  }
  vec4 ink = texture(uInk, v);
  float bite = 1. - .22 * uP[0] * hash(gl_FragCoord.xy + 5.);
  c = c * (1. - ink.a * bite) + ink.rgb * bite;
  // wear: scuffed edges, bruised corners, light creases
  float wear = uP[3], chip = smoothstep(.0, .5, wear * 1.15 - d * 26. - rough * .75);
  c = mix(c, uPaper * vec3(.80, .74, .64) * (.8 + .4 * fine), chip * .65);
  vec2 cr = uSize * .5 - abs(p);
  float crease = abs(cr.x + cr.y * .8 - .10 - rough * .035);
  c *= 1. - wear * .20 * exp(-crease * 420.) * step(.45, hash(sign(p) + uSeed));
  // dust and scratches
  float dust = uP[1];
  for (int k = 0; k < 2; k++) {
    vec2 g = p * (k == 0 ? 19. : 41.) + uSeed * 3.1, id = floor(g), f = fract(g) - .5;
    float h = hash(id + float(k) * 17.); vec2 off = (vec2(hash(id + 3.), hash(id + 9.)) - .5) * .7;
    float s = 1. - smoothstep(.01, .025 + .045 * hash(id + 5.), length((f - off) * vec2(1., .6 + h)));
    c = mix(c, h > .25 ? vec3(.97, .96, .93) : vec3(.36, .33, .30), s * step(1. - dust * .22, hash(id + 21.)) * .5);
  }
  for (int i = 0; i < 6; i++) {
    float h = hash(vec2(float(i), uSeed)), ang = h * 6.3; vec2 n = vec2(cos(ang), sin(ang)), t = vec2(-n.y, n.x);
    vec2 q = p - (vec2(hash(vec2(h, 2.)), hash(vec2(h, 5.))) - .5) * uSize;
    float l = exp(-abs(dot(q, n) + .01 * sin(dot(q, t) * 9.)) * 1100.) * smoothstep(.10 + .25 * h, 0., abs(dot(q, t)));
    c += l * dust * .30 * step(h, dust);
  }
  c = mix(c, vec3(.97, .95, .91) * (.9 + .15 * fine), uP[4] * (1. - smoothstep(0., .013, d - rip)) * .9);
  o = vec4(clamp(c, 0., 1.) * a, a);
}`;

const PRINT_VS = `#version 300 es
layout(location=0) in vec2 q;
uniform vec2 uSize, uHalf; uniform vec3 uBend, uPos; uniform mat3 uRot; uniform float uGrow, uCam, uSink, uBow; uniform vec2 uJit;
out vec2 v; out vec3 P, N;
void main(){
  vec2 m = (q - .5) * (uSize + uGrow);
  v = vec2(m.x, -m.y) / uSize + .5;
  float s = dot(m, uBend.yz);
  float z = uBend.x * s * s - uBow * (m.x * m.x + .5 * m.y * m.y);
  vec2 dz = 2. * uBend.x * s * uBend.yz - 2. * uBow * m * vec2(1., .5);
  vec3 n = normalize(vec3(-dz, 1.));
  P = uRot * (vec3(m, z) - n * uSink) + uPos; N = uRot * n;
  gl_Position = vec4(P.xy * uCam / uHalf, 0., max(uCam - P.z, .05)); gl_Position.xy += uJit * gl_Position.w;
}`;

const PRINT_FS = `#version 300 es
precision highp float; in vec2 v; in vec3 P, N; out vec4 o;
uniform sampler2D uTex; uniform vec4 uRect; uniform vec2 uSize; uniform vec3 uPaper;
uniform float uMode, uEdge, uAlpha, uCam, uGloss, uSoft, uSeed;
${NOISE}
void main(){
  if (uMode == 1.) {
    vec2 d = abs((v - .5) * uSize) - uSize * .5 + uSoft;
    float s = length(max(d, 0.)) + min(max(d.x, d.y), 0.) - uSoft;
    float a = 1. - smoothstep(-uSoft, uSoft, s);
    o = vec4(vec3(.05, .04, .06), 1.) * a * a * uAlpha; o.rgb *= 1.; return;
  }
  vec4 t = texture(uTex, vec2(v.x, 1. - v.y));
  if (t.a < .004) discard;
  vec3 n = normalize(N), V = normalize(vec3(0., 0., uCam) - P), L = normalize(vec3(-.42, .62, .9));
  if (uMode == 2.) { o = vec4(uPaper * (mix(.90, .56, uEdge) + .12 * n.x), 1.) * t.a * uAlpha; return; }
  vec3 c = t.rgb / t.a;
  float w = min(min(v.x - uRect.x, uRect.z - v.x), min(v.y - uRect.y, uRect.w - v.y));
  float pic = smoothstep(-.001, .002, w);
  if (!gl_FrontFacing) {
    n = -n; vec2 e = min(v, 1. - v) * uSize;
    c = mix(uPaper * .86, vec3(.075, .075, .085), smoothstep(.025, .03, min(e.x, e.y))); pic = .35;
  }
  float flatL = L.z;
  c *= clamp(1. + (dot(n, L) - flatL) * .50, .70, 1.16);
  // The picture is under clear glossy film, which mirrors a window as the print tilts. The border is satin: it only glows
  vec2 rip = vec2(vnoise(v * 2.2 + uSeed), vnoise(v * 2.2 + uSeed + 31.)) - .5;
  vec3 R = reflect(-V, normalize(n + vec3(rip * .020 * pic, 0.)));
  float s = R.x * .78 - R.y * .62, x = R.x * .62 + R.y * .78;
  float pane = smoothstep(.155, .185, s) * smoothstep(.43, .39, s) * (1. - .6 * smoothstep(.010, .005, abs(s - .292)));   // a window with one bar
  float strip = smoothstep(-.235, -.250, s) * smoothstep(-.345, -.325, s) * .55;                                           // its echo, for tilts the other way
  float haze = exp(-pow((s - .30) / .26, 2.));
  float fres = .75 + 1.8 * pow(1. - max(dot(n, V), 0.), 2.);
  float mirror = ((pane * (.80 + .35 * x) + strip) * .48 + haze * .10) * fres * uGloss;
  float satin = haze * .085 * uGloss;
  c = 1. - (1. - c) * (1. - vec3(.97, .985, 1.) * clamp(mix(satin, mirror, pic), 0., .85)); // light adds over the picture without burning it out
  c = mix(c, vec3(.80, .86, .92), pic * uGloss * .45 * pow(1. - max(dot(n, V), 0.), 3.));
  o = vec4(clamp(c, 0., 1.), 1.) * t.a * uAlpha;
}`;

function rotation(x, y, z) {
  const [a, b, c, d, e, f] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
  return [e * c, f * c, -d, e * d * b - f * a, f * d * b + e * a, c * b, e * d * a + f * b, f * d * a - e * b, c * a]; // Rz*Ry*Rx
}

class Renderer {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
    if (!gl) throw new Error('This browser has no WebGL2');
    this.canvas = canvas; this.gl = gl;
    this.hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    this.aniso = aniso && [aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT))];
    this.copy = this.program(FULL_VS, COPY_FS);
    this.dev = this.program(FULL_VS, DEVELOP_FS);
    this.print = this.program(PRINT_VS, PRINT_FS);
    const N = 16, verts = [], idx = [];
    for (let y = 0; y <= N; y++) for (let x = 0; x <= N; x++) verts.push(x / N, y / N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = y * (N + 1) + x, b = a + N + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    this.count = idx.length;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND);
    this.fbo = gl.createFramebuffer();
    this.photoTex = null; this.inkTex = null; this.w = 0;
  }
  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram(), u = {};
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n.replace('[0]', '')] = gl.getUniformLocation(p, n); }
    return { p, u };
  }
  params(mip) {
    const gl = this.gl;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (mip && this.aniso) gl.texParameterf(gl.TEXTURE_2D, ...this.aniso);
  }
  texture(source, old, mip = false) {
    const gl = this.gl, t = old || gl.createTexture();
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    this.params(mip); if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  }
  drop(t) { if (t) this.gl.deleteTexture(t); }

  // job: { photo, ink, crop, rect, size:[1,h], paper, film[13], frame[6], seed, width }
  develop(job, old) {
    const gl = this.gl, { p, u } = this.dev, w = job.width, h = Math.round(w * job.size[1]);
    this.photoTex = this.texture(job.photo, this.photoTex, true);
    this.inkTex = this.texture(job.ink, this.inkTex);
    const t = old || gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); this.params(true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.useProgram(p);
    gl.bindTexture(gl.TEXTURE_2D, this.photoTex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.inkTex); gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(u.uPhoto, 0); gl.uniform1i(u.uInk, 1);
    gl.uniform4f(u.uBox, 0, 0, 1, 1); gl.uniform4fv(u.uCrop, job.crop); gl.uniform4fv(u.uRect, job.rect);
    gl.uniform2fv(u.uSize, job.size); gl.uniform3fv(u.uPaper, job.paper); gl.uniform1f(u.uSeed, job.seed);
    gl.uniform1fv(u.uF, job.film); gl.uniform1fv(u.uP, job.frame);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.enable(gl.BLEND);
    gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  }

  resize(w, h) {
    if (this.w === w && this.h === h) return;
    const gl = this.gl;
    this.canvas.width = this.w = w; this.canvas.height = this.h = h;
    for (const k of ['msFbo', 'oneFbo', 'sumFbo']) if (this[k]) gl.deleteFramebuffer(this[k]);
    if (this.msBuf) gl.deleteRenderbuffer(this.msBuf);
    this.drop(this.one); this.drop(this.sum);
    this.msBuf = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.msBuf);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), gl.RGBA8, w, h);
    this.msFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.msFbo);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.msBuf);
    const target = (internal, type) => {
      const t = gl.createTexture(), f = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, gl.RGBA, type, null); this.params(false);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      return [t, f, gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE];
    };
    [this.one, this.oneFbo] = target(gl.RGBA8, gl.UNSIGNED_BYTE);
    let ok = false;
    if (this.hdr) [this.sum, this.sumFbo, ok] = target(gl.RGBA16F, gl.HALF_FLOAT);
    this.canBlur = ok;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  quad(tex, box = [0, 0, 1, 1], gain = 1, flip = 0) {
    const gl = this.gl, { p, u } = this.copy;
    gl.useProgram(p); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform4fv(u.uBox, box); gl.uniform1f(u.uGain, gain); gl.uniform1f(u.uFlip, flip);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
  }

  // One moment in time, drawn into the multisampled buffer
  // jitter: sub-pixel offset. Averaged over many moments it smooths edges without multisampling
  moment(s, jitter) {
    const gl = this.gl, { p, u } = this.print, draw = () => gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, jitter ? this.oneFbo : this.msFbo); gl.viewport(0, 0, this.w, this.h);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.quad(s.back);
    for (const t of s.under) this.quad(t.tex, t.box);
    gl.useProgram(p);
    gl.uniform1f(u.uCam, s.cam); gl.uniform2fv(u.uHalf, s.half); gl.uniform2fv(u.uSize, s.size);
    gl.uniform4fv(u.uRect, s.rect); gl.uniform3fv(u.uPaper, s.paper); gl.uniform2fv(u.uJit, jitter || [0, 0]);
    for (const k of s.prints.sort((a, b) => a.order - b.order)) {
      gl.bindTexture(gl.TEXTURE_2D, k.tex);
      gl.uniformMatrix3fv(u.uRot, false, rotation(...k.rot));
      gl.uniform3fv(u.uBend, k.bend); gl.uniform1f(u.uBow, .035); gl.uniform1f(u.uSeed, k.seed);
      if (s.shadow > 0) {
        gl.uniform1f(u.uMode, 1); gl.uniform1f(u.uSink, 0);
        for (const [h, soft, dark] of [[.022 + .11 * k.lift, .055 + .15 * k.lift, .50 - .18 * k.lift], [.005 + .05 * k.lift, .011 + .07 * k.lift, .52 * (1 - k.lift)]]) {
          if (dark <= 0) continue;
          gl.uniform1f(u.uSoft, soft); gl.uniform1f(u.uGrow, soft * 2); gl.uniform1f(u.uAlpha, s.shadow * k.alpha * dark);
          gl.uniform3f(u.uPos, k.pos[0] + h * .8, k.pos[1] - h * 1.3, k.pos[2]); draw();
        }
      }
      gl.uniform1f(u.uGrow, 0); gl.uniform1f(u.uAlpha, k.alpha); gl.uniform3fv(u.uPos, k.pos);
      gl.uniform1f(u.uMode, 2);
      const layers = Math.abs(k.rot[0]) + Math.abs(k.rot[1]) > .3 ? 5 : 2;
      for (let i = layers; i > 0; i--) { gl.uniform1f(u.uSink, s.thick * i / layers); gl.uniform1f(u.uEdge, i / layers); draw(); }
      gl.uniform1f(u.uMode, 0); gl.uniform1f(u.uSink, 0); gl.uniform1f(u.uGloss, s.gloss); draw();
    }
    for (const t of s.over) this.quad(t.tex, t.box);
    if (jitter) return;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.msFbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.oneFbo);
    gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  }

  // moments: scenes spread over the shutter time; marks: overlays that never blur
  frame(moments, marks = []) {
    const gl = this.gl, blur = moments.length > 1 && this.canBlur;
    if (blur) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.sumFbo); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    const use = blur ? moments : moments.slice(-1);
    for (let i = 0; i < use.length; i++) {
      this.moment(use[i], use.length >= 5 ? [((i * .618 + .25) % 1 * 2 - 1) / this.w, ((i + .5) / use.length * 2 - 1) / this.h] : null);
      if (blur) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.sumFbo); gl.blendFunc(gl.ONE, gl.ONE); this.quad(this.one, undefined, 1 / moments.length, 1); }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.w, this.h);
    gl.blendFunc(gl.ONE, gl.ZERO); this.quad(blur ? this.sum : this.one, undefined, 1, 1);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (const t of marks) this.quad(t.tex, t.box);
  }
}
