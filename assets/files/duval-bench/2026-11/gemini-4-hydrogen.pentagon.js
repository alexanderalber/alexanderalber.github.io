const DuvalPentagon = (() => {
  const SVG_NS = "http://www.w3.org/2000/svg";

  // Angles in degrees for H2, C2H6, CH4, C2H4, C2H2 (counter-clockwise from top)
  const GAS_ANGLES = [90, 162, 234, 306, 18].map((deg) => (deg * Math.PI) / 180);
  const GAS_COS = GAS_ANGLES.map((a) => Math.cos(a));
  const GAS_SIN = GAS_ANGLES.map((a) => Math.sin(a));

  // Outer pentagon vertices (radius 40 in Duval Pentagon 1 coordinates)
  const OUTER_VERTICES = [
    [0, 40],       // H2
    [-38, 12.4],   // C2H6
    [-23.5, -32.4],// CH4
    [23.5, -32.4], // C2H4
    [38, 12.4]     // C2H2
  ];

  const GAS_LABELS = [
    { text: "H₂", x: 0, y: 43.5, anchor: "middle", baseline: "auto" },
    { text: "C₂H₆", x: -40.5, y: 13.2, anchor: "end", baseline: "middle" },
    { text: "CH₄", x: -25.5, y: -35.5, anchor: "end", baseline: "hanging" },
    { text: "C₂H₄", x: 25.5, y: -35.5, anchor: "start", baseline: "hanging" },
    { text: "C₂H₂", x: 40.5, y: 13.2, anchor: "start", baseline: "middle" }
  ];

  // Fault zones of Duval Pentagon 1
  const ZONES = [
    {
      code: "PD",
      color: "#f4c2c2",
      labelPos: [-0.5, 28.75],
      poly: [
        [0, 24.5],
        [0, 33],
        [-1, 33],
        [-1, 24.5]
      ]
    },
    {
      code: "D1",
      color: "#9fc5e8",
      labelPos: [16, 17],
      poly: [
        [0, 40],
        [38, 12.4],
        [32, -6.1],
        [4, 16],
        [0, 1.5]
      ]
    },
    {
      code: "D2",
      color: "#6fa8dc",
      labelPos: [16, -9],
      poly: [
        [4, 16],
        [32, -6.1],
        [24.3, -30],
        [0, -3],
        [0, 1.5]
      ]
    },
    {
      code: "T3",
      color: "#ea9999",
      labelPos: [12, -23],
      poly: [
        [24.3, -30],
        [23.5, -32.4],
        [1, -32.4],
        [0, -3]
      ]
    },
    {
      code: "T2",
      color: "#f6b26b",
      labelPos: [-7, -21],
      poly: [
        [1, -32.4],
        [-22.5, -32.4],
        [0, -3]
      ]
    },
    {
      code: "T1",
      color: "#ffe599",
      labelPos: [-21, -13],
      poly: [
        [-22.5, -32.4],
        [-23.5, -32.4],
        [-35, 3.1],
        [0, 1.5],
        [0, -3]
      ]
    },
    {
      code: "S",
      color: "#d9d2e9",
      labelPos: [-18, 12],
      poly: [
        [0, 40],
        [0, 33],
        [-1, 33],
        [-1, 24.5],
        [0, 24.5],
        [0, 1.5],
        [-35, 3.1],
        [-38, 12.4]
      ]
    }
  ];

  function computeCentroid(h2, ch4, c2h6, c2h4, c2h2) {
    // Order matching GAS_ANGLES: H2, C2H6, CH4, C2H4, C2H2
    const raw = [h2, c2h6, ch4, c2h4, c2h2];
    const total = raw[0] + raw[1] + raw[2] + raw[3] + raw[4];

    function calcFromPcts(pcts) {
      const xs = new Array(5);
      const ys = new Array(5);
      for (let i = 0; i < 5; i++) {
        xs[i] = pcts[i] * GAS_COS[i];
        ys[i] = pcts[i] * GAS_SIN[i];
      }
      let area2 = 0;
      let cx6a = 0;
      let cy6a = 0;
      for (let i = 0; i < 5; i++) {
        const j = (i + 1) % 5;
        const cross = xs[i] * ys[j] - xs[j] * ys[i];
        area2 += cross;
        cx6a += (xs[i] + xs[j]) * cross;
        cy6a += (ys[i] + ys[j]) * cross;
      }
      return { area2, cx6a, cy6a };
    }

    const pcts = raw.map((v) => (100 * v) / total);
    let res = calcFromPcts(pcts);

    if (Math.abs(res.area2) < 1e-9) {
      const eps = 1e-7 * total;
      const adj = raw.map((v) => v + eps);
      const adjTotal = total + 5 * eps;
      const adjPcts = adj.map((v) => (100 * v) / adjTotal);
      res = calcFromPcts(adjPcts);
    }

    const denom = 3 * res.area2;
    return [res.cx6a / denom, res.cy6a / denom];
  }

  function pointOnSegment(px, py, ax, ay, bx, by) {
    const cross = (px - ax) * (by - ay) - (py - ay) * (bx - ax);
    if (Math.abs(cross) > 1e-9) return false;
    const dot = (px - ax) * (bx - ax) + (py - ay) * (by - ay);
    if (dot < -1e-9) return false;
    const lenSq = (bx - ax) * (bx - ax) + (by - ay) * (by - ay);
    return dot <= lenSq + 1e-9;
  }

  function pointInPolygon(x, y, poly) {
    let inside = false;
    const n = poly.length;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const xi = poly[i][0];
      const yi = poly[i][1];
      const xj = poly[j][0];
      const yj = poly[j][1];

      if (pointOnSegment(x, y, xi, yi, xj, yj)) {
        return true;
      }
      const intersect =
        yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function classifyPoint(x, y) {
    for (let i = 0; i < ZONES.length; i++) {
      if (pointInPolygon(x, y, ZONES[i].poly)) {
        return ZONES[i].code;
      }
    }
    // Fallback to nearest zone label position if outside due to numerical edge
    let bestCode = "S";
    let bestDist = Infinity;
    for (let i = 0; i < ZONES.length; i++) {
      const dx = x - ZONES[i].labelPos[0];
      const dy = y - ZONES[i].labelPos[1];
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        bestDist = d;
        bestCode = ZONES[i].code;
      }
    }
    return bestCode;
  }

  function classify(h2, ch4, c2h6, c2h4, c2h2) {
    const [cx, cy] = computeCentroid(h2, ch4, c2h6, c2h4, c2h2);
    return classifyPoint(cx, cy);
  }

  function createEl(tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const key in attrs) {
      el.setAttribute(key, String(attrs[key]));
    }
    return el;
  }

  function render(svg, sample) {
    const SCALE = 5.5;
    const ORIGIN_X = 300;
    const ORIGIN_Y = 320;
    const toSvgX = (x) => ORIGIN_X + x * SCALE;
    const toSvgY = (y) => ORIGIN_Y - y * SCALE;

    // White background
    svg.appendChild(
      createEl("rect", {
        x: 0,
        y: 0,
        width: 600,
        height: 600,
        fill: "#ffffff"
      })
    );

    // Draw filled zones
    for (let i = 0; i < ZONES.length; i++) {
      const zone = ZONES[i];
      const points = zone.poly
        .map(([x, y]) => `${toSvgX(x).toFixed(2)},${toSvgY(y).toFixed(2)}`)
        .join(" ");
      svg.appendChild(
        createEl("polygon", {
          points,
          fill: zone.color,
          stroke: "#333333",
          "stroke-width": 1.2,
          "stroke-linejoin": "round"
        })
      );
    }

    // Draw outer pentagon border
    const outerPoints = OUTER_VERTICES.map(
      ([x, y]) => `${toSvgX(x).toFixed(2)},${toSvgY(y).toFixed(2)}`
    ).join(" ");
    svg.appendChild(
      createEl("polygon", {
        points: outerPoints,
        fill: "none",
        stroke: "#111111",
        "stroke-width": 2,
        "stroke-linejoin": "round"
      })
    );

    // Draw the five axes from origin to vertices
    for (let i = 0; i < OUTER_VERTICES.length; i++) {
      const [vx, vy] = OUTER_VERTICES[i];
      svg.appendChild(
        createEl("line", {
          x1: toSvgX(0),
          y1: toSvgY(0),
          x2: toSvgX(vx),
          y2: toSvgY(vy),
          stroke: "#444444",
          "stroke-width": 1,
          "stroke-dasharray": "4,3"
        })
      );
    }

    // Draw zone labels
    for (let i = 0; i < ZONES.length; i++) {
      const zone = ZONES[i];
      const [lx, ly] = zone.labelPos;
      const textEl = createEl("text", {
        x: toSvgX(lx),
        y: toSvgY(ly),
        "text-anchor": "middle",
        "dominant-baseline": "central",
        "font-family": "sans-serif",
        "font-size": zone.code === "PD" ? 10 : 14,
        "font-weight": "bold",
        fill: "#1a1a1a"
      });
      textEl.textContent = zone.code;
      svg.appendChild(textEl);
    }

    // Draw gas axis labels
    for (let i = 0; i < GAS_LABELS.length; i++) {
      const lbl = GAS_LABELS[i];
      const textEl = createEl("text", {
        x: toSvgX(lbl.x),
        y: toSvgY(lbl.y),
        "text-anchor": lbl.anchor,
        "dominant-baseline": lbl.baseline,
        "font-family": "sans-serif",
        "font-size": 15,
        "font-weight": "bold",
        fill: "#111111"
      });
      textEl.textContent = lbl.text;
      svg.appendChild(textEl);
    }

    // Plot sample point if provided
    if (sample) {
      const [cx, cy] = computeCentroid(
        sample.h2,
        sample.ch4,
        sample.c2h6,
        sample.c2h4,
        sample.c2h2
      );
      const sx = toSvgX(cx);
      const sy = toSvgY(cy);

      svg.appendChild(
        createEl("circle", {
          cx: sx,
          cy: sy,
          r: 8,
          fill: "none",
          stroke: "#111111",
          "stroke-width": 1.5
        })
      );
      svg.appendChild(
        createEl("circle", {
          cx: sx,
          cy: sy,
          r: 4.5,
          fill: "#111111",
          stroke: "#ffffff",
          "stroke-width": 1.5
        })
      );
    }
  }

  return { classify, render };
})();
