// Jellyroll motion: a small simulation driven by one number, the dial position.
// The same simulation runs live and during export, so the video matches the gesture.
'use strict';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mod = (x, n) => ((x % n) + n) % n;
const mix = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
const rand = i => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
const RAD = Math.PI / 180;

class Sim {
  constructor(p = 0) { this.reset(p); }
  reset(p) {
    Object.assign(this, { t: 0, p, cur: Math.floor(p + .5), v: 0, since: 9, dir: 1, shake: 0, shakeV: 0, events: [] });
    this.s = this.cur; this.air = new Map();
  }
  // c: the current layout's settings. info: { mode, n }
  step(dt, p, c, info) {
    const parts = Math.max(1, Math.ceil(dt * 150)), h = dt / parts, from = this.p;
    for (let i = 1; i <= parts; i++) this.tick(h, mix(from, p, i / parts), c, info);
  }
  tick(h, p, c, { mode, n }) {
    this.t += h; this.p = p; this.since += h;
    const wheel = mode === 'wheel';
    let goal = Math.floor(p + .5);
    if (!c.endless) goal = clamp(goal, 0, n - 1);
    if (Math.abs(goal - this.cur) > 16) { this.cur = goal - Math.sign(goal - this.cur) * 16; this.s = this.cur; this.air.clear(); }
    while (goal !== this.cur) {
      const dir = Math.sign(goal - this.cur);
      if (wheel) {
        if (!this.air.has(this.cur)) this.air.set(this.cur, 1);
        this.cur += dir;
        if (!this.air.has(this.cur)) this.air.set(this.cur, 0);
      } else if (dir > 0) { if (!this.air.has(this.cur)) this.air.set(this.cur, 0); this.cur++; }
      else { this.cur--; if (!this.air.has(this.cur)) this.air.set(this.cur, 1); }
      this.dir = dir; this.since = 0; this.shakeV += dir * 9;
      this.events.push({ t: this.t, kind: 'click' }, { t: this.t + .015, kind: 'paper' });
    }
    for (const [k, u] of this.air) {
      const to = wheel ? +(k === this.cur) : +(k < this.cur), next = clamp(u + Math.sign(to - u) * h / c.flight, 0, 1);
      if (next === to) {
        this.air.delete(k);
        if (wheel ? to === 0 : to === 0) { this.events.push({ t: this.t, kind: 'land' }); if (!wheel) this.shakeV -= 7; }
      } else this.air.set(k, next);
    }
    const w = 4.2 / c.flight; // critically damped follow
    this.v += ((this.cur - this.s) * w * w - 2 * w * this.v) * h; this.s += this.v * h;
    this.s = clamp(this.s, this.cur - 1, this.cur + 1);
    this.shakeV += (-this.shake * 420 - this.shakeV * 17) * h; this.shake += this.shakeV * h;
    this.shake = clamp(this.shake, -1.2, 1.2);
  }
  get moving() { return this.air.size > 0 || Math.abs(this.v) > .02 || this.since < .9; }

  // Poses in world units: the frame is 1.8 wide
  poses(c, { mode, n, ratio }) { return mode === 'wheel' ? this.wheel(c, n, ratio) : this.deck(c, n, ratio); }

  sway(c, k) { const a = c.tilt / 100; return [a * .15 * Math.sin(this.t * 1.15 + k * .12), a * .24 * Math.sin(this.t * .83 + .9 + k * .1)]; }
  pop(c) { return c.bounce ? c.bounce / 100 * 1.5 * Math.exp(-5.5 * this.since) * Math.sin(Math.min(this.since * 9, 9.42)) : 0; }

  deck(c, n, ratio) {
    const out = [], w = c.size / 100 * 1.8, st = .42 * w * c.space / 100, a = c.angle * RAD, m = c.mess / 100;
    const bx = c.x / 100 * 1.8, by = c.y / 100 * 1.8, side = c.exit === 'Left' ? -1 : 1, sh = this.shake * c.shake / 100, pop = this.pop(c);
    const behind = Math.min(c.behind, 14), ks = [];
    for (let k = this.cur; k <= this.cur + behind + 1; k++) if (!this.air.has(k)) ks.push([k, 0]);
    for (const [k, u] of this.air) ks.push([k, u]);
    for (const [k, u] of ks) {
      if (!c.endless && (k < 0 || k >= n)) continue;
      const d = u > 0 ? clamp(k - this.s, -.4, 1) : k - this.s, [sx, sy] = this.sway(c, d);
      const near = clamp(1 - Math.abs(d), 0, 1);
      const pos = [bx - Math.cos(a) * st * d + rand(k) * m * .16, by + Math.sin(a) * st * d + rand(k + .5) * m * .14 + sh * .035 * (1 + Math.max(d, 0) * .3), -d * st * .8];
      const rot = [sx + sh * .11, sy + sh * .05, rand(k + .3) * m * .30 + sh * .012 * (k % 2 ? 1 : -1)];
      let bend = [0, 0, 1], lift = clamp(near * .1 + pop * .8, 0, 1), order = -d, alpha = clamp(behind + .9 - d, 0, 1);
      pos[2] += pop * near; rot[0] -= pop * .25 * near;
      if (u > 0) {
        const e = u ** 1.55, arc = Math.sin(Math.PI * Math.min(1, u * 1.05)), tum = c.tumble / 100, over = c.leave === 'Over';
        pos[0] += side * (1.75 * e + .05 * arc); pos[1] += -2.5 * e + .16 * arc * (over ? 1 : 0);
        pos[2] += over ? 1.15 * arc : -.35 * arc;
        rot[0] += -(.35 * arc + tum * 2.6 * e) + rand(k + 2) * tum * e; rot[1] += side * (.55 * arc + tum * 1.5 * e * (1 + rand(k + 4) * .6));
        rot[2] += -side * (.18 * e + tum * 1.7 * e * (1 + rand(k + 6) * .5));
        const q = .75 + rand(k + 8) * .3;
        bend = [c.bend / 100 * .85 * arc * (over ? 1 : -.8), Math.cos(q) * side, Math.sin(q)];
        lift = over ? clamp(arc * 1.1, 0, 1) : .15; order = over ? 10 + u : -30 - u; alpha = 1;
      }
      out.push({ k, pos, rot, bend, lift, order, alpha });
    }
    return out;
  }

  wheel(c, n, ratio) {
    const out = [], w = c.size / 100 * 1.8, h = w * ratio, up = c.arch === 'Arch' ? 1 : -1;
    const R = mix(7, .95, Math.sqrt(c.curve / 100)), step = w * (.05 + c.space / 100 * .5), gap = c.gap / 100 * w * .62, m = c.mess / 100;
    const cx = c.x / 100 * 1.8, rim = c.wheelY / 100 * 1.6, zb = -(c.distance / 100) * 2.2, pop = this.pop(c), inView = c.inView;
    for (let k = this.cur - inView - 1; k <= this.cur + inView + 1; k++) {
      if (!c.endless && (k < 0 || k >= n)) continue;
      const d = k - this.s, u = this.air.get(k) ?? +(k === this.cur), ad = Math.abs(d), sg = Math.sign(d);
      const near = smooth(clamp(ad, 0, 1)), arcLen = d * step + sg * near * gap, a = arcLen / R;
      if (Math.abs(a) > 2.6) continue;
      const wait = this.since - ad * .035;
      const wave = wait > 0 ? c.wave / 100 * .16 * Math.exp(-6 * wait) * Math.sin(wait * 24) * Math.exp(-ad * .22) : 0;
      const [sx, sy] = this.sway(c, ad * .3);
      const base = {
        pos: [cx + (R + wave) * Math.sin(a), rim - up * h * .35 + up * ((R + wave) * Math.cos(a) - R), zb - ad * .03],
        rot: [wave * .8, sg * near * c.turn * RAD * .96, -up * a + c.lean * RAD + rand(k + .3) * m * .4],
      };
      const e = smooth(u), arc = Math.sin(Math.PI * u), tum = c.tumble / 100;
      const show = { pos: [cx, c.printY / 100 * 1.6 + .55, .15 + pop], rot: [sx - pop * .3, sy, rand(k + .3) * m * .15] };
      const pos = base.pos.map((x, i) => mix(x, show.pos[i], e)), rot = base.rot.map((x, i) => mix(x, show.rot[i], e));
      pos[2] += arc * .55; rot[0] += arc * (-.35 - tum * 2.2); rot[1] += arc * tum * 1.4 * (k % 2 ? 1 : -1); rot[2] += arc * tum * .8 * rand(k + 5);
      out.push({ k, pos, rot, bend: [c.bend / 100 * .7 * arc, .25, .97], lift: clamp(e * .55 + arc * .4 + pop * .4, 0, 1), order: u > .3 ? 20 + u : -ad, alpha: clamp(inView + .8 - ad, 0, 1) });
    }
    return out;
  }
}

/* Automatic moves. Each returns { len, at(t) } where at() is the dial position. speed = prints per second */
const ease = x => x < .5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2;
const hop = (x, wait = .45) => Math.floor(x) + ease(clamp((x % 1 - wait) / (1 - wait), 0, 1));
const PATTERNS = {
  Swing: { about: 'To the last print and back, easing at both ends.', make: (n, s) => { const L = 2 * n / s; return { len: L, at: t => (n - 1) * (1 - Math.cos(2 * Math.PI * t / L)) / 2 }; } },
  Loop: { about: 'Forward at one speed. The last print leads into the first.', make: (n, s) => ({ len: n / s, at: t => t * s, loops: true }) },
  'There and back': { about: 'Forward, then backward, at one speed.', make: (n, s) => { const L = 2 * (n - 1) / s; return { len: L, at: t => { const x = t * s; return x < n - 1 ? x : 2 * (n - 1) - x; } }; } },
  Beat: { about: 'Each print holds still, then changes quickly.', make: (n, s) => ({ len: n / s, at: t => hop(t * s, .55), loops: true }) },
  Pairs: { about: 'Two quick changes, then a pause.', make: (n, s) => { const N = Math.ceil(n / 2) * 2; return { len: N / s, loops: true, at: t => { const x = t * s / 2, f = x % 1; return 2 * Math.floor(x) + smooth(clamp(f / .12, 0, 1)) + smooth(clamp((f - .2) / .12, 0, 1)); } }; } },
  Once: { about: 'One pass, then it rests on the last print.', make: (n, s) => { const L = (n - 1) / s; return { len: L + 1, at: t => Math.min(n - 1, t * s) }; } },
  'Deal in': { about: 'Prints land on the pile one by one.', make: (n, s) => ({ len: (n - 1) / s + 1, at: t => Math.max(0, n - 1 - hop(Math.min(n - 1, t * s), .3)) }) },
  'Speed up': { about: 'A slow start and a fast finish.', make: (n, s) => { const L = n / s; return { len: L + .6, at: t => (n - 1) * Math.min(1, t / L) ** 2.7 }; } },
  'Slow down': { about: 'A fast start that settles on the last print.', make: (n, s) => { const L = n / s; return { len: L + .6, at: t => (n - 1) * (1 - (1 - Math.min(1, t / L)) ** 2.7) }; } },
  Rewind: { about: 'Forward, then it all flies back at once.', make: (n, s) => { const L = (n - 1) / s; return { len: L + 1.5, at: t => t < L ? t * s : (n - 1) * (1 - ease(clamp((t - L - .25) / .8, 0, 1))) }; } },
  Freeze: { about: 'Stops for a moment in the middle.', make: (n, s) => { const h = Math.floor(n / 2), a = h / s; return { len: n / s + 1.1, loops: true, at: t => t < a ? t * s : t < a + 1.1 ? h : (t - 1.1) * s }; } },
  Scratch: { about: 'Jerks back and forth, like a DJ.', make: (n, s) => ({ len: n / s, loops: true, at: t => t * s + 1.5 * Math.sin(Math.PI * t * s / Math.max(2, Math.round(n / 4))) ** 3 * Math.sin(t * s * 2.1) * clamp((n / s - t) * 4, 0, 1) * clamp(t * 4, 0, 1) }) },
  Roulette: { about: 'Spins fast, slows down and stops on the last print.', make: (n, s) => { const total = 2 * n + n - 1, L = Math.max(3, total / s); return { len: L + 1, at: t => total * (1 - (1 - Math.min(1, t / L)) ** 3.4) }; } },
};

/* Ready-made moves: [name, note, pattern, speed, changes to the layout] */
const MOVES = {
  deck: [
    ['Sunday drive', 'Easy there and back', 'Swing', 2.2, { flight: .6, tumble: 24 }],
    ['In your face', 'Leaps out, then settles', 'Beat', 1.3, { bounce: 75, flight: .5 }],
    ['Metronome', 'A print a beat, 100 BPM', 'Beat', 1.667, { flight: .32 }],
    ['Two-step', 'Two quick, then a breath', 'Pairs', 2.4, { flight: .4 }],
    ['Dealer', 'Prints land one at a time', 'Deal in', 2.6, { flight: .5, shake: 100, mess: 30 }],
    ['Runaway', 'Slow start, wild end', 'Speed up', 2.2, { flight: .42 }],
    ['Jackpot', 'Fast spin, stops on the last', 'Roulette', 6, { flight: .4 }],
    ['Daydream', 'Long, floating flights', 'Loop', 1, { flight: 1.3, bend: 80, tumble: 14 }],
    ['Confetti', 'Prints tumble and flip', 'Loop', 2.4, { flight: .85, tumble: 95, leave: 'Over' }],
    ['Undo', 'Forward, then all back', 'Rewind', 3, { flight: .5 }],
    ['Crate digger', 'Jumpy start for a hook', 'Scratch', 4, { flight: .36 }],
  ],
  wheel: [
    ['Library', 'Out, a look, back in', 'Beat', 1.05, { flight: .62 }],
    ['Jack-in-the-box', 'Leaps out, then settles', 'Beat', 1.1, { bounce: 75, flight: .5 }],
    ['Window shopping', 'There and back, unhurried', 'Swing', 1.6, { flight: .7 }],
    ['Game show', 'Spins, slows, picks one', 'Roulette', 7, { flight: .42 }],
    ['Aftershock', 'Hard landings, big ripples', 'Beat', 1.2, { wave: 100, flight: .4 }],
    ['Two at once', 'Two quick, then a breath', 'Pairs', 2, { flight: .4 }],
    ['Zoetrope', 'Fast enough to flicker', 'Loop', 8, { flight: .22 }],
    ['Homeward', 'Forward, then spins home', 'Rewind', 2.6, { flight: .5 }],
  ],
  clip: [
    ['Flipbook', 'The clearest way to show a clip', 'Loop', 12, { flight: .42, leave: 'Under', shake: 20 }],
    ['Yo-yo', 'Forward, then back', 'There and back', 14, { flight: .42, leave: 'Under' }],
    ['Handmade', 'Slower and more tactile', 'Loop', 7, { flight: .5, shake: 60, mess: 16 }],
    ['Hold it', 'Stops in the middle', 'Freeze', 12, { flight: .42, leave: 'Under' }],
    ['Remix', 'Jumps like a scratched record', 'Scratch', 14, { flight: .36, leave: 'Under' }],
    ['Paper storm', 'Prints fly over the picture', 'Loop', 11, { flight: .7, leave: 'Over', tumble: 60 }],
  ],
};
