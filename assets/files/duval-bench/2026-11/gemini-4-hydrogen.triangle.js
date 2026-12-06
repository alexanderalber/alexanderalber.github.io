const DuvalTriangle = (() => {
  const SVG_NS = "http://www.w3.org/2000/svg";

  const V_CH4 = { x: 300, y: 65 };
  const V_C2H4 = { x: 510, y: 65 + 420 * Math.sqrt(3) / 2 };
  const V_C2H2 = { x: 90, y: 65 + 420 * Math.sqrt(3) / 2 };

  function toPercentages(ch4, c2h4, c2h2) {
    const sum = ch4 + c2h4 + c2h2;
    return {
      pCH4: (ch4 / sum) * 100,
      pC2H4: (c2h4 / sum) * 100,
      pC2H2: (c2h2 / sum) * 100
    };
  }

  function classify(ch4, c2h4, c2h2) {
    const { pCH4, pC2H4, pC2H2 } = toPercentages(ch4, c2h4, c2h2);

    if (pCH4 >= 98) return "PD";
    if (pC2H2 < 4) {
      if (pC2H4 < 20) return "T1";
      if (pC2H4 < 50) return "T2";
      return "T3";
    }
    if (pC2H2 < 15 && pC2H4 >= 50) return "T3";
    if (pC2H2 >= 13 && pC2H4 < 23) return "D1";
    if ((pC2H2 >= 13 && pC2H4 >= 23 && pC2H4 < 40) || (pC2H2 >= 29 && pC2H4 >= 40)) {
      return "D2";
    }
    return "DT";
  }

  function toXY(pCH4, pC2H4, pC2H2) {
    const a = pCH4 / 100;
    const b = pC2H4 / 100;
    const c = pC2H2 / 100;
    return {
      x: a * V_CH4.x + b * V_C2H4.x + c * V_C2H2.x,
      y: a * V_CH4.y + b * V_C2H4.y + c * V_C2H2.y
    };
  }

  function createEl(tag, attrs, text) {
    const el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const key in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, key)) {
          el.setAttribute(key, String(attrs[key]));
        }
      }
    }
    if (text !== undefined) {
      el.textContent = text;
    }
    return el;
  }

  function render(svg, sample) {
    svg.appendChild(createEl("rect", {
      x: 0,
      y: 0,
      width: 600,
      height: 540,
      fill: "#ffffff"
    }));

    const zones = [
      {
        code: "PD",
        fill: "#e8daef",
        poly: [[100, 0, 0], [98, 2, 0], [98, 0, 2]]
      },
      {
        code: "T1",
        fill: "#fdebd0",
        poly: [[98, 2, 0], [80, 20, 0], [76, 20, 4], [96, 0, 4], [98, 0, 2]],
        labelPos: [88, 10, 2],
        fontSize: 11
      },
      {
        code: "T2",
        fill: "#fad7a0",
        poly: [[80, 20, 0], [50, 50, 0], [46, 50, 4], [76, 20, 4]],
        labelPos: [63, 35, 2],
        fontSize: 11
      },
      {
        code: "T3",
        fill: "#f5b7b1",
        poly: [[50, 50, 0], [0, 100, 0], [0, 85, 15], [35, 50, 15]],
        labelPos: [20, 73, 7],
        fontSize: 13
      },
      {
        code: "D1",
        fill: "#d6eaf8",
        poly: [[87, 0, 13], [64, 23, 13], [0, 23, 77], [0, 0, 100]],
        labelPos: [36, 11, 53],
        fontSize: 14
      },
      {
        code: "D2",
        fill: "#aed6f1",
        poly: [[64, 23, 13], [47, 40, 13], [31, 40, 29], [0, 71, 29], [0, 23, 77]],
        labelPos: [23, 39, 38],
        fontSize: 14
      },
      {
        code: "DT",
        fill: "#d5f5e3",
        poly: [
          [96, 0, 4], [76, 20, 4], [46, 50, 4], [35, 50, 15],
          [0, 85, 15], [0, 71, 29], [31, 40, 29], [47, 40, 13],
          [64, 23, 13], [87, 0, 13]
        ],
        labelPos: [32, 48, 20],
        fontSize: 14
      }
    ];

    const zonesGroup = createEl("g", {});
    for (const z of zones) {
      const points = z.poly
        .map(p => {
          const xy = toXY(p[0], p[1], p[2]);
          return xy.x.toFixed(2) + "," + xy.y.toFixed(2);
        })
        .join(" ");
      zonesGroup.appendChild(createEl("polygon", {
        points,
        fill: z.fill,
        stroke: "#444444",
        "stroke-width": 1,
        "stroke-linejoin": "round"
      }));
    }
    svg.appendChild(zonesGroup);

    const labelsGroup = createEl("g", {
      "font-family": "sans-serif",
      "font-weight": "bold",
      fill: "#222222",
      "text-anchor": "middle",
      "dominant-baseline": "central"
    });

    for (const z of zones) {
      if (z.code === "PD") {
        const tip = toXY(99, 0.5, 0.5);
        labelsGroup.appendChild(createEl("line", {
          x1: 300,
          y1: 42,
          x2: tip.x.toFixed(2),
          y2: tip.y.toFixed(2),
          stroke: "#222222",
          "stroke-width": 1
        }));
        labelsGroup.appendChild(createEl("text", {
          x: 300,
          y: 32,
          "font-size": 12
        }, "PD"));
      } else {
        const pos = toXY(z.labelPos[0], z.labelPos[1], z.labelPos[2]);
        labelsGroup.appendChild(createEl("text", {
          x: pos.x.toFixed(2),
          y: pos.y.toFixed(2),
          "font-size": z.fontSize
        }, z.code));
      }
    }
    svg.appendChild(labelsGroup);

    const outerPts = [V_CH4, V_C2H4, V_C2H2]
      .map(v => v.x.toFixed(2) + "," + v.y.toFixed(2))
      .join(" ");
    svg.appendChild(createEl("polygon", {
      points: outerPts,
      fill: "none",
      stroke: "#222222",
      "stroke-width": 1.6,
      "stroke-linejoin": "round"
    }));

    const axesGroup = createEl("g", {
      "font-family": "sans-serif",
      fill: "#222222"
    });

    const sq3_2 = Math.sqrt(3) / 2;

    // Left axis: % CH4 (0 at bottom-left V_C2H2 to 100 at top V_CH4)
    for (let v = 0; v <= 100; v += 10) {
      const p = toXY(v, 0, 100 - v);
      const isMajor = v % 20 === 0;
      const len = isMajor ? 8 : 5;
      const nx = -sq3_2;
      const ny = -0.5;
      axesGroup.appendChild(createEl("line", {
        x1: p.x.toFixed(2),
        y1: p.y.toFixed(2),
        x2: (p.x + nx * len).toFixed(2),
        y2: (p.y + ny * len).toFixed(2),
        stroke: "#222222",
        "stroke-width": isMajor ? 1.2 : 0.8
      }));
      if (isMajor) {
        axesGroup.appendChild(createEl("text", {
          x: (p.x + nx * 16).toFixed(2),
          y: (p.y + ny * 16).toFixed(2),
          "font-size": 11,
          "text-anchor": "end",
          "dominant-baseline": "central"
        }, String(v)));
      }
    }
    const midLeft = toXY(50, 0, 50);
    const leftLabelX = midLeft.x - sq3_2 * 45;
    const leftLabelY = midLeft.y - 0.5 * 45;
    axesGroup.appendChild(createEl("text", {
      x: leftLabelX.toFixed(2),
      y: leftLabelY.toFixed(2),
      "font-size": 14,
      "font-weight": "bold",
      "text-anchor": "middle",
      "dominant-baseline": "central",
      transform: `rotate(-60 ${leftLabelX.toFixed(2)} ${leftLabelY.toFixed(2)})`
    }, "% CH4"));

    // Right axis: % C2H4 (0 at top V_CH4 to 100 at bottom-right V_C2H4)
    for (let v = 0; v <= 100; v += 10) {
      const p = toXY(100 - v, v, 0);
      const isMajor = v % 20 === 0;
      const len = isMajor ? 8 : 5;
      const nx = sq3_2;
      const ny = -0.5;
      axesGroup.appendChild(createEl("line", {
        x1: p.x.toFixed(2),
        y1: p.y.toFixed(2),
        x2: (p.x + nx * len).toFixed(2),
        y2: (p.y + ny * len).toFixed(2),
        stroke: "#222222",
        "stroke-width": isMajor ? 1.2 : 0.8
      }));
      if (isMajor) {
        axesGroup.appendChild(createEl("text", {
          x: (p.x + nx * 16).toFixed(2),
          y: (p.y + ny * 16).toFixed(2),
          "font-size": 11,
          "text-anchor": "start",
          "dominant-baseline": "central"
        }, String(v)));
      }
    }
    const midRight = toXY(50, 50, 0);
    const rightLabelX = midRight.x + sq3_2 * 45;
    const rightLabelY = midRight.y - 0.5 * 45;
    axesGroup.appendChild(createEl("text", {
      x: rightLabelX.toFixed(2),
      y: rightLabelY.toFixed(2),
      "font-size": 14,
      "font-weight": "bold",
      "text-anchor": "middle",
      "dominant-baseline": "central",
      transform: `rotate(60 ${rightLabelX.toFixed(2)} ${rightLabelY.toFixed(2)})`
    }, "% C2H4"));

    // Bottom axis: % C2H2 (0 at bottom-right V_C2H4 to 100 at bottom-left V_C2H2)
    for (let v = 0; v <= 100; v += 10) {
      const p = toXY(0, 100 - v, v);
      const isMajor = v % 20 === 0;
      const len = isMajor ? 8 : 5;
      axesGroup.appendChild(createEl("line", {
        x1: p.x.toFixed(2),
        y1: p.y.toFixed(2),
        x2: p.x.toFixed(2),
        y2: (p.y + len).toFixed(2),
        stroke: "#222222",
        "stroke-width": isMajor ? 1.2 : 0.8
      }));
      if (isMajor) {
        axesGroup.appendChild(createEl("text", {
          x: p.x.toFixed(2),
          y: (p.y + 18).toFixed(2),
          "font-size": 11,
          "text-anchor": "middle",
          "dominant-baseline": "central"
        }, String(v)));
      }
    }
    const midBottom = toXY(0, 50, 50);
    axesGroup.appendChild(createEl("text", {
      x: midBottom.x.toFixed(2),
      y: (midBottom.y + 45).toFixed(2),
      "font-size": 14,
      "font-weight": "bold",
      "text-anchor": "middle",
      "dominant-baseline": "central"
    }, "% C2H2"));

    svg.appendChild(axesGroup);

    if (sample && typeof sample === "object") {
      const sum = sample.ch4 + sample.c2h4 + sample.c2h2;
      if (sum > 0) {
        const { pCH4, pC2H4, pC2H2 } = toPercentages(sample.ch4, sample.c2h4, sample.c2h2);
        const pt = toXY(pCH4, pC2H4, pC2H2);
        svg.appendChild(createEl("circle", {
          cx: pt.x.toFixed(2),
          cy: pt.y.toFixed(2),
          r: 6,
          fill: "#d90429",
          stroke: "#ffffff",
          "stroke-width": 2
        }));
      }
    }
  }

  return { classify, render };
})();
