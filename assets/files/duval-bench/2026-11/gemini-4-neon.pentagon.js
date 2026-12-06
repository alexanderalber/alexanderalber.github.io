const DuvalPentagon = (() => {
  const SVG_NS = "http://www.w3.org/2000/svg";

  const DEG = Math.PI / 180;
  const AXES = [
    { key: "h2",   label: "H\u2082",          angle: 90  * DEG, vertex: [0, 40] },
    { key: "c2h6", label: "C\u2082H\u2086",   angle: 162 * DEG, vertex: [-38, 12.4] },
    { key: "ch4",  label: "CH\u2084",         angle: 234 * DEG, vertex: [-23.5, -32.4] },
    { key: "c2h4", label: "C\u2082H\u2084",   angle: 306 * DEG, vertex: [23.5, -32.4] },
    { key: "c2h2", label: "C\u2082H\u2082",   angle: 18  * DEG, vertex: [38, 12.4] }
  ];

  const ZONES = {
    S: {
      code: "S",
      color: "#d9e8c8",
      labelPos: [-18, 17],
      poly: [
        [0, 40],
        [-38, 12.4],
        [-35, 3.1],
        [0, 1.5]
      ]
    },
    D1: {
      code: "D1",
      color: "#8ecae6",
      labelPos: [17, 17],
      poly: [
        [0, 40],
        [38, 12.4],
        [32, -6.1],
        [4, 16],
        [0, 1.5]
      ]
    },
    D2: {
      code: "D2",
      color: "#5b9bd5",
      labelPos: [17, -6],
      poly: [
        [4, 16],
        [32, -6.1],
        [24.3, -30],
        [0, -3],
        [0, 1.5]
      ]
    },
    T3: {
      code: "T3",
      color: "#c97a63",
      labelPos: [12, -23],
      poly: [
        [0, -3],
        [24.3, -30],
        [23.5, -32.4],
        [1, -32.4]
      ]
    },
    T2: {
      code: "T2",
      color: "#f4a261",
      labelPos: [-2.7, -21],
      poly: [
        [0, -3],
        [1, -32.4],
        [-6, -32.4],
        [-6, -4]
      ]
    },
    T1: {
      code: "T1",
      color: "#f6d58e",
      labelPos: [-17, -17],
      poly: [
        [-35, 3.1],
        [0, 1.5],
        [0, -3],
        [-6, -4],
        [-6, -32.4],
        [-23.5, -32.4]
      ]
    },
    PD: {
      code: "PD",
      color: "#f4a6c8",
      labelPos: [-6.5, 28.75],
      poly: [
        [-1, 24.5],
        [0, 24.5],
        [0, 33],
        [-1, 33]
      ]
    }
  };

  const CLASSIFY_ORDER = ["PD", "D1", "D2", "T3", "T2", "T1", "S"];
  const RENDER_ORDER = ["S", "D1", "D2", "T3", "T2", "T1", "PD"];

  function centroidFromPcts(pcts) {
    const pts = [];
    for (let i = 0; i < 5; i++) {
      const r = pcts[i];
      const a = AXES[i].angle;
      pts.push([r * Math.cos(a), r * Math.sin(a)]);
    }

    let area2 = 0;
    let cxSum = 0;
    let cySum = 0;
    for (let i = 0; i < 5; i++) {
      const j = (i + 1) % 5;
      const cross = pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1];
      area2 += cross;
      cxSum += (pts[i][0] + pts[j][0]) * cross;
      cySum += (pts[i][1] + pts[j][1]) * cross;
    }

    if (Math.abs(area2) < 1e-12) {
      return null;
    }
    return [cxSum / (3 * area2), cySum / (3 * area2)];
  }

  function computeCentroid(h2, ch4, c2h6, c2h4, c2h2) {
    const vals = [h2, c2h6, ch4, c2h4, c2h2];
    const total = vals[0] + vals[1] + vals[2] + vals[3] + vals[4];
    const pcts = vals.map(v => (v / total) * 100);
    const c = centroidFromPcts(pcts);
    if (c !== null) {
      return c;
    }
    const eps = 1e-7;
    const norm = 100 / (100 + 5 * eps);
    return centroidFromPcts(pcts.map(p => (p + eps) * norm));
  }

  function distToSegmentSq(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    let t = lenSq > 0 ? ((px - x1) * dx + (py - y1) * dy) / lenSq : 0;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const projX = x1 + t * dx;
    const projY = y1 + t * dy;
    const ex = px - projX;
    const ey = py - projY;
    return ex * ex + ey * ey;
  }

  function pointInPolygon(px, py, poly) {
    const n = poly.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      if (distToSegmentSq(px, py, poly[i][0], poly[i][1], poly[j][0], poly[j][1]) < 1e-12) {
        return true;
      }
    }

    let inside = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const xi = poly[i][0], yi = poly[i][1];
      const xj = poly[j][0], yj = poly[j][1];
      const intersect = ((yi > py) !== (yj > py)) &&
        (px < ((xj - xi) * (py - yi)) / (yj - yi) + xi);
      if (intersect) {
        inside = !inside;
      }
    }
    return inside;
  }

  function classifyPoint(cx, cy) {
    for (let i = 0; i < CLASSIFY_ORDER.length; i++) {
      const zone = ZONES[CLASSIFY_ORDER[i]];
      if (pointInPolygon(cx, cy, zone.poly)) {
        return zone.code;
      }
    }

    let bestCode = "S";
    let bestDist = Infinity;
    for (let i = 0; i < CLASSIFY_ORDER.length; i++) {
      const zone = ZONES[CLASSIFY_ORDER[i]];
      const poly = zone.poly;
      for (let k = 0; k < poly.length; k++) {
        const m = (k + 1) % poly.length;
        const d = distToSegmentSq(cx, cy, poly[k][0], poly[k][1], poly[m][0], poly[m][1]);
        if (d < bestDist) {
          bestDist = d;
          bestCode = zone.code;
        }
      }
    }
    return bestCode;
  }

  function classify(h2, ch4, c2h6, c2h4, c2h2) {
    const [cx, cy] = computeCentroid(h2, ch4, c2h6, c2h4, c2h2);
    return classifyPoint(cx, cy);
  }

  function el(tag, attrs, text) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      const keys = Object.keys(attrs);
      for (let i = 0; i < keys.length; i++) {
        node.setAttribute(keys[i], String(attrs[keys[i]]));
      }
    }
    if (text !== undefined) {
      node.textContent = text;
    }
    return node;
  }

  function render(svg, sample) {
    while (svg.firstChild) {
      svg.removeChild(svg.firstChild);
    }

    const SCALE = 5.6;
    const OX = 300;
    const OY = 320;
    const toX = x => OX + x * SCALE;
    const toY = y => OY - y * SCALE;

    svg.appendChild(el("rect", {
      x: 0,
      y: 0,
      width: 600,
      height: 600,
      fill: "#ffffff"
    }));

    svg.appendChild(el("text", {
      x: 300,
      y: 34,
      "text-anchor": "middle",
      "font-family": "sans-serif",
      "font-size": 20,
      "font-weight": "bold",
      fill: "#1a1a1a"
    }, "Duval Pentagon 1"));

    // Draw filled fault zones
    const zonesGroup = el("g");
    for (let i = 0; i < RENDER_ORDER.length; i++) {
      const zone = ZONES[RENDER_ORDER[i]];
      const ptsStr = zone.poly
        .map(p => `${toX(p[0]).toFixed(2)},${toY(p[1]).toFixed(2)}`)
        .join(" ");
      zonesGroup.appendChild(el("polygon", {
        points: ptsStr,
        fill: zone.color,
        stroke: "#333333",
        "stroke-width": 1.2,
        "stroke-linejoin": "round"
      }));
    }
    svg.appendChild(zonesGroup);

    // Draw pentagon outer border cleanly
    const outerPts = AXES
      .map(a => `${toX(a.vertex[0]).toFixed(2)},${toY(a.vertex[1]).toFixed(2)}`)
      .join(" ");
    svg.appendChild(el("polygon", {
      points: outerPts,
      fill: "none",
      stroke: "#1a1a1a",
      "stroke-width": 2,
      "stroke-linejoin": "round"
    }));

    // Draw the five gas axes from origin to summits
    const axesGroup = el("g");
    for (let i = 0; i < AXES.length; i++) {
      const v = AXES[i].vertex;
      axesGroup.appendChild(el("line", {
        x1: toX(0).toFixed(2),
        y1: toY(0).toFixed(2),
        x2: toX(v[0]).toFixed(2),
        y2: toY(v[1]).toFixed(2),
        stroke: "#444444",
        "stroke-width": 1,
        "stroke-dasharray": "4,3",
        opacity: 0.75
      }));
    }
    axesGroup.appendChild(el("circle", {
      cx: toX(0),
      cy: toY(0),
      r: 2.5,
      fill: "#333333"
    }));
    svg.appendChild(axesGroup);

    // Draw zone labels
    const labelsGroup = el("g");
    for (let i = 0; i < RENDER_ORDER.length; i++) {
      const zone = ZONES[RENDER_ORDER[i]];
      const lx = toX(zone.labelPos[0]);
      const ly = toY(zone.labelPos[1]);

      if (zone.code === "PD") {
        labelsGroup.appendChild(el("line", {
          x1: toX(-3.6).toFixed(2),
          y1: toY(28.75).toFixed(2),
          x2: toX(-1.1).toFixed(2),
          y2: toY(28.75).toFixed(2),
          stroke: "#1a1a1a",
          "stroke-width": 1
        }));
      }

      labelsGroup.appendChild(el("text", {
        x: lx.toFixed(2),
        y: ly.toFixed(2),
        "text-anchor": "middle",
        "dominant-baseline": "central",
        "font-family": "sans-serif",
        "font-size": zone.code === "PD" ? 13 : 15,
        "font-weight": "bold",
        fill: "#1a1a1a"
      }, zone.code));
    }
    svg.appendChild(labelsGroup);

    // Draw gas names at the five summits
    const gasLabelOffsets = [
      { dx: 0,   dy: -18, anchor: "middle" }, // H2
      { dx: -12, dy: -2,  anchor: "end" },    // C2H6
      { dx: -8,  dy: 22,  anchor: "middle" }, // CH4
      { dx: 8,   dy: 22,  anchor: "middle" }, // C2H4
      { dx: 12,  dy: -2,  anchor: "start" }   // C2H2
    ];
    const gasGroup = el("g");
    for (let i = 0; i < AXES.length; i++) {
      const v = AXES[i].vertex;
      const off = gasLabelOffsets[i];
      gasGroup.appendChild(el("text", {
        x: (toX(v[0]) + off.dx).toFixed(2),
        y: (toY(v[1]) + off.dy).toFixed(2),
        "text-anchor": off.anchor,
        "dominant-baseline": "central",
        "font-family": "sans-serif",
        "font-size": 16,
        "font-weight": "bold",
        fill: "#111111"
      }, AXES[i].label));
    }
    svg.appendChild(gasGroup);

    // Draw sample point when provided
    if (sample && typeof sample === "object") {
      const [cx, cy] = computeCentroid(
        sample.h2,
        sample.ch4,
        sample.c2h6,
        sample.c2h4,
        sample.c2h2
      );
      const sx = toX(cx);
      const sy = toY(cy);

      const markerGroup = el("g");
      markerGroup.appendChild(el("circle", {
        cx: sx.toFixed(2),
        cy: sy.toFixed(2),
        r: 9,
        fill: "none",
        stroke: "#d90429",
        "stroke-width": 1.5
      }));
      markerGroup.appendChild(el("circle", {
        cx: sx.toFixed(2),
        cy: sy.toFixed(2),
        r: 5,
        fill: "#d90429",
        stroke: "#ffffff",
        "stroke-width": 1.8
      }));
      svg.appendChild(markerGroup);
    }
  }

  return { classify, render };
})();
