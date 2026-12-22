const DuvalPentagon = (function () {
  "use strict";

  // Axis order counterclockwise, starting at the top (angles in degrees).
  const AXES = [
    { key: "h2", name: "H2", angle: 90 },
    { key: "c2h6", name: "C2H6", angle: 162 },
    { key: "ch4", name: "CH4", angle: 234 },
    { key: "c2h4", name: "C2H4", angle: 306 },
    { key: "c2h2", name: "C2H2", angle: 18 }
  ];

  // Zone polygons of Duval Pentagon 1 (units: percent along the axes).
  const ZONES = [
    { code: "PD", color: "#7fd3f7", label: [-9, 28.5],
      pts: [[0, 33], [-1, 33], [-1, 24.5], [0, 24.5]] },
    { code: "D1", color: "#f4a261", label: [13, 19],
      pts: [[0, 40], [38, 12], [32, -6.1], [4, 16], [0, 1.5]] },
    { code: "D2", color: "#e76f51", label: [15, -3],
      pts: [[4, 16], [32, -6.1], [24.3, -30], [0, -3], [0, 1.5]] },
    { code: "T3", color: "#c9a227", label: [8, -23],
      pts: [[0, -3], [24.3, -30], [23.5, -32.4], [1, -32.4], [-6, -4]] },
    { code: "T2", color: "#f2d65c", label: [-9, -24],
      pts: [[-6, -4], [1, -32.4], [-22.5, -32.4]] },
    { code: "T1", color: "#fbeaa0", label: [-20, -8],
      pts: [[-6, -4], [-22.5, -32.4], [-23.5, -32.4], [-35, 3], [0, 1.5], [0, -3]] },
    { code: "S", color: "#b7e4a8", label: [-17, 15],
      pts: [[0, 1.5], [-35, 3], [-38, 12.4], [0, 40], [0, 33], [-1, 33], [-1, 24.5], [0, 24.5]] }
  ];

  function direction(angle) {
    const a = angle * Math.PI / 180;
    return [Math.cos(a), Math.sin(a)];
  }

  // Area centroid of the polygon spanned by the relative gas percentages.
  function centroid(values) {
    const total = AXES.reduce((s, ax) => s + (+values[ax.key] || 0), 0);
    if (!(total > 0)) return null;
    const pts = AXES.map(ax => {
      // A tiny offset keeps the polygon non-degenerate if gases are zero.
      const r = (+values[ax.key] || 0) / total * 100 + 1e-7;
      const d = direction(ax.angle);
      return [r * d[0], r * d[1]];
    });
    let area = 0, cx = 0, cy = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      const cross = p[0] * q[1] - q[0] * p[1];
      area += cross;
      cx += (p[0] + q[0]) * cross;
      cy += (p[1] + q[1]) * cross;
    }
    return [cx / (3 * area), cy / (3 * area)];
  }

  function inside(pt, poly) {
    let hit = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a[1] > pt[1]) !== (b[1] > pt[1]) &&
          pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) {
        hit = !hit;
      }
    }
    return hit;
  }

  function distance(pt, poly) {
    let best = Infinity;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const len = dx * dx + dy * dy;
      const t = len ? Math.max(0, Math.min(1, ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / len)) : 0;
      best = Math.min(best, Math.hypot(pt[0] - a[0] - t * dx, pt[1] - a[1] - t * dy));
    }
    return best;
  }

  function zoneAt(pt) {
    for (const z of ZONES) {
      if (inside(pt, z.pts)) return z.code;
    }
    // On an edge or in a rounding sliver: take the nearest zone.
    let best = ZONES[0], bestD = Infinity;
    for (const z of ZONES) {
      const d = distance(pt, z.pts);
      if (d < bestD) { bestD = d; best = z; }
    }
    return best.code;
  }

  function classify(h2, ch4, c2h6, c2h4, c2h2) {
    const pt = centroid({ h2, ch4, c2h6, c2h4, c2h2 });
    return pt ? zoneAt(pt) : null;
  }

  function render(svg, sample) {
    const NS = "http://www.w3.org/2000/svg";
    const CX = 300, CY = 315, K = 6;
    const X = x => CX + K * x;
    const Y = y => CY - K * y;

    function add(tag, attrs, text) {
      const el = document.createElementNS(NS, tag);
      for (const k in attrs) el.setAttribute(k, attrs[k]);
      if (text !== undefined) el.textContent = text;
      svg.appendChild(el);
      return el;
    }
    function label(x, y, text, size, extra) {
      return add("text", Object.assign({
        x, y, "font-size": size, "font-family": "sans-serif",
        "text-anchor": "middle", "dominant-baseline": "middle", fill: "#111"
      }, extra || {}), text);
    }

    while (svg.firstChild) svg.removeChild(svg.firstChild);

    for (const z of ZONES) {
      add("polygon", {
        points: z.pts.map(p => X(p[0]) + "," + Y(p[1])).join(" "),
        fill: z.color, stroke: "#333", "stroke-width": 1, "stroke-linejoin": "round"
      });
    }

    for (const ax of AXES) {
      const d = direction(ax.angle);
      add("line", {
        x1: CX, y1: CY, x2: X(40 * d[0]), y2: Y(40 * d[1]),
        stroke: "#555", "stroke-width": 0.8, "stroke-dasharray": "4 3"
      });
      for (const v of [20, 40]) {
        add("circle", { cx: X(v * d[0]), cy: Y(v * d[1]), r: 2, fill: "#333" });
        label(X(v * d[0]) + 9 * d[1], Y(v * d[1]) + 9 * d[0], v + "%", 9, { fill: "#333" });
      }
      label(X(45 * d[0]), Y(45 * d[1]), ax.name, 18, { "font-weight": "bold" });
    }

    for (const z of ZONES) {
      if (z.code === "PD") {
        add("line", {
          x1: X(z.label[0] + 2), y1: Y(z.label[1]), x2: X(-0.5), y2: Y(28.5),
          stroke: "#111", "stroke-width": 0.8
        });
      }
      label(X(z.label[0]), Y(z.label[1]), z.code, 18, { "font-weight": "bold" });
    }

    label(300, 578, "Duval Pentagon 1", 15);

    if (sample) {
      const pt = centroid(sample);
      if (pt) {
        add("circle", { cx: X(pt[0]), cy: Y(pt[1]), r: 6, fill: "#d00", stroke: "#fff", "stroke-width": 2 });
        label(300, 24, "Sample: " + zoneAt(pt), 16, { "font-weight": "bold", fill: "#d00" });
      }
    }
  }

  return { classify, render };
})();
