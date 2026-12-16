const DuvalTriangle5 = {
  classify(ch4, c2h4, c2h6) {
    const total = ch4 + c2h4 + c2h6;
    const ethylene = 100 * c2h4 / total;
    const ethane = 100 * c2h6 / total;
    if (ethylene <= 1 && ethane >= 2 && ethane <= 15) return "PD";
    if (ethylene < 10) return ethane <= 15 || ethane >= 54 ? "O" : "S";
    if (ethane <= 12) return ethylene <= 35 ? "T2-H" : "T3-H";
    if (ethane <= 14) return ethylene >= 49 ? "T3-H" : "C";
    if (ethylene >= 70) return "T3-H";
    return ethane < 30 ? "C" : "ND";
  },

  render(svg, sample) {
    function add(tag, attrs, content) {
      const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
      for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
      if (content !== undefined) el.textContent = content;
      svg.appendChild(el);
      return el;
    }

    // Coordinates are percentages of ethylene and ethane. Methane is the balance.
    const height = 250 * Math.sqrt(3);
    const point = ([e, a]) => [300 + 2.5 * (e - a), 48 + height * (e + a) / 100];
    const ink = "#182c3f";
    function line([x1, y1], [x2, y2], width = 1) {
      add("line", { x1, y1, x2, y2, stroke: ink, "stroke-width": width });
    }
    function label([x, y], content, size = 15, weight = 600) {
      add("text", {
        x, y, fill: ink, "font-family": "Arial, sans-serif",
        "font-size": size, "font-weight": weight,
        "text-anchor": "middle", "dominant-baseline": "central"
      }, content);
    }

    const zones = [
      ["PD", "#aa98ee", [[0,2],[1,2],[1,15],[0,15]], null],
      ["O", "#a9e3bd", [[0,0],[10,0],[10,15],[1,15],[1,2],[0,2]], [5.5,6]],
      ["S", "#a3d8f6", [[0,15],[10,15],[10,54],[0,54]], [5,33]],
      ["O", "#a9e3bd", [[0,54],[10,54],[10,90],[0,100]], [5,73]],
      ["T2-H", "#ffcb80", [[10,0],[35,0],[35,12],[10,12]], [22,6]],
      ["T3-H", "#f38f83", [[35,0],[100,0],[70,30],[70,14],[49,14],[49,12],[35,12]], [60,7]],
      ["C", "#f3a5c1", [[10,12],[49,12],[49,14],[70,14],[70,30],[10,30]], [35,21]],
      ["ND", "#e2e7ec", [[10,30],[70,30],[10,90]], [29,49]]
    ];
    for (const [, fill, polygon] of zones) {
      add("polygon", {
        points: polygon.map(point).join(" "), fill, stroke: ink,
        "stroke-width": 1.15, "stroke-linejoin": "round"
      });
    }

    // Each edge runs from zero to 100 percent for its gas.
    const top = point([0,0]), right = point([100,0]), left = point([0,100]);
    for (const [start, end] of [[left,top],[top,right],[right,left]]) {
      const dx = end[0] - start[0], dy = end[1] - start[1];
      for (let i = 1; i <= 10; i++) {
        const tick = d => [
          start[0] + dx * i / 10 + dy * d / 500,
          start[1] + dy * i / 10 - dx * d / 500
        ];
        line(tick(0), tick(6));
        label(tick(20), i * 10, 11, 400);
      }
    }
    label([300,16], "CH₄ (%)", 17);
    label([527,338], "C₂H₄ (%)", 17);
    label([300,523], "C₂H₆ (%)", 17);
    for (const [name, , , center] of zones) {
      if (center) label(point(center), name, name.length > 2 ? 13 : 15);
    }
    line([218,68], point([0.5,7]));
    label([202,68], "PD", 14);

    if (sample) {
      const { ch4, c2h4, c2h6 } = sample;
      const total = ch4 + c2h4 + c2h6;
      const [cx, cy] = point([100 * c2h4 / total, 100 * c2h6 / total]);
      add("circle", { cx, cy, r: 6, fill: ink, stroke: "white", "stroke-width": 2 });
      add("circle", { cx, cy, r: 2, fill: "white" });
    }
  }
};
