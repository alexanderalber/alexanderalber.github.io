// Duval Triangle 5 (CH4, C2H4, C2H6) for low-temperature faults in mineral oil.
// Corners: top = 100 % CH4, bottom right = 100 % C2H4, bottom left = 100 % C2H6.
const DuvalTriangle5 = (() => {
  const NS = 'http://www.w3.org/2000/svg';

  // Vertices are [%C2H4, %C2H6]; %CH4 is the remainder to 100.
  const ZONES = [
    { code: 'O', fill: '#f6e3a1', label: [5.5, 7.5],
      pts: [[0, 0], [10, 0], [10, 14], [1, 14], [1, 2], [0, 2]] },
    { code: 'PD', fill: '#b79ae0', label: null,
      pts: [[0, 2], [1, 2], [1, 14], [0, 14]] },
    { code: 'S', fill: '#a9d8b0', label: [5, 34],
      pts: [[0, 14], [10, 14], [10, 54], [0, 54]] },
    { code: 'O', fill: '#f6e3a1', label: [5, 73],
      pts: [[0, 54], [10, 54], [10, 90], [0, 100]] },
    { code: 'T2', fill: '#f9bd7c', label: [22.5, 6],
      pts: [[10, 0], [35, 0], [35, 12], [10, 12]] },
    { code: 'C', fill: '#b9b4ab', label: [38, 21],
      pts: [[10, 12], [50, 12], [50, 14], [70, 14], [70, 30], [10, 30]] },
    { code: 'T3', fill: '#ee8f86', label: [70, 7],
      pts: [[35, 0], [100, 0], [70, 30], [70, 14], [50, 14], [50, 12], [35, 12]] },
    { code: 'T3', fill: '#ee8f86', label: [46, 42],
      pts: [[35, 30], [70, 30], [35, 65]] },
    { code: 'ND', fill: '#dfe6ee', label: [22.5, 48],
      pts: [[10, 30], [35, 30], [35, 65], [10, 90]] }
  ];

  const LEFT = 70, SIDE = 460, TOP = 50;
  const HEIGHT = SIDE * Math.sqrt(3) / 2;

  function toPercent(ch4, c2h4, c2h6) {
    const sum = ch4 + c2h4 + c2h6;
    // Rounding keeps samples that sit exactly on a boundary free of float noise.
    const pct = v => Math.round(v / sum * 1e11) / 1e9;
    return { m: pct(ch4), e: pct(c2h4), a: pct(c2h6) };
  }

  function classify(ch4, c2h4, c2h6) {
    const { e, a } = toPercent(ch4, c2h4, c2h6);
    if (e < 10) {
      if (e < 1 && a >= 2 && a < 14) return 'PD';
      if (a >= 14 && a < 54) return 'S';
      return 'O';
    }
    if (a < 12) return e < 35 ? 'T2' : 'T3';
    if (a < 14) return e < 50 ? 'C' : 'T3';
    if (a < 30) return e < 70 ? 'C' : 'T3';
    return e < 35 ? 'ND' : 'T3';
  }

  // [%C2H4, %C2H6] to SVG coordinates
  function xy(e, a) {
    const m = 100 - e - a;
    return [LEFT + SIDE * (e + m / 2) / 100, TOP + HEIGHT * (1 - m / 100)];
  }

  function render(svg, sample) {
    const add = (name, attrs, text) => {
      const el = document.createElementNS(NS, name);
      for (const key in attrs) el.setAttribute(key, attrs[key]);
      if (text !== undefined) el.textContent = text;
      svg.appendChild(el);
      return el;
    };
    const label = (x, y, text, attrs) => add('text', Object.assign({
      x, y, 'text-anchor': 'middle', 'dominant-baseline': 'central',
      'font-family': 'system-ui, Arial, sans-serif', 'font-size': 12, fill: '#334155'
    }, attrs), text);
    const line = (x1, y1, x2, y2, attrs) => add('line', Object.assign({
      x1, y1, x2, y2, stroke: '#334155', 'stroke-width': 1
    }, attrs));
    const points = list => list.map(p => xy(p[0], p[1]).map(v => v.toFixed(2)).join(',')).join(' ');

    while (svg.firstChild) svg.removeChild(svg.firstChild);

    for (const z of ZONES) {
      add('polygon', {
        points: points(z.pts), fill: z.fill,
        stroke: '#475569', 'stroke-width': 1, 'stroke-linejoin': 'round'
      });
    }
    add('polygon', {
      points: points([[0, 0], [100, 0], [0, 100]]), fill: 'none',
      stroke: '#1e293b', 'stroke-width': 2, 'stroke-linejoin': 'round'
    });

    // Ticks continue the line of constant percentage outwards.
    const s60 = Math.sqrt(3) / 2;
    const axes = [
      { at: t => xy(0, 100 - t), dir: [-1, 0], gap: 19 },    // CH4, left side, upwards
      { at: t => xy(t, 0), dir: [0.5, -s60], gap: 18 },      // C2H4, right side, downwards
      { at: t => xy(100 - t, t), dir: [0.5, s60], gap: 18 }  // C2H6, base, right to left
    ];
    for (const axis of axes) {
      for (let t = 10; t < 100; t += 10) {
        const [x, y] = axis.at(t);
        const major = t % 20 === 0;
        const len = major ? 8 : 5;
        line(x, y, x + axis.dir[0] * len, y + axis.dir[1] * len);
        if (major) label(x + axis.dir[0] * axis.gap, y + axis.dir[1] * axis.gap, String(t));
      }
    }

    const title = { 'font-size': 15, 'font-weight': 600, fill: '#1e293b' };
    const midY = TOP + HEIGHT / 2;
    const lx = LEFT + SIDE / 4 - 46, rx = LEFT + SIDE * 3 / 4 + 46;
    label(lx, midY - 26, '% CH₄ →',
      Object.assign({ transform: `rotate(-60 ${lx} ${midY - 26})` }, title));
    label(rx, midY - 26, '% C₂H₄ →',
      Object.assign({ transform: `rotate(60 ${rx} ${midY - 26})` }, title));
    label(LEFT + SIDE / 2, TOP + HEIGHT + 46, '← % C₂H₆', title);

    label(300, 18, 'Duval Triangle 5', { 'font-size': 16, 'font-weight': 700, fill: '#1e293b' });

    const zoneText = { 'font-size': 15, 'font-weight': 700, fill: '#1e293b' };
    for (const z of ZONES) {
      if (!z.label) continue;
      const [x, y] = xy(z.label[0], z.label[1]);
      label(x, y, z.code, zoneText);
    }
    // PD is a sliver on the left side, so its label sits outside with a leader.
    const [px, py] = xy(0.5, 7);
    line(px, py, px - 42, py - 8, { stroke: '#475569' });
    label(px - 56, py - 9, 'PD', zoneText);

    if (sample) {
      const { ch4, c2h4, c2h6 } = sample;
      if (ch4 + c2h4 + c2h6 > 0) {
        const p = toPercent(ch4, c2h4, c2h6);
        const [x, y] = xy(p.e, p.a);
        add('circle', { cx: x, cy: y, r: 6.5, fill: '#1d4ed8', stroke: '#ffffff', 'stroke-width': 2 });
        add('circle', { cx: x, cy: y, r: 8, fill: 'none', stroke: '#0f172a', 'stroke-width': 1 });
        label(300, 524,
          `Sample: ${classify(ch4, c2h4, c2h6)}  (CH₄ ${p.m.toFixed(1)} %, ` +
          `C₂H₄ ${p.e.toFixed(1)} %, C₂H₆ ${p.a.toFixed(1)} %)`,
          { 'font-size': 13, fill: '#1e293b' });
      }
    }
  }

  return { classify, render };
})();
