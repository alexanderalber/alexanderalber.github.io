/* score-core.js -- shared Score-IR utilities for the alber.me music tools.
 *
 * Consumes the Score-IR v1 emitted by omr-decode.js (see the IR design note in
 * the model repo's handoffs) and provides everything downstream of it:
 *   - alignIr(ir)                one bar grid for all voices: bar k is measures[k] everywhere
 *   - barGrid(ir)                start and length of every bar, plus the notes placed on it
 *   - currentStructure / applyStructure   clefs, key and time; the user's correction of them
 *   - flattenPart(part)          timeline per part (ties merged, positions in divisions)
 *   - buildMidi(ir, opts)        Standard MIDI File as Uint8Array (format 1)
 *   - buildMusicXml(ir)          MusicXML score-partwise 4.0 string
 *   - ruleCheck(ir)              deterministic validation findings for the UI
 *   - voiceLabels / noteToMidi / midiName / expectedMeasureDiv helpers
 *   - edit operations for the measure editor (and the future music suite):
 *     buildEvent / specFromEvent / editEvent / insertEvent / deleteEvent /
 *     setMeasureEvents / resetMeasure / tieIssues / suggestFromTokens
 *
 * Plain script, no DOM, no imports, no async: it must run in the page, in a
 * Web Worker (importScripts) and under Node (evaluated by the test suite).
 * Everything is attached to globalThis.ScoreCore.
 *
 * Durations are in divisions with 48 per quarter note (DIV_WHOLE = 192),
 * matching omr-decode.js. All exported functions are deterministic.
 */
(function () {
  "use strict";

  var DIV_WHOLE = 192;
  var DIV_QUARTER = 48;

  var STEP_SEMIS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  var SHARP_ORDER = ["F", "C", "G", "D", "A", "E", "B"];
  var NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

  function noteToMidi(pitch) {
    return (pitch.octave + 1) * 12 + STEP_SEMIS[pitch.step] + (pitch.alter || 0);
  }

  function midiName(midi) {
    var oct = Math.floor(midi / 12) - 1;
    return NOTE_NAMES[((midi % 12) + 12) % 12] + String(oct);
  }

  function expectedMeasureDiv(time) {
    if (!time || !time.num || !time.den) return null;
    return Math.round(time.num * DIV_WHOLE / time.den);
  }

  /* Steps altered by the key signature: keyFifths > 0 sharps, < 0 flats. */
  function keyAlterMap(fifths) {
    var map = {};
    var i;
    if (fifths > 0) for (i = 0; i < fifths && i < 7; i++) map[SHARP_ORDER[i]] = 1;
    if (fifths < 0) for (i = 0; i < -fifths && i < 7; i++) map[SHARP_ORDER[6 - i]] = -1;
    return map;
  }

  function voiceLabels(ir) {
    var n = ir.parts.length;
    if (n === 4) return ["Soprano", "Alto", "Tenor", "Bass"];
    return ir.parts.map(function (p, i) { return p.label || ("Voice " + (i + 1)); });
  }

  /* ---------------- one bar grid for all voices ----------------
   *
   * The recognizer reads every staff line on its own, so the raw measure lists
   * of two voices need not correspond:
   *   - clef and key at a line start followed by a printed barline give an empty
   *     measure, in some voices and not in others;
   *   - a missed barline fuses two measures, an invented one splits one;
   *   - a staff that was not found is missing for a whole system.
   * alignIr matches the voices system by system and returns an IR in which
   * parts[p].measures[k] is bar k for every p. Line starts are dropped (their
   * attributes move to the next bar), bars a voice lacks are inserted empty with
   * `missing: true`. The result carries `aligned: true` and is returned as is
   * when passed in again, so a measure the user empties later stays a bar.
   */

  function isStartRepeat(type) { return type === "repeat-start" || type === "repeat-both"; }

  /* Reading position of a measure: where its notes are, else its barline. */
  function measureSrc(m) {
    for (var i = 0; i < m.events.length; i++) if (m.events[i].src) return m.events[i].src;
    return (m.barline && m.barline.src) || null;
  }

  function sameSystem(a, b) { return a.page === b.page && a.system === b.system; }

  /* x of the barline that closes a measure; the end of its last note when the
   * barline is missing or belongs to the next line; null when unknown. */
  function closingX(m) {
    var home = measureSrc(m);
    if (!home) return null;
    var b = m.barline && m.barline.src;
    if (b && b.bbox && sameSystem(b, home)) return b.bbox[0] + b.bbox[2] / 2;
    for (var i = m.events.length - 1; i >= 0; i--) {
      var src = m.events[i].src;
      if (src && src.bbox && sameSystem(src, home)) return src.bbox[0] + src.bbox[2];
    }
    return null;
  }

  /* Order-preserving assignment of the shorter list of x positions to the
   * longer one with the least total distance. Returns an index into `long`
   * for every entry of `short`. */
  function matchPositions(short, long) {
    var n = short.length, N = long.length, i, j;
    var cost = [new Array(N + 1).fill(0)];
    for (i = 1; i <= n; i++) {
      cost.push(new Array(N + 1).fill(Infinity));
      for (j = i; j <= N; j++) {
        cost[i][j] = Math.min(cost[i][j - 1],
                              cost[i - 1][j - 1] + Math.abs(short[i - 1] - long[j - 1]));
      }
    }
    var out = new Array(n);
    for (i = n, j = N; i > 0; j--) {
      if (j > i && cost[i][j] === cost[i][j - 1]) continue;
      out[--i] = j - 1;
    }
    return out;
  }

  /* Measures of one part grouped by system: { key: [measure, ...] }. */
  function groupBySystem(part) {
    var groups = {}, last = 0;
    part.measures.forEach(function (m) {
      var src = measureSrc(m), key = last;
      if (src && typeof src.page === "number") key = src.page * 10000 + (src.system || 0);
      else if (typeof m.system === "number") key = Math.floor(last / 10000) * 10000 + m.system;
      if (key < last) key = last;
      last = key;
      (groups[key] = groups[key] || []).push(m);
    });
    return groups;
  }

  /* Bars of one system. lists: per part the raw measures in it (maybe none).
   * Returns { n, slots, ref }: the number of bars, per part the bar index of
   * every raw measure (-1 = no bar of its own, a line start), and per bar a
   * measure whose barline stands in for a missing one. */
  function alignSystem(lists) {
    var sounding = lists.map(function (l) {
      return l.filter(function (m) { return m.events.length > 0; });
    });
    var xs = sounding.map(function (l) { return l.map(closingX); });
    var known = xs.map(function (l) { return l.every(function (x) { return x !== null; }); });
    var present = lists.map(function (l, p) { return p; })
      .filter(function (p) { return lists[p].length > 0; });
    var counts = present.map(function (p) { return sounding[p].length; });
    var n = Math.max.apply(null, counts);
    var withCount = function (c) {
      return present.filter(function (p) { return sounding[p].length === c; });
    };
    /* An extra measure in one voice is an invented barline only when most
     * voices agree on a smaller count and the positions say which one it is. */
    counts.forEach(function (c) {
      if (c > 0 && c < n && withCount(c).length * 2 > present.length &&
          withCount(c).some(function (p) { return known[p]; }) &&
          present.every(function (p) { return sounding[p].length <= c || known[p]; })) n = c;
    });
    if (!n) return { n: 0, slots: lists.map(function (l) { return l.map(function () { return -1; }); }), ref: [] };
    var full = withCount(n);
    var refPart = full.filter(function (p) { return known[p]; })[0];
    var refX = refPart === undefined ? null : xs[refPart];
    var ref = sounding[refPart === undefined ? full[0] : refPart];
    var tolerance = refX && n > 1 ? (refX[n - 1] - refX[0]) / (n - 1) / 2 : 150;

    var slots = lists.map(function (list, p) {
      var own = sounding[p].slice();
      /* a voice that is short may keep an empty measure as an unread bar,
       * provided it does not sit where a line start sits */
      list.forEach(function (m) {
        if (m.events.length || own.length >= n) return;
        var x = closingX(m);
        if (refX && x !== null &&
            !refX.some(function (r) { return Math.abs(r - x) < tolerance; })) return;
        own.push(m);
      });
      own = list.filter(function (m) { return own.indexOf(m) >= 0; });
      var x = own.map(closingX);
      var usable = refX && x.every(function (v) { return v !== null; });
      var bar;
      if (own.length <= n) {
        bar = own.length < n && usable ? matchPositions(x, refX) : own.map(function (m, i) { return i; });
      } else {
        /* the measures without a counterpart join the bar they are part of */
        var hit = matchPositions(refX, x);
        bar = own.map(function (m, i) {
          for (var j = 0; j < n; j++) if (hit[j] >= i) return j;
          return n - 1;
        });
      }
      return list.map(function (m) {
        var i = own.indexOf(m);
        return i < 0 ? -1 : bar[i];
      });
    });
    return { n: n, slots: slots, ref: ref };
  }

  function alignIr(ir) {
    if (ir.aligned) return ir;
    var groups = ir.parts.map(groupBySystem);
    var keys = {};
    groups.forEach(function (g) { Object.keys(g).forEach(function (k) { keys[k] = true; }); });
    var out = ir.parts.map(function () { return []; });
    var pending = ir.parts.map(function () { return { attributes: null, repeat: false }; });

    Object.keys(keys).map(Number).sort(function (a, b) { return a - b; }).forEach(function (key) {
      var lists = groups.map(function (g) { return g[key] || []; });
      var sys = alignSystem(lists);
      lists.forEach(function (list, p) {
        var cells = [];
        for (var k = 0; k < sys.n; k++) cells.push(null);
        var pend = pending[p];
        var place = function (k, m) {
          var c = cells[k];
          if (!c) {
            c = cells[k] = Object.assign({}, m, { events: [] });
            delete c.attributes;
            delete c.barline;
          }
          var attributes = Object.assign({}, c.attributes, pend.attributes, m && m.attributes);
          if (Object.keys(attributes).length) c.attributes = attributes;
          if (pend.repeat) c.repeatStart = true;
          pend.attributes = null;
          pend.repeat = false;
          c.events = c.events.concat(m.events);
          if (m.barline) c.barline = m.barline;
        };
        var missing = function (k) {
          var bar = sys.ref[k].barline;
          var m = { system: key % 10000, page: Math.floor(key / 10000), events: [], missing: true };
          if (bar) m.barline = { type: bar.type };
          return m;
        };
        list.forEach(function (m, i) {
          var k = sys.slots[p][i];
          if (k >= 0) {
            /* a line start belongs to the first bar, even if that one is missing */
            if (k > 0 && !cells[0] && (pend.attributes || pend.repeat)) place(0, missing(0));
            place(k, m);
            return;
          }
          pend.attributes = Object.assign({}, pend.attributes, m.attributes);
          if (m.barline && isStartRepeat(m.barline.type)) pend.repeat = true;
        });
        for (k = 0; k < sys.n; k++) if (!cells[k]) place(k, missing(k));
        cells.forEach(function (c) { c.index = out[p].length; out[p].push(c); });
      });
    });
    return Object.assign({}, ir, {
      aligned: true,
      parts: ir.parts.map(function (p, i) { return Object.assign({}, p, { measures: out[i] }); }),
    });
  }

  /* The bar grid every output uses. A bar is as long as its longest voice, so a
   * wrong duration stays inside its bar: shorter voices wait at the barline and
   * all of them start the next bar together. A bar without any note keeps the
   * length of the time signature.
   * Returns { ir (aligned), bars: [{ startDiv, lenDiv, time }], flats, totalDiv }. */
  function barGrid(raw) {
    var ir = alignIr(raw);
    var count = ir.parts.length ? ir.parts[0].measures.length : 0;
    var bars = [], pos = 0, time = null;
    for (var k = 0; k < count; k++) {
      var len = 0, printed = null;
      for (var p = 0; p < ir.parts.length; p++) {
        var m = ir.parts[p].measures[k];
        var sum = m.events.reduce(function (s, e) { return s + e.duration.divisions; }, 0);
        if (sum > len) len = sum;
        if (!printed && m.attributes && m.attributes.time) printed = m.attributes.time;
      }
      if (printed) time = printed;
      if (!len) len = expectedMeasureDiv(time) || DIV_WHOLE;
      bars.push({ startDiv: pos, lenDiv: len, time: time });
      pos += len;
    }
    return { ir: ir, bars: bars, totalDiv: pos,
             flats: ir.parts.map(function (part) { return flattenPart(part, bars); }) };
  }

  /* Flatten one part to an absolute timeline. Ties (start/continue/stop) are
   * merged into single sounding notes when the continuation is pitch-identical
   * and seamless; a broken tie chain degrades to separate notes rather than
   * guessing. With `bars` (from barGrid) every measure starts at its bar; without
   * them the part stands alone, measures follow each other directly, and the empty
   * measures of line starts are left out. Returns:
   *   { notes:    [{ startDiv, durDiv, midi, measure, confidence, srcs }],
   *     measures: [{ index, startDiv, sumDiv, time, barline, repeatStart }],
   *     totalDiv }
   */
  function flattenPart(part, bars) {
    var notes = [];
    var measures = [];
    var open = {};            /* midi -> { note, end } with an unresolved tie */
    var pos = 0;
    var heard = 0;            /* position without the waiting time at bar ends */
    var time = null;
    for (var mi = 0; mi < part.measures.length; mi++) {
      var m = part.measures[mi];
      if (m.attributes && m.attributes.time) time = m.attributes.time;
      if (!bars && !m.events.length && m.attributes) continue;
      if (bars) {
        pos = bars[mi].startDiv;
        if (!m.events.length) open = {};      /* no tie holds through a silent bar */
      }
      var start = pos;
      for (var ei = 0; ei < m.events.length; ei++) {
        var e = m.events[ei];
        var d = e.duration.divisions;
        if (e.kind === "note") {
          var midi = noteToMidi(e.pitch);
          var prev = open[midi];
          var joins = prev && (e.tie === "stop" || e.tie === "continue") && prev.end === heard;
          if (joins) {
            prev.note.durDiv = pos + d - prev.note.startDiv;
            prev.note.srcs.push(e.src);
            if (e.confidence < prev.note.confidence) prev.note.confidence = e.confidence;
            prev.end = heard + d;
            if (e.tie === "stop") delete open[midi];
          } else {
            var note = { startDiv: pos, durDiv: d, midi: midi, measure: measures.length,
                         confidence: e.confidence, srcs: [e.src] };
            notes.push(note);
            if (e.tie === "start" || e.tie === "continue") open[midi] = { note: note, end: heard + d };
            else delete open[midi];
          }
        }
        pos += d;
        heard += d;
      }
      measures.push({ index: measures.length, startDiv: start, sumDiv: pos - start,
                      time: time, barline: m.barline ? m.barline.type : null,
                      repeatStart: !!m.repeatStart });
    }
    return { notes: notes, measures: measures, totalDiv: pos };
  }

  /* ---------------- clefs, key and time ---------------- */

  function clefCode(c) {
    return c ? c.sign + String(c.line) + (c.octaveChange < 0 ? "v8" : "") : null;
  }

  /* What the score currently says at its start, read from the measures. */
  function currentStructure(ir) {
    var out = { stavesPerSystem: ir.parts.length, clefs: [], keyFifths: null, time: null };
    ir.parts.forEach(function (p, pi) {
      out.clefs.push(null);
      p.measures.forEach(function (m) {
        var a = m.attributes;
        if (!a) return;
        if (a.clef && out.clefs[pi] === null) out.clefs[pi] = clefCode(a.clef);
        if (typeof a.keyFifths === "number" && out.keyFifths === null) out.keyFifths = a.keyFifths;
        if (a.time && out.time === null) out.time = a.time;
      });
    });
    return out;
  }

  /* The user's answer to "Does this look right?". want: { clefs, time }.
   *   - Treble clef with or without the small 8: the notes under the misread
   *     clef move by an octave. Lines read with the right clef stay.
   *   - Time signature: replaces the one at the start, up to the first printed
   *     change to a different one.
   * Other clefs are never exchanged: the recognizer emits pitches, so the note
   * names do not follow from the clef afterwards. */
  function applyStructure(raw, want) {
    var ir = alignIr(raw);
    var now = currentStructure(ir);
    var sameTime = function (a, b) { return !!a && !!b && a.num === b.num && a.den === b.den; };
    var octave = { G2: 0, G2v8: -1 };
    var parts = ir.parts.map(function (part, pi) {
      var from = now.clefs[pi];
      var to = want.clefs ? want.clefs[pi] : from;
      var swap = from !== to && from in octave && to in octave;
      var clef = null;
      var first = part.measures.length && part.measures[0].attributes &&
                  part.measures[0].attributes.time || now.time;
      var replacing = !!want.time;
      var measures = part.measures.map(function (m, mi) {
        var a = Object.assign({}, m.attributes);
        var events = m.events;
        if (a.clef) clef = clefCode(a.clef);
        if (swap && clef === from) {
          if (a.clef) a.clef = Object.assign({}, a.clef, { octaveChange: octave[to] });
          events = events.map(function (e) {
            if (e.kind !== "note") return e;
            var oct = e.pitch.octave + octave[to] - octave[from];
            return Object.assign({}, e, {
              pitch: Object.assign({}, e.pitch, { octave: oct }),
              tokens: (e.tokens || []).map(function (t) {
                return /^([a-gA-G])\1*$/.test(t) ? pitchToken(e.pitch.step, oct) : t;
              }),
            });
          });
        }
        if (replacing && a.time && !sameTime(a.time, first)) replacing = false;
        if (replacing && (a.time || mi === 0)) a.time = { num: want.time.num, den: want.time.den };
        var next = Object.assign({}, m, { events: events });
        if (Object.keys(a).length) next.attributes = a;
        return next;
      });
      return Object.assign({}, part, { measures: measures });
    });
    var next = Object.assign({}, ir, { parts: parts });
    var state = currentStructure(next);
    next.structure = Object.assign({}, ir.structure, {
      confirmed: { stavesPerSystem: state.stavesPerSystem, clefs: state.clefs, time: state.time },
    });
    return next;
  }

  /* ---------------- MIDI writer ---------------- */

  var PPQ = 480;                       /* ticks per quarter */
  var TICKS_PER_DIV = PPQ / DIV_QUARTER;   /* = 10, integral by construction */

  function vlq(n) {
    var out = [n & 0x7f];
    n >>= 7;
    while (n > 0) { out.unshift((n & 0x7f) | 0x80); n >>= 7; }
    return out;
  }

  function metaText(type, text) {
    var bytes = [];
    for (var i = 0; i < text.length; i++) bytes.push(text.charCodeAt(i) & 0x7f);
    return [0xff, type, bytes.length].concat(bytes);
  }

  function trackChunk(events) {
    /* events: [{ tick, data:[bytes] }] already in intended order per tick */
    var body = [];
    var last = 0;
    for (var i = 0; i < events.length; i++) {
      body = body.concat(vlq(events[i].tick - last), events[i].data);
      last = events[i].tick;
    }
    var chunk = [0x4d, 0x54, 0x72, 0x6b,
                 (body.length >>> 24) & 0xff, (body.length >>> 16) & 0xff,
                 (body.length >>> 8) & 0xff, body.length & 0xff];
    return chunk.concat(body);
  }

  /* Time signature with the actual length of a bar; the printed one if it fits. */
  function signatureFor(bar) {
    if (expectedMeasureDiv(bar.time) === bar.lenDiv) return bar.time;
    for (var den = bar.time ? bar.time.den : 4; den <= 64; den *= 2) {
      var num = bar.lenDiv * den / DIV_WHOLE;
      if (num === Math.floor(num) && num >= 1 && num <= 255) return { num: num, den: den };
    }
    return null;
  }

  /* opts: { bpm = 100,
   *         mode = "all" | "solo" | "highlight",
   *         voice = 0            (the selected part for solo/highlight),
   *         program = 0 }        (GM program for every track)
   * "highlight" keeps all voices but sets the selected one loud (CC7 112)
   * and the rest quiet (CC7 32); "all" gives every voice CC7 100.
   */
  function buildMidi(ir, opts) {
    opts = opts || {};
    var bpm = opts.bpm || 100;
    var mode = opts.mode || "all";
    var sel = opts.voice || 0;
    var program = typeof opts.program === "number" ? opts.program : 0;
    var labels = voiceLabels(ir);
    var grid = barGrid(ir);
    var flats = grid.flats;
    var totalTick = grid.totalDiv * TICKS_PER_DIV;

    /* Conductor track: tempo + time signatures. A MIDI file has no barlines,
     * programs derive them from the signatures. A pickup or a bar of another
     * length therefore gets its own signature, otherwise every later barline
     * would be off. */
    var cond = [];
    cond.push({ tick: 0, data: metaText(0x03, "sheet-to-midi") });
    var us = Math.round(60000000 / bpm);
    cond.push({ tick: 0, data: [0xff, 0x51, 0x03,
                                (us >>> 16) & 0xff, (us >>> 8) & 0xff, us & 0xff] });
    var seen = null;
    grid.bars.forEach(function (b) {
      var t = signatureFor(b);
      if (!t) { seen = null; return; }       /* not expressible: restart at the next bar */
      var key = t.num + "/" + t.den;
      if (key === seen) return;
      seen = key;
      cond.push({ tick: b.startDiv * TICKS_PER_DIV,
                  data: [0xff, 0x58, 0x04, t.num, Math.round(Math.log(t.den) / Math.LN2), 24, 8] });
    });
    cond.push({ tick: totalTick, data: [0xff, 0x2f, 0x00] });

    var partIdx = [];
    for (var i = 0; i < ir.parts.length; i++) {
      if (mode === "solo" && i !== sel) continue;
      partIdx.push(i);
    }

    var tracks = [trackChunk(cond)];
    partIdx.forEach(function (pi) {
      var ch = pi >= 9 ? pi + 1 : pi;   /* skip the percussion channel */
      ch = ch & 0x0f;
      var vol = mode === "highlight" ? (pi === sel ? 112 : 32) : 100;
      var evs = [];
      evs.push({ tick: 0, data: metaText(0x03, labels[pi]) });
      evs.push({ tick: 0, data: [0xc0 | ch, program & 0x7f] });
      evs.push({ tick: 0, data: [0xb0 | ch, 7, vol] });
      var onoff = [];
      flats[pi].notes.forEach(function (n) {
        var t0 = n.startDiv * TICKS_PER_DIV;
        var t1 = (n.startDiv + n.durDiv) * TICKS_PER_DIV;
        onoff.push({ tick: t0, off: 0, data: [0x90 | ch, n.midi & 0x7f, 96] });
        onoff.push({ tick: t1, off: 1, data: [0x80 | ch, n.midi & 0x7f, 0] });
      });
      /* note-offs before note-ons at the same tick, otherwise a repeated
       * pitch retriggers into its own release */
      onoff.sort(function (a, b) { return a.tick - b.tick || b.off - a.off; });
      evs = evs.concat(onoff);
      evs.push({ tick: totalTick, data: [0xff, 0x2f, 0x00] });
      tracks.push(trackChunk(evs));
    });

    var n = tracks.length;
    var header = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6,
                  0, 1, (n >>> 8) & 0xff, n & 0xff,
                  (PPQ >>> 8) & 0xff, PPQ & 0xff];
    var size = header.length;
    tracks.forEach(function (t) { size += t.length; });
    var out = new Uint8Array(size);
    out.set(header, 0);
    var off = header.length;
    tracks.forEach(function (t) { out.set(t, off); off += t.length; });
    return out;
  }

  /* ---------------- MusicXML writer ---------------- */

  /* kern duration base -> [MusicXML type, isTriplet]. The triplet bases carry
   * their exact length in divisions already; time-modification 3:2 restores
   * the printed notehead. */
  var TYPE_MAP = {
    "0": ["breve", false], "1": ["whole", false], "2": ["half", false],
    "4": ["quarter", false], "8": ["eighth", false], "16": ["16th", false],
    "32": ["32nd", false],
    "3": ["half", true], "6": ["quarter", true], "12": ["eighth", true],
    "24": ["16th", true],
  };

  var TRIPLET_XML = '<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>';

  var ACC_XML = { "#": "sharp", "##": "double-sharp", "-": "flat",
                  "--": "flat-flat", "n": "natural" };

  function xmlEsc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function buildMusicXml(raw) {
    var grid = barGrid(raw);
    var ir = grid.ir;
    var labels = voiceLabels(ir);
    var L = [];
    L.push('<?xml version="1.0" encoding="UTF-8"?>');
    L.push('<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">');
    L.push('<score-partwise version="4.0">');
    L.push('<part-list>');
    ir.parts.forEach(function (p, i) {
      L.push('<score-part id="P' + (i + 1) + '"><part-name>' + xmlEsc(labels[i]) + '</part-name></score-part>');
    });
    L.push('</part-list>');
    ir.parts.forEach(function (p, i) {
      L.push('<part id="P' + (i + 1) + '">');
      var state = {};           /* attributes in force; every line repeats clef and key */
      var forward = false;      /* the previous barline opens a repeat */
      p.measures.forEach(function (m, mi) {
        L.push('<measure number="' + (mi + 1) + '">');
        var a = m.attributes || {};
        var A = [];
        var changed = function (name, value) {
          if (state[name] === value) return false;
          state[name] = value;
          return true;
        };
        if (mi === 0) A.push('<divisions>' + DIV_QUARTER + '</divisions>');
        if (typeof a.keyFifths === "number" && changed("key", a.keyFifths)) {
          A.push('<key><fifths>' + a.keyFifths + '</fifths></key>');
        }
        if (a.time && changed("time", a.time.num + "/" + a.time.den)) {
          A.push('<time><beats>' + a.time.num + '</beats><beat-type>' + a.time.den + '</beat-type></time>');
        }
        if (a.clef && changed("clef", a.clef.sign + a.clef.line + "/" + (a.clef.octaveChange || 0))) {
          A.push('<clef><sign>' + a.clef.sign + '</sign><line>' + a.clef.line + '</line>' +
                 (a.clef.octaveChange ? '<clef-octave-change>' + a.clef.octaveChange + '</clef-octave-change>' : '') +
                 '</clef>');
        }
        if (A.length) L.push('<attributes>' + A.join("") + '</attributes>');
        if (forward || m.repeatStart) {
          L.push('<barline location="left"><bar-style>heavy-light</bar-style><repeat direction="forward"/></barline>');
        }
        m.events.forEach(function (e) {
          L.push('<note>');
          if (e.kind === "rest") {
            L.push('<rest/>');
          } else {
            L.push('<pitch><step>' + e.pitch.step + '</step>' +
                   (e.pitch.alter ? '<alter>' + e.pitch.alter + '</alter>' : '') +
                   '<octave>' + e.pitch.octave + '</octave></pitch>');
          }
          L.push('<duration>' + e.duration.divisions + '</duration>');
          if (e.kind === "note" && (e.tie === "start" || e.tie === "continue")) {
            L.push('<tie type="start"/>');
          }
          if (e.kind === "note" && (e.tie === "stop" || e.tie === "continue")) {
            L.push('<tie type="stop"/>');
          }
          var tm = TYPE_MAP[e.duration.base];
          if (tm) {
            L.push('<type>' + tm[0] + '</type>');
            for (var di = 0; di < e.duration.dots; di++) L.push('<dot/>');
          }
          /* order fixed by the schema: type, dot, accidental, time-modification */
          if (e.kind === "note") {
            var printed = null;
            (e.tokens || []).forEach(function (t) {
              if (printed === null && ACC_XML[t]) printed = ACC_XML[t];
            });
            if (printed) L.push('<accidental>' + printed + '</accidental>');
          }
          if (tm && tm[1]) L.push(TRIPLET_XML);
          if (e.kind === "note") {
            var nota = [];
            if (e.tie === "start" || e.tie === "continue") nota.push('<tied type="start"/>');
            if (e.tie === "stop" || e.tie === "continue") nota.push('<tied type="stop"/>');
            if (e.fermata) nota.push('<fermata/>');
            if (nota.length) L.push('<notations>' + nota.join("") + '</notations>');
          }
          L.push('</note>');
        });
        /* fill the voice up to the bar: a rest for a bar without notes, an
         * invisible advance where the recognized durations fall short */
        var gap = grid.bars[mi].lenDiv - grid.flats[i].measures[mi].sumDiv;
        if (!m.events.length) {
          L.push('<note><rest measure="yes"/><duration>' + gap + '</duration></note>');
        } else if (gap > 0) {
          L.push('<forward><duration>' + gap + '</duration></forward>');
        }
        var bt = m.barline ? m.barline.type : null;
        forward = isStartRepeat(bt);
        var ends = bt === "repeat-end" || bt === "repeat-both" || bt === "final-repeat-end";
        if (ends || bt === "final" || bt === "double") {
          L.push('<barline location="right"><bar-style>' + (bt === "double" ? "light-light" : "light-heavy") +
                 '</bar-style>' + (ends ? '<repeat direction="backward"/>' : '') + '</barline>');
        }
        L.push('</measure>');
      });
      L.push('</part>');
    });
    L.push('</score-partwise>');
    return L.join("\n");
  }

  /* ---------------- rule checks ---------------- */

  /* SATB ambitus, deliberately generous (MIDI note numbers). */
  var SATB_RANGE = [[55, 84], [50, 79], [43, 72], [36, 65]];
  var GENERIC_RANGE = [33, 88];

  /* Returns [{ code, severity: "warn" | "info", part, measure, message, src? }].
   * part/measure may be null for cross-part findings. `measure` is the bar
   * index of the aligned IR, the same in every voice. Codes:
   *   measure-sum, measure-empty, voice-sync, measure-count,
   *   suspicious-natural, double-accidental, ambitus, barline-mismatch
   */
  function ruleCheck(raw) {
    var out = [];
    var grid = barGrid(raw);
    var ir = grid.ir;
    var labels = voiceLabels(ir);
    var flats = grid.flats;
    var seqs = flats.map(function (f) { return f.measures; });

    /* 1. measure sums vs. time signature. The pickup pattern (short first or
     * last measure, or a short measure at a repeat/final boundary whose halves
     * add up across the section) is downgraded to info. When EVERY voice
     * deviates identically at the same spot, that is a property of the piece,
     * not of one voice, and is reported once instead of per voice. */
    var msPerPart = seqs.map(function (seq) {
      return seq.map(function (m, k) {
        var exp = expectedMeasureDiv(m.time);
        if (exp === null || m.sumDiv === exp || !m.sumDiv) return null;
        var prevBar = k > 0 ? seq[k - 1].barline : null;
        var ownBar = m.barline || "";
        var pickupish = m.sumDiv < exp &&
          (k === 0 || k === seq.length - 1 || m.repeatStart ||
           (prevBar && prevBar.indexOf("repeat") >= 0) ||
           ownBar.indexOf("repeat") >= 0 || ownBar.indexOf("final") >= 0);
        return { sum: m.sumDiv, exp: exp, index: m.index, pickupish: pickupish };
      });
    });
    if (flats.length > 1) {
      var minLen = Math.min.apply(null, seqs.map(function (s) { return s.length; }));
      for (var kk = 0; kk < minLen; kk++) {
        var slot = msPerPart.map(function (s) { return s[kk]; });
        var first = slot[0];
        var uniform = first !== null && slot.every(function (x) {
          return x && x.sum === first.sum && x.exp === first.exp && x.pickupish === first.pickupish;
        });
        if (!uniform) continue;
        out.push({
          code: "measure-sum",
          severity: first.pickupish ? "info" : "warn",
          part: null, measure: seqs[0][kk].index,
          message: "All voices, measure " + (seqs[0][kk].index + 1) + ": " +
            (first.pickupish
              ? "only " + first.sum + " of " + first.exp + " divisions, looks like a pickup or partial measure"
              : "durations sum to " + first.sum + " divisions, time signature expects " + first.exp +
                "; consistent across all voices, so possibly a real meter change the engraving does not spell out"),
        });
        msPerPart.forEach(function (s) { s[kk] = null; });
      }
    }
    msPerPart.forEach(function (s, pi) {
      s.forEach(function (x) {
        if (!x) return;
        out.push({
          code: "measure-sum",
          severity: x.pickupish ? "info" : "warn",
          part: pi, measure: x.index,
          message: labels[pi] + ", measure " + (x.index + 1) + ": " +
            (x.pickupish
              ? "only " + x.sum + " of " + x.exp + " divisions, looks like a pickup or partial measure"
              : "durations sum to " + x.sum + " divisions, time signature expects " + x.exp),
        });
      });
    });

    grid.bars.forEach(function (b, bi) {
      if (seqs.some(function (s) { return s[bi].sumDiv > 0; })) return;
      out.push({ code: "measure-empty", severity: "warn", part: null, measure: bi,
                 message: "Measure " + (bi + 1) + ": no notes or rests in any voice, it plays as silence" });
    });

    /* 2. voices in sync */
    if (flats.length > 1) {
      ir.parts.forEach(function (p, pi) {
        var lost = p.measures.filter(function (m) { return m.missing && !m.events.length; });
        if (!lost.length) return;
        out.push({ code: "measure-count", severity: "warn", part: pi, measure: lost[0].index,
                   message: labels[pi] + ": " + lost.length + (lost.length === 1 ? " measure was" : " measures were") +
                     " not found on the page and " + (lost.length === 1 ? "is" : "are") + " silent (measure " +
                     lost.map(function (m) { return m.index + 1; }).join(", ") + ")" });
      });
      for (var k = 0; k < grid.bars.length; k++) {
        var sums = seqs.map(function (s) { return s[k].sumDiv; });
        var allEqual = sums.every(function (s) { return s === sums[0]; });
        if (!allEqual) {
          out.push({ code: "voice-sync", severity: "warn", part: null,
                     measure: seqs[0][k].index,
                     message: "Measure " + (seqs[0][k].index + 1) + ": voices disagree on its length (" +
                       sums.join(" / ") + " divisions), at least one voice is wrong here" });
        }
        var bars = seqs.map(function (s) { return s[k].barline; });
        var barsEqual = bars.every(function (b) { return b === bars[0]; });
        if (!barsEqual) {
          out.push({ code: "barline-mismatch", severity: "warn", part: null,
                     measure: seqs[0][k].index,
                     message: "Measure " + (seqs[0][k].index + 1) + ": barline types differ between voices (" +
                       bars.map(function (b) { return b || "none"; }).join(" / ") + ")" });
        }
      }
    }

    /* 3. accidental logic + ambitus, walking the raw events */
    ir.parts.forEach(function (p, pi) {
      var fifths = 0;
      var range = ir.parts.length === 4 ? SATB_RANGE[pi] : GENERIC_RANGE;
      p.measures.forEach(function (m) {
        if (m.attributes && typeof m.attributes.keyFifths === "number") {
          fifths = m.attributes.keyFifths;
        }
        var keyMap = keyAlterMap(fifths);
        var seen = {};             /* step+octave -> printed accidental earlier in measure */
        m.events.forEach(function (e) {
          if (e.kind !== "note") return;
          var printed = null;
          (e.tokens || []).forEach(function (t) {
            if (printed === null && (t in ACC_XML)) printed = t;
          });
          var slot = e.pitch.step + e.pitch.octave;
          if (printed === "n" && !(e.pitch.step in keyMap) && !seen[slot]) {
            out.push({ code: "suspicious-natural", severity: "info", part: pi, measure: m.index,
                       message: labels[pi] + ", measure " + (m.index + 1) + ": natural sign on " +
                         e.pitch.step + e.pitch.octave + " which the key does not alter; often a misread accidental",
                       src: e.src });
          }
          if ((printed === "##" || printed === "--") && Math.abs(fifths) <= 4) {
            out.push({ code: "double-accidental", severity: "info", part: pi, measure: m.index,
                       message: labels[pi] + ", measure " + (m.index + 1) + ": double accidental in a simple key, worth a look",
                       src: e.src });
          }
          if (printed) seen[slot] = printed;
          var midi = noteToMidi(e.pitch);
          if (midi < range[0] || midi > range[1]) {
            out.push({ code: "ambitus", severity: "info", part: pi, measure: m.index,
                       message: labels[pi] + ", measure " + (m.index + 1) + ": " + midiName(midi) +
                         " is outside the usual range of this voice", src: e.src });
          }
        });
      });
    });

    return out;
  }

  /* ---------------- edit operations ----------------
   *
   * Pure and immutable: every function returns a NEW ir (path-cloned, the
   * untouched parts are shared by reference), so the result can go straight
   * into React state. Events created here carry `edited: true` (an additive
   * Score-IR 1.x extension, reported to the model repo) and confidence 1;
   * their tokens are rebuilt so ruleCheck's accidental logic and
   * buildMusicXml's printed accidentals stay consistent with the new pitch.
   * measureIdx is the array position in part.measures. In an aligned IR that
   * is the bar index, equal to the measure's `index` field.
   */

  var EDIT_BASES = ["0", "1", "2", "3", "4", "6", "8", "12", "16", "24", "32"];
  var ALTER_TOKENS = { "1": "#", "2": "##", "-1": "-", "-2": "--" };
  var TIE_TOKENS = { start: "[", stop: "]", "continue": "_" };

  /* Same arithmetic as omr-decode's dur(): triplet bases (3/6/12/24) carry
   * their exact division count directly, dots add halving remainders. */
  function durationFrom(base, dots) {
    base = String(base);
    if (EDIT_BASES.indexOf(base) < 0) return null;
    dots = dots || 0;
    var d = base === "0" ? DIV_WHOLE * 2 : Math.floor(DIV_WHOLE / parseInt(base, 10));
    var total = d, add = d;
    for (var i = 0; i < dots; i++) { add = Math.floor(add / 2); total += add; }
    return { divisions: total, base: base, dots: dots };
  }

  /* kern pitch spelling: c = C4, cc = C5, C = C3, CC = C2, ... */
  function pitchToken(step, octave) {
    if (octave >= 4) return new Array(octave - 3 + 1).join(step.toLowerCase());
    return new Array(4 - octave + 1).join(step.toUpperCase());
  }

  /* spec: { kind: "note"|"rest", base, dots, step, alter, octave, tie, fermata }.
   * Returns a full IR event or null for an invalid duration base. src is null;
   * editEvent carries the replaced event's src over so the measure stays
   * locatable on the page. */
  function buildEvent(spec) {
    var dur = durationFrom(spec.base, spec.dots);
    if (!dur) return null;
    var durTok = dur.base;
    for (var i = 0; i < dur.dots; i++) durTok += ".";
    if (spec.kind === "rest") {
      return { kind: "rest", duration: dur, confidence: 1,
               tokens: [durTok, "r"], src: null, edited: true };
    }
    var alter = spec.alter || 0;
    var tokens = [durTok, pitchToken(spec.step, spec.octave)];
    if (ALTER_TOKENS[String(alter)]) tokens.push(ALTER_TOKENS[String(alter)]);
    var tie = spec.tie || null;
    if (tie && TIE_TOKENS[tie]) tokens.push(TIE_TOKENS[tie]);
    if (spec.fermata) tokens.push(";");
    return { kind: "note", duration: dur, confidence: 1,
             pitch: { step: spec.step, alter: alter, octave: spec.octave },
             tie: tie, fermata: !!spec.fermata,
             tokens: tokens, src: null, edited: true };
  }

  function specFromEvent(e) {
    return {
      kind: e.kind,
      base: e.duration.base,
      dots: e.duration.dots || 0,
      step: e.pitch ? e.pitch.step : null,
      alter: e.pitch ? (e.pitch.alter || 0) : 0,
      octave: e.pitch ? e.pitch.octave : null,
      tie: (e.kind === "note" && e.tie) || null,
      fermata: !!e.fermata,
    };
  }

  function withMeasureEvents(ir, partIdx, measureIdx, fn) {
    var next = Object.assign({}, ir);
    next.parts = ir.parts.slice();
    var part = Object.assign({}, next.parts[partIdx]);
    part.measures = part.measures.slice();
    var m = Object.assign({}, part.measures[measureIdx]);
    m.events = fn(m.events.slice());
    part.measures[measureIdx] = m;
    next.parts[partIdx] = part;
    return next;
  }

  function setMeasureEvents(ir, partIdx, measureIdx, events) {
    return withMeasureEvents(ir, partIdx, measureIdx, function () { return events; });
  }

  function editEvent(ir, partIdx, measureIdx, evIndex, spec) {
    return withMeasureEvents(ir, partIdx, measureIdx, function (evs) {
      var ev = buildEvent(spec);
      ev.src = (evs[evIndex] && evs[evIndex].src) || null;
      evs[evIndex] = ev;
      return evs;
    });
  }

  function insertEvent(ir, partIdx, measureIdx, evIndex, spec) {
    return withMeasureEvents(ir, partIdx, measureIdx, function (evs) {
      evs.splice(evIndex, 0, buildEvent(spec));
      return evs;
    });
  }

  function deleteEvent(ir, partIdx, measureIdx, evIndex) {
    return withMeasureEvents(ir, partIdx, measureIdx, function (evs) {
      evs.splice(evIndex, 1);
      return evs;
    });
  }

  /* Restore one measure's events from the unedited recognition result. */
  function resetMeasure(ir, partIdx, measureIdx, originalIr) {
    var orig = originalIr.parts[partIdx].measures[measureIdx].events;
    return setMeasureEvents(ir, partIdx, measureIdx,
                            JSON.parse(JSON.stringify(orig)));
  }

  /* Tie diagnostics, mirroring flattenPart's join semantics: a tie start (or
   * continue) that nothing seamless and pitch-identical resolves is dangling,
   * a stop/continue with no matching open chain is an orphan. Edits may break
   * chains legitimately (flattenPart just ends them); the editor marks these
   * spots instead of forbidding them.
   * Returns [{ measure, event, issue: "dangling-start" | "orphan-stop" }]. */
  function tieIssues(part) {
    var out = [];
    var open = {};            /* midi -> { measure, event, end } */
    var pos = 0;
    for (var mi = 0; mi < part.measures.length; mi++) {
      var m = part.measures[mi];
      if (!m.events.length && !(m.attributes && !m.missing)) pos += 1;   /* silent bar: chains end */
      for (var ei = 0; ei < m.events.length; ei++) {
        var e = m.events[ei];
        if (e.kind === "note") {
          var midi = noteToMidi(e.pitch);
          var prev = open[midi];
          var joins = prev && (e.tie === "stop" || e.tie === "continue") &&
                      prev.end === pos;
          if ((e.tie === "stop" || e.tie === "continue") && !joins) {
            out.push({ measure: m.index, event: ei, issue: "orphan-stop" });
          }
          if (joins) {
            prev.end = pos + e.duration.divisions;
            if (e.tie === "stop") delete open[midi];
          } else {
            if (prev) {
              out.push({ measure: prev.measure, event: prev.event,
                         issue: "dangling-start" });
              delete open[midi];
            }
            if (e.tie === "start" || e.tie === "continue") {
              open[midi] = { measure: m.index, event: ei,
                             end: pos + e.duration.divisions };
            }
          }
        }
        pos += e.duration.divisions;
      }
    }
    for (var k in open) {
      out.push({ measure: open[k].measure, event: open[k].event,
                 issue: "dangling-start" });
    }
    return out;
  }

  /* Attribute state effective at a measure: the last clef/key/time declared
   * at or before it (omr-decode attaches attributes only where they change).
   * The editor's one-measure notation preview needs this to render the draft
   * under the right clef and key. */
  function effectiveAttributes(part, measureIdx) {
    var out = { clef: null, keyFifths: null, time: null };
    for (var mi = 0; mi <= measureIdx && mi < part.measures.length; mi++) {
      var a = part.measures[mi].attributes;
      if (!a) continue;
      if (a.clef) out.clef = a.clef;
      if (typeof a.keyFifths === "number") out.keyFifths = a.keyFifths;
      if (a.time) out.time = a.time;
    }
    return out;
  }

  /* Editor prefill from an unparseable-tokens warning: pull whatever the raw
   * tokens do carry; fields the tokens leave open stay null and the UI fills
   * defaults. */
  function suggestFromTokens(tokens) {
    var ACC = { "#": 1, "##": 2, "-": -1, "--": -2, "n": 0 };
    var spec = { kind: "note", base: null, dots: 0, step: null, alter: 0,
                 octave: null, tie: null, fermata: false };
    (tokens || []).forEach(function (t) {
      t = String(t);
      var stripped = t.replace(/\.+$/, "");
      if (spec.base === null && EDIT_BASES.indexOf(stripped) >= 0) {
        spec.base = stripped;
        spec.dots = t.length - stripped.length;
      } else if (t === "r") {
        spec.kind = "rest";
      } else if (spec.step === null && /^([a-g])\1*$/.test(t)) {
        spec.step = t[0].toUpperCase();
        spec.octave = 3 + t.length;
      } else if (spec.step === null && /^([A-G])\1*$/.test(t)) {
        spec.step = t[0];
        spec.octave = 4 - t.length;
      } else if (t in ACC) {
        spec.alter = ACC[t];
      } else if (t === "[") {
        spec.tie = "start";
      } else if (t === "]") {
        spec.tie = "stop";
      } else if (t === "_") {
        spec.tie = "continue";
      } else if (t === ";") {
        spec.fermata = true;
      }
    });
    return spec;
  }

  globalThis.ScoreCore = {
    DIV_WHOLE: DIV_WHOLE,
    DIV_QUARTER: DIV_QUARTER,
    PPQ: PPQ,
    noteToMidi: noteToMidi,
    midiName: midiName,
    expectedMeasureDiv: expectedMeasureDiv,
    keyAlterMap: keyAlterMap,
    voiceLabels: voiceLabels,
    alignIr: alignIr,
    barGrid: barGrid,
    currentStructure: currentStructure,
    applyStructure: applyStructure,
    flattenPart: flattenPart,
    buildMidi: buildMidi,
    buildMusicXml: buildMusicXml,
    ruleCheck: ruleCheck,
    durationFrom: durationFrom,
    buildEvent: buildEvent,
    specFromEvent: specFromEvent,
    setMeasureEvents: setMeasureEvents,
    editEvent: editEvent,
    insertEvent: insertEvent,
    deleteEvent: deleteEvent,
    resetMeasure: resetMeasure,
    effectiveAttributes: effectiveAttributes,
    tieIssues: tieIssues,
    suggestFromTokens: suggestFromTokens,
  };
})();
