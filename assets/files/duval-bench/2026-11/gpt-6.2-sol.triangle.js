const DuvalTriangle = (() => {
  const namespace = 'http://www.w3.org/2000/svg';
  const zones = [
    { code: 'PD', color: '#adc9eb', points: [[0, 0], [2, 0], [0, 2]] },
    { code: 'T1', color: '#f8e394', points: [[2, 0], [20, 0], [20, 4], [0, 4], [0, 2]], label: [10, 2] },
    { code: 'T2', color: '#fac386', points: [[20, 0], [50, 0], [50, 4], [20, 4]], label: [35, 2] },
    { code: 'T3', color: '#ed978a', points: [[50, 0], [100, 0], [85, 15], [50, 15]], label: [68, 7] },
    { code: 'D1', color: '#96c8be', points: [[0, 13], [23, 13], [23, 77], [0, 100]], label: [11, 47] },
    { code: 'D2', color: '#afadd9', points: [[23, 13], [40, 13], [40, 29], [71, 29], [23, 77]], label: [42, 44] },
    { code: 'DT', color: '#d8d1b3', points: [[0, 4], [50, 4], [50, 15], [85, 15], [71, 29], [40, 29], [40, 13], [0, 13]], label: [27, 8.5] },
  ];

  function percentages(ch4, c2h4, c2h2) {
    let total = ch4 + c2h4 + c2h2;
    if (!Number.isFinite(total)) {
      const scale = Math.max(ch4, c2h4, c2h2);
      ch4 /= scale;
      c2h4 /= scale;
      c2h2 /= scale;
      total = ch4 + c2h4 + c2h2;
    }
    return [100 * (ch4 / total), 100 * (c2h4 / total), 100 * (c2h2 / total)];
  }

  // The vertices are methane at the top, ethylene at the right and acetylene at the left.
  function project(ethylene, acetylene) {
    return [300 + 2.34 * (ethylene - acetylene), 42 + 4.05 * (ethylene + acetylene)];
  }

  function append(parent, tag, attributes, content) {
    const element = document.createElementNS(namespace, tag);
    for (const [name, value] of Object.entries(attributes)) {
      element.setAttribute(name, value);
    }
    if (content !== undefined) element.textContent = content;
    parent.appendChild(element);
    return element;
  }

  function drawLine(parent, x1, y1, x2, y2, attributes = {}) {
    append(parent, 'line', { x1, y1, x2, y2, ...attributes });
  }

  return {
    classify(ch4, c2h4, c2h2) {
      const [methane, ethylene, acetylene] = percentages(ch4, c2h4, c2h2);
      const tolerance = 1e-10;
      if (methane >= 98 - tolerance) return 'PD';
      if (ethylene >= 50 - tolerance && acetylene <= 15 + tolerance) return 'T3';
      if (acetylene <= 4 + tolerance) return ethylene <= 20 + tolerance ? 'T1' : 'T2';
      if (acetylene >= 13 - tolerance) {
        if (ethylene <= 23 + tolerance) return 'D1';
        if (acetylene >= 29 - tolerance || ethylene <= 40 + tolerance) return 'D2';
      }
      return 'DT';
    },

    render(svg, sample) {
      const ink = '#222b36';
      const drawing = append(svg, 'g', { 'font-family': 'system-ui, sans-serif', fill: ink });
      for (const { code, color, points } of zones) {
        const polygon = append(drawing, 'polygon', {
          points: points.map(point => project(...point).join(',')).join(' '),
          fill: color,
          stroke: ink,
          'stroke-width': 1,
          'stroke-linejoin': 'round',
        });
        append(polygon, 'title', {}, code);
      }

      for (const { code, label } of zones) {
        if (!label) continue;
        const [x, y] = project(...label);
        append(drawing, 'text', {
          x, y, 'text-anchor': 'middle', 'dominant-baseline': 'central',
          'font-size': code === 'T1' || code === 'T2' ? 12 : 15, 'font-weight': 700,
        }, code);
      }

      drawLine(drawing, 300, 47, 329, 30, { stroke: ink });
      append(drawing, 'text', { x: 334, y: 33, 'font-size': 13, 'font-weight': 700 }, 'PD');

      const axes = [
        { name: 'CH₄ (%)', at: value => project(0, 100 - value), normal: [-0.866, -0.5], angle: -60 },
        { name: 'C₂H₄ (%)', at: value => project(value, 0), normal: [0.866, -0.5], angle: 60 },
        { name: 'C₂H₂ (%)', at: value => project(100 - value, value), normal: [0, 1], angle: 0 },
      ];
      for (const { name, at, normal: [nx, ny], angle } of axes) {
        drawLine(drawing, ...at(0), ...at(100), { stroke: ink, 'stroke-width': 1.4 });
        for (let value = 0; value <= 100; value += 10) {
          const [x, y] = at(value);
          drawLine(drawing, x, y, x + nx * 6, y + ny * 6, { stroke: ink });
          // Each corner is marked by the 100% label of its pure gas.
          if (value === 0) continue;
          append(drawing, 'text', {
            x: x + nx * 16, y: y + ny * 16,
            'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': 11,
          }, String(value));
        }
        const [mx, my] = at(50);
        const x = mx + nx * 39;
        const y = my + ny * 39;
        append(drawing, 'text', {
          x, y, transform: `rotate(${angle} ${x} ${y})`,
          'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': 15, 'font-weight': 600,
        }, name);
      }

      if (sample) {
        const { ch4, c2h4, c2h2 } = sample;
        const [, ethylene, acetylene] = percentages(ch4, c2h4, c2h2);
        const [cx, cy] = project(ethylene, acetylene);
        const marker = append(drawing, 'circle', {
          cx, cy, r: 5.5, fill: ink, stroke: '#fff', 'stroke-width': 2,
        });
        append(marker, 'title', {}, `Sample — CH₄ ${ch4} ppm, C₂H₄ ${c2h4} ppm, C₂H₂ ${c2h2} ppm`);
      }
    },
  };
})();
