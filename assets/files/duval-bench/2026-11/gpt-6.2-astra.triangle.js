const DuvalTriangle = {
  classify(ch4, c2h4, c2h2) {
    const scale = Math.max(ch4, c2h4, c2h2);
    const total = ch4 / scale + c2h4 / scale + c2h2 / scale;
    const ethylene = 100 * (c2h4 / scale) / total;
    const acetylene = 100 * (c2h2 / scale) / total;
    // At a shared boundary, use the zone whose lower limit is reached.
    const atLeast = (value, limit) => value >= limit - 1e-12;
    if (atLeast(100 - ethylene - acetylene, 98)) return 'PD';
    if (atLeast(acetylene, 13)) {
      if (!atLeast(ethylene, 23)) return 'D1';
      if (!atLeast(ethylene, 40) || atLeast(acetylene, 29)) return 'D2';
    }
    if (atLeast(ethylene, 50) && !atLeast(acetylene, 15)) return 'T3';
    if (!atLeast(acetylene, 4)) return atLeast(ethylene, 20) ? 'T2' : 'T1';
    return 'DT';
  },

  render(svg, sample) {
    const add = (tag, attrs, content) => {
      const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
      for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
      if (content !== undefined) el.textContent = content;
      svg.appendChild(el);
      return el;
    };
    // Coordinates in the zone table are [ethylene %, acetylene %].
    const point = ([e, a]) => [300 + 2.45 * (e - a), 38 + 4.24 * (e + a)];
    const line = ([x1, y1], [x2, y2]) => add('line', {
      x1, y1, x2, y2, stroke: '#222', 'stroke-width': 1
    });
    const label = (x, y, value, attrs = {}) => add('text', {
      x, y, 'font-family': 'sans-serif', 'font-size': 14, 'text-anchor': 'middle',
      'dominant-baseline': 'central', fill: '#171717', ...attrs
    }, value);
    const zones = [
      ['PD', '#eee8ba', [[0,0],[2,0],[0,2]], null],
      ['T1', '#fff2a1', [[2,0],[20,0],[20,4],[0,4],[0,2]], [13,2]],
      ['T2', '#ffc376', [[20,0],[50,0],[50,4],[20,4]], [35,2]],
      ['T3', '#f69488', [[50,0],[100,0],[85,15],[50,15]], [67,7]],
      ['D1', '#b6d6f5', [[0,13],[23,13],[23,77],[0,100]], [10,55]],
      ['D2', '#9ec5c8', [[23,13],[40,13],[40,29],[71,29],[23,77]], [36,42]],
      ['DT', '#cdbbea', [[0,4],[50,4],[50,15],[85,15],[71,29],[40,29],[40,13],[0,13]], [28,8.5]]
    ];
    for (const [, fill, corners] of zones) {
      add('polygon', { points: corners.map(p => point(p).join(',')).join(' '),
        fill, stroke: '#424242', 'stroke-width': 1 });
    }
    for (const [code,,, position] of zones) {
      if (position) label(...point(position), code, { 'font-size': 12, 'font-weight': 'bold' });
    }
    line(point([0.6,0.6]), [323,29]);
    label(337,26,'PD');
    for (let t = 0; t <= 100; t += 10) {
      const tick = (p, dx, dy, tx, ty) => {
        const [x,y] = point(p);
        line([x,y],[x+dx,y+dy]);
        label(x+tx,y+ty,t, { 'font-size': 10 });
      };
      tick([0,100-t], -5,-3,-17,-5);
      tick([t,0], 5,-3,17,-5);
      tick([100-t,t], 0,6,0,17);
    }
    label(135,242,'CH₄ (%)', { transform: 'rotate(-60 135 242)' });
    label(465,242,'C₂H₄ (%)', { transform: 'rotate(60 465 242)' });
    label(300,507,'C₂H₂ (%)');
    if (sample) {
      const { ch4, c2h4, c2h2 } = sample;
      const scale = Math.max(ch4, c2h4, c2h2);
      const total = ch4 / scale + c2h4 / scale + c2h2 / scale;
      const [cx,cy] = point([100*(c2h4/scale)/total,100*(c2h2/scale)/total]);
      add('circle', { cx, cy, r: 5, fill: '#111', stroke: 'white', 'stroke-width': 2 });
    }
  }
};
