const DuvalTriangle = (() => {
  const SVG_NS = "http://www.w3.org/2000/svg";

  const SIDE = 420;
  const HEIGHT = (SIDE * Math.sqrt(3)) / 2;
  const V_CH4 = { x: 300, y: 70 };
  const V_C2H4 = { x: 300 + SIDE / 2, y: 70 + HEIGHT };
  const V_C2H2 = { x: 300 - SIDE / 2, y: 70 + HEIGHT };

  const ZONES = [
    {
      code: "PD",
      fill: "#f472b6",
      points: [
        [100, 0, 0],
        [98, 2, 0],
        [98, 0, 2]
      ]
    },
    {
      code: "T1",
      fill: "#fef08a",
      points: [
        [98, 2, 0],
        [80, 20, 0],
        [76, 20, 4],
        [96, 0, 4],
        [98, 0, 2]
      ],
      label: { pos: [88, 10, 2], size: 10 }
    },
    {
      code: "T2",
      fill: "#fdba74",
      points: [
        [80, 20, 0],
        [50, 50, 0],
        [46, 50, 4],
        [76, 20, 4]
      ],
      label: { pos: [63, 35, 2], size: 10 }
    },
    {
      code: "T3",
      fill: "#fca5a5",
      points: [
        [50, 50, 0],
        [0, 100, 0],
        [0, 85, 15],
        [35, 50, 15]
      ],
      label: { pos: [18, 75, 7], size: 14 }
    },
    {
      code: "D1",
      fill: "#93c5fd",
      points: [
        [87, 0, 13],
        [64, 23, 13],
        [0, 23, 77],
        [0, 0, 100]
      ],
      label: { pos: [35, 11, 54], size: 14 }
    },
    {
      code: "D2",
      fill: "#67e8f9",
      points: [
        [64, 23, 13],
        [47, 40, 13],
        [31, 40, 29],
        [0, 71, 29],
        [0, 23, 77]
      ],
      label: { pos: [20, 38, 42], size: 14 }
    },
    {
      code: "DT",
      fill: "#d8b4fe",
      points: [
        [96, 0, 4],
        [46, 50, 4],
        [35, 50, 15],
        [0, 85, 15],
        [0, 71, 29],
        [31, 40, 29],
        [47, 40, 13],
        [87, 0, 13]
      ],
      label: { pos: [38, 45, 17], size: 14 }
    }
  ];

  function toXY(pCH4, pC2H4, pC2H2) {
    return {
      x: (pCH4 * V_CH4.x + pC2H4 * V_C2H4.x + pC2H2 * V_C2H2.x) / 100,
      y: (pCH4 * V_CH4.y + pC2H4 * V_C2H4.y + pC2H2 * V_C2H2.y) / 100
    };
  }

  function el(tag, attrs, text) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const key in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, key)) {
          node.setAttribute(key, String(attrs[key]));
        }
      }
    }
    if (text !== undefined) {
      node.textContent = text;
    }
    return node;
  }

  function polygonPoints(coords) {
    return coords
      .map(([ch4, c2h4, c2h2]) => {
        const pt = toXY(ch4, c2h4, c2h2);
        return `${pt.x.toFixed(2)},${pt.y.toFixed(2)}`;
      })
      .join(" ");
  }

  function appendChemicalFormula(textEl, segments) {
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      if (typeof seg === "string") {
        textEl.appendChild(document.createTextNode(seg));
      } else {
        const tspan = el("tspan", { "font-size": "75%", dy: "3" }, seg.sub);
        textEl.appendChild(tspan);
        const reset = el("tspan", { dy: "-3" }, "");
        textEl.appendChild(reset);
      }
    }
  }

  function classify(ch4, c2h4, c2h2) {
    const total = ch4 + c2h4 + c2h2;
    const pCH4 = (ch4 / total) * 100;
    const pC2H4 = (c2h4 / total) * 100;
    const pC2H2 = (c2h2 / total) * 100;

    if (pCH4 >= 98) {
      return "PD";
    }
    if (pC2H4 < 20 && pC2H2 < 4) {
      return "T1";
    }
    if (pC2H4 >= 20 && pC2H4 < 50 && pC2H2 < 4) {
      return "T2";
    }
    if (pC2H4 >= 50 && pC2H2 < 15) {
      return "T3";
    }
    if (pC2H2 >= 13 && pC2H4 < 23) {
      return "D1";
    }
    if (
      (pC2H2 >= 13 && pC2H4 >= 23 && pC2H4 < 40) ||
      (pC2H2 >= 29 && pC2H4 >= 40)
    ) {
      return "D2";
    }
    return "DT";
  }

  function render(svg, sample) {
    while (svg.firstChild) {
      svg.removeChild(svg.firstChild);
    }

    const fontFamily = "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

    // Zone fills
    const fillsGroup = el("g");
    for (let i = 0; i < ZONES.length; i++) {
      const z = ZONES[i];
      fillsGroup.appendChild(
        el("polygon", {
          points: polygonPoints(z.points),
          fill: z.fill,
          stroke: "none"
        })
      );
    }
    svg.appendChild(fillsGroup);

    // Subtle 10% ternary grid lines
    const gridGroup = el("g", {
      stroke: "#000000",
      "stroke-opacity": "0.09",
      "stroke-width": "0.75"
    });
    for (let v = 10; v <= 90; v += 10) {
      const ch4A = toXY(v, 0, 100 - v);
      const ch4B = toXY(v, 100 - v, 0);
      gridGroup.appendChild(el("line", { x1: ch4A.x, y1: ch4A.y, x2: ch4B.x, y2: ch4B.y }));

      const c2h4A = toXY(100 - v, v, 0);
      const c2h4B = toXY(0, v, 100 - v);
      gridGroup.appendChild(el("line", { x1: c2h4A.x, y1: c2h4A.y, x2: c2h4B.x, y2: c2h4B.y }));

      const c2h2A = toXY(0, 100 - v, v);
      const c2h2B = toXY(100 - v, 0, v);
      gridGroup.appendChild(el("line", { x1: c2h2A.x, y1: c2h2A.y, x2: c2h2B.x, y2: c2h2B.y }));
    }
    svg.appendChild(gridGroup);

    // Zone boundaries
    const bordersGroup = el("g", {
      fill: "none",
      stroke: "#1e293b",
      "stroke-width": "1.2",
      "stroke-linejoin": "round"
    });
    for (let i = 0; i < ZONES.length; i++) {
      bordersGroup.appendChild(el("polygon", { points: polygonPoints(ZONES[i].points) }));
    }
    svg.appendChild(bordersGroup);

    // Outer triangle border
    svg.appendChild(
      el("polygon", {
        points: polygonPoints([
          [100, 0, 0],
          [0, 100, 0],
          [0, 0, 100]
        ]),
        fill: "none",
        stroke: "#0f172a",
        "stroke-width": "2",
        "stroke-linejoin": "round"
      })
    );

    // Axis ticks and numeric labels
    const ticksGroup = el("g", {
      stroke: "#0f172a",
      "stroke-width": "1.2"
    });
    const tickLabelsGroup = el("g", {
      fill: "#334155",
      "font-family": fontFamily,
      "font-size": "11"
    });

    const tickLen = 7;
    const cos60 = 0.5;
    const sin60 = Math.sqrt(3) / 2;

    for (let v = 10; v <= 90; v += 10) {
      // Left axis: % CH4 (horizontal ticks pointing left)
      const pL = toXY(v, 0, 100 - v);
      ticksGroup.appendChild(
        el("line", {
          x1: pL.x.toFixed(2),
          y1: pL.y.toFixed(2),
          x2: (pL.x - tickLen).toFixed(2),
          y2: pL.y.toFixed(2)
        })
      );
      tickLabelsGroup.appendChild(
        el(
          "text",
          {
            x: (pL.x - tickLen - 4).toFixed(2),
            y: pL.y.toFixed(2),
            "text-anchor": "end",
            "dominant-baseline": "central"
          },
          String(v)
        )
      );

      // Right axis: % C2H4 (ticks pointing up-right along constant C2H4)
      const pR = toXY(100 - v, v, 0);
      ticksGroup.appendChild(
        el("line", {
          x1: pR.x.toFixed(2),
          y1: pR.y.toFixed(2),
          x2: (pR.x + tickLen * cos60).toFixed(2),
          y2: (pR.y - tickLen * sin60).toFixed(2)
        })
      );
      tickLabelsGroup.appendChild(
        el(
          "text",
          {
            x: (pR.x + (tickLen + 5) * cos60).toFixed(2),
            y: (pR.y - (tickLen + 5) * sin60).toFixed(2),
            "text-anchor": "start",
            "dominant-baseline": "central"
          },
          String(v)
        )
      );

      // Bottom axis: % C2H2 (ticks pointing down-right along constant C2H2)
      const pB = toXY(0, 100 - v, v);
      ticksGroup.appendChild(
        el("line", {
          x1: pB.x.toFixed(2),
          y1: pB.y.toFixed(2),
          x2: (pB.x + tickLen * cos60).toFixed(2),
          y2: (pB.y + tickLen * sin60).toFixed(2)
        })
      );
      tickLabelsGroup.appendChild(
        el(
          "text",
          {
            x: (pB.x + (tickLen + 7) * cos60).toFixed(2),
            y: (pB.y + (tickLen + 9) * sin60).toFixed(2),
            "text-anchor": "middle",
            "dominant-baseline": "central"
          },
          String(v)
        )
      );
    }
    svg.appendChild(ticksGroup);
    svg.appendChild(tickLabelsGroup);

    // Axis titles with direction arrows
    const axisLabelsGroup = el("g", {
      fill: "#0f172a",
      "font-family": fontFamily,
      "font-size": "15",
      "font-weight": "600"
    });

    // Left axis title: % CH4 ->
    const midLeft = toXY(50, 0, 50);
    const ch4LabelX = midLeft.x - 54 * sin60;
    const ch4LabelY = midLeft.y - 54 * cos60;
    const ch4Text = el("text", {
      x: ch4LabelX.toFixed(2),
      y: ch4LabelY.toFixed(2),
      "text-anchor": "middle",
      "dominant-baseline": "central",
      transform: `rotate(-60 ${ch4LabelX.toFixed(2)} ${ch4LabelY.toFixed(2)})`
    });
    appendChemicalFormula(ch4Text, ["% CH", { sub: "4" }, " \u2192"]);
    axisLabelsGroup.appendChild(ch4Text);

    // Right axis title: % C2H4 ->
    const midRight = toXY(50, 50, 0);
    const c2h4LabelX = midRight.x + 54 * sin60;
    const c2h4LabelY = midRight.y - 54 * cos60;
    const c2h4Text = el("text", {
      x: c2h4LabelX.toFixed(2),
      y: c2h4LabelY.toFixed(2),
      "text-anchor": "middle",
      "dominant-baseline": "central",
      transform: `rotate(60 ${c2h4LabelX.toFixed(2)} ${c2h4LabelY.toFixed(2)})`
    });
    appendChemicalFormula(c2h4Text, ["% C", { sub: "2" }, "H", { sub: "4" }, " \u2192"]);
    axisLabelsGroup.appendChild(c2h4Text);

    // Bottom axis title: <- % C2H2
    const midBottom = toXY(0, 50, 50);
    const c2h2Text = el("text", {
      x: midBottom.x.toFixed(2),
      y: (midBottom.y + 46).toFixed(2),
      "text-anchor": "middle",
      "dominant-baseline": "central"
    });
    appendChemicalFormula(c2h2Text, ["\u2190 % C", { sub: "2" }, "H", { sub: "2" }]);
    axisLabelsGroup.appendChild(c2h2Text);

    svg.appendChild(axisLabelsGroup);

    // Zone labels
    const zoneLabelsGroup = el("g", {
      fill: "#0f172a",
      "font-family": fontFamily,
      "font-weight": "700",
      "text-anchor": "middle",
      "dominant-baseline": "central"
    });

    // PD label above top vertex with leader line
    zoneLabelsGroup.appendChild(
      el("line", {
        x1: V_CH4.x,
        y1: V_CH4.y - 16,
        x2: V_CH4.x,
        y2: V_CH4.y + 3,
        stroke: "#0f172a",
        "stroke-width": "1.1"
      })
    );
    zoneLabelsGroup.appendChild(
      el(
        "text",
        {
          x: V_CH4.x,
          y: V_CH4.y - 25,
          "font-size": "13"
        },
        "PD"
      )
    );

    for (let i = 0; i < ZONES.length; i++) {
      const z = ZONES[i];
      if (!z.label) {
        continue;
      }
      const pt = toXY(z.label.pos[0], z.label.pos[1], z.label.pos[2]);
      zoneLabelsGroup.appendChild(
        el(
          "text",
          {
            x: pt.x.toFixed(2),
            y: pt.y.toFixed(2),
            "font-size": String(z.label.size)
          },
          z.code
        )
      );
    }
    svg.appendChild(zoneLabelsGroup);

    // Sample point marker
    if (sample && typeof sample === "object") {
      const total = sample.ch4 + sample.c2h4 + sample.c2h2;
      if (total > 0) {
        const pCH4 = (sample.ch4 / total) * 100;
        const pC2H4 = (sample.c2h4 / total) * 100;
        const pC2H2 = (sample.c2h2 / total) * 100;
        const pt = toXY(pCH4, pC2H4, pC2H2);

        const markerGroup = el("g");
        markerGroup.appendChild(
          el("circle", {
            cx: pt.x.toFixed(2),
            cy: pt.y.toFixed(2),
            r: "7",
            fill: "#ffffff",
            stroke: "#0f172a",
            "stroke-width": "2"
          })
        );
        markerGroup.appendChild(
          el("circle", {
            cx: pt.x.toFixed(2),
            cy: pt.y.toFixed(2),
            r: "3.5",
            fill: "#dc2626"
          })
        );
        svg.appendChild(markerGroup);
      }
    }
  }

  return { classify, render };
})();
