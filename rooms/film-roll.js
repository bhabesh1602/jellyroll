// Film Roll: photos on one strip of 35mm film, pulled through a camera gate that never moves.
// Everything is in millimetres of real film: 35 across, holes 4.75 apart, full frames 36 × 24.
// One function, along(t), says how many frames have gone past. The whole strip is drawn from that single number, so holes, numbers and photos cannot slip apart.
'use strict';

const MAX = 24, HOLE = 4.75;
const FRAMES = { Full: { pitch: 8 * HOLE, pic: 36 }, Half: { pitch: 4 * HOLE, pic: 17.6 } }; // half frame turns the picture a quarter turn
const STOCKS = ['Classic 35mm', 'Vintage colour', 'Monochrome', 'Warm faded', 'Cinematic'];
const STOCK_NOTES = ['Dark film with amber lettering and true colour.', 'Orange film base, soft colour and green shadows.', 'Clear grey film with black and white pictures.', 'Old film that has gone pink and pale.', 'Near-black film, teal shadows and a red glow round the lights.'];
const STOCK_NAMES = ['JELLYROLL 400', 'JELLY COLOUR 200', 'JELLY PAN 125', 'JELLYROLL 100', 'JELLY CINE 500T'];
const STOCK_START = [{ grain: 30 }, { grain: 40 }, { grain: 50 }, { grain: 40 }, { grain: 35 }];
// Each move has its own way of getting from one frame to the next, not just its own speed
const ADVANCES = {
  'Mechanical Advance': { about: 'One frame at a time, with a click', go: .52, hold: .7, blur: 50, shake: 35, flicker: 0 },
  'Smooth Roll': { about: 'Never stops, never jerks', go: 1.5, hold: 0, blur: 35, shake: 8, flicker: 0 },
  'Slow Motion': { about: 'Drifts across, waits a while', go: 1.9, hold: 1.3, blur: 30, shake: 10, flicker: 0 },
  'Rapid Advance': { about: 'A motor drive in a hurry', go: .17, hold: .16, blur: 75, shake: 55, flicker: 0 },
  'Cinematic Projection': { about: 'Flicker, dust and a loose gate', go: .30, hold: .8, blur: 60, shake: 60, flicker: 70 },
};

/* One set of lights for everything: a big softbox up on the left, a strip on the right and a dim room. The film and the metal both mirror it */
const LIGHTS = `
vec3 encode(vec3 c){ c = max(c, 0.); c = mix(c, 1. - exp(-(c - .75) / .25) * .25, step(.75, c)); return pow(min(c, 1.), vec3(1. / 2.2)); }
vec3 decode(vec3 c){ return pow(max(c, 0.), vec3(2.2)); }
float soft(vec2 p, vec2 b, float s){ return (1. - smoothstep(-s, s, abs(p.x) - b.x)) * (1. - smoothstep(-s, s, abs(p.y) - b.y)); }
vec3 mirror(vec3 r, float rough){
  vec2 c = r.xy / max(r.z, .12); float s = .035 + rough * 1.15; vec2 k = c - vec2(-.60, .82); k = vec2(.95 * k.x + .31 * k.y, -.31 * k.x + .95 * k.y);
  vec3 o = vec3(1., .975, .93) * 3.6 * soft(k, vec2(.52, .36), s) * (.55 + .45 * soft(k, vec2(.30, .2), .5));
  o += vec3(.80, .90, 1.) * 1.5 * soft(c - vec2(1.12, .15), vec2(.07, .95), s) / (1. + rough * 5.);
  o += vec3(.085, .083, .080) * (1. + .9 * r.y) + vec3(.25, .24, .22) * exp(-dot(k, k) * .8) * .55; return o * step(-.3, r.z) * smoothstep(-.3, .1, r.z);
}
const vec3 KEY = vec3(-.52, .69, .50);`;

/* The metal gate and what lies behind the film never move, so each is drawn once, carefully, and kept */
const GATE = `#version 300 es
precision highp float; precision highp int;
uniform vec2 uRes, uGate; uniform vec3 uCam, uRight, uUp, uFwd; uniform float uFocal, uVert, uBackGlow; uniform int uMode; uniform sampler2D uLabel;
out vec4 outColour;
${KIT_NOISE}${LIGHTS}
float rbox(vec3 p, vec3 b, float r){ vec3 d = abs(p) - b + r; return length(max(d, 0.)) + min(max(d.x, max(d.y, d.z)), 0.) - r; }
float smax(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return max(a, b) + h * h * k * .25; }
vec3 film(vec3 p){ return uVert > .5 ? vec3(p.y, p.x, p.z) : p; } // along, across, up
vec2 outer(){ return uGate + vec2(6.6, 6.9); }
// distance and material: 1 painted plate, 2 steel, 3 ribs
vec2 map(vec3 w){
  vec3 p = film(w); if (uMode == 1) { float rib = abs(fract(p.x / 3.1) - .5) * 3.1; float d = p.z + 17. - max(0., 1.1 - rib * 1.0) * .9; d = min(d, rbox(vec3(p.x, abs(p.y) - 24.5, p.z + 13.5), vec3(400., 2.2, 4.), .8)); return vec2(d * .7, 3.); }
  vec2 o = outer(); float d = rbox(p - vec3(0, 0, 2.3), vec3(o, 1.9), .55);
  float open = .95 * max(p.z - 1.7, 0.) * .85; d = smax(d, -(box(p.xy, uGate + open, .7 + open * .6)), .35);
  float slot = box(vec2(p.x, abs(p.y) - 14.6), vec2(uGate.x - 2.2, 1.35) + open * .28, .9); d = smax(d, -slot, .30);
  vec2 sc = abs(p.xy) - o + 3.05; float r = length(sc); d = smax(d, -max(r - 1.95, -(p.z - 3.05)), .18);
  float m = 1.; float head = max(length(vec3(sc, p.z + 2.2)) - 5.75, r - 1.62); vec2 sg = sign(p.xy); float turn = .5 + hash(sg + 3.) * 2.6; head = smax(head, -max(abs(dot(sc * sg, vec2(cos(turn), sin(turn)))) - .19, 3.05 - p.z), .08); if (head < d) { d = head; m = 2.; }
  return vec2(d, m);
}
vec3 normal(vec3 p){ vec2 e = vec2(.02, 0); return normalize(vec3(map(p + e.xyy).x - map(p - e.xyy).x, map(p + e.yxy).x - map(p - e.yxy).x, map(p + e.yyx).x - map(p - e.yyx).x)); }
float shadow(vec3 p, vec3 l){ float s = 1., t = .12; for (int i = 0; i < 26; i++) { float d = map(p + l * t).x; s = min(s, .5 + .5 * d / (.16 * t + .02)); if (s < 0.) break; t += clamp(d, .12, 1.4); if (t > 16.) break; } s = clamp(s, 0., 1.); return s * s * (3. - 2. * s); }
float hollow(vec3 p, vec3 n){ float o = 0., k = 1.; for (int i = 1; i < 6; i++) { float h = .28 * float(i * i) * .55; o += (h - map(p + n * h).x) * k; k *= .62; } return clamp(1. - o * .75, 0., 1.); }
vec4 look(vec3 o, vec3 d){
  float t = (7. - o.z) / d.z, m = 0.; bool got = false; float far = (uMode == 1 ? -19. : -1.6); 
  for (int i = 0; i < 110; i++) { vec3 p = o + d * t; if (p.z < far) break; vec2 h = map(p); if (h.x < .008) { m = h.y; got = true; break; } t += h.x * .92; }
  if (!got) return vec4(0); vec3 p = o + d * t, n = normal(p), q = film(p); vec2 u = p.xy;
  float grain = fbm(u * 7.) + .6 * vnoise(u * 23.), rough = .34, metal = 0.; vec3 base = vec3(.0085, .0082, .0084);
  float ao = hollow(p, n);
  if (m == 1.) {
    n = normalize(n + .055 * vec3(vnoise(u * 11.) - .5, vnoise(u * 11. + 40.) - .5, 0.) + .030 * vec3(vnoise(u * 34.) - .5, vnoise(u * 34. + 9.) - .5, 0.)); rough = .17 + .13 * grain;
    // paint rubs off the edges that hands and film touch
    float edge = clamp((map(p + n * .30).x < .285 ? 0. : 1.), 0., 1.), convex = clamp((map(p - n * .32).x + .32) * 12., 0., 1.), wear = smoothstep(.42, .80, convex * (.18 + 1.25 * fbm(p.xy * .8 + p.z * 1.7 + 3.)) + .10 * vnoise(u * 16.));
    base = mix(base, vec3(.62, .60, .57), wear * .75); metal = wear * .75; rough = mix(rough, .34, wear);
    float scuff = smoothstep(.945, .985, vnoise(vec2(dot(u, vec2(.92, .39)) * 1.1, dot(u, vec2(-.39, .92)) * 26.))) * smoothstep(.45, .7, fbm(u * .32 + 8.)); base += scuff * .035; rough += scuff * .1;
    if (n.z > .75 && q.z > 3.9) { vec2 L = uVert > .5 ? vec2(p.x, p.y + uGate.x + 3.75) : vec2(p.x, p.y + uGate.y + 5.5), lu = vec2(.5 + L.x / 13., .5 - L.y / 1.625); if (all(lessThan(abs(lu - .5), vec2(.5)))) { float ink = texture(uLabel, lu).r * (.55 + .45 * smoothstep(.30, .50, fbm(u * 6.))); base = mix(base, vec3(.60, .57, .50), ink); rough = mix(rough, .6, ink); } 
      vec2 M = uVert > .5 ? vec2(p.x, p.y - uGate.x - 3.75) : vec2(p.x, p.y - uGate.y - 5.5); float mk = 1. - smoothstep(-.03, .03, max(abs(M.x) - .10, abs(M.y) - .85)); base = mix(base, vec3(.62, .10, .035), mk); }
  } else if (m == 2.) { base = vec3(.56, .55, .53) * (.75 + .3 * vnoise(u * 8.)); metal = 1.; rough = .20 + .10 * vnoise(vec2(u.x * 40., u.y * 3.)); n = normalize(n + .04 * vec3(vnoise(vec2(u.x * 60., u.y * 5.)) - .5, vnoise(vec2(u.y * 60., u.x * 5.)) - .5, 0.)); }
  else { base = vec3(.030, .029, .029) * (.8 + .4 * vnoise(u * 6.)); rough = .55; ao = clamp(.35 + (q.z + 17.) * .7, 0., 1.); }
  float sh = m == 3. ? 1. : shadow(p + n * .03, KEY), nl = max(dot(n, KEY), 0.); vec3 r = reflect(d, n), f0 = mix(vec3(.045), base, metal); float fr = pow(1. - max(dot(n, -d), 0.), 5.);
  vec3 c = base * (1. - metal) * (vec3(1., .97, .92) * nl * sh * 2.3 + vec3(.34, .345, .36) * ao * (.6 + .4 * n.z)); c += (mirror(r, rough) + metal * vec3(.20, .195, .19) * (.6 + .8 * vnoise(r.xy * 2.2 + 4.)) * (1. + r.y)) * (f0 + (max(vec3(1. - rough), f0) - f0) * fr) * mix(.25, 1., sh) * ao;
  if (m != 3.) { // light that comes up through the opening catches the inside walls
    float inside = smoothstep(.9, -.4, min(box(q.xy, uGate + 1.6, .7), box(vec2(q.x, abs(q.y) - 14.6), vec2(uGate.x - 2., 1.9), .9))); c += uBackGlow * vec3(1., .95, .86) * inside * (base * .9 + .018) * smoothstep(.35, -.1, n.z - .75) * exp(-max(q.z - .3, 0.) * .34) * 1.7; }
  if (m != 3.) { vec2 g = u - vec2(-15., 26.); c *= .42 + 1.25 / (1. + dot(g, g) / 620.); }
  else { vec2 f = q.xy / 40.; c *= 1.15 - .55 * dot(f, f); }
  return vec4(c, 1.);
}
void main(){
  vec4 sum = vec4(0); for (int i = 0; i < 4; i++) { vec2 j = vec2(i == 0 ? .125 : i == 1 ? -.375 : i == 2 ? .375 : -.125, i == 0 ? .375 : i == 1 ? .125 : i == 2 ? -.125 : -.375), f = (gl_FragCoord.xy + j - .5 * uRes) / uRes.x * 2.;
    vec4 c = look(uCam, normalize(uFwd * uFocal + uRight * f.x + uUp * f.y)); sum += vec4(encode(c.rgb) * c.a, c.a); } outColour = sum / 4.;
}`;

const SHADER = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray;
uniform vec2 uRes; uniform float uView, uVert, uAt, uPitch, uPic, uN, uPxTex, uBlur; uniform vec2 uGate, uShift, uEnds; uniform vec3 uCam, uRight, uUp, uFwd; uniform float uFocal;
uniform int uStock, uBack, uSteps, uRing, uNeg, uHasGate; uniform float uEdge, uGrain, uFlicker, uTick, uFlat, uBend, uSheen;
uniform vec3 uBackColour; uniform sampler2D uBackPic, uMetal, uCavity; uniform sampler2DArray uPhotos, uPrint;
out vec4 outColour;
${KIT_NOISE}${LIGHTS}
float px; // millimetres in one pixel
float fill(float d, float w){ return clamp(.5 - d / w, 0., 1.); }
float lum(vec3 c){ return dot(c, vec3(.299, .587, .114)); }
struct Stock { vec3 base, ink; };
Stock stock(){ // what light looks like after passing through bare film
  if (uStock == 0) return Stock(vec3(.070, .056, .050), vec3(1., .66, .22));
  if (uStock == 1) return Stock(vec3(.80, .47, .265), vec3(.36, .15, .07));
  if (uStock == 2) return Stock(vec3(.545, .555, .57), vec3(.10, .10, .11));
  if (uStock == 3) return Stock(vec3(.60, .36, .31), vec3(.98, .83, .72));
  return Stock(vec3(.030, .034, .043), vec3(.50, .86, .90));
}
vec3 grade(vec3 c, vec3 glow){
  float l = lum(c);
  if (uNeg == 1) { c = 1. - c; if (uStock == 2) return vec3(lum(c)) * .86; vec3 mask = uStock == 0 ? vec3(1.02, .72, .50) : uStock == 1 ? vec3(1.04, .66, .40) : uStock == 3 ? vec3(1.02, .68, .60) : vec3(.92, .70, .58); return (c * .80 + .06) * mask; }
  if (uStock == 0) { c = mix(c, c * c * (3. - 2. * c), .34); return c * vec3(1.02, 1., .965) * .985 + vec3(.012, .009, .010); }
  if (uStock == 1) { c = mix(vec3(l), c, .78); c = c * .80 + vec3(.085, .105, .085); return mix(c * vec3(.95, 1.04, .98), c * vec3(1.09, 1.02, .84), smoothstep(.15, .8, l)); }
  if (uStock == 2) { l = mix(l, l * l * (3. - 2. * l), .55); return vec3(l) * vec3(.965, .97, .975) + .018; }
  if (uStock == 3) { c = mix(vec3(l), c, .55); c = c * .70 + .22; return c * mix(vec3(1.06, .86, .88), vec3(1.12, .98, .84), smoothstep(.2, .85, l)); }
  c = mix(c, c * c * (3. - 2. * c), .50); c = mix(vec3(l), c, .88); c = mix(c * vec3(.74, 1.02, 1.16) + vec3(0., .012, .022), c * vec3(1.13, 1.0, .82), smoothstep(.18, .66, l));
  return 1. - (1. - c) * (1. - smoothstep(.62, 1., lum(glow)) * vec3(.42, .10, .03));
}
float holeAt(float s, float c){ return box(vec2((fract(s / ${HOLE}) - .5) * ${HOLE}, abs(c) - 14.09), vec2(.99, 1.40), .5); }
/* one point of the film, as light passing through it. s runs along the strip, c across it, w is how out of focus it is */
vec4 film(float s, float c, float lod, float w){
  if (uRing == 1) s = mod(s + .5 * uPitch, uN * uPitch) - .5 * uPitch; // a joined strip repeats exactly, grain and all
  float body = fill(abs(c) - 17.5, w); if (body <= 0.) return vec4(0);
  if (uRing == 0) { body *= fill(max(uEnds.x - s + .10 * sin(c * 2.), s - uEnds.y), w); if (body <= 0.) return vec4(0); }
  float hole = holeAt(s, c); body *= 1. - fill(hole, w); if (body <= 0.) return vec4(0);
  Stock k = stock(); float strength = mix(.45, 1.1, uEdge); vec3 base = mix(vec3(lum(k.base)) * .85 + .03, k.base, min(strength, 1.));
  float which = floor(s / uPitch + .5), at = s - which * uPitch, idx = uRing == 1 ? mod(which, uN) : which; bool real = uRing == 1 || (which >= 0. && which < uN);
  base *= .95 + .06 * vnoise(vec2(s * .22, c * .3)) + .05 * (vnoise(vec2(s, c) * 9.) - .5) * (.4 + uGrain); vec3 col = base;
  vec2 wob = vec2(vnoise(vec2(c * 1.4, which * 3.)) - .5, vnoise(vec2(at * 1.1, which * 5.)) - .5) * .045; // the camera's own mask is never a perfect line
  float side = box(vec2(at, c) + wob, vec2(uPic * .5, 12.), .22);
  col += exp(-max(side, 0.) * 3.2) * (uStock == 0 || uStock == 4 ? vec3(.055, .022, .010) : vec3(.02)) * .8;
  col *= 1. + exp(-max(hole, 0.) * 5.) * .55; // light creeps into the cut edge of each hole
  { float e = uVert > .5 ? c : -c; vec2 uv = vec2(at / uPitch + .5, e < 0. ? (e + 17.5) / 2.05 * .5 : .5 + (e - 15.45) / 2.05 * .5); float inside = step(abs(abs(c) - 16.475), 1.02);
    float layer = real ? idx : (which < 0. ? uN : uN + 1.), b = max(0., lod - 1.), ink = textureLod(uPrint, vec3(uv, layer), b).r, halo = textureLod(uPrint, vec3(uv, layer), b + 3.2).r; ink = smoothstep(.12, .95, ink) * (.80 + .20 * vnoise(vec2(s, c) * 6.));
    col = mix(col, k.ink, ink * inside * uEdge * .88); if (uStock == 0 || uStock == 4) col += k.ink * k.ink * halo * inside * uEdge * .10; }
  if (real && side < w) {
    vec2 uv = uVert > .5 ? vec2(.5 + c / 24., .5 - at / uPic) : vec2(.5 + at / uPic, .5 - c / 24.);
    vec3 p = textureLod(uPhotos, vec3(uv, idx), lod).rgb, glow = uStock == 4 ? textureLod(uPhotos, vec3(uv, idx), max(lod, 4.6)).rgb : vec3(0);
    float l = lum(p); vec2 g = vec2(s, c) * 21.; float gr = (hash(floor(g)) * .7 + vnoise(g * .7) + vnoise(g * .40 + 5.) * .8 - 1.25) * uGrain * .20 * (1.15 - l * .7);
    p = grade(clamp(p + gr * mix(vec3(1), vec3(.8, 1., 1.25), .5), 0., 1.), glow); vec2 cv = uv - .5; p *= 1. - .30 * dot(cv, cv) * 1.4; col = mix(col, p, fill(side, max(w, .07)));
  }
  if (uFlicker > 0.) { float line = vnoise(vec2(c * 7.5, s * .05)); col += .30 * uFlicker * smoothstep(.93, .985, line) * (.4 + .6 * vnoise(vec2(s * .6, 3.)));
    vec2 d = vec2(s, c) * .42, id = floor(d); float has = step(.90, hash(id + 31.)); col *= 1. - .7 * uFlicker * has * (1. - smoothstep(.03, .10, length((fract(d) - .5) * vec2(1., 1.8) + .5 * (vec2(hash(id), hash(id + 4.)) - .5)))); }
  return vec4(col, 1.) * body;
}
void main(){
  vec2 uv = gl_FragCoord.xy / uRes, f = (gl_FragCoord.xy - .5 * uRes) / uRes.x * 2.; px = uView / uRes.x; vec3 o = uCam, d = normalize(uFwd * uFocal + uRight * f.x + uUp * f.y);
  bool plain = uBack == 4 || uBack == 5, vert = uVert > .5; vec2 centre = f * vec2(1., 1.) * vec2(1., uRes.x / uRes.y);
  // where this sight line meets the film: flat in the gate, curling away on both sides
  float z = 0., A = 0., C = 0., turn = 0., s = 0., beyond = 1., dist = 0.; vec3 P = vec3(0);
  for (int i = 0; i < 9; i++) { dist = (z - o.z) / d.z; P = o + d * dist; A = vert ? P.y : P.x; C = vert ? P.x : P.y; float over = abs(A) - uFlat; if (over > 0.) { float sn = over / uBend; beyond = fill((sn - .96) * uBend, px * 2.); turn = asin(min(sn, .96)); z = mix(z, -uBend * (1. - cos(turn)), .8); s = sign(A) * (uFlat + uBend * turn); } else { z = mix(z, 0., .8); s = A; turn = 0.; beyond = 1.; } z -= 0.; }
  C -= uShift.y;
  // what lies behind
  vec3 floor_ = o + d * ((-17. - o.z) / d.z); vec2 fl = vert ? floor_.yx : floor_.xy; float solid = 1.; vec3 bg = uBackColour; float lit = 1.;
  if (uBack == 1) bg = texture(uBackPic, vec2(uv.x, 1. - uv.y)).rgb;
  if (uBack == 2) { // the glass of a light table
    float r = dot(centre, centre); bg = mix(vec3(1., .992, .972), vec3(.905, .885, .845), smoothstep(.05, 1.7, r)); bg *= .994 + .012 * vnoise(floor_.xy * 5.); vec2 dp = floor_.xy * .16, id = floor(dp); bg *= 1. - .16 * step(.90, hash(id + 5.)) * (1. - smoothstep(.01, .05, length(fract(dp) - .5 + .6 * (vec2(hash(id), hash(id + 2.)) - .5)))); }
  if (uBack == 3) bg = texture(uCavity, vec2(uv.x, 1. - uv.y)).rgb;
  if (uBack == 4) { bg = vec3(0); solid = 0.; }
  if (!plain) { float there = step(uRing == 1 ? -1e9 : uEnds.x - uAt * uPitch, s) * step(s, uRing == 1 ? 1e9 : uEnds.y - uAt * uPitch), gap = max(17. - pow(max(abs(fl.x) - uFlat, 0.), 2.) / (2. * uBend), 1.5); vec2 sh = fl - (vert ? vec2(-.62, .46) : vec2(.46, -.62)) * gap; bg *= 1. - (uBack == 2 ? .20 : uBack == 3 ? .52 : .26) * there * (1. - smoothstep(-gap * .30 - .4, gap * .42 + .6, abs(sh.y) - 17.5));
    if (uHasGate == 1) bg *= 1. - (uBack == 2 ? .26 : uBack == 3 ? .45 : .30) * (1. - smoothstep(-6., 9., box(sh, uGate + 6.6, 3.))); }
  float open = min(box(vec2(A, C + uShift.y), uGate, .7), box(vec2(A, abs(C + uShift.y) - 14.6), vec2(uGate.x - 2.2, 1.35), .9)); // the hole in the gate, at the film
  if (uBack == 3 && uHasGate == 1) { float beam = 1. - smoothstep(-.2, 3.5, open); bg = mix(bg, vec3(1., .955, .86), beam); lit = mix(.60, 1.04, 1. - smoothstep(-.4, 1.5, open)); } // a lamp behind the gate
  else if (uBack == 3) lit = .92;
  // the film, seen through a lens that is only sharp at the gate
  float blur = clamp((-z) * .020, 0., .60), w = px * 1.1 + blur * .8, face = max(cos(turn), .35), lod = max(0., log2(uPxTex * (px + blur * 1.2) / face) - .35);
  vec4 fm = vec4(0); float start = s + uAt * uPitch + uShift.x; int n = blur > .05 ? max(uSteps, 10) : uSteps; float spin = hash(gl_FragCoord.xy) * 6.28;
  for (int i = 0; i < n; i++) { float u = (float(i) + .5) / float(n), a = float(i) * 2.4 + spin; vec2 j = blur > .05 ? blur * sqrt(u) * vec2(cos(a), sin(a)) : vec2(0); fm += film(start + uBlur * (u - .5) + j.x, C + j.y, lod, w); } fm /= float(n); fm *= beyond;
  if (fm.a > 0.) {
    vec3 thru = decode(fm.rgb / fm.a) * lit;
    if (uBack == 2) thru *= mix(1., .93, smoothstep(.2, 1.6, dot(centre, centre)));
    // the shiny side: a plastic ribbon, slightly cupped, never perfectly smooth
    float cup = C / 17.5, fs = uRing == 1 ? mod(start, uN * uPitch) : start; float round_ = max(uN, 3.) * uPitch, th = 6.2832 * fs / round_; vec2 ring = vec2(cos(th), sin(th)) * (1. + C * .010) * round_ * .0175 + 60., tang = vec2(-sin(th), cos(th)); vec2 wave = vec2(vnoise(ring) - vnoise(ring + tang * .35), vnoise(ring * .7 + 9. + C * .10) - vnoise(ring * .7 + 9. + C * .10 + .25));
    float sideways = -.085 * cup - .07 * cup * cup * cup + wave.y * .10, lean = sign(A) * sin(turn) + wave.x * .10; vec3 n = vert ? vec3(-sideways * -1., lean, cos(turn)) : vec3(lean, -sideways * -1., cos(turn)); n = normalize(n);
    float bare = smoothstep(11.6, 12.3, abs(C)); float micro = vnoise(vec2(fs, C) * 26.) - .5; vec3 r = reflect(d, normalize(n + vec3(micro, -micro, 0.) * .012)); float fr = .042 + .958 * pow(1. - max(dot(n, -d), 0.), 5.);
    vec3 shine = mirror(r, .05) * fr * 2.6; float scr = smoothstep(.95, .99, vnoise(vec2(fs * .16, C * 15.))) * .7 + smoothstep(.965, .99, vnoise(vec2(fs * .5 + C * .3, C * 9. + 30.))) * .5; shine += mirror(r, .6) * scr * .05;
    float room = 1.; vec3 soot = vec3(0);
    if (uHasGate == 1) { // under the plate it is dark, and the plate's thickness shades the edges of the picture
      vec2 off = vert ? vec2(1.55, -1.15) : vec2(-1.15, 1.55); vec2 q = vec2(A, C + uShift.y) + off * 1.35; float key = min(box(q, uGate + .6, 1.), box(vec2(q.x, abs(q.y) - 14.6), vec2(uGate.x - 2., 1.6), .9)), away = smoothstep(-.5, 6., box(vec2(A, C + uShift.y) + off * 1.9, uGate + 6.75, 2.)); room = max(1. - smoothstep(-1.6, .9, key), away);
      float close = max(smoothstep(.1, -1.5, open), smoothstep(0., 3., box(vec2(A, C + uShift.y), uGate + 6.75, 1.6))); thru *= mix(.62, 1., close); }
    vec3 c = thru + shine * room; c += (stock().base * stock().base * .06 + .004) * max(dot(n, KEY), 0.) * room * 1.4;
    float edgeLine = smoothstep(.16, .02, abs(17.42 - abs(C))) ; c += edgeLine * (C * (vert ? -1. : 1.) > 0. ? .16 : .05) * vec3(1., .95, .88) * room; // cut edges light up
    float hl = holeAt(start, C); if (uBlur < .3 && hl > 0.) c += smoothstep(.13, .02, hl) * .07 * room * vec3(1., .96, .9);
    float flick = 1. + uFlicker * ((hash(vec2(uTick, 3.)) - .5) * .22 - .05 * step(.86, hash(vec2(uTick, 9.)))); c *= mix(1., flick, step(.001, uFlicker));
    if (uFlicker > 0.) { vec2 e = P.xy * .16 + vec2(hash(vec2(uTick, 1.)), hash(vec2(uTick, 2.))) * 19., id = floor(e); float speck = step(.975, hash(id + uTick)) * (1. - smoothstep(.02, .07, abs(length(fract(e) - .5) - .12 * hash(id + 7.)))); c *= 1. - speck * uFlicker * .7; }
    fm = vec4(encode(c) * fm.a, fm.a);
  }
  vec4 top = uHasGate == 1 ? texture(uMetal, vec2(uv.x, 1. - uv.y)) : vec4(0), out_ = vec4(bg * solid, solid); out_ = fm + out_ * (1. - fm.a); out_ = top + out_ * (1. - top.a);
  float own = plain || uBack < 2 ? max(fm.a, top.a) : 1.; vec2 gp = gl_FragCoord.xy * 1080. / uRes.x / 1.5; float seed = hash(vec2(uTick, 7.)) * 50., noise = vnoise(gp + seed) + vnoise(gp * .5 + seed * 2.) - 1.;
  vec3 c = out_.rgb; c *= 1. - .16 * smoothstep(.5, 2.0, dot(centre, centre)) * own; c += noise * .022 * own * (1. - .5 * lum(c)) * out_.a; outColour = vec4(clamp(c, 0., out_.a), out_.a);
}`;

const START = { move: 'Mechanical Advance', stock: 0, speed: 1, hold: .7, view: 2, angle: 55, vertical: true, frame: 'Full', edge: 80, grain: 30, blur: 50, shake: 35, flicker: 0, gate: true, neg: false, loop: true, seamless: true, back: 'table', size: 'Reels 9:16', res: '1080p', fps: 30, file: 'mp4' };
const [S, save] = settings('jellyroll-filmroll-2', START);
if (!ADVANCES[S.move]) S.move = START.move; if (!STOCKS[S.stock]) S.stock = 0; if (!SIZES[S.size]) S.size = START.size; if (!FRAMES[S.frame]) S.frame = 'Full'; if (S.back === 'picture' || !/^(table|camera|clear|#[0-9a-f]{6})$/i.test(S.back)) S.back = 'table'; if (S.back !== 'clear') S.file = 'mp4';
shell({ here: 'Film Roll', strip: true, about: 'A strip of film moving through a camera gate', drop: 'Each photo becomes a frame on the film.' });
let plate, metal, list = [], sample = true, sel = 0, serial = 1, backPic = null, layersKey = '', printKey = '', swapAt = -1;
const shotOf = c => ({ id: serial++, c, mini: mini(c), crop: { zoom: 1, x: 50, y: 50 } });

/* ---------- the strip ---------- */
const shapeOf = () => { const long = FRAMES[S.frame].pic; return S.vertical ? [24, long] : [long, 24]; };
function strip(sharp = false) { // photos onto the film, one layer each. Only the ones that changed are redrawn
  const [a, b] = shapeOf(), big = plate.gl.getParameter(plate.gl.MAX_TEXTURE_SIZE), long = Math.min(big, sharp && list.length <= 12 ? 2304 : list.length <= 12 ? 1536 : 1152), w = Math.round(a > b ? long : long * a / b), h = Math.round(a > b ? long * b / a : long), key = [w, h, list.length].join();
  if (key !== layersKey) { plate.stack('uPhotos', w, h, list.length); layersKey = key; strip.has = []; }
  let changed = false; list.forEach((p, i) => { const k = [p.id, p.crop.zoom, p.crop.x, p.crop.y].join(); if (strip.has[i] !== k) { strip.c = framed(p.c, p.crop, w, h, strip.c); plate.layer('uPhotos', i, strip.c); strip.has[i] = k; changed = true; } }); if (changed) plate.mips('uPhotos');
  plate.perMm = w / a;
}
function edges() { // the lettering along both edges, one layer per frame, plus the blank leader and tail
  const key = [list.length, S.stock, S.frame, edges.font].join(); if (key === printKey) return; printKey = key;
  const n = list.length, W = 1536, H = 128, pitch = FRAMES[S.frame].pitch, mm = W / pitch; plate.stack('uPrint', W, H, n + 2);
  for (let i = 0; i < n + 2; i++) {
    const c = canvasOf(W, H), g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.textBaseline = 'middle';
    const write = (text, x, y, size, align = 'left') => { g.save(); g.translate(x * mm, y); g.scale(mm / 32, 1); g.font = `600 ${size}px "Saira Semi Condensed", "Arial Narrow", sans-serif`; g.textAlign = align; g.fillText(text, 0, 0); g.restore(); };
    const arrow = (x, y) => { g.beginPath(); g.moveTo(x * mm, y - 13); g.lineTo((x + 1.3) * mm, y); g.lineTo(x * mm, y + 13); g.fill(); };
    const at = i < n ? i : i === n ? -1 : n;
    if (i < n || S.frame === 'Full') {
      if (i < n) { write(String(at + 1), 1.2, 33, 52); arrow(4.6, 33); if (S.frame === 'Full') { write(at + 1 + 'A', pitch / 2 + 1.2, 33, 46); write(STOCK_NAMES[S.stock], pitch / 2, 97, 46, 'center'); } else write(['JELLYROLL', STOCK_NAMES[S.stock].split(' ').at(-1)][at % 2], pitch / 2, 97, 42, 'center'); }
      else { write(at < 0 ? 'START' : 'END', 1.2, 33, 48); arrow(8, 33); arrow(10, 33); write(STOCK_NAMES[S.stock], pitch / 2, 97, 46, 'center'); }
    }
    for (let b = 0, x = pitch - 10; b < 26; b++) { const wide = .16 + .16 * +(rand(i * 31 + b * 7) > .1); if (b % 2 === 0 && S.frame === 'Full') g.fillRect(x * mm, 12, wide * mm, 34); x += wide; } // bar code
    plate.layer('uPrint', i, c);
  }
  plate.mips('uPrint');
}
function label() { const c = canvasOf(1024, 128), g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 128); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 74px "Saira Semi Condensed", "Arial Narrow", sans-serif'; if ('letterSpacing' in g) g.letterSpacing = '14px'; g.fillText('JELLYROLL  35', 512, 66); metal.picture('uLabel', c, true); label.n = (label.n || 0) + 1; }

/* ---------- time ---------- */
const LEAD = 1.35; // frames of blank film before the first photo and after the last
function plan() {
  const m = ADVANCES[S.move], n = list.length, go = m.go / S.speed, step = go + S.hold, ring = S.loop && S.seamless, reach = viewLong() / 2 / FRAMES[S.frame].pitch * 1.25 + LEAD + .5;
  if (ring) return { ring, n, go, step, L: n * step };
  const run = Math.max(.5, reach * go * (S.move === 'Rapid Advance' ? 1.6 : .75)), rest = Math.max(S.hold, .35), out = S.loop ? run : 0; // film threads in, then the frames, then runs out if it repeats
  return { ring, n, go, step, reach, run, out, rest, L: run + rest + (n - 1) * step + (S.loop ? out : Math.max(0, .8 - rest)) };
}
const length = () => plan().L;
// How the film travels during one advance: u from 0 to 1 gives distance from 0 to 1
function travel(u) {
  u = clamp(u, 0, 1);
  if (S.move === 'Smooth Roll') return S.hold > .02 ? smooth(u) * .5 + u * .5 : u;
  if (S.move === 'Slow Motion') return u * u * u * (u * (u * 6 - 15) + 10);
  if (S.move === 'Rapid Advance') return u < .8 ? smooth(u / .8) * 1.012 : 1 + .012 * (1 - smooth((u - .8) / .2));
  if (S.move === 'Cinematic Projection') { const a = clamp(u / .86, 0, 1); return a < .5 ? 2.0 * a * a : 1 - 2 * (1 - a) * (1 - a); }
  // eight holes, so eight teeth: the lever pulls quickly, eases, and the film seats itself with a small settle
  const a = clamp(u / .84, 0, 1), pull = 1 - (1 - a) ** 2.2, tooth = Math.sin(a * Math.PI * 16) * .0055 * Math.sin(a * Math.PI), seat = u > .84 ? .010 * Math.sin((u - .84) / .16 * Math.PI) * (1 - u) / .16 : 0; return smooth(a) * .45 + pull * .55 + tooth + seat;
}
function along(t) {
  const p = plan();
  if (p.ring) { const k = Math.floor(t / p.step), u = t - k * p.step; return k + travel((u - S.hold) / p.go); } // starts resting on frame one, ends arriving at it again
  if (t < p.run) { const u = t / p.run; return -p.reach * (1 - u * (2 - u)) ; }
  t -= p.run; if (t < p.rest) return 0; t -= p.rest;
  const end = (p.n - 1) * p.step; if (t < end) { const k = Math.floor(t / p.step), u = t - k * p.step; return k + travel(u / p.go); }
  return S.loop ? p.n - 1 + p.reach * clamp((t - end) / p.out, 0, 1) ** 2 : p.n - 1;
}
const viewLong = () => { const [w, h] = SIZES[S.size]; return S.vertical ? viewWide() * h / w : viewWide(); };
function viewWide() { // how much film the frame shows, in mm across the picture's width
  const [w, h] = SIZES[S.size], pitch = FRAMES[S.frame].pitch, want = pitch * S.view + (S.frame === 'Half' ? 6 : 0), ar = w / h, across = 27; return S.vertical ? Math.max(want * ar, across) : Math.max(want, across * ar);
}
// The parts that stand still. Drawn again only when the size, the angle or the scene changes
function fixed(view, w, h) {
  const glow = S.back === 'table' ? .55 : S.back === 'camera' ? .75 : .12, key = JSON.stringify([view, glow, label.n]); if (S.gate && plate.metalKey !== key) { plate.metalKey = key; metal.size(w, h); metal.draw({ ...view, uMode: 0, uBackGlow: glow }); plate.picture('uMetal', metal.canvas); }
  if (S.back === 'camera' && plate.cavityKey !== key) { plate.cavityKey = key; metal.size(w, h); metal.draw({ ...view, uMode: 1, uBackGlow: 0 }); plate.picture('uCavity', metal.canvas); }
  for (const n of ['uMetal', 'uCavity']) if (!plate[n]) plate.picture(n, canvasOf(1, 1));
}
function draw(t, fps) {
  strip(!!fps && S.res === '4K'); edges(); const { width: w, height: h } = plate.canvas, p = plan(), pitch = FRAMES[S.frame].pitch, wide = viewWide(), L = p.L, gate = [FRAMES[S.frame].pic / 2 + .25, 12.2], pic = S.back === 'picture' && backPic;
  const at = along(t), d = 1 / 240, before = along(Math.max(0, t - d)), after = along(Math.min(L, t + d)), speed = (after - before) * pitch / (Math.min(L, t + d) - Math.max(0, t - d) || 1); // mm a second
  const blur = clamp(Math.abs(speed) * S.blur / 100 / 40, 0, pitch * .55), v = S.shake / 100, going = clamp(Math.abs(speed) / 60, 0, 1), sinceStop = p.ring ? mod(t - 1e-4, p.step) : 9, knock = v * .16 * Math.exp(-sinceStop * 16) * Math.sin(sinceStop * 95);
  const slack = S.flicker / 100, shift = [v * going * .10 * wob(t, L, 23, 5) + knock + slack * .10 * wob(t, L, 7.3, 6), v * (.05 * wob(t, L, 1.7, 1) + going * (.13 * wob(t, L, 13, 2) + .07 * wob(t, L, 29, 3))) + slack * (.14 * wob(t, L, 2.9, 7) + .08 * wob(t, L, 9.1, 8))];
  if (pic) { const key = [w, h, backPic.id].join(); if (plate.backKey !== key) { plate.backKey = key; const c = canvasOf(w, h); cover(c.getContext('2d'), backPic.c, w, h); plate.picture('uBackPic', c); } } else if (!plate.uBackPic) plate.picture('uBackPic', canvasOf(1, 1));
  const k = S.angle / 100, yaw = (S.vertical ? .30 : .16) * k, tip = (S.vertical ? .27 : .34) * k, dir = [-Math.sin(yaw), -Math.sin(tip) * Math.cos(yaw), Math.cos(tip) * Math.cos(yaw)], far = 150, cam = dir.map(v => v * far), fwd = dir.map(v => -v), right = (() => { const x = [-fwd[2], 0, fwd[0]], n = Math.hypot(...x); return x.map(v => v / n); })(), up = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]];
  const view = { uRes: [w, h], uCam: cam, uFwd: fwd, uRight: right, uUp: up, uFocal: far / (wide / 2), uVert: +S.vertical, uGate: gate };
  fixed(view, w, h);
  const long = S.vertical ? wide * h / w : wide, flat = gate[0] + (S.gate ? 7.2 : 2), bend = (h => Math.max((h - flat) / Math.max(.25, .74 - .4 * h / 150), 46))(long / 2 * (1 + .55 * tip));
  plate.draw({ ...view, uView: wide, uAt: at, uPitch: pitch, uPic: FRAMES[S.frame].pic, uN: list.length, uPxTex: plate.perMm, uBlur: blur, uSteps: blur < .04 ? 1 : clamp(Math.ceil(blur / (wide / w) / 2.2), 4, fps ? 32 : 14), uShift: shift, uEnds: [-LEAD * pitch, (list.length - 1 + LEAD) * pitch],
    uStock: S.stock, uBack: S.back === 'clear' ? 4 : S.back === GREEN ? 5 : S.back === 'table' ? 2 : S.back === 'camera' ? 3 : pic ? 1 : 0, uBackColour: S.back[0] === '#' ? rgb(S.back) : [0, 0, 0], uRing: +p.ring, uNeg: +S.neg, uHasGate: +S.gate, uEdge: S.edge / 100, uGrain: S.grain / 100, uFlicker: slack, uTick: Math.floor(t * 18 + 1e-4) % 997, uFlat: flat, uBend: bend, uSheen: 1.4 * going * v * wob(t, L, 11, 9) });
}

/* ---------- frames ---------- */
async function add(files) {
  const room = MAX - (sample ? 0 : list.length); if (!room) return toast(`A roll holds up to ${MAX} photos. Remove one to add another.`);
  toast(files.length > 1 ? 'Opening your photos' : 'Opening your photo'); const good = await readPhotos(files.slice(0, room), 2304); if (!good.length) return;
  if (!/open|over|HEIC|isn/.test($('toast').textContent) || /^Opening/.test($('toast').textContent)) $('toast').classList.remove('on');
  if (sample) { drop(list); list = []; sample = false; } sel = list.length; list.push(...good.map(shotOf)); if (files.length > room) toast(`A roll holds up to ${MAX} photos, so the first ${room} went on.`); else if (list.length === 1) toast('Add at least one more photo so the film has somewhere to go.'); changed(true);
}
const drop = shots => shots.forEach(p => { p.c.width = p.c.height = 1; });
async function swap(files) { const [c] = await readPhotos(files.slice(0, 1), 2304); if (c && list[swapAt]) { drop([list[swapAt]]); list[swapAt] = shotOf(c); if (sample) sample = false; sel = swapAt; changed(); } }
function remove(i) { drop(list.splice(i, 1)); sel = clamp(sel, 0, list.length - 1); if (!list.length) return samples(); changed(); }
function shiftTo(from, to) { if (to < 0 || to >= list.length) return; list.splice(to, 0, ...list.splice(from, 1)); sel = to; changed(); }
function changed(restart) { if (restart) { Clock.t = 0; Clock.play(true); } Tools.render(); Clock.redraw(); }
const SAMPLE_SHOTS = [['pier', 'sea', 0], ['peaks', 'peaks', 3], ['dahlia', 'blooms', 2], ['shore', 'sea', 1], ['fern', 'peaks', 8], ['dunes', 'dunes', 4]], sampleRoll = async () => (await Promise.all(SAMPLE_SHOTS.map(a => samplePhoto(...a)))).map(shotOf);
async function samples() { const old = list; list = await sampleRoll(); drop(old); sample = true; sel = 0; changed(); }
const show = i => { sel = i; const p = plan(); Clock.play(false); Clock.t = p.ring ? i * p.step : p.run + p.rest * .5 + i * p.step - (i ? p.rest * .5 : 0); Tools.render(); Clock.redraw(); };
function negs() { // the frames down the side: tap to pick, drag to move
  const top = [$('negs').scrollTop, $('negs').scrollLeft];
  $('negs').replaceChildren(...list.map((p, i) => { const c = canvasOf(120, 120); c.getContext('2d').drawImage(p.mini, 0, 0); const b = el('button', { onclick: () => { show(i); Tools.open('Photos'); }, draggable: true }, c, el('i', { textContent: i + 1 })); b.setAttribute('aria-label', `Frame ${i + 1}`); if (i === sel) b.setAttribute('aria-current', 'true');
    b.ondragstart = e => { e.dataTransfer.setData('text/frame', i); e.dataTransfer.effectAllowed = 'move'; b.classList.add('drag'); }; b.ondragend = () => b.classList.remove('drag'); b.ondragover = e => { if (e.dataTransfer.types.includes('text/frame')) e.preventDefault(); }; b.ondrop = e => { if (!e.dataTransfer.types.includes('text/frame')) return; e.preventDefault(); shiftTo(+e.dataTransfer.getData('text/frame'), i); }; return b; }),
    (() => { const b = button('', () => $('photos').click(), undefined, 'add'); b.append(svg('<path d="M12 4v16M4 12h16"/>'), el('span', { textContent: sample ? 'Your photos' : 'Add more' })); return b; })());
  [$('negs').scrollTop, $('negs').scrollLeft] = top;
}

/* ---------- pictures for the choices ---------- */
const stills = {};
function stockTile(i) {
  strip(); const key = strip.has[0] + S.vertical + S.frame + edges.font; if (stills[i]?.key !== key) {
    const keep = { ...S }, c = canvasOf(160, 160); Object.assign(S, STOCK_START[i], { stock: i, gate: false, back: '#d9d0c0', view: 1.1, angle: 0, size: 'Square', edge: 90, flicker: 0, loop: true, seamless: true, neg: false }); plate.size(320, 320); draw(0); c.getContext('2d').drawImage(plate.canvas, 0, 0, 160, 160); Object.assign(S, keep); stills[i] = { key, c }; Clock.redraw(); }
  const d = canvasOf(160, 160); d.getContext('2d').drawImage(stills[i].c, 0, 0); return d;
}
function graph(name) { // distance against time, so the shape shows how each one moves
  const c = canvasOf(240, 120), g = c.getContext('2d'), keep = { ...S }, m = ADVANCES[name]; Object.assign(S, { move: name, speed: 1, hold: m.hold }); g.strokeStyle = '#211d1b'; g.lineWidth = 5; g.lineJoin = 'round'; g.beginPath(); const span = 3.2, step = m.go + m.hold, max = Math.max(1.6, span / step);
  for (let x = 0; x <= 240; x += 2) { const t = x / 240 * span, k = Math.floor(t / step), y = k + travel((t - k * step - m.hold) / m.go); g.lineTo(x, 104 - y / max * 88); } g.stroke(); Object.assign(S, keep); c.className = 'graph'; return c;
}

/* ---------- panel ---------- */
const touch = () => { save(); Clock.redraw(); }, pct = (label, key) => slider(label, () => S[key], v => { S[key] = v; touch(); }, 0, 100);
const check = (label, key) => { const i = el('input', { type: 'checkbox', checked: S[key], onchange: () => { S[key] = i.checked; touch(); Tools.render(); } }); return el('label', { className: 'check' }, i, label); };
const reset = keys => { for (const k of keys) S[k] = START[k]; touch(); Tools.render(); };
const pickMove = n => { const m = ADVANCES[n]; Object.assign(S, { move: n, speed: 1, hold: m.hold, blur: m.blur, shake: m.shake, flicker: m.flicker }); touch(); Tools.render(); Clock.t = 0; Clock.play(true); };
function lengthSlider() { // one handle for the whole video. It stretches the pauses and the moves together
  const now = length(), l = slider('Whole video', length, v => { const k = v / length(); S.speed = clamp(S.speed / k, .25, 4); S.hold = clamp(S.hold * k, 0, 6); touch(); }, 1, Math.max(60, Math.ceil(now)), .1, seconds); l.querySelector('input').addEventListener('change', () => Tools.render()); return l;
}
const PARTS = {
  Photos: () => { const p = list[sel]; return [row('', button(sample ? 'Choose photos' : 'Add more', () => $('photos').click(), undefined, 'main'), !sample && button('Remove all', samples)), note(sample ? 'These are samples. Choose photos or drop them anywhere on the page. They stay on this device.' : `${list.length} of ${MAX} photos. They stay on this device.`),
    group(`Frame ${sel + 1}`, row('', button('Move earlier', () => shiftTo(sel, sel - 1)), button('Move later', () => shiftTo(sel, sel + 1)), button('Replace', () => { swapAt = sel; $('swap').click(); }), button('Remove', () => remove(sel)))), framing(p.crop, () => { if (Clock.playing) show(sel); Clock.redraw(); }), row('', button('Undo framing', () => { Object.assign(p.crop, { zoom: 1, x: 50, y: 50 }); changed(); }))]; },
  Film: () => [tilesOf('Film', STOCKS, STOCKS[S.stock], n => stockTile(STOCKS.indexOf(n)), n => { S.stock = STOCKS.indexOf(n); Object.assign(S, STOCK_START[S.stock]); touch(); }), note(STOCK_NOTES[S.stock]), group('Surface', pct('Edge print', 'edge'), pct('Grain', 'grain')), check('Show it as a negative', 'neg'),
    pickOf('Frame', [['Full', 'Full, 36 × 24'], ['Half', 'Half, 18 × 24']], S.frame, v => { S.frame = v; touch(); }), note(S.vertical === (S.frame === 'Full') ? 'Photos sit upright (portrait) on the film.' : 'Photos sit sideways (landscape) on the film.'), row('', button('Undo changes', () => reset(['stock', 'edge', 'grain', 'neg', 'frame'])))],
  Motion: () => { const moves = el('div', { className: 'moves' }, ...Object.keys(ADVANCES).map(n => { const b = button('', () => pickMove(n), n === S.move); b.append(graph(n), el('span', { textContent: n }), el('small', { textContent: ADVANCES[n].about })); return b; })); return [moves,
    group('Timing', slider('Speed', () => S.speed, v => { S.speed = v; touch(); }, .25, 4, .05, v => v.toFixed(2) + '×'), slider('Pause on frames', () => S.hold, v => { S.hold = v; touch(); }, 0, 6, .05, v => v.toFixed(2) + 's'), lengthSlider()), group('Feel', pct('Motion blur', 'blur'), pct('Vibration', 'shake'), pct('Flicker and dust', 'flicker')),
    pickOf('When it ends', [[true, 'Loop'], [false, 'Play once']], S.loop, v => { S.loop = v; touch(); }), S.loop && check('Join the last frame to the first', 'seamless'), note(!S.loop ? 'The film threads in, plays through and stops on the last photo.' : S.seamless ? 'The strip has no ends, so the loop has no visible jump.' : 'The film runs right out, then threads in again.'), row('', button('Undo changes', () => { S.loop = S.seamless = true; pickMove(S.move); }))]; },
  Scene: () => [pickOf('Film runs', [[true, 'Up and down'], [false, 'Side to side']], S.vertical, v => { S.vertical = v; touch(); }), check('Show the camera gate', 'gate'), group('Camera', slider('Frames in view', () => S.view, v => { S.view = v; touch(); }, 1, 5, .1, v => v.toFixed(1)), pct('Camera angle', 'angle')),
    ...backdropParts(S, [['camera', 'Inside the camera'], ['table', 'Light table'], ['clear', 'See-through']], backPic, () => { S.file = S.back === 'clear' ? 'webm' : 'mp4'; touch(); }), S.back === 'clear' && note('Saves as a WebM with real transparency. MP4 can’t hold transparency, so use the green screen if your editor needs MP4.'),
    pickOf('Video shape', Object.keys(SIZES).map(k => [k, SIZE_NAMES[k]]), S.size, v => { S.size = v; touch(); }, shapeIcon), row('', button('Start over', () => { Object.assign(S, clone(START)); touch(); Tools.render(); }))],
  Export: () => { const [w, h] = sizeOf(S.size, S.res === '4K' ? 2160 : 1080), clear = S.back === 'clear'; return [pickOf('File', [['mp4', 'MP4'], ['webm', 'See-through WebM']], clear ? 'webm' : 'mp4', v => { if (v === 'webm') S.back = 'clear'; else if (clear) S.back = GREEN; S.file = v; touch(); }), note(clear ? 'WebM keeps real transparency. It needs Chrome or Edge to make, and most editing apps on a computer can read it. Instagram and iPhones can’t. MOV isn’t offered because browsers can’t make one with transparency.' : 'MP4 plays everywhere, but it can’t be see-through.'),
    pickOf('Quality', [['1080p', '1080p'], ['4K', '4K']], S.res, v => { S.res = v; save(); }), pickOf('Frames a second', [24, 30, 60].map(n => [n, String(n)]), S.fps, v => { S.fps = v; save(); }),
    el('div', { className: 'docket' }, el('dl', {}, ...[['Size', `${w} × ${h}`], ['Length', seconds(length())], ['File', clear ? 'WebM, see-through' : 'MP4'], ['Photos', list.length]].map(([a, b]) => el('div', {}, el('dt', { textContent: a }), el('dd', { textContent: b })))), button('Make video', make, undefined, 'main'), S.res === '4K' && note('4K takes about four times as long and may not work on a phone.'))]; },
};
const ICONS = { Photos: '<path d="M4 4h16v16H4zM4 15l5-5 5 5 2-2 4 4"/>', Film: '<path d="M5 3v18M19 3v18M5 7h14M5 17h14M8.500 3v18M15.500 3v18" />', Motion: '<path d="M4 12h13M12 6l6 6-6 6M4 6h4M4 18h4"/>', Scene: '<path d="M3 5h18v14H3zM8 9h8v6H8z"/>', Export: '<path d="M12 4v11M7 10l5 5 5-5M4 20h16"/>' };
function make() {
  if (list.length < 2) return toast('Add at least one more photo first. A roll needs two.'); const [w, h] = sizeOf(S.size, S.res === '4K' ? 2160 : 1080), clear = S.back === 'clear';
  Video.make({ w, h, fps: S.fps, length: length(), alpha: clear, plate, draw, name: 'jellyroll-film-roll' });
}

(async () => { try {
  plate = new Plate($('view'), SHADER); metal = new Plate(canvasOf(2, 2), GATE); label(); Tools.after = negs; Tools.parts = PARTS;
  list = await sampleRoll();
  Tools.start(PARTS, ICONS); videoDialog(); $('export').onclick = make;
  picker('photos', add); picker('swap', swap); picker('backfile', async f => { const [c] = await readPhotos(f.slice(0, 1), 2560); if (c) { backPic = { c, id: ++serial }; S.back = 'picture'; S.file = 'mp4'; Clock.redraw(); Tools.render(); } }); dropZone(add);
  Clock.start({ length, loops: () => S.loop, rest: () => plan().ring ? 0 : plan().run + .1, frame: t => { fitStage(S.size, plate); draw(t); } });
  document.fonts.load('600 40px "Saira Semi Condensed"').then(() => { edges.font = 1; label(); Tools.render(); Clock.redraw(); }).catch(() => {});
} catch (e) { console.error(e); noGraphics(); } })();
