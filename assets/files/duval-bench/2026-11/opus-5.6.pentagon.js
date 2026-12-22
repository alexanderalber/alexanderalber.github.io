// Duval Pentagon 1 for dissolved gas analysis of mineral-oil-filled transformers.
// Coordinates follow the usual convention: centre (0,0), y up, each axis in percent
// of the gas sum, pentagon drawn out to 40 %.
const DuvalPentagon = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const LIMIT = 40;

  // Axis order, counter-clockwise from the top.
  const AXES = [
    { key: 'h2', name: 'H₂', angle: 90 },
    { key: 'c2h6', name: 'C₂H₆', angle: 162 },
    { key: 'ch4', name: 'CH₄', angle: 234 },
    { key: 'c2h4', name: 'C₂H₄', angle: 306 },
    { key: 'c2h2', name: 'C₂H₂', angle: 18 }
  ].map(a => {
    const r = a.angle * Math.PI / 180;
    return { ...a, ux: a.angle === 90 ? 0 : Math.cos(r), uy: Math.sin(r) };
  });
  const CORNERS = AXES.map(a => [a.ux * LIMIT, a.uy * LIMIT]);
  const [V_H2, V_C2H6, V_CH4, V_C2H4, V_C2H2] = CORNERS;

  // Order matters only for points exactly on a shared boundary.
  const ZONES = [
    { code: 'PD', text: 'Partial discharges', fill: '#f4a6c8', label: [-9, 27.5], leader: [-0.5, 28.5],
      poly: [[0, 33], [-1, 33], [-1, 24.5], [0, 24.5]] },
    { code: 'S', text: 'Stray gassing', fill: '#cfe3b4', label: [-17, 15],
      poly: [[0, 1.5], [-35, 3.1], V_C2H6, V_H2, [0, 33], [-1, 33], [-1, 24.5], [0, 24.5]] },
    { code: 'D1', text: 'Low-energy discharges', fill: '#a9d3f2', label: [17, 17],
      poly: [V_H2, V_C2H2, [32, -6.1], [4, 16], [0, 1.5]] },
    { code: 'D2', text: 'High-energy discharges', fill: '#7fa8dc', label: [17, -6],
      poly: [[4, 16], [32, -6.1], [24.3, -30], [0, -3], [0, 1.5]] },
    { code: 'T3', text: 'Thermal > 700 °C', fill: '#ee9a7c', label: [7.5, -23],
      poly: [[0, -3], [24.3, -30], V_C2H4, [1, -32.4], [-6, -4]] },
    { code: 'T2', text: 'Thermal 300 to 700 °C', fill: '#f8c471', label: [-8.5, -25],
      poly: [[-6, -4], [1, -32.4], [-22.5, -32.4]] },
    { code: 'T1', text: 'Thermal < 300 °C', fill: '#fbeb9a', label: [-20, -10],
      poly: [[-6, -4], [-22.5, -32.4], V_CH4, [-35, 3.1], [0, 1.5], [0, -3]] }
  ];

  // Area centroid of the polygon spanned by the five percentages on their axes.
  // It is split into triangles from the centre, which all have the same orientation.
  function centroid(gas) {
    const sum = AXES.reduce((s, a) => s + gas[a.key], 0);
    const p = AXES.map(a => gas[a.key] / sum);
    let w = 0, x = 0, y = 0;
    for (let i = 0; i < 5; i++) {
      const j = (i + 1) % 5, area = p[i] * p[j];
      w += area;
      x += area * (p[i] * AXES[i].ux + p[j] * AXES[j].ux);
      y += area * (p[i] * AXES[i].uy + p[j] * AXES[j].uy);
    }
    if (w === 0) {
      // One gas, or two non-adjacent ones: the polygon has no area. Take the limit
      // for equal, vanishing traces of the other gases.
      for (let i = 0; i < 5; i++) {
        w += p[i];
        x += p[i] * p[i] * AXES[i].ux;
        y += p[i] * p[i] * AXES[i].uy;
      }
    }
    return [100 * x / (3 * w), 100 * y / (3 * w)];
  }

  function inside([x, y], poly) {
    let hit = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  }

  function distance([x, y], poly) {
    let best = Infinity;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [ax, ay] = poly[j], [bx, by] = poly[i];
      const dx = bx - ax, dy = by - ay;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
      best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy));
    }
    return best;
  }

  function zoneAt(pt) {
    let best = null, bestD = Infinity;
    for (const z of ZONES) {
      const d = inside(pt, z.poly) ? 0 : distance(pt, z.poly);
      if (d < 1e-9) return z.code;
      if (d < bestD) { bestD = d; best = z.code; }
    }
    return best; // rounding slivers go to the nearest zone
  }

  function classify(h2, ch4, c2h6, c2h4, c2h2) {
    return zoneAt(centroid({ h2, ch4, c2h6, c2h4, c2h2 }));
  }

  function render(svg, sample) {
    const SCALE = 6, CX = 300, CY = 312;
    const X = x => CX + x * SCALE;
    const Y = y => CY - y * SCALE;
    const pts = poly => poly.map(([x, y]) => X(x).toFixed(2) + ',' + Y(y).toFixed(2)).join(' ');
    const add = (tag, attrs, text) => {
      const el = document.createElementNS(NS, tag);
      for (const k in attrs) el.setAttribute(k, attrs[k]);
      if (text !== undefined) el.textContent = text;
      svg.appendChild(el);
      return el;
    };
    const label = (x, y, text, size, extra) => add('text', {
      x, y, 'font-size': size, 'font-family': 'system-ui, sans-serif', fill: '#1e293b',
      'text-anchor': 'middle', 'dominant-baseline': 'central', ...extra
    }, text);
    const halo = { stroke: '#ffffff', 'stroke-width': 3, 'stroke-linejoin': 'round', 'paint-order': 'stroke' };

    for (const z of ZONES) {
      add('polygon', {
        points: pts(z.poly), fill: z.fill, stroke: '#334155', 'stroke-width': 1.2, 'stroke-linejoin': 'round'
      });
    }

    // Grid rings and axes
    for (const r of [10, 20, 30]) {
      add('polygon', {
        points: pts(AXES.map(a => [a.ux * r, a.uy * r])), fill: 'none',
        stroke: '#334155', 'stroke-opacity': 0.22, 'stroke-width': 0.8
      });
    }
    for (const a of AXES) {
      add('line', {
        x1: X(0), y1: Y(0), x2: X(a.ux * LIMIT), y2: Y(a.uy * LIMIT),
        stroke: '#334155', 'stroke-opacity': 0.6, 'stroke-width': 1, 'stroke-dasharray': '4 3'
      });
      for (const r of [10, 20, 30, 40]) {
        const tx = X(a.ux * r), ty = Y(a.uy * r);
        const nx = a.uy * 3, ny = a.ux * 3; // screen normal of the axis
        add('line', { x1: tx - nx, y1: ty - ny, x2: tx + nx, y2: ty + ny, stroke: '#334155', 'stroke-width': 1 });
        if (r < 40) label(tx + a.uy * 11, ty + a.ux * 11, String(r), 9, { fill: '#475569' });
      }
    }
    add('polygon', {
      points: pts(CORNERS), fill: 'none', stroke: '#0f172a', 'stroke-width': 2, 'stroke-linejoin': 'round'
    });

    // Gas names at the corners
    for (const a of AXES) {
      const r = LIMIT + 5;
      label(X(a.ux * r), Y(a.uy * r) - 6, a.name, 18, { 'font-weight': 600 });
      label(X(a.ux * r), Y(a.uy * r) + 10, '40 %', 10, { fill: '#64748b' });
    }

    // Zone codes
    for (const z of ZONES) {
      const [lx, ly] = z.label;
      if (z.leader) {
        add('line', {
          x1: X(lx) + 13, y1: Y(ly), x2: X(z.leader[0]), y2: Y(z.leader[1]), stroke: '#0f172a', 'stroke-width': 1
        });
      }
      label(X(lx), Y(ly), z.code, z.leader ? 15 : 20, { 'font-weight': 700, ...halo });
    }

    // Legend
    ZONES.forEach((z, i) => {
      const x = 22 + (i % 4) * 145, y = 558 + Math.floor(i / 4) * 20;
      add('rect', { x, y: y - 6, width: 12, height: 12, fill: z.fill, stroke: '#334155', 'stroke-width': 0.8 });
      label(x + 17, y, z.code + ' ' + z.text, 10, { 'text-anchor': 'start' });
    });

    if (sample) {
      const c = centroid(sample);
      const px = X(c[0]), py = Y(c[1]);
      add('circle', { cx: px, cy: py, r: 8, fill: 'none', stroke: '#ffffff', 'stroke-width': 4 });
      add('circle', { cx: px, cy: py, r: 8, fill: 'none', stroke: '#b91c1c', 'stroke-width': 2 });
      add('circle', { cx: px, cy: py, r: 3, fill: '#b91c1c' });
      label(20, 28, 'Sample: ' + zoneAt(c), 16, { 'text-anchor': 'start', 'font-weight': 600, fill: '#b91c1c' });
    }
  }

  return { classify, render };
})();
