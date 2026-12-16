const DuvalTriangle5 = (() => {
  const namespace = 'http://www.w3.org/2000/svg';
  const vertices = [[300, 44], [545, 468], [55, 468]];

  // Polygon vertices are [ethylene, ethane] percentages.
  const zones = [
    { code: 'PD', fill: '#f6de7c', polygon: [[0, 0], [1, 0], [1, 2], [0, 2]], label: [0.5, 1] },
    { code: 'O', fill: '#aee0b6', polygon: [[1, 0], [10, 0], [10, 14], [0, 14], [0, 2], [1, 2]], label: [5, 7] },
    { code: 'S', fill: '#a9d8ed', polygon: [[0, 14], [10, 14], [10, 90], [0, 100]], label: [4, 49] },
    { code: 'T2', fill: '#f7be76', polygon: [[10, 0], [35, 0], [35, 12], [10, 12]], label: [22, 5] },
    { code: 'T3', fill: '#ee8d88', polygon: [[35, 0], [100, 0], [88, 12], [35, 12]], label: [61, 6] },
    { code: 'C', fill: '#cbb5df', polygon: [[10, 14], [10, 12], [88, 12], [10, 90]], label: [32, 34] }
  ];

  function percentages(ch4, c2h4, c2h6) {
    const largest = Math.max(ch4, c2h4, c2h6);
    const methane = ch4 / largest;
    const ethylene = c2h4 / largest;
    const ethane = c2h6 / largest;
    const total = methane + ethylene + ethane;
    return [100 * ethylene / total, 100 * ethane / total];
  }

  function locate(ethylene, ethane) {
    const methane = 100 - ethylene - ethane;
    return [0, 1].map(axis => (
      vertices[0][axis] * methane + vertices[1][axis] * ethylene + vertices[2][axis] * ethane
    ) / 100);
  }

  function draw(parent, tag, attributes, content) {
    const element = document.createElementNS(namespace, tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    if (content !== undefined) element.textContent = content;
    parent.appendChild(element);
    return element;
  }

  function line(parent, from, to, width = 1) {
    draw(parent, 'line', { x1: from[0], y1: from[1], x2: to[0], y2: to[1], stroke: '#273343', 'stroke-width': width });
  }

  function label(parent, point, value, size, attributes = {}) {
    draw(parent, 'text', {
      x: point[0], y: point[1], 'text-anchor': 'middle', 'dominant-baseline': 'central',
      'font-size': size, fill: '#172331', ...attributes
    }, value);
  }

  return {
    classify(ch4, c2h4, c2h6) {
      const [ethylene, ethane] = percentages(ch4, c2h4, c2h6);
      const tolerance = 1e-10;
      if (ethylene <= 1 + tolerance && ethane <= 2 + tolerance) return 'PD';
      if (ethylene < 10 - tolerance) return ethane >= 14 - tolerance ? 'S' : 'O';
      if (ethane > 12 + tolerance) return 'C';
      return ethylene >= 35 - tolerance ? 'T3' : 'T2';
    },

    render(svg, sample) {
      const group = draw(svg, 'g', { 'font-family': 'system-ui, sans-serif' });
      draw(group, 'title', {}, 'Duval Triangle 5');

      for (const { fill, polygon } of zones) {
        draw(group, 'polygon', {
          points: polygon.map(point => locate(...point).join(',')).join(' '),
          fill, stroke: '#273343', 'stroke-width': 1, 'stroke-linejoin': 'round'
        });
      }

      const axes = [
        { start: 2, end: 0, normal: [-Math.sqrt(3) / 2, -0.5], name: 'CH₄ (%)' },
        { start: 0, end: 1, normal: [Math.sqrt(3) / 2, -0.5], name: 'C₂H₄ (%)' },
        { start: 1, end: 2, normal: [0, 1], name: 'C₂H₆ (%)' }
      ];
      for (const { start, end, normal, name } of axes) {
        const from = vertices[start];
        const to = vertices[end];
        const axisPoint = (fraction, offset) => from.map((value, dimension) => (
          value + (to[dimension] - value) * fraction + normal[dimension] * offset
        ));
        line(group, from, to, 1.6);
        for (let percent = 0; percent <= 100; percent += 5) {
          const fraction = percent / 100;
          const major = percent % 10 === 0;
          line(group, axisPoint(fraction, 0), axisPoint(fraction, major ? 7 : 4));
          if (major) label(group, axisPoint(fraction, 17), percent, 10);
        }
        label(group, axisPoint(0.5, 39), name, 15, { 'font-weight': 600 });
      }

      for (const zone of zones) {
        const point = locate(...zone.label);
        if (zone.code === 'PD') {
          const callout = [242, 64];
          line(group, [255, 64], point);
          label(group, callout, zone.code, 13, { 'font-weight': 700 });
        } else {
          label(group, point, zone.code, 14, { 'font-weight': 700 });
        }
      }

      if (sample) {
        const { ch4, c2h4, c2h6 } = sample;
        const [cx, cy] = locate(...percentages(ch4, c2h4, c2h6));
        const marker = draw(group, 'circle', { cx, cy, r: 5.5, fill: '#172331', stroke: '#fff', 'stroke-width': 2 });
        draw(marker, 'title', {}, `Sample: CH₄ ${ch4} ppm, C₂H₄ ${c2h4} ppm, C₂H₆ ${c2h6} ppm`);
      }
    }
  };
})();
