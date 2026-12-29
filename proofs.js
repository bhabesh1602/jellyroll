// Jellyroll proofs: small live pictures for the front page, the moves, the film looks and the papers.
// They are drawn by the same renderer and motion as the main preview, on a second canvas, so they show the real thing.
'use strict';

const Proofs = {
  lab: null, broken: false, jobs: [], cache: new Map(), live: new Set(), turn: 0,
  open() {
    if (!this.lab && !this.broken) try { this.lab = new Renderer(canvasOf(8, 8)); } catch { this.broken = true; }
    return this.lab;
  },
  // Develop copies of some prints on the small renderer, with a few settings swapped for the moment
  develop(shots, over = {}, width = 220) {
    const main = R, keep = {}, made = [];
    for (const k in over) { keep[k] = S[k]; S[k] = over[k]; }
    R = this.lab;
    try { for (const s of shots) { const c = { ...s, tex: null }; develop(c, width); made.push(c); } }
    finally { R = main; Object.assign(S, keep); }
    return made;
  },
  drop(shots) { for (const s of shots) this.lab.drop(s.tex); },
  scene(canvas, prints, c, mode, back) {
    const lab = this.lab, ratio = canvas.height / canvas.width, shape = SHAPES[S.shape], w = c.size / 100 * 1.8;
    lab.resize(canvas.width, canvas.height);
    if (this.backColour !== back) { const b = canvasOf(2, 2), g = b.getContext('2d'); g.fillStyle = back; g.fillRect(0, 0, 2, 2); this.back = lab.texture(b, this.back); this.backColour = back; }
    lab.frame([{ back: this.back, under: [], over: [], prints, cam: mix(22, 3.2, Math.sqrt(c.persp / 100)), half: [.9, .9 * ratio], size: [w, w * shape.h], rect: shape.pic, paper: rgb(S.paper), thick: w * c.thick / 100 * .030, shadow: c.shadow / 100, gloss: c.gloss / 100 * 1.25 }]);
    canvas.getContext('2d').drawImage(lab.canvas, 0, 0);
  },
  // One frame of a layout in motion
  motion(canvas, shots, sim, c, mode, back) {
    const n = shots.length, prints = sim.poses(c, { mode, n, ratio: SHAPES[S.shape].h });
    for (const q of prints) { const s = shots[mod(q.k, n)]; q.tex = s.tex; q.seed = s.seed; }
    this.scene(canvas, prints, c, mode, back);
  },
  // Run a move until a print is in the air, which is the moment that describes it best
  start(c, mode, n) {
    const plan = PATTERNS[c.pattern].make(n, c.speed), sim = new Sim(plan.at(0)); let t = 0;
    for (let i = 0; i < 400; i++) { t += 1 / 60; sim.step(1 / 60, plan.at(t), c, { mode, n }); if (t > plan.len * .3 && [...sim.air.values()].some(u => u > .36 && u < .6)) break; }
    sim.events = []; return { sim, plan, t };
  },
  // A canvas that is kept while `key` stays the same, and redrawn in a spare moment when it changes
  picture(name, key, w, h, draw) {
    let p = this.cache.get(name);
    if (!p) this.cache.set(name, p = { canvas: canvasOf(w, h), key: '' });
    if (p.key !== key) { p.key = key; this.jobs = this.jobs.filter(j => j.name !== name); this.jobs.push({ name, run: () => draw(p.canvas) }); }
    p.canvas.setAttribute('aria-hidden', 'true');
    return p.canvas;
  },
  // Called once per screen refresh: one waiting picture, or one step of whatever is playing
  tick(dt) {
    for (const l of this.live) l.wait += dt;
    if ((this.jobs.length || this.live.size) && !this.open()) return;
    if (this.jobs.length) return this.jobs.shift().run();
    const l = [...this.live][this.turn++ % Math.max(1, this.live.size)]; if (!l || !l.shots()?.length) return;
    const step = Math.min(l.wait, .1), r = l.run ||= this.start(l.c, l.mode, l.shots().length); l.wait = 0;
    r.t += step; if (r.t > r.plan.len) { r.t -= r.plan.len; r.sim.reset(r.plan.at(0)); }
    r.sim.step(step, r.plan.at(r.t), l.c, { mode: l.mode, n: l.shots().length }); r.sim.events = [];
    this.motion(l.canvas, l.shots(), r.sim, l.c, l.mode, l.back);
  },
};
