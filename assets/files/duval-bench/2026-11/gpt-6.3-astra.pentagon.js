const DuvalPentagon = (() => {
  // Cartesian coordinates, with hydrogen at the top and ethane to its left.
  const gases = ["H₂", "C₂H₆", "CH₄", "C₂H₄", "C₂H₂"];
  const axes = gases.map((_, i) => {
    const angle = i * 2 * Math.PI / 5;
    return [-Math.sin(angle), Math.cos(angle)];
  });

  const zones = [
    ["PD", "#ffed99", [-0.5, 28.75],
      [[-1, 33], [0, 33], [0, 24.5], [-1, 24.5]]],
    ["S", "#a9dfbf", [-17, 15],
      [[-38, 12], [0, 40], [0, 33], [-1, 33], [-1, 24.5],
       [0, 24.5], [0, 1.5], [-35, 3]]],
    ["D1", "#b9dafe", [15, 17],
      [[0, 40], [38, 12], [32, -6], [4, 16], [0, 1.5]]],
    ["D2", "#c5b8ef", [17, -6],
      [[0, 1.5], [4, 16], [32, -6], [24, -30], [0, -3]]],
    ["T1", "#ffda91", [-20, -7],
      [[-35, 3], [0, 1.5], [0, -3], [-6, -4], [-11, -8],
       [-22.5, -32], [-23, -32]]],
    ["T2", "#ffa475", [-9, -23],
      [[-6, -4], [1, -32], [-22.5, -32], [-11, -8]]],
    ["T3", "#f58989", [7, -25],
      [[0, -3], [24, -30], [23, -32], [1, -32], [-6, -4]]]
  ];

  function centroid(h2, ch4, c2h6, c2h4, c2h2) {
    const ppm = [h2, c2h6, ch4, c2h4, c2h2];
    const max = Math.max(...ppm);
    const ratios = ppm.map(v => v / max);
    const total = ratios.reduce((a, b) => a + b);
    const points = axes.map(([x, y], i) => {
      const r = 100 * ratios[i] / total;
      return [x * r, y * r];
    });

    // Weight each triangle from the origin by twice its signed area.
    let area = 0, cx = 0, cy = 0;
    points.forEach(([x, y], i) => {
      const [u, v] = points[(i + 1) % points.length];
      const weight = x * v - y * u;
      area += weight;
      cx += (x + u) * weight;
      cy += (y + v) * weight;
    });
    if (area > 0) return [cx / (3 * area), cy / (3 * area)];

    // With no adjacent positive gases the polygon collapses. Use the
    // limiting centroid as equal traces are added on all empty axes.
    const result = [0, 0];
    points.forEach(([x, y], i) => {
      result[0] += x * ratios[i] / (3 * total);
      result[1] += y * ratios[i] / (3 * total);
    });
    return result;
  }

  function contains([x, y], polygon) {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const [a, b] = polygon[j], [c, d] = polygon[i];
      const cross = (x - a) * (d - b) - (y - b) * (c - a);
      if (Math.abs(cross) < 1e-9 &&
          (x - a) * (x - c) <= 1e-9 && (y - b) * (y - d) <= 1e-9) {
        return true;
      }
      if ((b > y) !== (d > y) && x < a + (y - b) * (c - a) / (d - b)) {
        inside = !inside;
      }
    }
    return inside;
  }

  return {
    classify(h2, ch4, c2h6, c2h4, c2h2) {
      const point = centroid(h2, ch4, c2h6, c2h4, c2h2);
      // On a shared boundary the first matching zone takes precedence.
      return zones.find(zone => contains(point, zone[3]))[0];
    },

    render(svg, sample) {
      function add(tag, attributes, text) {
        const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
        for (const [key, value] of Object.entries(attributes)) {
          node.setAttribute(key, value);
        }
        if (text !== undefined) node.textContent = text;
        svg.appendChild(node);
        return node;
      }
      const screen = ([x, y]) => [300 + x * 6.35, 320 - y * 6.35];
      function label(text, x, y, size) {
        add("text", {
          x, y, "text-anchor": "middle", "dominant-baseline": "central",
          "font-family": "Arial, sans-serif", "font-size": size,
          "font-weight": 600, fill: "#172438"
        }, text);
      }
      for (const [, fill, , polygon] of zones) {
        add("polygon", {
          points: polygon.map(screen).join(" "), fill,
          stroke: "#354357", "stroke-width": 1.4, "stroke-linejoin": "round"
        });
      }
      axes.forEach(([dx, dy], i) => {
        const [x, y] = screen([40 * dx, 40 * dy]);
        add("line", {
          x1: 300, y1: 320, x2: x, y2: y, stroke: "#26374c",
          "stroke-opacity": 0.55, "stroke-dasharray": "5 5"
        });
        label(gases[i], x + 24 * dx, y - 33, 19);
        if (dy < 0) svg.lastChild.setAttribute("y", y + 29);
      });
      for (const [code, , position] of zones) {
        const [x, y] = screen(position);
        if (code === "PD") {
          add("line", { x1: x, y1: y, x2: x - 19, y2: y, stroke: "#172438" });
          label(code, x - 35, y, 15);
        } else {
          label(code, x, y, 20);
        }
      }
      if (sample) {
        const { h2, ch4, c2h6, c2h4, c2h2 } = sample;
        const [cx, cy] = screen(centroid(h2, ch4, c2h6, c2h4, c2h2));
        add("circle", { cx, cy, r: 7, fill: "#101827", stroke: "white", "stroke-width": 2.5 });
      }
    }
  };
})();
