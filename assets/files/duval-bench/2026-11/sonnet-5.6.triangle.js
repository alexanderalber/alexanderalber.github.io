const DuvalTriangle = {
  classify(ch4, c2h4, c2h2) {
    const sum = ch4 + c2h4 + c2h2;
    // Rounding removes floating point noise at the zone boundaries.
    const pct = (v) => Math.round((100 * v / sum) * 1e9) / 1e9;
    const m = pct(ch4), e = pct(c2h4), a = pct(c2h2);
    if (m >= 98) return "PD";
    if (a < 4 && e < 20) return "T1";
    if (a < 4 && e < 50) return "T2";
    if (a < 15 && e >= 50) return "T3";
    if (a >= 13 && e < 23) return "D1";
    if (a >= 13 && e >= 23 && (e < 40 || a >= 29)) return "D2";
    return "DT";
  },

  render(svg, sample) {
    const NS = "http://www.w3.org/2000/svg";
    const TOP = [300, 65], LEFT = [75, 454.7], RIGHT = [525, 454.7];

    // Percentages (CH4, C2H4, C2H2) to SVG coordinates.
    const xy = (m, e, a) => [
      (m * TOP[0] + e * RIGHT[0] + a * LEFT[0]) / 100,
      (m * TOP[1] + e * RIGHT[1] + a * LEFT[1]) / 100
    ];

    const add = (tag, attrs, text) => {
      const el = document.createElementNS(NS, tag);
      for (const k in attrs) el.setAttribute(k, attrs[k]);
      if (text !== undefined) el.textContent = text;
      svg.appendChild(el);
      return el;
    };

    const label = (x, y, str, extra) => add("text", Object.assign({
      x: x, y: y, "text-anchor": "middle", "dominant-baseline": "middle",
      "font-family": "Arial, sans-serif", "font-size": 14, fill: "#111"
    }, extra || {}), str);

    const line = (p, q, extra) => add("line", Object.assign({
      x1: p[0], y1: p[1], x2: q[0], y2: q[1], stroke: "#222", "stroke-width": 1
    }, extra || {}));

    const zones = [
      ["PD", "#1f2937", [[100, 0, 0], [98, 2, 0], [98, 0, 2]]],
      ["T1", "#fde68a", [[98, 2, 0], [80, 20, 0], [76, 20, 4], [96, 0, 4], [98, 0, 2]]],
      ["T2", "#fbbf24", [[80, 20, 0], [50, 50, 0], [46, 50, 4], [76, 20, 4]]],
      ["T3", "#f97316", [[50, 50, 0], [0, 100, 0], [0, 85, 15], [35, 50, 15]]],
      ["D1", "#7dd3fc", [[87, 0, 13], [64, 23, 13], [0, 23, 77], [0, 0, 100]]],
      ["D2", "#60a5fa", [[64, 23, 13], [47, 40, 13], [31, 40, 29], [0, 71, 29], [0, 23, 77]]],
      ["DT", "#d8b4fe", [[96, 0, 4], [46, 50, 4], [35, 50, 15], [0, 85, 15], [0, 71, 29], [31, 40, 29], [47, 40, 13], [87, 0, 13]]]
    ];

    for (const z of zones) {
      add("polygon", {
        points: z[2].map((p) => xy(p[0], p[1], p[2]).join(",")).join(" "),
        fill: z[1], stroke: "#333", "stroke-width": 1, "stroke-linejoin": "round"
      });
    }

    add("polygon", {
      points: [TOP, RIGHT, LEFT].map((p) => p.join(",")).join(" "),
      fill: "none", stroke: "#111", "stroke-width": 1.5
    });

    const bold = { "font-size": 17, "font-weight": "bold" };
    const zoneLabel = (name, m, e, a) => {
      const p = xy(m, e, a);
      label(p[0], p[1], name, bold);
    };
    zoneLabel("T1", 87, 11, 2);
    zoneLabel("T2", 63, 35, 2);
    zoneLabel("T3", 19, 73, 8);
    zoneLabel("D1", 33, 11, 56);
    zoneLabel("D2", 22, 31, 47);
    zoneLabel("DT", 42, 30, 28);

    // PD is too small for an inside label.
    const pd = xy(99, 0.5, 0.5);
    line([pd[0] - 3, pd[1]], [255, 68], { stroke: "#555" });
    label(242, 67, "PD", bold);

    // Ticks follow the direction of the constant-value lines of each axis.
    const small = { "font-size": 11 };
    for (let v = 0; v <= 100; v += 20) {
      let p = xy(v, 0, 100 - v);
      line(p, [p[0] - 7, p[1]]);
      label(p[0] - 10, p[1], String(v), Object.assign({}, small, { "text-anchor": "end" }));

      p = xy(100 - v, v, 0);
      line(p, [p[0] + 3.5, p[1] - 6.06]);
      label(p[0] + 8, p[1] - 12, String(v), Object.assign({}, small, { "text-anchor": "start" }));

      p = xy(0, 100 - v, v);
      line(p, [p[0] + 3.5, p[1] + 6.06]);
      label(p[0] + 8, p[1] + 15, String(v), small);
    }

    const axis = { "font-size": 15, "font-weight": "bold" };
    label(132, 242, "% CH\u2084 \u2192", Object.assign({ transform: "rotate(-60 132 242)" }, axis));
    label(468, 242, "% C\u2082H\u2084 \u2192", Object.assign({ transform: "rotate(60 468 242)" }, axis));
    label(300, 500, "\u2190 % C\u2082H\u2082", axis);

    if (sample) {
      const sum = sample.ch4 + sample.c2h4 + sample.c2h2;
      if (sum > 0) {
        const p = xy(100 * sample.ch4 / sum, 100 * sample.c2h4 / sum, 100 * sample.c2h2 / sum);
        add("circle", { cx: p[0], cy: p[1], r: 7, fill: "#dc2626", stroke: "#fff", "stroke-width": 2.5 });
        add("circle", { cx: p[0], cy: p[1], r: 8.5, fill: "none", stroke: "#111", "stroke-width": 1 });
      }
    }
  }
};
