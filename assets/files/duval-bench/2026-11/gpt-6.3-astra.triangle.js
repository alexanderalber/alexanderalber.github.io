const DuvalTriangle = {
  classify(ch4, c2h4, c2h2) {
    const total = ch4 + c2h4 + c2h2;
    const e = 100 * c2h4 / total;
    const a = 100 * c2h2 / total;

    // On shared edges, give the higher gas threshold its inclusive limit.
    if (100 * ch4 / total >= 98) return "PD";
    if (a >= 13 && e < 23) return "D1";
    if (a >= 29 || (a >= 13 && e < 40)) return "D2";
    if (e >= 50 && a < 15) return "T3";
    if (a < 4) return e < 20 ? "T1" : "T2";
    return "DT";
  },

  render(svg, sample) {
    const ns = "http://www.w3.org/2000/svg";
    function add(parent, name, attrs, value) {
      const el = document.createElementNS(ns, name);
      for (const [key, val] of Object.entries(attrs)) el.setAttribute(key, val);
      if (value !== undefined) el.textContent = value;
      parent.appendChild(el);
      return el;
    }

    // Coordinates are ethylene and acetylene percentages. Methane is the remainder.
    const height = 250 * Math.sqrt(3);
    const point = (e, a) => [300 + 2.5 * (e - a), 464 - height * (1 - (e + a) / 100)];
    const points = pairs => pairs.map(pair => point(...pair).join(",")).join(" ");
    const root = add(svg, "g", {
      "font-family": "system-ui, sans-serif", "text-anchor": "middle",
      "dominant-baseline": "central", fill: "#142c3d", "stroke-linejoin": "round"
    });
    const line = ([x1, y1], [x2, y2], attrs = {}) =>
      add(root, "line", { x1, y1, x2, y2, stroke: "#253b4c", ...attrs });
    const label = ([x, y], value, size, attrs = {}) =>
      add(root, "text", { x, y, "font-size": size, ...attrs }, value);

    const zones = [
      ["D1", "#98d6ef", [[0,100],[23,77],[23,13],[0,13]], [11,51]],
      ["D2", "#a9b5ed", [[23,77],[71,29],[40,29],[40,13],[23,13]], [35,42]],
      ["DT", "#d9c2ee", [[0,4],[0,13],[40,13],[40,29],[71,29],[85,15],[50,15],[50,4]], [54,22]],
      ["T3", "#f79a88", [[50,0],[100,0],[85,15],[50,15]], [70,7]],
      ["T2", "#ffc270", [[20,0],[50,0],[50,4],[20,4]], [35,2]],
      ["T1", "#ffe795", [[2,0],[20,0],[20,4],[0,4],[0,2]], [11,2]],
      ["PD", "#6bc6a3", [[0,0],[2,0],[0,2]], [0.65,0.65]]
    ];
    for (const [code, fill, vertices] of zones) {
      const polygon = add(root, "polygon", {
        points: points(vertices), fill, stroke: "#263c50", "stroke-width": 1.15
      });
      add(polygon, "title", {}, code);
    }

    // Each axis runs toward the vertex where its gas reaches 100%.
    const top = point(0, 0), left = point(0, 100), right = point(100, 0);
    for (const [start, end, name, angle] of [
      [left, top, "CH₄ (%) →", -60],
      [top, right, "C₂H₄ (%) →", 60],
      [right, left, "← C₂H₂ (%)", 0]
    ]) {
      const dx = (end[0] - start[0]) / 500;
      const dy = (end[1] - start[1]) / 500;
      const at = (pct, offset) => [
        start[0] + 5 * pct * dx + offset * dy,
        start[1] + 5 * pct * dy - offset * dx
      ];
      for (let pct = 0; pct <= 100; pct += 5) {
        const major = pct % 10 === 0;
        line(at(pct, 0), at(pct, major ? 7 : 4));
        if (major) label(at(pct, 21), pct, 12);
      }
      const [x, y] = at(50, 49);
      label([x, y], name, 16, {
        "font-weight": 600, transform: "rotate(" + angle + " " + x + " " + y + ")"
      });
    }

    for (const [code, , , center] of zones) {
      const pos = point(...center);
      if (code === "PD") {
        line(pos, [349, 36]);
        label([366, 36], code, 14, { "font-weight": 700 });
      } else {
        const narrow = code === "T1" || code === "T2";
        label(pos, code, narrow ? 12 : 18, {
          "font-weight": 700,
          transform: narrow ? "rotate(60 " + pos.join(" ") + ")" : "none"
        });
      }
    }

    if (sample != null) {
      const { ch4, c2h4, c2h2 } = sample;
      const total = ch4 + c2h4 + c2h2;
      const [cx, cy] = point(100 * c2h4 / total, 100 * c2h2 / total);
      const marker = add(root, "circle", {
        cx, cy, r: 6, fill: "#101927", stroke: "white", "stroke-width": 2.5
      });
      add(marker, "title", {}, "Sample · " + DuvalTriangle.classify(ch4, c2h4, c2h2));
    }
  }
};
