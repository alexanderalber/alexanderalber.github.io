const DuvalTriangle5 = {
  classify(ch4, c2h4, c2h6) {
    const sum = ch4 + c2h4 + c2h6;
    // Rounding keeps samples that sit exactly on a boundary stable.
    const pct = v => Math.round((100 * v / sum) * 1e9) / 1e9;
    const e = pct(c2h4); // %C2H4
    const a = pct(c2h6); // %C2H6

    if (e < 10) {
      if (a >= 54) return 'O';
      if (a >= 14) return 'S';
      if (e < 1 && a >= 2) return 'PD';
      return 'O';
    }
    if (e < 35) {
      if (a < 12) return 'T2';
      if (a < 30) return 'C';
      return 'ND';
    }
    if (e < 70 && a >= 12 && a < 30) return 'C';
    return 'T3';
  },

  render(svg, sample) {
    const NS = 'http://www.w3.org/2000/svg';
    const L = 420, x0 = 90, y0 = 450;
    const H = L * Math.sqrt(3) / 2;

    // (CH4, C2H4, C2H6) in percent to SVG coordinates.
    const xy = (m, e, a) => {
      const s = m + e + a;
      return [
        (m * (x0 + L / 2) + e * (x0 + L) + a * x0) / s,
        (m * (y0 - H) + e * y0 + a * y0) / s
      ];
    };

    const add = (tag, attrs, text) => {
      const el = document.createElementNS(NS, tag);
      for (const k in attrs) el.setAttribute(k, attrs[k]);
      if (text !== undefined) el.textContent = text;
      svg.appendChild(el);
      return el;
    };
    const line = (p, q, stroke, width) =>
      add('line', { x1: p[0], y1: p[1], x2: q[0], y2: q[1], stroke: stroke || '#222', 'stroke-width': width || 1 });
    const text = (x, y, str, extra) =>
      add('text', Object.assign({
        x: x, y: y, 'font-family': 'sans-serif', 'font-size': 13,
        'text-anchor': 'middle', 'dominant-baseline': 'middle', fill: '#111'
      }, extra || {}), str);

    const zones = [
      ['#8fd3f4', [[98, 0, 2], [97, 1, 2], [85, 1, 14], [86, 0, 14]]],                      // PD
      ['#b9e4a3', [[100, 0, 0], [90, 10, 0], [76, 10, 14], [85, 1, 14], [97, 1, 2], [98, 0, 2]]], // O
      ['#ffe58a', [[86, 0, 14], [76, 10, 14], [36, 10, 54], [46, 0, 54]]],                   // S
      ['#b9e4a3', [[46, 0, 54], [36, 10, 54], [0, 10, 90], [0, 0, 100]]],                    // O
      ['#ffbe73', [[90, 10, 0], [65, 35, 0], [53, 35, 12], [78, 10, 12]]],                   // T2
      ['#c9a9e0', [[78, 10, 12], [18, 70, 12], [0, 70, 30], [35, 35, 30], [60, 10, 30]]],    // C
      // The strip between C2H6 12 and 14 % next to the C2H4 = 10 % line belongs to C.
      ['#d9d9d9', [[60, 10, 30], [35, 35, 30], [0, 35, 65], [0, 10, 90]]],                   // ND
      ['#f58b82', [[65, 35, 0], [0, 100, 0], [0, 70, 30], [18, 70, 12], [53, 35, 12]]],      // T3
      ['#f58b82', [[35, 35, 30], [0, 70, 30], [0, 35, 65]]]                                  // T3
    ];
    for (const [fill, pts] of zones) {
      add('polygon', {
        points: pts.map(p => xy(p[0], p[1], p[2]).join(',')).join(' '),
        fill: fill, stroke: '#333', 'stroke-width': 1, 'stroke-linejoin': 'round'
      });
    }

    add('polygon', {
      points: [xy(100, 0, 0), xy(0, 100, 0), xy(0, 0, 100)].map(p => p.join(',')).join(' '),
      fill: 'none', stroke: '#000', 'stroke-width': 1.5
    });

    const label = (str, m, e, a, size) => {
      const p = xy(m, e, a);
      text(p[0], p[1], str, { 'font-size': size || 16, 'font-weight': 'bold' });
    };
    label('O', 88, 6, 6, 13);
    label('S', 63, 5, 32);
    label('O', 19, 5, 76);
    label('T2', 71.5, 22.5, 6);
    label('C', 37, 42, 21);
    label('ND', 23, 22, 55);
    label('T3', 27, 67, 6);
    label('T3', 11, 47, 42);

    // PD is a narrow sliver on the left edge, so it gets a leader line.
    const pd = xy(91.5, 0.5, 8);
    line(pd, [pd[0] - 56, pd[1] - 16], '#333');
    text(pd[0] - 68, pd[1] - 19, 'PD', { 'font-size': 14, 'font-weight': 'bold' });

    // Ticks point outward along the lines of constant value.
    const tick = (p, dx, dy, value) => {
      line(p, [p[0] + 7 * dx, p[1] + 7 * dy]);
      text(p[0] + 19 * dx, p[1] + 19 * dy, String(value), { 'font-size': 11 });
    };
    const h = Math.sqrt(3) / 2;
    for (let v = 20; v <= 80; v += 20) {
      tick(xy(v, 0, 100 - v), -1, 0, v);
      tick(xy(100 - v, v, 0), 0.5, -h, v);
      tick(xy(0, 100 - v, v), 0.5, h, v);
    }

    // Axis names with an arrow showing the direction of increase.
    const axis = (str, cx, cy, angle) => {
      const g = add('g', { transform: 'translate(' + cx + ',' + cy + ') rotate(' + angle + ')' });
      g.appendChild(text(0, 0, str, { 'font-size': 14, 'font-weight': 'bold' }));
    };
    const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const left = mid(xy(100, 0, 0), xy(0, 0, 100));
    const right = mid(xy(100, 0, 0), xy(0, 100, 0));
    axis('% CH\u2084 \u2192', left[0] - 46 * h, left[1] - 23, -60);
    axis('% C\u2082H\u2084 \u2192', right[0] + 46 * h, right[1] - 23, 60);
    axis('\u2190 % C\u2082H\u2086', x0 + L / 2, y0 + 44, 0);

    text(300, 24, 'Duval Triangle 5', { 'font-size': 18, 'font-weight': 'bold' });

    if (sample) {
      const m = sample.ch4, e = sample.c2h4, a = sample.c2h6;
      if (m + e + a > 0) {
        const p = xy(m, e, a);
        add('circle', { cx: p[0], cy: p[1], r: 6, fill: '#000', stroke: '#fff', 'stroke-width': 2 });
        const s = m + e + a;
        const f = v => (100 * v / s).toFixed(1) + ' %';
        text(300, 520,
          'Sample: CH\u2084 ' + f(m) + ', C\u2082H\u2084 ' + f(e) + ', C\u2082H\u2086 ' + f(a) +
          ' \u2192 ' + this.classify(m, e, a));
      }
    }
  }
};
