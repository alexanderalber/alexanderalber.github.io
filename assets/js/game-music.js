/* game-music.js: recorded music for the games, looped and switched on the bar.
   Web Audio only, no dependencies, classic script.

   The tracks are mp3s in /assets/files/music/, described by tracks.json
   (written by notes/dev/music/prepare.py): per track the downbeat times
   ("bars") and named sections, each a run of whole bars. A game says what
   should play, a section or a range of sections, and this module keeps it
   playing without a gap and moves to the next wish on the next downbeat, or
   at once with a crossfade.

   Two layers:
   - pure (GameMusic.math): bar lookups, section ranges, the bar-for-bar
     mapping between two tracks of the same form. Runs in Node
     (module.exports), tested by notes/dev/game-music.test.mjs.
   - audio (GameMusic.create): fetches and decodes a track the first time it
     is wanted, plays it as a chain of AudioBufferSourceNodes, one per pass
     through the wanted range. Each pass starts XF seconds early on the
     material before its start and fades in while the previous one fades out,
     so a loop seam is a 12 ms crossfade on the downbeat, not a click.

   Nothing loads with the page: the first wish fetches tracks.json and the
   track. Browsers only start audio after a user gesture, so the player
   listens for the first pointer or key event on the window itself.

   Player API:
     const m = GameMusic.create({ base, volume, storageKey })
       base        URL of the music folder (default /assets/files/music/)
       volume      0..1, default 0.8
       storageKey  localStorage key for on/off (default 'game-music', shared
                   by the games; null: not stored, the game sets it)
     m.want(track, section, opts)  what should play from now on. section: a
                   name or [first, last] (played through, then looped).
                   opts: at 'bar' (next downbeat, default) | 'beat' | 'now'
                         from  section name to enter the range at
                         start a track time to enter at instead (inside the
                               range; for listening tests of the seams)
                         align true: enter at the same bar of the form as the
                               track playing now (tracks of one form, FF1/FF4)
                         fade  crossfade seconds (default: 12 ms on a bar,
                               0.4 s at 'now' or from silence)
                         once  play the range once, then `then`
                         then  what follows in the same track: a section
                               name or range, or {section, from}; null: stop
                         gain  level of this wish, 0..1 (default 1)
                   Asking again for what already plays only adjusts the gain.
     m.stop(fade)  silence; m.pause(), m.resume() (game pause, keeps position)
     m.enabled, m.setEnabled(on), m.toggle()
     m.setVolume(v), m.preload(track), m.position() -> {track, section, t}
     m.unlock()    from a gesture handler, if the window listener comes too late
     m.playing()   on, something wished, and the context running
     m.running()   on and the context running (sound would come out)
*/
(function (root) {
'use strict';

/* ---------------------------------------------------------------- pure layer */

/* Index of the last bar that starts at or before t (-1 before the first). */
function barIndex(bars, t) {
  let lo = 0, hi = bars.length - 1;
  if (!bars.length || t < bars[0]) return -1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (bars[mid] <= t) lo = mid; else hi = mid - 1;
  }
  return lo;
}

/* The time of bar i, past the list by the last bar length. */
function barTime(bars, i) {
  const n = bars.length;
  if (i < n) return bars[Math.max(0, i)];
  const len = bars[n - 1] - bars[n - 2];
  return bars[n - 1] + (i - n + 1) * len;
}

/* The first downbeat at or after t; with div 4, the first beat (each bar cut
   into div equal parts). */
function nextBar(bars, t, div) {
  div = div || 1;
  const i = barIndex(bars, t);
  if (i < 0) return bars[0];
  const t0 = bars[i], len = barTime(bars, i + 1) - t0;
  const k = Math.ceil((t - t0) / len * div - 1e-6);
  return k >= div ? barTime(bars, i + 1) : t0 + k * len / div;
}

/* A wanted range as one segment: {a, b, loop, bar, bars, names}. section is
   a name or [first, last] in the order of the track's sections. loop is where
   a repeat starts: the range's first downbeat, which is later than a when the
   first section begins at 0 with a pickup before the first bar. */
function range(track, section) {
  const names = Object.keys(track.sections);
  const pair = Array.isArray(section) ? section : [section, section];
  const i0 = names.indexOf(pair[0]), i1 = names.indexOf(pair[1]);
  if (i0 < 0 || i1 < i0) throw new Error('game-music: no section ' + pair.join('..'));
  const s0 = track.sections[names[i0]], s1 = track.sections[names[i1]];
  return { a: s0.a, b: s1.b, loop: Math.max(s0.a, barTime(track.bars, s0.bar)), bar: s0.bar, bars: s1.bar + s1.bars - s0.bar, names: names.slice(i0, i1 + 1) };
}

/* Where to enter a range: at its start, or at the start of section `from`. */
function entry(track, seg, from) {
  if (from && seg.names.indexOf(from) >= 0) return track.sections[from].a;
  return seg.a;
}

/* The section that holds time t, or null. */
function sectionAt(track, t) {
  for (const k of Object.keys(track.sections)) {
    const s = track.sections[k];
    if (t >= s.a && t < s.b) return k;
  }
  return null;
}

/* Time t of track A, inside range segA, mapped to the same place of the form
   in track B's range segB: the same bar counted from the range start (modulo
   B's length) and the same fraction of that bar. For two versions of one song
   that differ in tempo. */
function mapAligned(trackA, segA, t, trackB, segB) {
  const i = barIndex(trackA.bars, t);
  if (i < 0) return segB.a;
  const len = barTime(trackA.bars, i + 1) - barTime(trackA.bars, i);
  const frac = Math.min(1, Math.max(0, (t - trackA.bars[i]) / len));
  const rel = ((i - segA.bar) % segB.bars + segB.bars) % segB.bars;
  const j = segB.bar + rel;
  const tb = barTime(trackB.bars, j);
  return tb + frac * (barTime(trackB.bars, j + 1) - tb);
}

const math = { barIndex, barTime, nextBar, range, entry, sectionAt, mapAligned };

/* ---------------------------------------------------------------- audio layer */

const XF = 0.012;          // seam crossfade, seconds
const AHEAD = 0.6;         // schedule the next pass this long before it is due
const TICK = 50;           // scheduler period, ms
const LEAD = 0.06;         // earliest start after now, seconds

function create(opts) {
  opts = opts || {};
  const base = opts.base || '/assets/files/music/';
  const key = opts.storageKey === undefined ? 'game-music' : opts.storageKey;
  let volume = opts.volume == null ? 0.8 : opts.volume;
  let enabled = true;
  if (key) { try { enabled = localStorage.getItem(key) !== '0'; } catch (x) { /* private mode */ } }

  let ctx = null, master = null, bus = null, timer = 0, paused = false;
  let meta = null, metaP = null;
  const buffers = {}, loading = {};
  let wish = null;           // {track, section, opts, seg}
  let voices = [];           // chain: {src, g, track, seg, start, off, end, next}
  let playing = null;        // the wish the chain plays

  function loadMeta() {
    if (!metaP) metaP = fetch(base + 'tracks.json').then((r) => r.json()).then((j) => { meta = j.tracks; return meta; })
      .catch((e) => { metaP = null; throw e; });   // the next gesture tries again
    return metaP;
  }
  function loadTrack(id) {
    if (buffers[id]) return Promise.resolve(buffers[id]);
    if (!loading[id]) {
      loading[id] = loadMeta().then((m) => {
        if (!m[id]) throw new Error('game-music: no track ' + id);
        return fetch(base + m[id].file);
      }).then((r) => r.arrayBuffer()).then((ab) => {
        ensureCtx();
        return new Promise((ok, no) => ctx.decodeAudioData(ab, ok, no));
      }).then((buf) => { buffers[id] = buf; return buf; });
      loading[id].catch((e) => { console.error(e); delete loading[id]; });
    }
    return loading[id];
  }

  function ensureCtx() {
    if (ctx) return ctx;
    const AC = root.AudioContext || root.webkitAudioContext;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = volume; master.connect(ctx.destination);
    bus = ctx.createGain(); bus.gain.value = 1; bus.connect(master);
    return ctx;
  }

  /* the first gesture unlocks the audio (no context before there is a wish).
     The song is fetched a moment later: the gesture may be the very key that
     switches the music off, and the game sees it after this module. */
  function unlock() {
    if (!enabled || (!ctx && !wish)) return;
    ensureCtx();
    if (ctx.state === 'suspended' && !paused && !document.hidden) ctx.resume().then(apply);
    setTimeout(apply, 0);
  }
  if (typeof window !== 'undefined') {
    ['pointerdown', 'keydown', 'touchend'].forEach((ev) => window.addEventListener(ev, unlock, { capture: true, passive: true }));
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (document.hidden) ctx.suspend();
      else if (!paused && enabled) ctx.resume().then(apply);   // a song that finished loading meanwhile
    });
  }

  /* ---- the chain of passes ---- */

  function startVoice(id, seg, off, end, at, fadeIn) {
    const buf = buffers[id];
    const src = ctx.createBufferSource(); src.buffer = buf;
    const g = ctx.createGain(); src.connect(g); g.connect(bus);
    const pre = Math.min(XF, off);
    const t0 = at - pre;
    const f = Math.max(XF, fadeIn);
    const a0 = Math.max(t0, ctx.currentTime);
    ramp(g.gain, a0, Math.max(0.002, t0 + f - a0), Math.min(1, Math.max(0, (a0 - t0) / f)), 1);
    src.start(Math.max(t0, ctx.currentTime), off - pre + Math.max(0, ctx.currentTime - t0));
    const v = { src, g, track: id, seg, start: at, off, end: Math.min(end, buf.duration), next: false, fin: [t0, f] };
    voices.push(v);
    return v;
  }
  function fadeOut(v, from, dur) {
    const t = Math.max(from, ctx.currentTime), d = Math.max(XF, dur);
    if (v.start - XF >= t) {           // not yet audible: drop it
      try { v.src.stop(); } catch (x) { /* never started */ }
      v.dead = true; v.out = [t, 0, 0];
      return;
    }
    /* the level the fade-in has reached at t (cancelAndHoldAtTime is missing in Firefox) */
    let lvl = Math.min(1, Math.max(0, (t - v.fin[0]) / v.fin[1]));
    if (v.out) {                       // a fade-out is set already: only ever move it forward
      const [o0, od, ol] = v.out;
      if (o0 + od <= t + d) return;
      if (t > o0) lvl = ol * (1 - (t - o0) / od);
    }
    v.g.gain.cancelScheduledValues(t);
    ramp(v.g.gain, t, d, lvl, 0);
    try { v.src.stop(t + d + 0.05); } catch (x) { /* already stopped */ }
    v.dead = true; v.out = [t, d, lvl];
  }
  /* Everything silent within dur seconds, also a pass that waits for its
     change on a later downbeat. With the context halted nothing is heard, so
     the passes end at once and leave no rest for when it runs again. */
  function silence(dur) {
    if (!ctx) return;
    for (const v of voices) {
      if (ctx.state === 'running') { fadeOut(v, ctx.currentTime, dur); continue; }
      try { v.src.stop(); } catch (x) { /* already stopped */ }
      v.dead = true; v.out = [ctx.currentTime, 0, 0];
    }
  }
  /* An equal-power fade of a gain from progress x0 to x1 (0 silent, 1 full;
     the gain is sin(x pi/2)), so two crossfading passes keep their sum's
     loudness. Falls back to a straight ramp where a curve collides. */
  function ramp(param, t, dur, x0, x1) {
    const N = 24, c = new Float32Array(N);
    for (let i = 0; i < N; i++) c[i] = Math.sin((x0 + (x1 - x0) * i / (N - 1)) * Math.PI / 2);
    try { param.setValueCurveAtTime(c, t, dur); }
    catch (e) { param.setValueAtTime(c[0], t); param.linearRampToValueAtTime(c[N - 1], t + dur); }
  }
  const startAt = (tr, seg, o) => (o.start != null ? Math.min(seg.b - 0.05, Math.max(seg.a, o.start)) : entry(tr, seg, o.from));
  /* ctx time at which voice v reaches track time p (p inside its pass) */
  const timeOf = (v, p) => v.start + (p - v.off);

  function head() { for (let i = voices.length - 1; i >= 0; i--) if (!voices[i].dead) return voices[i]; return null; }

  /* the voice sounding at ctx time T, and its track time there */
  function at(T) {
    for (let i = voices.length - 1; i >= 0; i--) {
      const v = voices[i];
      if (v.dead) continue;
      if (T >= v.start - 1e-6) return { v, t: v.off + (T - v.start) };
    }
    return null;
  }

  function tick() {
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    voices = voices.filter((v) => timeOf(v, v.end) > now - 1);
    const h = head();
    if (!h || h.next || !playing) return;
    const T = timeOf(h, h.end);
    if (T - now > AHEAD) return;
    h.next = true;
    /* a newer wish may still be loading its track: it stays the wish, and
       this one plays on until then */
    const w = playing, current = wish === w;
    if (w.opts.once && h.seg === w.seg) {
      const th = w.opts.then;
      if (th == null) { fadeOut(h, T - XF, XF); playing = null; if (current) wish = null; return; }
      const sec = th.section || th, tr = meta[w.track], seg = range(tr, sec);
      const nw = { track: w.track, section: sec, opts: { gain: w.opts.gain }, seg };
      playing = nw; if (current) wish = nw;
      startVoice(w.track, seg, entry(tr, seg, th.from), seg.b, T, XF);
    } else {
      startVoice(h.track, h.seg, h.seg.loop, h.seg.b, T, XF);
    }
    fadeOut(h, T - XF, XF);
  }

  const same = (a, b) => a && b && a.track === b.track && JSON.stringify(a.section) === JSON.stringify(b.section);

  /* bring the chain to the current wish */
  function apply() {
    if (!enabled || !ctx || !wish) return;
    const w = wish;
    if (!buffers[w.track]) { loadTrack(w.track).then(() => { if (wish === w) apply(); }, () => { /* reported in loadTrack; the next gesture tries again */ }); return; }
    if (ctx.state !== 'running') return;
    bus.gain.setTargetAtTime(w.opts.gain == null ? 1 : w.opts.gain, ctx.currentTime, 0.3);
    if (playing === w) return;
    const tr = meta[w.track], seg = w.seg || (w.seg = range(tr, w.section));
    const now = ctx.currentTime;
    const h = head();
    if (!h) {
      const off = startAt(tr, seg, w.opts);
      startVoice(w.track, seg, off, seg.b, now + LEAD, w.opts.fade == null ? 0.4 : w.opts.fade);
      playing = w;
      if (!timer) timer = setInterval(tick, TICK);
      return;
    }
    /* when: now, or the next downbeat of what sounds */
    let T = now + LEAD, cur = at(T);
    if (w.opts.at !== 'now' && cur) {
      const trc = meta[cur.v.track];
      const tb = nextBar(trc.bars, cur.t + 0.02, w.opts.at === 'beat' ? 4 : 1);
      T = cur.v.start + (tb - cur.v.off);
      cur = at(T);
      if (!cur) cur = { v: h, t: h.end };
    }
    let off = startAt(tr, seg, w.opts);
    if (w.opts.align && cur) {
      const trc = meta[cur.v.track];
      off = mapAligned(trc, cur.v.seg, Math.min(cur.t, cur.v.end - 1e-3), tr, seg);
    }
    const fade = w.opts.fade == null ? (w.opts.at === 'now' ? 0.4 : XF) : w.opts.fade;
    for (const v of voices) if (!v.dead) fadeOut(v, T - XF, fade);
    startVoice(w.track, seg, off, seg.b, T, fade);
    playing = w;
  }

  const api = {
    math,
    get enabled() { return enabled; },
    want(track, section, o) {
      const w = { track, section, opts: o || {} };
      if (same(w, wish) && !!w.opts.once === !!(wish.opts.once) && w.opts.start == null) {
        wish.opts.gain = w.opts.gain;
        if (ctx && enabled) bus.gain.setTargetAtTime(w.opts.gain == null ? 1 : w.opts.gain, ctx.currentTime, 0.3);
        return;
      }
      wish = w;
      if (enabled && ctx) apply();
    },
    stop(fade) {
      wish = null; playing = null;
      silence(fade == null ? 0.5 : fade);
    },
    pause() { paused = true; if (ctx) ctx.suspend(); },
    resume() { paused = false; if (ctx && enabled && !document.hidden) ctx.resume().then(apply); },
    setEnabled(on) {
      on = !!on;
      if (on === enabled) return;
      enabled = on;
      if (key) { try { localStorage.setItem(key, on ? '1' : '0'); } catch (x) { /* private mode */ } }
      if (!on) {
        playing = null;
        silence(0.4);
      } else {
        ensureCtx();
        if (!paused) ctx.resume().then(apply);
      }
    },
    toggle() { api.setEnabled(!enabled); return enabled; },
    unlock,
    /* sound really comes out: a wish, and the context runs */
    playing() { return !!(enabled && wish && ctx && ctx.state === 'running'); },
    /* the audio is unlocked and runs, whether or not anything is wished */
    running() { return !!(enabled && ctx && ctx.state === 'running'); },
    setVolume(v) { volume = v; if (master) master.gain.setTargetAtTime(v, ctx.currentTime, 0.05); },
    preload(id) { if (enabled) loadMeta().then(() => { ensureCtx(); return loadTrack(id); }).catch(() => {}); },
    position() {
      if (!ctx) return null;
      /* also a pass that is fading out: right on a seam the next one has not begun */
      const T = ctx.currentTime;
      let c = at(T);
      if (!c) for (const v of voices) if (T >= v.start - XF && T < timeOf(v, v.end)) c = { v, t: v.off + (T - v.start) };
      return c ? { track: c.v.track, section: sectionAt(meta[c.v.track], c.t), t: c.t } : null;
    },
  };
  return api;
}

const GameMusic = { math, create };
root.GameMusic = GameMusic;
if (typeof module !== 'undefined' && module.exports) module.exports = GameMusic;
})(typeof window !== 'undefined' ? window : globalThis);
