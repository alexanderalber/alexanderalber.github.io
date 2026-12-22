const DuvalTriangle = {
  // Zone boundaries in relative percent of CH4 + C2H4 + C2H2.
  classify(ch4, c2h4, c2h2) {
    const sum = ch4 + c2h4 + c2h2;
    const m = (100 * ch4) / sum;
    const e = (100 * c2h4) / sum;
    const a = (100 * c2h2) / sum;

    if (m >= 98) return 'PD';
    if (a < 4) {
      if (e < 20) return 'T1';
      if (e < 50) return 'T2';
      return 'T3';
    }
    if (e >= 50 && a < 15) return 'T3';
    if (a < 13) return 'DT';
    if (e < 23) return 'D1';
    if (e < 40) return 'D2';
    return a < 29 ? 'DT' : 'D2';
  },

  render(svg, sample) {
    const NS = 'http://www.w3.org/2000/svg';
    const LEFT = 80, TOP = 60, SIDE = 440;
    const HEIGHT = (SIDE * Math.sqrt(3)) / 2;
    const S60 = Math.sqrt(3) / 2;
    const INK = '#1f2937';

    const add = (name, attrs, text) => {
      const node = document.createElementNS(NS, name);
      for (const key in attrs) node.setAttribute(key, attrs[key]);
      if (text !== undefined) node.textContent = text;
      svg.appendChild(node);
      return node;
    };
    // Percent (CH4, C2H4, C2H2) to pixels. Top: CH4, right: C2H4, left: C2H2.
    const pt = (m, e, a) => {
      const s = m + e + a;
      return [LEFT + (SIDE * (e + m / 2)) / s, TOP + HEIGHT * (1 - m / s)];
    };
    const line = (x1, y1, x2, y2, color, width) =>
      add('line', { x1, y1, x2, y2, stroke: color, 'stroke-width': width });
    const label = (x, y, text, size, extra) =>
      add('text', Object.assign({
        x, y, 'font-size': size, 'font-family': 'system-ui, sans-serif', fill: INK,
        'text-anchor': 'middle', 'dominant-baseline': 'central'
      }, extra), text);

    const zones = [
      { code: 'PD', name: 'partial discharge', fill: '#c4b5fd',
        poly: [[100, 0, 0], [98, 2, 0], [98, 0, 2]] },
      { code: 'D1', name: 'low-energy discharge', fill: '#a5d8f3',
        poly: [[87, 0, 13], [64, 23, 13], [0, 23, 77], [0, 0, 100]], at: [35, 12, 53] },
      { code: 'D2', name: 'high-energy discharge', fill: '#7da7e0',
        poly: [[64, 23, 13], [47, 40, 13], [31, 40, 29], [0, 71, 29], [0, 23, 77]], at: [29, 37, 34] },
      { code: 'DT', name: 'electrical + thermal', fill: '#c3dfa8',
        poly: [[96, 0, 4], [46, 50, 4], [35, 50, 15], [0, 85, 15], [0, 71, 29],
          [31, 40, 29], [47, 40, 13], [87, 0, 13]], at: [25, 53, 22] },
      { code: 'T1', name: 'thermal, < 300 °C', fill: '#fdeb9c',
        poly: [[98, 0, 2], [98, 2, 0], [80, 20, 0], [76, 20, 4], [96, 0, 4]] },
      { code: 'T2', name: 'thermal, 300–700 °C', fill: '#fbbf6b',
        poly: [[80, 20, 0], [50, 50, 0], [46, 50, 4], [76, 20, 4]] },
      { code: 'T3', name: 'thermal, > 700 °C', fill: '#ee8a78',
        poly: [[50, 50, 0], [0, 100, 0], [0, 85, 15], [35, 50, 15]], at: [20, 73, 7] }
    ];

    for (const z of zones) {
      add('polygon', {
        points: z.poly.map(p => pt(p[0], p[1], p[2]).map(v => v.toFixed(2)).join(',')).join(' '),
        fill: z.fill, stroke: '#475569', 'stroke-width': 1, 'stroke-linejoin': 'round'
      });
    }
    add('polygon', {
      points: [pt(100, 0, 0), pt(0, 100, 0), pt(0, 0, 100)].map(p => p.join(',')).join(' '),
      fill: 'none', stroke: INK, 'stroke-width': 1.8, 'stroke-linejoin': 'round'
    });

    // Each tick continues the constant-value line of its gas beyond the edge.
    const axes = [
      { at: v => pt(v, 0, 100 - v), dir: [-1, 0] },
      { at: v => pt(100 - v, v, 0), dir: [0.5, -S60] },
      { at: v => pt(0, 100 - v, v), dir: [0.5, S60] }
    ];
    for (const ax of axes) {
      for (let v = 10; v <= 90; v += 10) {
        const [x, y] = ax.at(v);
        const [dx, dy] = ax.dir;
        line(x, y, x + 7 * dx, y + 7 * dy, INK, 1.2);
        label(x + 17 * dx, y + 17 * dy, String(v), 11);
      }
    }

    // Axis titles, arrows point towards increasing share.
    const title = (p, nx, ny, angle, text) => {
      const x = p[0] + nx, y = p[1] + ny;
      label(x, y, text, 15, { 'font-weight': 600, transform: `rotate(${angle} ${x} ${y})` });
    };
    title(pt(50, 0, 50), -46 * S60, -23, -60, '% CH₄ →');
    title(pt(35, 65, 0), 46 * S60, -23, 60, '% C₂H₄ →');
    title(pt(0, 50, 50), 0, 42, 0, '← % C₂H₂');

    // Zone labels: inside where there is room, with a leader line otherwise.
    for (const z of zones) {
      if (!z.at) continue;
      const [x, y] = pt(z.at[0], z.at[1], z.at[2]);
      label(x, y, z.code, 20, { 'font-weight': 700 });
    }
    const leader = (p, dx, dy, code) => {
      const len = Math.hypot(dx, dy);
      line(p[0], p[1], p[0] + dx, p[1] + dy, INK, 1);
      add('circle', { cx: p[0], cy: p[1], r: 1.8, fill: INK });
      label(p[0] + dx * (1 + 14 / len), p[1] + dy * (1 + 14 / len), code, 16, { 'font-weight': 700 });
    };
    leader(pt(98.7, 0.65, 0.65), -44, -20, 'PD');
    leader(pt(83, 15, 2), 50 * S60, -25, 'T1');
    leader(pt(63, 35, 2), 50 * S60, -25, 'T2');

    // Legend
    zones.forEach((z, i) => {
      const x = 14 + (i % 4) * 147, y = 508 + Math.floor(i / 4) * 18;
      add('rect', { x, y: y - 5, width: 10, height: 10, fill: z.fill, stroke: '#475569', 'stroke-width': 0.8 });
      label(x + 15, y, `${z.code} ${z.name}`, 10, { 'text-anchor': 'start' });
    });

    if (sample) {
      const { ch4, c2h4, c2h2 } = sample;
      if (ch4 + c2h4 + c2h2 > 0) {
        const [cx, cy] = pt(ch4, c2h4, c2h2);
        add('circle', { cx, cy, r: 7.5, fill: '#ffffff', stroke: INK, 'stroke-width': 1.5 });
        add('circle', { cx, cy, r: 4.5, fill: '#dc2626' });
      }
    }
  }
};
