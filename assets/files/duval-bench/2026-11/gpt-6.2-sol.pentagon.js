const DuvalPentagon = (() => {
  const gases = ["H₂", "C₂H₆", "CH₄", "C₂H₄", "C₂H₂"];
  const directions = gases.map((_, index) => {
    const angle = 2 * Math.PI * index / gases.length;
    return [-Math.sin(angle), Math.cos(angle)];
  });

  const hydrogen = [0, 40];
  const ethane = [-38, 12.4];
  const methane = [-23.5, -32.4];
  const ethylene = [23.5, -32.4];
  const acetylene = [38, 12.4];
  const dischargeTip = [0, 1.5];
  const dischargeJunction = [4, -0.5];
  const dischargeRight = [32, -6.1];
  const thermalJunction = [0, -3];
  const thermalRight = [24.3, -30];
  const thermalLeft = [-6, -4];
  const thermalBottomRight = [2.5, -32.4];
  const thermalBottomLeft = [-11, -32.4];
  const strayGassingLeft = [-28.9, -15.8];

  const zones = [
    { code: "PD", fill: "#d8afe9", label: [-0.5, 28.75], points: [[0, 33], [-1, 33], [-1, 24.5], [0, 24.5]] },
    { code: "D1", fill: "#ffe287", label: [18, 16], points: [hydrogen, acetylene, dischargeRight, dischargeJunction, dischargeTip] },
    { code: "D2", fill: "#f6b77c", label: [21, -11], points: [dischargeJunction, dischargeRight, thermalRight, thermalJunction] },
    { code: "T3", fill: "#ef9695", label: [11, -22], points: [thermalJunction, thermalRight, ethylene, thermalBottomRight, thermalLeft] },
    { code: "T2", fill: "#f7d1a5", label: [-5, -25], points: [thermalLeft, thermalBottomRight, thermalBottomLeft] },
    { code: "T1", fill: "#c6def2", label: [-16, -24], points: [thermalLeft, thermalBottomLeft, methane, strayGassingLeft] },
    { code: "S", fill: "#bfe4bd", label: [-17, 7], points: [hydrogen, ethane, strayGassingLeft, thermalLeft, thermalJunction, dischargeJunction, dischargeTip] }
  ];

  function centroid(h2, ch4, c2h6, c2h4, c2h2) {
    const concentrations = [h2, c2h6, ch4, c2h4, c2h2];
    const maximum = Math.max(...concentrations);
    const ratios = concentrations.map(value => value / maximum);
    const total = ratios.reduce((sum, ratio) => sum + ratio, 0);
    const vertices = directions.map(([x, y], index) => {
      const percent = 100 * ratios[index] / total;
      return [x * percent, y * percent];
    });

    let combinedWeight = 0;
    let x = 0;
    let y = 0;
    for (let index = 0; index < vertices.length; index++) {
      const next = (index + 1) % vertices.length;
      // The equal angles make the products proportional to the triangle areas.
      const weight = ratios[index] * ratios[next];
      if (weight === 0) continue;
      combinedWeight += weight;
      const fraction = weight / combinedWeight;
      x += ((vertices[index][0] + vertices[next][0]) / 3 - x) * fraction;
      y += ((vertices[index][1] + vertices[next][1]) / 3 - y) * fraction;
    }
    if (combinedWeight > 0) return [x, y];

    // With zero area, use the centroid of the origin and the nonzero vertices.
    return vertices.reduce(([sumX, sumY], [vx, vy]) => [sumX + vx / 3, sumY + vy / 3], [0, 0]);
  }

  function contains(points, [x, y]) {
    const tolerance = 1e-8;
    let inside = false;
    for (let index = 0; index < points.length; index++) {
      const [ax, ay] = points[index];
      const [bx, by] = points[(index + 1) % points.length];
      const cross = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
      if (Math.abs(cross) <= tolerance &&
          x >= Math.min(ax, bx) - tolerance && x <= Math.max(ax, bx) + tolerance &&
          y >= Math.min(ay, by) - tolerance && y <= Math.max(ay, by) + tolerance) {
        return true;
      }
      if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) {
        inside = !inside;
      }
    }
    return inside;
  }

  function classify(h2, ch4, c2h6, c2h4, c2h2) {
    const point = centroid(h2, ch4, c2h6, c2h4, c2h2);
    return zones.find(zone => contains(zone.points, point))?.code ?? "S";
  }

  function render(svg, sample) {
    const namespace = "http://www.w3.org/2000/svg";
    const scale = 5.65;
    const center = [300, 308];
    const project = ([x, y]) => [center[0] + scale * x, center[1] - scale * y];

    function append(tag, attributes, content) {
      const element = document.createElementNS(namespace, tag);
      for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
      if (content !== undefined) element.textContent = content;
      svg.appendChild(element);
      return element;
    }

    function polygon(points, fill, width) {
      append("polygon", {
        points: points.map(point => project(point).join(",")).join(" "),
        fill,
        stroke: "#394451",
        "stroke-width": width,
        "stroke-linejoin": "round"
      });
    }

    function label(value, [x, y], size, attributes = {}) {
      append("text", {
        x, y,
        fill: "#192634",
        "font-family": "system-ui, sans-serif",
        "font-size": size,
        "font-weight": "600",
        "text-anchor": "middle",
        "dominant-baseline": "central",
        ...attributes
      }, value);
    }

    for (const zone of zones.slice(1)) polygon(zone.points, zone.fill, 1.2);
    polygon(zones[0].points, zones[0].fill, 1.2);

    const tips = [hydrogen, ethane, methane, ethylene, acetylene];
    tips.forEach((tip, index) => {
      const [x, y] = project(tip);
      append("line", {
        x1: center[0], y1: center[1], x2: x, y2: y,
        stroke: "#394451", "stroke-opacity": 0.45, "stroke-width": 1,
        "stroke-dasharray": "4 4"
      });
      const [dx, dy] = directions[index];
      label(gases[index], [x + 36 * dx, y - 25 * dy], 19);
    });
    polygon(tips, "none", 2);

    for (const zone of zones) {
      const position = project(zone.label);
      if (zone.code === "PD") {
        label(zone.code, position, 7.5, { transform: `rotate(-90 ${position.join(" ")})` });
      } else {
        label(zone.code, position, 18);
      }
    }

    if (sample) {
      const { h2, ch4, c2h6, c2h4, c2h2 } = sample;
      const [cx, cy] = project(centroid(h2, ch4, c2h6, c2h4, c2h2));
      const marker = append("circle", { cx, cy, r: 5.5, fill: "#182332", stroke: "#fff", "stroke-width": 2 });
      const title = document.createElementNS(namespace, "title");
      title.textContent = `Sample (${classify(h2, ch4, c2h6, c2h4, c2h2)})`;
      marker.appendChild(title);
    }
  }

  return { classify, render };
})();
