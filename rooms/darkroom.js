// Darkroom: a sheet of photographic paper comes up in a tray of developer.
// One function, sceneAt(t), describes every moment. The preview and the video both draw from it.
'use strict';

const STYLES = ['Silver Gelatin', 'Warm Chemistry', 'Vintage Colour', 'Faded Memory', 'Experimental'];
const STYLE_NOTES = ['Rich blacks and clean whites.', 'Brown tones on aged cream paper.', 'Muted colour with soft contrast.', 'Pale, yellowed and a little worn.', 'Light leaks, stains and odd chemistry.'];
// What each style starts from. Moving a slider afterwards is up to the person
const STYLE_START = [{ grain: 30, chem: 40, emerge: 50 }, { grain: 35, chem: 45, emerge: 55 }, { grain: 25, chem: 35, emerge: 45 }, { grain: 55, chem: 50, emerge: 60 }, { grain: 45, chem: 80, emerge: 85 }];
const PAPERS = { 'Portrait 4:5': 4 / 5, 'Portrait 2:3': 2 / 3, Square: 1, 'Landscape 3:2': 3 / 2, 'As shot': 0 };
const EDGE = .075; // white border

const SHADER = `#version 300 es
precision highp float; precision highp int;
uniform vec2 uRes, uP, uIn; uniform vec3 uCam, uRight, uUp, uFwd; uniform float uFocal;
uniform vec3 uPC, uPU, uPV, uPN; uniform float uDev, uLight, uStill, uTexH;
uniform int uStyle, uTray, uBack; uniform vec3 uBackColour; uniform sampler2D uPhoto, uBackPic;
uniform float uEmerge, uChem, uGrain, uAmp, uShadow, uSwirl; uniform vec4 uWave[6]; uniform vec2 uSlosh; uniform vec4 uDrop;
out vec4 outColour;
${KIT_NOISE}
const float RIM = .40, LIQ = .17, FLARE = .13, LIP = .085;
vec3 lin(vec3 c){ return pow(max(c, 0.), vec3(2.2)); }
vec3 enc(vec3 c){ c = max(c, 0.); c = mix(c, 1. - exp(-(c - .8) / .2) * .2, step(.8, c)); return pow(min(c, 1.), vec3(1. / 2.2)); }
float lum(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
vec3 lamp(){ return mix(vec3(.84, .060, .022), vec3(1.06, 1.02, .95), uLight); }

/* the finished print, as reflected light. q is a place on the paper */
vec3 paperBase(vec2 q){
  vec3 b = uStyle == 0 ? vec3(.90, .90, .88) : uStyle == 1 ? vec3(.90, .81, .64) : uStyle == 2 ? vec3(.91, .88, .81) : uStyle == 3 ? vec3(.86, .76, .56) : vec3(.90, .84, .75);
  float fibre = vnoise(q * vec2(210., 90.)) * .5 + vnoise(q * vec2(80., 260.) + 9.) * .5; b *= .985 + .03 * fibre;
  float side = -box(q, uP, .0);
  if (uStyle == 3) { float age = fbm(q * 2.3 + 4.); b *= mix(vec3(.80, .66, .42), vec3(1), smoothstep(-.02, .34, side + (age - .5) * .25)); b *= 1. - .10 * smoothstep(.55, .75, fbm(q * 5. + 20.)) * vec3(.4, .8, 1.3); }
  if (uStyle == 1) b *= mix(vec3(.90, .83, .70), vec3(1), smoothstep(0., .22, side + (fbm(q * 3.) - .5) * .12));
  return b;
}
vec3 finish(vec2 q, vec3 src, vec3 base){
  float l = lum(src), g = pow(l, 1. / 2.2);
  if (uStyle == 0) { float s = mix(g, g*g*(3.-2.*g), .62); return base * mix(vec3(.010, .010, .012), vec3(1), pow(s, 2.2)); }
  if (uStyle == 1) { float s = mix(g, g*g*(3.-2.*g), .30); vec3 c = mix(vec3(.17, .095, .055), vec3(.62, .43, .27), smoothstep(0., .55, s)); c = mix(c, vec3(1), smoothstep(.45, 1.02, s)); return base * lin(c); }
  if (uStyle == 2) { vec3 c = pow(src, vec3(1. / 2.2)); float k = dot(c, vec3(.3, .59, .11)); c = mix(vec3(k), c, .62); c = .5 + (c - .5) * .84; c = c * .84 + vec3(.115, .115, .125); c = mix(c * vec3(.93, 1.03, 1.05), c * vec3(1.06, 1.0, .88), smoothstep(.2, .8, k)); return base * lin(c); }
  if (uStyle == 3) { vec3 c = pow(src, vec3(1. / 2.2)); float k = dot(c, vec3(.3, .59, .11)); c = mix(vec3(k), c, .30); c = (c - .5) * 1.15 + .5; c = c * vec3(.68, .66, .60) + vec3(.27, .225, .195); float fade = fbm(q * 1.7 + 31.); c = mix(c, vec3(.93, .87, .76), .16 * smoothstep(.45, .72, fade) + .22 * smoothstep(.75, 1.15, length(q / uP))); return base * lin(c); }
  float pour = fbm(q * 1.5 + fbm(q * 2.4 + 5.) * 1.6 + 11.), s = mix(g, g*g*(3.-2.*g), .7);
  s = mix(s, 1. - abs(2. * s - 1.) , .50 * smoothstep(.58, .66, pour)); // part of the sheet turns itself inside out, as it does when light gets in
  vec3 c = mix(vec3(.05, .09, .14), vec3(.42, .27, .32), smoothstep(0., .45, s)); c = mix(c, vec3(.95, .70, .50), smoothstep(.35, .78, s)); c = mix(c, vec3(1.0, .96, .88), smoothstep(.72, 1., s));
  c = mix(c, pow(src, vec3(1. / 2.2)), .28); c = mix(c, c * vec3(1.05, .80, .55), .55 * (1. - smoothstep(.0, .025, abs(pour - .62))));
  float a = q.x / uP.x, b = q.y / uP.y, leak = exp(-pow((a - .98 + .22 * sin(b * 2.3 + 1.)) * 3.2, 2.)) * (.55 + .45 * sin(b * 3. + .5)) + .8 * exp(-pow((b + 1.05 + .3 * a) * 3.6, 2.));
  c = 1. - (1. - c) * (1. - clamp(leak, 0., 1.) * vec3(.95, .42, .12) * .85);
  return base * lin(c);
}
float edgeOf(float d, float px){ return clamp(.5 - d / px, 0., 1.); }
vec4 printAt(vec2 q, float px){
  vec3 base = paperBase(q); vec2 half_ = uP - ${EDGE.toFixed(3)}; float side = box(q, half_, .004), inside = edgeOf(side + (vnoise(q * 60.) - .5) * .0012, px);
  vec3 col = base;
  if (inside > 0. && uDev > 0.) {
    vec2 uv = vec2(.5 + .5 * q.x / half_.x, .5 - .5 * q.y / half_.y); float lod = log2(max(1., px * uTexH / (2. * half_.y))) ;
    vec3 src = lin(textureLod(uPhoto, uv, lod).rgb), near = lin(textureLod(uPhoto, uv, max(lod, log2(uTexH / 110.))).rgb);
    float cell = 620.; vec2 gp = q * cell; float gr = (hash(floor(gp)) + hash(floor(gp * .61 + 40.)) + vnoise(gp * .9) + vnoise(gp * .45 + 8.) - 2.) * .5;
    float lv = pow(lum(src), .4545), amount = uGrain * (.32 * (1. - abs(2. * lv - 1.) * .7)); src *= exp(gr * amount * 1.9);
    vec3 fin = min(finish(q, src, base), base * .998), dens = -log(max(fin, .004) / base); float tone = pow(clamp(lum(fin) / lum(base), 0., 1.), .4545);
    float mid = 4. * uDev * (1. - uDev), slow = fbm(q * 1.35 + 3.) - .5, fine = fbm(q * 5.5 + 60. + slow * 3.) - .5;
    float here = uDev + mid * uEmerge * (slow * 1.0 + fine * uChem * .45 + q.y / uP.y * .10);
    float edge = clamp((lum(near) - lum(src)) * 2.2, -.5, .5) * mid * (1. - uDev) * (.3 + .5 * uEmerge);   // outlines are stronger while the developer is still working
    float wait = mix(.05, .10 + .58 * mix(.75, 1.05, uEmerge), pow(tone, .7)), a = clamp((here - wait) / max(.05, 1. - wait), 0., 1.);
    a = uDev >= 1. ? 1. : a; vec3 rate = uStyle == 2 || uStyle == 4 ? vec3(1.7, 2.4, 3.2) : vec3(2.2);
    a = mix(pow(a, 1.45), a, uDev); vec3 done = (1. - exp(-rate * a)) / (1. - exp(-rate));
    vec3 now = base * exp(-dens * done * (1. + edge * 1.4));
    now *= 1. - .10 * uChem * mid * smoothstep(.52, .60, fbm(q * 3.2 + vec2(slow * 5., uSwirl * .15))) ;
    col = mix(base, now, inside);
  }
  if (uStyle == 3) { // folds, scratches and dust that a kept print collects
    float bend = abs(dot(q, normalize(vec2(.93, .37))) - .42 * uP.x + (vnoise(q * 9.) - .5) * .02), show = smoothstep(.0, .5, uDev) ; col = mix(col, vec3(.86, .80, .66), show * .5 * (1. - smoothstep(0., .006, bend)) * smoothstep(.25, .6, vnoise(q * 14.)));
    float sc = vnoise(vec2(q.x * 130. + q.y * 3., q.y * 1.4)); col = mix(col, vec3(.88, .82, .70), show * .35 * smoothstep(.955, .985, sc));
    vec2 dp = q * 17.; vec2 id = floor(dp); float dust = step(.93, hash(id)) * (1. - smoothstep(.02, .06, length(fract(dp) - .5 + .3 * (hash(id + 3.) - .5)))); col = mix(col, vec3(.90, .84, .72), show * .7 * dust);
  }
  return vec4(col, edgeOf(box(q, uP, .008), px));
}

/* the liquid */
vec3 waves(vec2 p){ // slope x, slope y, how much it focuses light
  vec3 o = vec3(uSlosh, 0.); p += .10 * vec2(vnoise(p * 1.7), vnoise(p * 1.7 + 9.));
  for (int i = 0; i < 6; i++) { float a = dot(p, uWave[i].xy) + uWave[i].z; o.xy += uWave[i].xy * cos(a) * uWave[i].w; o.z += dot(uWave[i].xy, uWave[i].xy) * sin(a) * uWave[i].w; }
  float r = length(p - uDrop.xy), ring = exp(-pow((r - uDrop.z) * 3.4, 2.)) * uDrop.w; o.xy += normalize(p - uDrop.xy + 1e-4) * cos((r - uDrop.z) * 22.) * ring; o.z += sin((r - uDrop.z) * 22.) * ring * 14.;
  return vec3(o.xy * uAmp, o.z * uAmp);
}
vec3 at(vec3 o, vec3 d, float z){ return o + d * ((z - o.z) / d.z); }
vec2 inner(float z){ return uIn + FLARE * z / RIM; }
const vec3 LAMP = vec3(-1.7, 2.6, 4.6);
float pool(vec3 p){ vec3 l = LAMP - p; float d2 = dot(l, l); return mix(1.05, .96, uLight) * mix(1., 30. / d2 * (.35 + .65 * l.z / sqrt(d2)), mix(.85, .28, uLight)); }
float shade(vec3 p){ // the sheet's own shadow on whatever lies below it
  vec3 l = normalize(LAMP - p); float s = dot(uPC - p, uPN) / dot(l, uPN); if (s < 0.) return 1.;
  vec3 q = p + l * s - uPC; float soft = .02 + s * .22; return 1. - uShadow * .62 * (1. - smoothstep(-soft, soft, box(vec2(dot(q, uPU), dot(q, uPV)), uP, .02))) / (1. + s * .9);
}
vec3 enamel(vec3 p, vec3 n, vec3 rd){ // a cream tray, with a shine
  vec3 l = normalize(LAMP - p), h = normalize(l - rd); float d = max(dot(n, l), 0.);
  return vec3(.62, .58, .50) * (.10 + .9 * d) * pool(p) * lamp() + lamp() * (pow(max(dot(n, h), 0.), 60.) * .5 + pow(max(dot(n, h), 0.), 8.) * .05);
}
vec4 sheet(vec3 o, vec3 d, float px, out vec3 hit, out float s, out vec2 q){
  s = dot(uPC - o, uPN) / dot(d, uPN); hit = o + d * s; vec3 r = hit - uPC; q = vec2(dot(r, uPU), dot(r, uPV)); if (s < 0. || box(q, uP, 0.) > px) return vec4(0);
  vec4 c = printAt(q, px); float corner = length(max(abs(q) - uP + .38, 0.)); c.rgb *= 1. - .16 * corner * corner * 5. * .5; return c;
}

void main(){
  vec2 f = (gl_FragCoord.xy - .5 * uRes) / uRes.y * 2.;
  if (uStill > .5) { vec2 q = f * uP.y * vec2(uRes.y / uRes.x * uP.x / uP.y, 1.) * uStill; vec4 c = printAt(clamp(q, -uP, uP), 2. * uP.y * uStill / uRes.y); outColour = vec4(enc(c.rgb * 1.04), 1); return; }
  vec3 rd = normalize(uFwd * uFocal + uRight * f.x + uUp * f.y), o = uCam; float px = 2. * length(o) / (uFocal * uRes.y) * 1.05;
  vec3 col = vec3(0); float cover = 0., sScene = 1e4;
  vec3 bg = uBackColour; if (uBack == 1) { bg = texture(uBackPic, vec2(gl_FragCoord.x / uRes.x, 1. - gl_FragCoord.y / uRes.y)).rgb; }
  vec3 bench = at(o, rd, 0.);
  if (uBack == 0) { // the wet side of the room: dark, worn laminate
    float w = fbm(bench.xy * vec2(1.3, 5.) + 3.), drip = smoothstep(.50, .80, fbm(bench.xy * 1.1 + 17.)); vec3 b = vec3(.055, .050, .046) * (.65 + .7 * w) * (1. - .35 * drip); b *= .95 + .1 * vnoise(bench.xy * 160.);
    vec3 l = normalize(LAMP - bench), h = normalize(l - rd); float wet = pow(max(h.z, 0.), mix(30., 160., drip)) * mix(.05, .30, drip); bg = b * pool(bench) * lamp() * 1.25 + lamp() * wet * .5;
  } else bg = lin(bg);
  if (uShadow > 0.) {
    if (uTray == 1) { float d = box(bench.xy - vec2(.10, -.15), inner(0.) + .03, .16); bg *= mix(.16, 1., smoothstep(-.12, .42, d)); bg *= mix(.55, 1., smoothstep(-.02, .10, box(bench.xy, inner(0.) + .06, .16))); }
    bg *= shade(bench);
  }
  col = bg; sScene = (0. - o.z) / rd.z; float key = 1.;
  vec3 hit; float s; vec2 q;
  if (uTray == 1) {
    vec3 pr = at(o, rd, RIM); float dIn = box(pr.xy, inner(RIM), .17), dOut = dIn - LIP, tray = edgeOf(dOut, px);
    if (tray > 0.) {
      vec2 e = vec2(.004, 0); vec2 g = normalize(vec2(box(pr.xy + e, inner(RIM), .17) - box(pr.xy - e, inner(RIM), .17), box(pr.xy + e.yx, inner(RIM), .17) - box(pr.xy - e.yx, inner(RIM), .17)) + 1e-5);
      vec3 inside; sScene = (RIM - o.z) / rd.z; float lip = edgeOf(-dIn, px), surf = 1.;
      float t = clamp(dIn / LIP, 0., 1.) * 2. - 1.; vec3 n = normalize(vec3(g * t * 1.25, sqrt(max(0., 1.05 - t * t)))); vec3 lipCol = enamel(pr, n, rd) * shade(pr);
      if (lip < 1.) {
        vec3 pl = at(o, rd, LIQ); float dl = box(pl.xy, inner(LIQ) + uSlosh.y * pl.y * .1, .16);
        vec3 wn = normalize(vec3(-g, FLARE / RIM * 1.6));
        if (dl > 0.) { float up = clamp(dl / (FLARE * (RIM - LIQ) / RIM + .05), 0., 1.); inside = enamel(vec3(pl.xy, mix(LIQ, RIM, up)), wn, rd) * mix(.55, .95, up) * shade(pl); inside *= 1. - .35 * exp(-dl * 60.); sScene = (mix(LIQ, RIM, up) - o.z) / rd.z; }
        else {
          sScene = (LIQ - o.z) / rd.z; vec3 w = waves(pl.xy); vec3 n2 = normalize(vec3(-w.xy, 1.)), rr = refract(rd, n2, .75);
          vec3 pb = at(pl, rr, 0.); float db = box(pb.xy, inner(0.), .16);
          float rib = pb.x * 3.2, cut = abs(fract(rib) - .5), groove = smoothstep(.10, .02, cut); vec3 bn = normalize(vec3(sign(fract(rib) - .5) * .34 * smoothstep(.12, .06, cut) * smoothstep(.0, .04, cut), 0., 1.));
          vec3 floor_ = enamel(vec3(pb.xy, 0.), bn, rd) * .82 * (1. - .16 * groove) * mix(.55, 1., smoothstep(0., .16, -db)); if (db > 0.) floor_ = enamel(vec3(pb.xy, .06), wn, rd) * .5;
          float glow = 1. + clamp(w.z * .55, -.16, .75) * (.45 + .55 * uChem); floor_ *= shade(pb) * glow;
          vec4 sh = sheet(pl, rr, px * 1.02, hit, s, q);
          if (sh.a > 0. && hit.z < LIQ + .002) { vec3 lit = sh.rgb * pool(hit) * lamp() * mix(1., glow, .5); lit *= 1. + .5 * smoothstep(.03, .0, -box(q, uP, 0.)) * .12; inside = mix(floor_, lit, sh.a); } else inside = floor_;
          float sw = fbm(pl.xy * 1.7 + vec2(fbm(pl.xy * 2.2 + uSwirl * .35), -uSwirl * .22) * 1.5); inside *= mix(vec3(1), vec3(.80, .72, .62), uChem * .55 * smoothstep(.45, .75, sw) * (1. - uLight * .85));
          vec3 rf = reflect(rd, n2), up = pl + rf * ((6. - pl.z) / max(rf.z, .05)); float fr = .02 + .98 * pow(1. - max(dot(-rd, n2), 0.), 5.);
          float box1 = 1. - smoothstep(-.16, .30, box(up.xy - vec2(-1.75, 4.15), vec2(.85, .40), .1)), wide = exp(-dot(up.xy - vec2(-1.7, 4.), up.xy - vec2(-1.7, 4.)) * .10);
          inside += lamp() * fr * (box1 * mix(26., 9., uLight) + wide * mix(3.4, .5, uLight));
          vec2 bp = pl.xy * 5. + vec2(uSwirl * .10, 0.); vec2 id = floor(bp); float has = step(1. - .13 * uChem, hash(id + 12.)), rad = .05 + .10 * hash(id + 2.); vec2 bo = fract(bp) - .5 - .5 * (vec2(hash(id), hash(id + 5.)) - .5); float br = length(bo) / rad;
          inside = mix(inside, inside * .80 + lamp() * (.10 * smoothstep(.75, .98, br) + .8 * (1. - smoothstep(.0, .22, length(bo / rad - vec2(-.45, .5))))), has * (1. - smoothstep(.95, 1.05, br)) * (1. - uLight * .9));
          inside *= 1. - .25 * exp(dl * 45.); inside += lamp() * .10 * exp(-abs(dl + .012) * 260.);
        }
      }
      col = mix(col, mix(inside, lipCol, lip), tray); cover = max(cover, tray);
    }
  }
  vec4 over = sheet(o, rd, px, hit, s, q);
  if (over.a > 0. && s < sScene + (uTray == 1 ? 0. : .5)) {
    vec3 lit = over.rgb * pool(hit) * lamp();
    if (uTray == 0) { vec3 w = waves(q); vec3 n2 = normalize(vec3(-w.xy, 1.)), rf = reflect(rd, n2), up = hit + rf * (6. / max(rf.z, .05)); float wet = min(1., uAmp * 9.); lit *= 1. + clamp(w.z * .14, -.15, .35) * wet;
      lit += lamp() * wet * .3 * (1. - smoothstep(-.16, .30, box(up.xy - vec2(-1.75, 4.15), vec2(.85, .4), .1))); }
    else lit += lamp() * .035;
    col = mix(col, lit, over.a); cover = max(cover, over.a);
  }
  if (uBack == 0) { vec2 v = gl_FragCoord.xy / uRes - .5; col *= 1. - dot(v, v) * .75; }
  vec3 shown = enc(col);
  if (uShadow <= 0.) shown = mix(uBackColour, enc(cover > 0. ? (col - lin(uBackColour) * (1. - cover)) / max(cover, .001) : vec3(0)), cover); // flat key colour, untouched
  outColour = vec4(shown, 1);
}`;

const START = { style: 0, speed: 1, length: 12, hold: 2.5, emerge: 50, chem: 40, grain: 30, move: 50, lights: true, loop: true, back: 'room', tray: true, size: 'Reels 9:16', paper: 'Portrait 4:5', print: 70, res: '1080p', fps: 30, border: true };
const [S, save] = settings('jellyroll-darkroom', START);
if (!STYLES[S.style]) S.style = 0; if (!SIZES[S.size]) S.size = START.size; if (!(S.paper in PAPERS)) S.paper = START.paper; if (S.back === 'picture' || !/^(room|#[0-9a-f]{6})$/i.test(S.back)) S.back = 'room';
shell({ here: 'Darkroom', about: 'A photo developing in a tray of developer', drop: 'Your photo goes into the tray.' });
let plate, photo = null, sample = true, backPic = null, stamp = 0;
const crop = { zoom: 1, x: 50, y: 50 }, stills = {};

const aspect = () => PAPERS[S.paper] || clamp(photo.width / photo.height, .5, 2);
const half = () => { const a = aspect(), k = Math.sqrt(a); return [k, 1 / k]; };
let printed = '';
function print() { // the framed photo, as a texture
  const key = [stamp, crop.zoom, crop.x, crop.y, S.paper].join(); if (key === printed) return; printed = key;
  const [x, y] = half(), a = (x - EDGE) / (y - EDGE), long = Math.min(3000, Math.max(1200, Math.max(photo.width, photo.height)), plate.gl.getParameter(plate.gl.MAX_TEXTURE_SIZE)), w = Math.round(a > 1 ? long : long * a), h = Math.round(w / a);
  plate.picture('uPhoto', framed(photo, crop, w, h), true); plate.texH = h;
}

/* ---------- time ---------- */
const length = () => Math.max(S.length, S.hold + plan0().fixed + 1.5);
const plan0 = () => { const enter = 1.7, lights = S.lights ? 1 : 0, exit = S.loop ? 1.7 : 0; return { enter, lights, exit, fixed: enter * .8 + lights + exit }; };
function plan() { const p = plan0(), L = length(), from = p.enter * .8, to = L - S.hold - p.exit - p.lights; return { ...p, L, from, to }; }
const turn = (a, b) => { const c = Math.cos(a), s = Math.sin(a), d = Math.cos(b), e = Math.sin(b); return { U: [d, e * c, e * s], V: [-e, d * c, d * s], N: [0, -s, c] }; };

function sceneAt(t) {
  const p = plan(), move = S.move / 100, L = p.L, dev = clamp((t - p.from) / (p.to - p.from) * S.speed, 0, 1);
  const inn = clamp(t / p.enter, 0, 1), out = p.exit ? clamp((t - (L - p.exit)) / p.exit, 0, 1) : 0, light = S.lights ? smooth(clamp((t - p.to) / .9, 0, 1)) * (1 - smooth(clamp((t - (L - p.exit)) / .7, 0, 1)) * (p.exit ? 1 : 0)) : 0;
  // the tray is rocked while the picture comes up, then left alone
  const rest = 1 - smooth(clamp((t - p.to + .6) / 2.2, 0, 1)), rock = smooth(clamp((t - p.enter * .8) / 1.2, 0, 1)) * rest, still = .10 + .90 * Math.max(rest, smooth(out));
  const [px, py] = half(), sway = move * rock, y0 = -py * 2 - 1.9;
  const slide = smooth(clamp(inn / .74, 0, 1)), dip = smooth(clamp((inn - .42) / .58, 0, 1)), lift = smooth(clamp(out / .5, 0, 1)), away = clamp((out - .22) / .78, 0, 1) ** 1.8;
  const tilt = -.30 * (1 - dip) * (inn < 1 ? 1 : 0) + .42 * lift, spin = .05 * (1 - slide) + .022 * sway * wob(t, L, .31, 3) + .008;
  const z = inn < 1 ? .055 + (1 - dip) * (.75 + py * .30) : .055 + lift * (.75 + py * .50);
  const pose = turn(tilt, spin), y = (1 - slide) * y0 + away * (y0 - .4);
  const waves = [], agit = .30 + .70 * move;
  for (let i = 0; i < 6; i++) { const a = rand(i + 2) * 3.1, k = [2.1, 3.3, 5.2, 7.9, 11.5, 17][i], w = Math.max(1, Math.round([.42, .55, .7, .9, 1.1, 1.35][i] * L)); waves.push(Math.cos(a) * k, Math.sin(a) * k, 2 * Math.PI * (w * t / L + rand(i + 20)), [.0052, .0038, .0030, .0024, .0017, .0010][i]); }
  const land = t - p.enter * .72, splash = land > 0 ? Math.exp(-land * 1.5) * .05 : 0;
  return {
    uDev: dev, uLight: light, uPC: [.055 * sway * wob(t, L, .27, 1), y + .05 * sway * wob(t, L, .36, 2), z + .006 * sway * wob(t, L, .5, 4)], uPU: pose.U, uPV: pose.V, uPN: pose.N,
    uWave: waves, uAmp: still * agit * 2.1, uSlosh: [.020 * sway * wob(t, L, .36, 6), .026 * sway * wob(t, L, .36, 7)], uDrop: [0, py * .8, Math.max(0, land) * 1.5, splash], uSwirl: 6 * Math.sin(2 * Math.PI * t / L),
    push: 1 + .045 * smooth(clamp((t - p.from) / (L * .8), 0, 1)) * (1 - smooth(out)),
  };
}
function camera(w, h, push) { // look down at the tray from the near side, close enough that the print fills its share of the frame
  const cam = [0, -1.75, 7.2], len = Math.hypot(...cam), fwd = cam.map(v => -v / len), right = [1, 0, 0], up = [0, -fwd[2], fwd[1]], [px, py] = half(), ar = w / h; let ex = 0, ey = 0;
  for (const [x, y] of [[px, py], [px, -py]]) { const d = [x - cam[0], y - cam[1], -cam[2]], z = d[1] * fwd[1] + d[2] * fwd[2]; ex = Math.max(ex, Math.abs(d[0] / z)); ey = Math.max(ey, Math.abs((d[1] * up[1] + d[2] * up[2]) / z)); }
  return { uCam: cam, uFwd: fwd, uRight: right, uUp: up, uFocal: push * S.print / 100 * Math.min(ar / ex, 1.06 / ey) };
}
const looks = (style = S.style, o = S) => ({ uStyle: style, uEmerge: o.emerge / 100, uChem: o.chem / 100, uGrain: o.grain / 100 });
function draw(t) {
  print(); const { width: w, height: h } = plate.canvas, { push, ...now } = sceneAt(t), [px, py] = half(), pic = S.back === 'picture' && backPic;
  if (pic) { const key = [w, h, backPic.id].join(); if (plate.backKey !== key) { plate.backKey = key; const c = canvasOf(w, h); cover(c.getContext('2d'), backPic.c, w, h); plate.picture('uBackPic', c); } } else if (!plate.uBackPic) plate.picture('uBackPic', canvasOf(1, 1));
  plate.draw({ uRes: [w, h], uP: [px, py], uIn: [px + .15, py + .15], uTexH: plate.texH, uStill: 0, uTray: +S.tray, uBack: S.back === 'room' ? 0 : pic ? 1 : 2, uBackColour: S.back[0] === '#' ? rgb(S.back) : [0, 0, 0], uShadow: S.back === GREEN ? 0 : 1, ...looks(), ...camera(w, h, push), ...now });
}
// The finished print, flat and in white light
function still(w, h, style, border, o = S) { print(); const [px, py] = half(); plate.size(w, h); if (!plate.uBackPic) plate.picture('uBackPic', canvasOf(1, 1)); plate.draw({ uRes: [w, h], uP: [px, py], uTexH: plate.texH, uDev: 1, uStill: 1, ...looks(style, o), uSwirl: 0 }); }
function styleTile(i) {
  const key = printed + i; if (stills[i]?.key === key) return stills[i].c;
  const [x, y] = half(), k = 200 / Math.max(x, y), c = canvasOf(200, 200), g = c.getContext('2d'); still(Math.round(x * k), Math.round(y * k), i, true, STYLE_START[i]);
  g.fillStyle = '#d9d0c0'; g.fillRect(0, 0, 200, 200); g.drawImage(plate.canvas, 100 - x * k / 2 + 6, 100 - y * k / 2 + 6, x * k - 12, y * k - 12); stills[i] = { key, c }; Clock.redraw(); return c;
}
const copyOf = c => { const d = canvasOf(c.width, c.height); d.getContext('2d').drawImage(c, 0, 0); return d; };

/* ---------- photo ---------- */
async function use(files) {
  if (!files.length) return; toast('Opening your photo'); const [c] = await readPhotos(files.slice(0, 1), Math.min(4096, plate.gl.getParameter(plate.gl.MAX_TEXTURE_SIZE))); if (!c) return;
  $('toast').classList.remove('on'); place(c, false); if (files.length > 1) toast('Darkroom develops one photo at a time, so only the first was used.');
}
function place(c, isSample) { if (photo) photo.width = photo.height = 1; photo = c; sample = isSample; stamp++; Object.assign(crop, { zoom: 1, x: 50, y: 50 }); print(); Tools.render(); Clock.t = 0; Clock.play(true); }
const loadSample = () => place(paintScene('peaks', 3, .5), true);
async function saveStill(type) {
  if (Video.busy) return; const [x, y] = half(), max = Math.min(3000, Math.max(1600, photo.width, photo.height), plate.gl.getParameter(plate.gl.MAX_RENDERBUFFER_SIZE)), k = max / Math.max(x, y), e = S.border ? 0 : EDGE + .004;
  try {
    const w = Math.round((x - e) * k), h = Math.round((y - e) * k), keep = canvasOf(w, h); still(Math.round(x * k), Math.round(y * k), S.style, true); if (plate.canvas.width !== Math.round(x * k)) throw new Error('memory');
    keep.getContext('2d').drawImage(plate.canvas, (w - plate.canvas.width) / 2, (h - plate.canvas.height) / 2); Clock.redraw();
    const blob = await new Promise(r => keep.toBlob(r, type, .94)); if (!blob) throw new Error('memory'); saveBlob(blob, `jellyroll-print.${type === 'image/png' ? 'png' : 'jpg'}`); toast(`Saved your print, ${w} × ${h}`);
  } catch (e) { console.error(e); Clock.redraw(); toast('Couldn’t save the print. Your device may be low on memory.'); }
}

/* ---------- panel ---------- */
const touch = () => { save(); Clock.redraw(); }, pct = (label, key) => slider(label, () => S[key], v => { S[key] = v; touch(); }, 0, 100);
const reset = keys => { for (const k of keys) S[k] = START[k]; touch(); Tools.render(); };
const check = (label, key) => { const i = el('input', { type: 'checkbox', checked: S[key], onchange: () => { S[key] = i.checked; touch(); Tools.render(); } }); return el('label', { className: 'check' }, i, label); };
const PARTS = {
  Photo: () => [(() => { const k = 640 / Math.max(photo.width, photo.height); const c = framed(photo, { zoom: 1, x: 50, y: 50 }, Math.round(photo.width * k), Math.round(photo.height * k)); c.className = 'photo'; return c; })(),
    row('', button(sample ? 'Choose a photo' : 'Replace photo', () => $('photos').click(), undefined, 'main'), !sample && button('Remove photo', loadSample)),
    note(sample ? 'This is a sample. Choose a photo or drop one anywhere on the page. It stays on this device.' : 'Your photo stays on this device.'),
    pickOf('Paper', Object.keys(PAPERS).map(k => [k, k]), S.paper, v => { S.paper = v; touch(); }), framing(crop, () => Clock.redraw())],
  Style: () => [tilesOf('Developing style', STYLES, STYLES[S.style], n => copyOf(styleTile(STYLES.indexOf(n))), n => { S.style = STYLES.indexOf(n); Object.assign(S, STYLE_START[S.style]); touch(); Clock.t = 0; Clock.play(true); }), note(STYLE_NOTES[S.style]),
    group('Chemistry', pct('Uneven start', 'emerge'), pct('Chemical texture', 'chem'), pct('Grain', 'grain'), pct('Paper movement', 'move')), row('', button('Undo changes', () => { Object.assign(S, STYLE_START[S.style], { move: START.move }); touch(); Tools.render(); }))],
  Timing: () => { const p = plan(); return [group('Length', slider('Whole video', () => S.length, v => { S.length = v; touch(); }, 5, 30, .5, seconds), slider('Developing speed', () => S.speed, v => { S.speed = v; touch(); }, 1, 3, .1, v => v.toFixed(1) + '×'), slider('Hold at the end', () => S.hold, v => { S.hold = v; touch(); }, .5, 10, .5, seconds)),
    note(p.L > S.length + .01 ? `With this hold, the shortest it can be is ${p.L.toFixed(1)} seconds.` : 'A faster speed brings the picture up sooner and leaves it in the tray for longer.'), check('Turn the lights on at the end', 'lights'),
    pickOf('When it ends', [[true, 'Loop'], [false, 'Play once']], S.loop, v => { S.loop = v; touch(); }), note(S.loop ? 'The print is lifted out at the end, so the video runs back into its start with no jump.' : 'Stops on the finished photo.'), row('', button('Undo changes', () => reset(['length', 'speed', 'hold', 'lights', 'loop'])))]; },
  Scene: () => [...backdropParts(S, [['room', 'Darkroom']], backPic, touch), check('Show the tray', 'tray'), pickOf('Video shape', Object.keys(SIZES).map(k => [k, SIZE_NAMES[k]]), S.size, v => { S.size = v; touch(); }, shapeIcon), group('Print', slider('Print size', () => S.print, v => { S.print = v; touch(); }, 45, 95)), row('', button('Start over', () => { Object.assign(S, clone(START)); Object.assign(crop, { zoom: 1, x: 50, y: 50 }); touch(); Tools.render(); }))],
  Export: () => { const [w, h] = sizeOf(S.size, 1080); return [pickOf('Frames a second', [24, 30, 60].map(n => [n, String(n)]), S.fps, v => { S.fps = v; save(); }),
    el('div', { className: 'docket' }, el('dl', {}, ...[['Size', `${w} × ${h}`], ['Length', seconds(plan().L)], ['File', 'MP4'], ['Behind it', S.back === GREEN ? 'Green screen' : S.back === 'room' ? 'Darkroom' : S.back[0] === '#' ? 'Colour' : 'Your picture']].map(([a, b]) => el('div', {}, el('dt', { textContent: a }), el('dd', { textContent: b })))), button('Make video', make, undefined, 'main')),
    group('Finished print', note('Save only the photo as it looks at the end, without the tray.'), check('Keep the white border', 'border'), row('', button('Save as PNG', () => saveStill('image/png')), button('Save as JPG', () => saveStill('image/jpeg'))))]; },
};
const ICONS = { Photo: '<path d="M4 4h16v16H4zM4 15l5-5 5 5 2-2 4 4"/>', Style: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7 15h10"/>', Timing: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>', Scene: '<path d="M3 8h18l-2 11H5zM6 8l2-4h8l2 4"/>', Export: '<path d="M12 4v11M7 10l5 5 5-5M4 20h16"/>' };
function make() { const [w, h] = sizeOf(S.size, 1080); Video.make({ w, h, fps: S.fps, length: length(), plate, draw, name: 'jellyroll-darkroom' }); }

try {
  plate = new Plate($('view'), SHADER); photo = paintScene('peaks', 3, .5); print();
  Tools.start(PARTS, ICONS); videoDialog(); $('export').onclick = make;
  picker('photos', use); picker('backfile', async f => { const [c] = await readPhotos(f.slice(0, 1), 2560); if (c) { backPic = { c, id: ++stamp }; printed = ''; S.back = 'picture'; Clock.redraw(); Tools.render(); } }); dropZone(use);
  Clock.start({ length, loops: () => S.loop, rest: () => plan().L - plan().exit - .1, frame: t => { fitStage(S.size, plate); draw(t); } });
} catch (e) { console.error(e); noGraphics(); }
