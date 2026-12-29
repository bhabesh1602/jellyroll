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

const SHADER = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray;
uniform vec2 uRes; uniform float uView, uVert, uAt, uPitch, uPic, uN, uPxTex, uBlur; uniform vec2 uGate, uShift, uEnds;
uniform int uStock, uBack, uSteps, uRing, uNeg, uHasGate; uniform float uEdge, uGrain, uFlicker, uTick, uFlat, uBend, uSheen;
uniform vec3 uBackColour; uniform sampler2D uBackPic, uLabel; uniform sampler2DArray uPhotos, uPrint;
out vec4 outColour;
${KIT_NOISE}
const float CAM = 165.;
float px; // millimetres in one pixel
float fill(float d){ return clamp(.5 - d / px, 0., 1.); }
float lum(vec3 c){ return dot(c, vec3(.299, .587, .114)); }
struct Stock { vec3 base, ink; };
Stock stock(){
  if (uStock == 0) return Stock(vec3(.105, .092, .088), vec3(.98, .70, .28));
  if (uStock == 1) return Stock(vec3(.60, .285, .125), vec3(1., .88, .62));
  if (uStock == 2) return Stock(vec3(.36, .37, .385), vec3(.95, .96, .96));
  if (uStock == 3) return Stock(vec3(.47, .235, .215), vec3(1., .80, .70));
  return Stock(vec3(.045, .050, .062), vec3(.45, .86, .90));
}
vec3 grade(vec3 c, vec3 glow){
  float l = lum(c);
  if (uNeg == 1) { c = 1. - c; if (uStock == 2) return vec3(lum(c)) * .92; vec3 mask = uStock == 0 ? vec3(1.02, .72, .50) : uStock == 1 ? vec3(1.04, .66, .40) : uStock == 3 ? vec3(1.02, .68, .60) : vec3(.92, .70, .58); return (c * .80 + .06) * mask; }
  if (uStock == 0) { c = mix(c, c * c * (3. - 2. * c), .22); return c * vec3(1.015, 1., .975); }
  if (uStock == 1) { c = mix(vec3(l), c, .80); c = c * .80 + vec3(.085, .115, .090); return mix(c * vec3(.94, 1.05, .98), c * vec3(1.10, 1.02, .84), smoothstep(.15, .8, l)); }
  if (uStock == 2) { l = mix(l, l * l * (3. - 2. * l), .55); return vec3(l) * vec3(.99, 1., 1.) + .012; }
  if (uStock == 3) { c = mix(vec3(l), c, .55); c = c * .70 + .22; return c * mix(vec3(1.06, .86, .88), vec3(1.12, .98, .84), smoothstep(.2, .85, l)); }
  c = mix(c, c * c * (3. - 2. * c), .50); c = mix(vec3(l), c, .88); c = mix(c * vec3(.74, 1.02, 1.16) + vec3(0., .012, .022), c * vec3(1.13, 1.0, .82), smoothstep(.18, .66, l));
  return 1. - (1. - c) * (1. - smoothstep(.62, 1., lum(glow)) * vec3(.42, .10, .03));
}
/* one point of the film. s runs along the strip, c across it */
vec4 film(float s, float c, float lod){
  if (uRing == 1) s = mod(s + .5 * uPitch, uN * uPitch) - .5 * uPitch; // a joined strip repeats exactly, grain and all
  float body = fill(abs(c) - 17.5); if (body <= 0.) return vec4(0);
  if (uRing == 0) { body *= fill(max(uEnds.x - s + .35 * sin(c * 2.) * .3, s - uEnds.y)); if (body <= 0.) return vec4(0); }
  float hs = (fract(s / ${HOLE}) - .5) * ${HOLE}, hc = abs(c) - 14.09, hole = box(vec2(hs, hc), vec2(.99, 1.40), .5);
  body *= 1. - fill(hole); if (body <= 0.) return vec4(0);
  Stock k = stock(); float strength = mix(.45, 1.25, uEdge); vec3 base = mix(vec3(lum(k.base)) * .8 + .04, k.base, min(strength, 1.)) ;
  float which = floor(s / uPitch + .5), at = s - which * uPitch, idx = uRing == 1 ? mod(which, uN) : which; bool real = uRing == 1 || (which >= 0. && which < uN);
  base *= .96 + .08 * vnoise(vec2(s * .35, c * .5)); vec3 col = base;
  // light spilling over the picture's edge onto the film
  float side = box(vec2(at, c), vec2(uPic * .5, 12.), .45);
  col *= 1. + .20 * exp(-max(side, 0.) * 2.2) * (uStock == 0 || uStock == 4 ? 1. : .3);
  { // letters, numbers and bars printed on both edges
    float e = uVert > .5 ? c : -c; vec2 uv = vec2(at / uPitch + .5, e < 0. ? (e + 17.5) / 2.05 * .5 : .5 + (e - 15.45) / 2.05 * .5); float inside = step(abs(abs(c) - 16.475), 1.02);
    float layer = real ? idx : (which < 0. ? uN : uN + 1.); float ink = textureLod(uPrint, vec3(uv, layer), max(0., lod - 1.)).r * inside; col = mix(col, k.ink, ink * uEdge * .92);
  }
  if (real && side < px) {
    vec2 uv = uVert > .5 ? vec2(.5 + c / 24., .5 - at / uPic) : vec2(.5 + at / uPic, .5 - c / 24.);
    vec3 p = textureLod(uPhotos, vec3(uv, idx), lod).rgb, glow = uStock == 4 ? textureLod(uPhotos, vec3(uv, idx), max(lod, 4.6)).rgb : vec3(0);
    float l = lum(p); vec2 g = vec2(s, c) * 17.; float gr = (hash(floor(g)) * .9 + vnoise(g * .7) + vnoise(g * .38 + 5.) * .7 - 1.3) * uGrain * .28 * (1.15 - l * .75);
    p = grade(clamp(p + gr * mix(vec3(1), vec3(.8, 1., 1.25), .5), 0., 1.), glow); col = mix(col, p, fill(side));
  }
  if (uFlicker > 0.) { // long scratches run with the film, dust stays put on its frame
    float line = vnoise(vec2(c * 7.5, s * .05)); col += .30 * uFlicker * smoothstep(.93, .985, line) * (.4 + .6 * vnoise(vec2(s * .6, 3.)));
    vec2 d = vec2(s, c) * .42, id = floor(d); float has = step(.90, hash(id + 31.)); col *= 1. - .7 * uFlicker * has * (1. - smoothstep(.03, .10, length((fract(d) - .5) * vec2(1., 1.8) + .5 * (vec2(hash(id), hash(id + 4.)) - .5))));
  }
  float rim = 1. - smoothstep(.0, .13, hole); col += rim * (hs * .10 + .12) * vec3(1., .95, .88) * .5; // the cut edge catches light
  return vec4(col, 1.) * body;
}
vec4 metal(vec2 p){ // the gate: a black painted plate with a hole in it. It is drawn from screen position only, so it cannot move
  vec2 outer = vec2(uGate.x + 6.6, uGate.y + 6.9); float dOut = box(p, outer, 1.6), dIn = box(p, uGate, .7), slots = 1e3;
  slots = box(vec2(p.x, abs(p.y) - 14.55), vec2(uGate.x - 1.8, 1.45), .6);
  float hole = min(dIn, slots), d = max(dOut, -hole), a = fill(d); if (a <= 0.) return vec4(0);
  vec2 q = uVert > .5 ? p.yx : p; float paint = fbm(q * 5.5) * .6 + vnoise(q * 14.) * .4;
  vec3 col = vec3(.098, .096, .094) * (.86 + .28 * paint) * (1.10 - .010 * (q.y * -1. + q.x)) ;
  float e = .35; vec2 g = vec2(max(box(p + vec2(e, 0), outer, 1.6), -min(box(p + vec2(e, 0), uGate, .7), box(vec2(p.x + e, abs(p.y) - 14.55), vec2(uGate.x - 1.8, 1.45), .6))) - max(box(p - vec2(e, 0), outer, 1.6), -min(box(p - vec2(e, 0), uGate, .7), box(vec2(p.x - e, abs(p.y) - 14.55), vec2(uGate.x - 1.8, 1.45), .6))),
    max(box(p + vec2(0, e), outer, 1.6), -min(box(p + vec2(0, e), uGate, .7), box(vec2(p.x, abs(p.y + e) - 14.55), vec2(uGate.x - 1.8, 1.45), .6))) - max(box(p - vec2(0, e), outer, 1.6), -min(box(p - vec2(0, e), uGate, .7), box(vec2(p.x, abs(p.y - e) - 14.55), vec2(uGate.x - 1.8, 1.45), .6))));
  if (uVert > .5) g = g.yx; g = normalize(g + 1e-5); float bevel = 1. - smoothstep(.10, .62, -d), facing = dot(g, normalize(vec2(-.55, .84)));
  col += bevel * (max(facing, 0.) * .52 + .05) ; col *= 1. - bevel * max(-facing, 0.) * .72; col += .30 * smoothstep(.50, .62, -d) * (1. - smoothstep(.62, .78, -d)) * max(facing, 0.) * .4;
  vec2 sc = abs(p) - outer + 3.0; float r = length(sc); // screws
  if (r < 1.7) { float turn = 1.1 + hash(sign(p) + 3.) * 2.5; vec2 u = q - (uVert > .5 ? sign(p.yx) * (outer.yx - 3.) : sign(p) * (outer - 3.)); vec3 st = vec3(.44, .43, .41) * (.72 + .30 * dot(u, vec2(-.4, .6)) + .10 * vnoise(vec2(r * 22., 1.)));
    float slot = abs(dot(u, vec2(cos(turn), sin(turn)))); st *= mix(.16, 1., smoothstep(.14, .24, slot)); st *= 1. - .5 * smoothstep(1.05, 1.32, r); col = mix(col, st, fill(r - 1.32)); col *= mix(1., mix(.45, 1., smoothstep(1.30, 1.62, r)), step(1.30, r)); }
  vec2 L = uVert > .5 ? vec2(p.y, p.x + uGate.x + 3.6) : vec2(p.x, p.y + uGate.y + 5.35); vec2 lu = vec2(.5 + L.x / 15., .5 - L.y / 1.875); if (all(lessThan(abs(lu - .5), vec2(.5)))) col = mix(col, vec3(.80, .77, .70), textureLod(uLabel, lu, max(0., log2(1024. / 15. * px))).r * .8);
  float mark = max(abs(abs(uVert > .5 ? p.y : p.x)) - .07, abs((uVert > .5 ? p.x : p.y) - (uVert > .5 ? uGate.x + 2.0 : uGate.y + 5.35)) - .75); col = mix(col, vec3(.94, .35, .23), fill(mark) * step(abs(uVert > .5 ? p.y : p.x), .5));
  return vec4(col, 1.) * a;
}
void main(){
  vec2 f = (gl_FragCoord.xy - .5 * uRes) / uRes, w = f * uView * vec2(1., uRes.y / uRes.x); px = uView / uRes.x; vec2 p = uVert > .5 ? w.yx : w; // p.x along the film
  vec3 bg = uBackColour; float solid = 1.; vec2 tl = normalize(vec2(-.55, .84)); 
  if (uBack == 1) bg = texture(uBackPic, vec2(f.x + .5, .5 - f.y)).rgb;
  if (uBack == 2) { float d = length(f * vec2(1.1, .9)); bg = mix(vec3(1., .985, .94), vec3(.90, .86, .78), smoothstep(.1, .85, d)); bg *= .985 + .03 * vnoise(w * 1.6); }
  if (uBack == 3) { // inside the camera: black ribs that kill reflections
    vec2 q = w; float rib = abs(fract(q.y / 2.6) - .5) * 2.; bg = vec3(.050, .048, .047) * (.35 + 1.0 * smoothstep(.1, .9, rib)) + .030 * smoothstep(.78, .94, rib); bg *= .9 + .2 * vnoise(q * 9.); bg *= 1.35 - 1.5 * dot(f - vec2(-.18, .22), f - vec2(-.18, .22)); }
  if (uBack == 4) { bg = vec3(0); solid = 0.; }
  bool plain = uBack == 4 || uBack == 5; // nothing may fall on green or on see-through
  // the film is flat in the gate and curls away from us on both sides of it
  float z = 0., A = p.x, C = p.y, turn = 0., s = p.x; float beyond = 1.;
  for (int i = 0; i < 6; i++) { A = p.x * (1. - z / CAM); float over = abs(A) - uFlat; if (over > 0.) { float sn = over / uBend; beyond = fill((sn - .985) * uBend); turn = asin(min(sn, .985)); z = -uBend * (1. - cos(turn)); s = sign(A) * (uFlat + uBend * turn); } else { z = 0.; s = A; turn = 0.; beyond = 1.; } }
  C = p.y * (1. - z / CAM) - uShift.y;
  if (!plain) { // shadow on whatever is behind
    vec2 sh = p - (uVert > .5 ? vec2(-1.9, 1.3) : vec2(1.3, -1.9)); float deep = 1.2 - z * .16; bg *= 1. - .50 * (1. - smoothstep(-deep, deep * 1.6, abs(sh.y) - 17.5)) * beyond * step(uRing == 1 ? -1e9 : uEnds.x - uAt * uPitch - 1., s) * step(s, uRing == 1 ? 1e9 : uEnds.y - uAt * uPitch + 1.);
    if (uHasGate == 1) bg *= 1. - .45 * (1. - smoothstep(-1.5, 4.5, box(sh, uGate + 6.6, 2.))); }
  float lod = max(0., log2(uPxTex * px / max(cos(turn), .3)) - .25);
  vec4 fm = vec4(0); float start = s + uAt * uPitch + uShift.x; for (int i = 0; i < uSteps; i++) fm += film(start + uBlur * ((float(i) + .5) / float(uSteps) - .5), C, lod); fm /= float(uSteps); fm *= beyond;
  if (fm.a > 0.) {
    float cup = C / 17.5, tiltA = sign(A) * sin(turn), light = 1. + .10 * dot(uVert > .5 ? vec2(cup * .5, tiltA) : vec2(tiltA, cup * .5), tl) * 2.; light *= mix(.42, 1., cos(turn));
    float where = (uVert > .5 ? w.x * .9 + w.y * .32 : w.x * .32 - w.y * .9) + cup * 5. + uSheen, band = exp(-pow((where + 9.) / 5.5, 2.)) * .050 + exp(-pow((where - 3.) / 1.6, 2.)) * .016;
    float curl = exp(-pow((abs(turn) - .62) / .16, 2.)) * step(.01, turn) * .13; // the bend catches the lamp
    vec3 c = fm.rgb / fm.a * light; c = 1. - (1. - c) * (1. - (band + curl) * vec3(1., .97, .92));
    float flick = 1. + uFlicker * ((hash(vec2(uTick, 3.)) - .5) * .22 - .05 * step(.86, hash(vec2(uTick, 9.)))); vec2 fq = f; c *= mix(1., flick * (1.06 - .55 * dot(fq, fq)), step(.001, uFlicker));
    if (uFlicker > 0.) { vec2 d = w * .16 + vec2(hash(vec2(uTick, 1.)), hash(vec2(uTick, 2.))) * 19., id = floor(d); float speck = step(.975, hash(id + uTick)) * (1. - smoothstep(.02, .07, abs(length(fract(d) - .5) - .12 * hash(id + 7.)))); c = mix(c, vec3(.05), speck * uFlicker * .7); }
    if (uHasGate == 1) { // the plate stands above the film and shades its edge
      vec2 o = uVert > .5 ? vec2(-.85, .55) : vec2(.55, -.85); vec2 q = p - o * 1.1; float open = min(box(q, uGate, .7), box(vec2(q.x, abs(q.y) - 14.55), vec2(uGate.x - 1.8, 1.45), .6)), under = 1. - smoothstep(-.9, .55, open), outside = smoothstep(-.2, 3.4, box(q, uGate + 6.75, 1.6)); c *= mix(.30, 1., max(under, outside)); }
    fm = vec4(clamp(c, 0., 1.) * fm.a, fm.a);
  }
  vec4 top = uHasGate == 1 ? metal(p) : vec4(0); vec4 o = vec4(bg * solid, solid); o = fm + o * (1. - fm.a); o = top + o * (1. - top.a);
  outColour = o;
}`;

const START = { move: 'Mechanical Advance', stock: 0, speed: 1, hold: .7, view: 2, vertical: true, frame: 'Full', edge: 80, grain: 30, blur: 50, shake: 35, flicker: 0, gate: true, neg: false, loop: true, seamless: true, back: 'table', size: 'Reels 9:16', res: '1080p', fps: 30, file: 'mp4' };
const [S, save] = settings('jellyroll-filmroll', START);
if (!ADVANCES[S.move]) S.move = START.move; if (!STOCKS[S.stock]) S.stock = 0; if (!SIZES[S.size]) S.size = START.size; if (!FRAMES[S.frame]) S.frame = 'Full'; if (S.back === 'picture' || !/^(table|camera|clear|#[0-9a-f]{6})$/i.test(S.back)) S.back = 'table'; if (S.back !== 'clear') S.file = 'mp4';
shell({ here: 'Film Roll', strip: true, about: 'A strip of film moving through a camera gate', drop: 'Each photo becomes a frame on the film.' });
let plate, list = [], sample = true, sel = 0, serial = 1, backPic = null, layersKey = '', printKey = '', swapAt = -1;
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
function label() { const c = canvasOf(1024, 128), g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 128); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 74px "Saira Semi Condensed", "Arial Narrow", sans-serif'; if ('letterSpacing' in g) g.letterSpacing = '14px'; g.fillText('JELLYROLL  35', 512, 66); plate.picture('uLabel', c, true); }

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
function draw(t, fps) {
  strip(!!fps && S.res === '4K'); edges(); const { width: w, height: h } = plate.canvas, p = plan(), pitch = FRAMES[S.frame].pitch, wide = viewWide(), L = p.L, gate = [FRAMES[S.frame].pic / 2 + .25, 12.2], pic = S.back === 'picture' && backPic;
  const at = along(t), d = 1 / 240, before = along(Math.max(0, t - d)), after = along(Math.min(L, t + d)), speed = (after - before) * pitch / (Math.min(L, t + d) - Math.max(0, t - d) || 1); // mm a second
  const blur = clamp(Math.abs(speed) * S.blur / 100 / 40, 0, pitch * .55), v = S.shake / 100, going = clamp(Math.abs(speed) / 60, 0, 1), sinceStop = p.ring ? mod(t - 1e-4, p.step) : 9, knock = v * .16 * Math.exp(-sinceStop * 16) * Math.sin(sinceStop * 95);
  const slack = S.flicker / 100, shift = [v * going * .10 * wob(t, L, 23, 5) + knock + slack * .10 * wob(t, L, 7.3, 6), v * (.05 * wob(t, L, 1.7, 1) + going * (.13 * wob(t, L, 13, 2) + .07 * wob(t, L, 29, 3))) + slack * (.14 * wob(t, L, 2.9, 7) + .08 * wob(t, L, 9.1, 8))];
  if (pic) { const key = [w, h, backPic.id].join(); if (plate.backKey !== key) { plate.backKey = key; const c = canvasOf(w, h); cover(c.getContext('2d'), backPic.c, w, h); plate.picture('uBackPic', c); } } else if (!plate.uBackPic) plate.picture('uBackPic', canvasOf(1, 1));
  const long = S.vertical ? wide * h / w : wide, flat = gate[0] + (S.gate ? 7.2 : 2), bend = Math.max((long / 2 - flat) / Math.max(.3, .80 - .2 * long / 165), 46);
  plate.draw({ uRes: [w, h], uView: wide, uVert: +S.vertical, uAt: at, uPitch: pitch, uPic: FRAMES[S.frame].pic, uN: list.length, uPxTex: plate.perMm, uBlur: blur, uSteps: blur < .04 ? 1 : clamp(Math.ceil(blur / (wide / w) / 2.2), 4, fps ? 32 : 14), uGate: gate, uShift: shift, uEnds: [-LEAD * pitch, (list.length - 1 + LEAD) * pitch],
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
function remove(i) { drop(list.splice(i, 1)); sel = clamp(sel, 0, list.length - 1); if (!list.length) samples(); else changed(); }
function shiftTo(from, to) { if (to < 0 || to >= list.length) return; list.splice(to, 0, ...list.splice(from, 1)); sel = to; changed(); }
function changed(restart) { if (restart) { Clock.t = 0; Clock.play(true); } Tools.render(); Clock.redraw(); }
function samples() { drop(list); list = [['sea', 0], ['peaks', 3], ['city', 1], ['dunes', 4], ['blooms', 2], ['night', 5]].map(([k, s], i) => shotOf(paintScene(k, s, .3 + .08 * i))); sample = true; sel = 0; changed(); }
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
    const keep = { ...S }, c = canvasOf(160, 160); Object.assign(S, STOCK_START[i], { stock: i, gate: false, back: '#d9d0c0', view: 1.1, size: 'Square', edge: 90, flicker: 0, loop: true, seamless: true, neg: false }); plate.size(320, 320); draw(0); c.getContext('2d').drawImage(plate.canvas, 0, 0, 160, 160); Object.assign(S, keep); stills[i] = { key, c }; Clock.redraw(); }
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
  Scene: () => [pickOf('Film runs', [[true, 'Up and down'], [false, 'Side to side']], S.vertical, v => { S.vertical = v; touch(); }), check('Show the camera gate', 'gate'), group('Closeness', slider('Frames in view', () => S.view, v => { S.view = v; touch(); }, 1, 5, .1, v => v.toFixed(1))),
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

try {
  plate = new Plate($('view'), SHADER); label(); Tools.after = negs; Tools.parts = PARTS;
  list = [['sea', 0], ['peaks', 3], ['city', 1], ['dunes', 4], ['blooms', 2], ['night', 5]].map(([k, s], i) => shotOf(paintScene(k, s, .3 + .08 * i)));
  Tools.start(PARTS, ICONS); videoDialog(); $('export').onclick = make;
  picker('photos', add); picker('swap', swap); picker('backfile', async f => { const [c] = await readPhotos(f.slice(0, 1), 2560); if (c) { backPic = { c, id: ++serial }; S.back = 'picture'; S.file = 'mp4'; Clock.redraw(); Tools.render(); } }); dropZone(add);
  Clock.start({ length, loops: () => S.loop, rest: () => plan().ring ? 0 : plan().run + .1, frame: t => { fitStage(S.size, plate); draw(t); } });
  document.fonts.load('600 40px "Saira Semi Condensed"').then(() => { edges.font = 1; label(); Tools.render(); Clock.redraw(); }).catch(() => {});
} catch (e) { console.error(e); noGraphics(); }
