const DuvalTriangle5 = (() => {
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const SIDE = 420;
  const HEIGHT = (SIDE * Math.sqrt(3)) / 2;
  const TOP = { x: 300, y: 455 - HEIGHT };
  const RIGHT = { x: 510, y: 455 };
  const LEFT = { x: 90, y: 455 };

  const ZONES = [
    {
      code: 'O',
      fill: '#bbf7d0',
      points: [
        [46, 0, 54],
        [36, 10, 54],
        [0, 10, 90],
        [0, 0, 100]
      ],
      labelAt: [18, 5, 77]
    },
    {
      code: 'S',
      fill: '#bae6fd',
      points: [
        [86, 0, 14],
        [76, 10, 14],
        [36, 10, 54],
        [46, 0, 54]
      ],
      labelAt: [61, 5, 34]
    },
    {
      code: 'O',
      fill: '#bbf7d0',
      points: [
        [100, 0, 0],
        [90, 10, 0],
        [76, 10, 14],
        [85, 1, 14],
        [97, 1, 2],
        [98, 0, 2]
      ],
      labelAt: [88, 6, 6]
    },
    {
      code: 'PD',
      fill: '#c084fc',
      points: [
        [98, 0, 2],
        [97, 1, 2],
        [85, 1, 14],
        [86, 0, 14]
      ],
      labelAt: null
    },
    {
      code: 'T2',
      fill: '#fdba74',
      points: [
        [90, 10, 0],
        [65, 35, 0],
        [53, 35, 12],
        [78, 10, 12]
      ],
      labelAt: [71.5, 22.5, 6]
    },
    {
      code: 'T3',
      fill: '#fca5a5',
      points: [
        [65, 35, 0],
        [0, 100, 0],
        [0, 70, 30],
        [18, 70, 12],
        [53, 35, 12]
      ],
      labelAt: [18, 76, 6]
    },
    {
      code: 'C',
      fill: '#fde68a',
      points: [
        [78, 10, 12],
        [18, 70, 12],
        [12, 70, 18],
        [12, 10, 78]
      ],
      labelAt: [40, 35, 25]
    },
    {
      code: 'ND',
      fill: '#e5e7eb',
      points: [
        [12, 10, 78],
        [12, 70, 18],
        [0, 70, 30],
        [0, 10, 90]
      ],
      labelAt: [6, 40, 54]
    }
  ];

  function toPercent(ch4, c2h4, c2h6) {
    const sum = ch4 + c2h4 + c2h6;
    return {
      ch4: (ch4 / sum) * 100,
      c2h4: (c2h4 / sum) * 100,
      c2h6: (c2h6 / sum) * 100
    };
  }

  function toXY(pCh4, pC2h4, pC2h6) {
    const a = pCh4 / 100;
    const b = pC2h4 / 100;
    const c = pC2h6 / 100;
    return {
      x: a * TOP.x + b * RIGHT.x + c * LEFT.x,
      y: a * TOP.y + b * RIGHT.y + c * LEFT.y
    };
  }

  function classify(ch4, c2h4, c2h6) {
    const p = toPercent(ch4, c2h4, c2h6);
    if (p.c2h4 <= 10) {
      if (p.c2h6 >= 54) {
        return 'O';
      }
      if (p.c2h6 > 14) {
        return 'S';
      }
      if (p.c2h4 <= 1 && p.c2h6 >= 2) {
        return 'PD';
      }
      return 'O';
    }
    if (p.c2h6 <= 12) {
      return p.c2h4 <= 35 ? 'T2' : 'T3';
    }
    if (p.c2h4 > 70) {
      return 'T3';
    }
    if (p.ch4 < 12) {
      return 'ND';
    }
    return 'C';
  }

  function createEl(tag, attrs, text) {
    const el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      const keys = Object.keys(attrs);
      for (let i = 0; i < keys.length; i++) {
        el.setAttribute(keys[i], String(attrs[keys[i]]));
      }
    }
    if (text !== undefined && text !== null) {
      el.textContent = String(text);
    }
    return el;
  }

  function createGasAxisTitle(parts, x, y, rotateDeg) {
    const text = createEl('text', {
      x: x.toFixed(2),
      y: y.toFixed(2),
      'text-anchor': 'middle',
      'dominant-baseline': 'middle',
      'font-family': 'sans-serif',
      'font-size': '14',
      'font-weight': 'bold',
      fill: '#111827',
      transform: rotateDeg ? `rotate(${rotateDeg} ${x.toFixed(2)} ${y.toFixed(2)})` : ''
    });
    if (!rotateDeg) {
      text.removeAttribute('transform');
    }
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (part.sub) {
        text.appendChild(
          createEl(
            'tspan',
            {
              dy: '3',
              'font-size': '10'
            },
            part.text
          )
        );
      } else {
        text.appendChild(
          createEl(
            'tspan',
            {
              dy: i > 0 && parts[i - 1].sub ? '-3' : '0'
            },
            part.text
          )
        );
      }
    }
    return text;
  }

  function render(svg, sample) {
    while (svg.firstChild) {
      svg.removeChild(svg.firstChild);
    }

    const fontStyle = 'sans-serif';

    // Title
    svg.appendChild(
      createEl(
        'text',
        {
          x: '300',
          y: '34',
          'text-anchor': 'middle',
          'font-family': fontStyle,
          'font-size': '18',
          'font-weight': 'bold',
          fill: '#111827'
        },
        'Duval Triangle 5'
      )
    );

    // Draw filled zones
    const zonesGroup = createEl('g');
    for (let i = 0; i < ZONES.length; i++) {
      const z = ZONES[i];
      const pts = z.points
        .map((pt) => {
          const xy = toXY(pt[0], pt[1], pt[2]);
          return `${xy.x.toFixed(2)},${xy.y.toFixed(2)}`;
        })
        .join(' ');
      zonesGroup.appendChild(
        createEl('polygon', {
          points: pts,
          fill: z.fill,
          stroke: '#374151',
          'stroke-width': '1',
          'stroke-linejoin': 'round'
        })
      );
    }
    svg.appendChild(zonesGroup);

    // Outer triangle border
    svg.appendChild(
      createEl('polygon', {
        points: `${TOP.x.toFixed(2)},${TOP.y.toFixed(2)} ${RIGHT.x.toFixed(2)},${RIGHT.y.toFixed(2)} ${LEFT.x.toFixed(2)},${LEFT.y.toFixed(2)}`,
        fill: 'none',
        stroke: '#111827',
        'stroke-width': '1.75',
        'stroke-linejoin': 'round'
      })
    );

    // Zone labels
    const labelsGroup = createEl('g');
    for (let i = 0; i < ZONES.length; i++) {
      const z = ZONES[i];
      if (!z.labelAt) {
        continue;
      }
      const pos = toXY(z.labelAt[0], z.labelAt[1], z.labelAt[2]);
      labelsGroup.appendChild(
        createEl(
          'text',
          {
            x: pos.x.toFixed(2),
            y: pos.y.toFixed(2),
            'text-anchor': 'middle',
            'dominant-baseline': 'middle',
            'font-family': fontStyle,
            'font-size': '13',
            'font-weight': 'bold',
            fill: '#111827'
          },
          z.code
        )
      );
    }

    // PD leader line and external label
    const pdCenter = toXY(91.5, 0.5, 8);
    labelsGroup.appendChild(
      createEl('line', {
        x1: '256',
        y1: '104',
        x2: pdCenter.x.toFixed(2),
        y2: pdCenter.y.toFixed(2),
        stroke: '#111827',
        'stroke-width': '1'
      })
    );
    labelsGroup.appendChild(
      createEl(
        'text',
        {
          x: '244',
          y: '102',
          'text-anchor': 'end',
          'dominant-baseline': 'middle',
          'font-family': fontStyle,
          'font-size': '12',
          'font-weight': 'bold',
          fill: '#111827'
        },
        'PD'
      )
    );
    svg.appendChild(labelsGroup);

    // Axis ticks and tick labels (10 to 90)
    const ticksGroup = createEl('g');
    const tickLen = 7;
    const cos60 = 0.5;
    const sin60 = Math.sqrt(3) / 2;

    for (let v = 10; v <= 90; v += 10) {
      // Left axis (% CH4): 0 at bottom-left, 100 at top
      const pL = toXY(v, 0, 100 - v);
      ticksGroup.appendChild(
        createEl('line', {
          x1: pL.x.toFixed(2),
          y1: pL.y.toFixed(2),
          x2: (pL.x - tickLen).toFixed(2),
          y2: pL.y.toFixed(2),
          stroke: '#111827',
          'stroke-width': '1.2'
        })
      );
      ticksGroup.appendChild(
        createEl(
          'text',
          {
            x: (pL.x - tickLen - 4).toFixed(2),
            y: pL.y.toFixed(2),
            'text-anchor': 'end',
            'dominant-baseline': 'middle',
            'font-family': fontStyle,
            'font-size': '11',
            fill: '#374151'
          },
          String(v)
        )
      );

      // Right axis (% C2H4): 0 at top, 100 at bottom-right
      const pR = toXY(100 - v, v, 0);
      const rDx = tickLen * cos60;
      const rDy = -tickLen * sin60;
      ticksGroup.appendChild(
        createEl('line', {
          x1: pR.x.toFixed(2),
          y1: pR.y.toFixed(2),
          x2: (pR.x + rDx).toFixed(2),
          y2: (pR.y + rDy).toFixed(2),
          stroke: '#111827',
          'stroke-width': '1.2'
        })
      );
      ticksGroup.appendChild(
        createEl(
          'text',
          {
            x: (pR.x + rDx + 4).toFixed(2),
            y: (pR.y + rDy - 2).toFixed(2),
            'text-anchor': 'start',
            'dominant-baseline': 'middle',
            'font-family': fontStyle,
            'font-size': '11',
            fill: '#374151'
          },
          String(v)
        )
      );

      // Bottom axis (% C2H6): 0 at bottom-right, 100 at bottom-left
      const pB = toXY(0, 100 - v, v);
      const bDx = tickLen * cos60;
      const bDy = tickLen * sin60;
      ticksGroup.appendChild(
        createEl('line', {
          x1: pB.x.toFixed(2),
          y1: pB.y.toFixed(2),
          x2: (pB.x + bDx).toFixed(2),
          y2: (pB.y + bDy).toFixed(2),
          stroke: '#111827',
          'stroke-width': '1.2'
        })
      );
      ticksGroup.appendChild(
        createEl(
          'text',
          {
            x: (pB.x + bDx + 3).toFixed(2),
            y: (pB.y + bDy + 9).toFixed(2),
            'text-anchor': 'middle',
            'dominant-baseline': 'middle',
            'font-family': fontStyle,
            'font-size': '11',
            fill: '#374151'
          },
          String(v)
        )
      );
    }
    svg.appendChild(ticksGroup);

    // Axis titles (with directional arrows)
    const midLeft = toXY(50, 0, 50);
    svg.appendChild(
      createGasAxisTitle(
        [
          { text: '% CH', sub: false },
          { text: '4', sub: true },
          { text: '  \u2192', sub: false }
        ],
        midLeft.x - 48,
        midLeft.y - 24,
        -60
      )
    );

    const midRight = toXY(50, 50, 0);
    svg.appendChild(
      createGasAxisTitle(
        [
          { text: '% C', sub: false },
          { text: '2', sub: true },
          { text: 'H', sub: false },
          { text: '4', sub: true },
          { text: '  \u2192', sub: false }
        ],
        midRight.x + 48,
        midRight.y - 24,
        60
      )
    );

    const midBottom = toXY(0, 50, 50);
    svg.appendChild(
      createGasAxisTitle(
        [
          { text: '\u2190  % C', sub: false },
          { text: '2', sub: true },
          { text: 'H', sub: false },
          { text: '6', sub: true }
        ],
        midBottom.x,
        midBottom.y + 48,
        0
      )
    );

    // Sample point marker
    if (sample && sample.ch4 + sample.c2h4 + sample.c2h6 > 0) {
      const p = toPercent(sample.ch4, sample.c2h4, sample.c2h6);
      const pos = toXY(p.ch4, p.c2h4, p.c2h6);
      const zone = classify(sample.ch4, sample.c2h4, sample.c2h6);

      svg.appendChild(
        createEl(
          'text',
          {
            x: '300',
            y: '54',
            'text-anchor': 'middle',
            'font-family': fontStyle,
            'font-size': '12',
            fill: '#374151'
          },
          `Zone: ${zone}  (CH\u2084: ${p.ch4.toFixed(1)}%, C\u2082H\u2084: ${p.c2h4.toFixed(1)}%, C\u2082H\u2086: ${p.c2h6.toFixed(1)}%)`
        )
      );

      const markerGroup = createEl('g');
      markerGroup.appendChild(
        createEl('circle', {
          cx: pos.x.toFixed(2),
          cy: pos.y.toFixed(2),
          r: '7',
          fill: 'none',
          stroke: '#ffffff',
          'stroke-width': '3'
        })
      );
      markerGroup.appendChild(
        createEl('circle', {
          cx: pos.x.toFixed(2),
          cy: pos.y.toFixed(2),
          r: '5',
          fill: '#111827',
          stroke: '#ffffff',
          'stroke-width': '1.5'
        })
      );
      svg.appendChild(markerGroup);
    }
  }

  return {
    classify,
    render
  };
})();
