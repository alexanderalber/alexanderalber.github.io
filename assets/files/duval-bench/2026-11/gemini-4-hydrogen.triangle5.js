const DuvalTriangle5 = (() => {
  const SVG_NS = "http://www.w3.org/2000/svg";

  function classify(ch4, c2h4, c2h6) {
    const total = ch4 + c2h4 + c2h6;
    const pCH4 = (ch4 / total) * 100;
    const pC2H4 = (c2h4 / total) * 100;
    const pC2H6 = (c2h6 / total) * 100;

    if (pCH4 >= 98) {
      return "PD";
    }
    if (pC2H4 < 10) {
      return pC2H6 < 54 ? "S" : "O";
    }
    if (pC2H4 >= 70) {
      return "T3";
    }
    if (pC2H6 < 12) {
      return pC2H4 < 50 ? "T2" : "T3";
    }
    if (pC2H6 < 30) {
      return "C";
    }
    return "ND";
  }

  function render(svg, sample) {
    const L = 420;
    const H = (L * Math.sqrt(3)) / 2;
    const xLeft = 90;
    const yLeft = 450;
    const xRight = 510;
    const yRight = 450;
    const xTop = 300;
    const yTop = 450 - H;

    function toXY(pCH4, pC2H4, pC2H6) {
      const f1 = pCH4 / 100;
      const f2 = pC2H4 / 100;
      const f3 = pC2H6 / 100;
      return {
        x: f1 * xTop + f2 * xRight + f3 * xLeft,
        y: f1 * yTop + f2 * yRight + f3 * yLeft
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

    svg.appendChild(el("rect", {
      x: 0,
      y: 0,
      width: 600,
      height: 540,
      fill: "#ffffff"
    }));

    const zones = [
      {
        code: "PD",
        fill: "#f4a261",
        pts: [[100, 0, 0], [98, 2, 0], [98, 0, 2]],
        labelPos: null
      },
      {
        code: "S",
        fill: "#bae6fd",
        pts: [[98, 0, 2], [98, 2, 0], [90, 10, 0], [36, 10, 54], [46, 0, 54]],
        labelPos: [66, 5, 29]
      },
      {
        code: "O",
        fill: "#fde68a",
        pts: [[46, 0, 54], [36, 10, 54], [0, 10, 90], [0, 0, 100]],
        labelPos: [20, 5, 75]
      },
      {
        code: "T2",
        fill: "#fed7aa",
        pts: [[90, 10, 0], [50, 50, 0], [38, 50, 12], [78, 10, 12]],
        labelPos: [64, 30, 6]
      },
      {
        code: "C",
        fill: "#d8b4fe",
        pts: [[78, 10, 12], [18, 70, 12], [0, 70, 30], [60, 10, 30]],
        labelPos: [39, 40, 21]
      },
      {
        code: "ND",
        fill: "#e5e7eb",
        pts: [[60, 10, 30], [0, 70, 30], [0, 10, 90]],
        labelPos: [20, 30, 50]
      },
      {
        code: "T3",
        fill: "#fca5a5",
        pts: [[50, 50, 0], [0, 100, 0], [0, 70, 30], [18, 70, 12], [38, 50, 12]],
        labelPos: [16, 72, 12]
      }
    ];

    const zonesGroup = el("g");
    for (let i = 0; i < zones.length; i++) {
      const z = zones[i];
      const pointsAttr = z.pts
        .map(p => {
          const pt = toXY(p[0], p[1], p[2]);
          return pt.x.toFixed(2) + "," + pt.y.toFixed(2);
        })
        .join(" ");
      zonesGroup.appendChild(el("polygon", {
        points: pointsAttr,
        fill: z.fill,
        stroke: "#374151",
        "stroke-width": 1.2,
        "stroke-linejoin": "round"
      }));
    }
    svg.appendChild(zonesGroup);

    svg.appendChild(el("polygon", {
      points: [
        xTop.toFixed(2) + "," + yTop.toFixed(2),
        xRight.toFixed(2) + "," + yRight.toFixed(2),
        xLeft.toFixed(2) + "," + yLeft.toFixed(2)
      ].join(" "),
      fill: "none",
      stroke: "#111827",
      "stroke-width": 2,
      "stroke-linejoin": "round"
    }));

    const ticksGroup = el("g", {
      "font-family": "sans-serif",
      "font-size": 11,
      fill: "#374151"
    });

    const tickLen = 6;
    const sqrt3_2 = Math.sqrt(3) / 2;

    for (let pct = 0; pct <= 100; pct += 10) {
      // Left axis: % CH4 (0 at bottom-left, 100 at top)
      const pLeft = toXY(pct, 0, 100 - pct);
      const nxL = -sqrt3_2;
      const nyL = -0.5;
      ticksGroup.appendChild(el("line", {
        x1: pLeft.x.toFixed(2),
        y1: pLeft.y.toFixed(2),
        x2: (pLeft.x + nxL * tickLen).toFixed(2),
        y2: (pLeft.y + nyL * tickLen).toFixed(2),
        stroke: "#111827",
        "stroke-width": 1.2
      }));
      if (pct % 20 === 0) {
        ticksGroup.appendChild(el("text", {
          x: (pLeft.x + nxL * 18).toFixed(2),
          y: (pLeft.y + nyL * 18).toFixed(2),
          "text-anchor": "middle",
          "dominant-baseline": "central"
        }, String(pct)));
      }

      // Right axis: % C2H4 (0 at top, 100 at bottom-right)
      const pRight = toXY(100 - pct, pct, 0);
      const nxR = sqrt3_2;
      const nyR = -0.5;
      ticksGroup.appendChild(el("line", {
        x1: pRight.x.toFixed(2),
        y1: pRight.y.toFixed(2),
        x2: (pRight.x + nxR * tickLen).toFixed(2),
        y2: (pRight.y + nyR * tickLen).toFixed(2),
        stroke: "#111827",
        "stroke-width": 1.2
      }));
      if (pct % 20 === 0) {
        ticksGroup.appendChild(el("text", {
          x: (pRight.x + nxR * 18).toFixed(2),
          y: (pRight.y + nyR * 18).toFixed(2),
          "text-anchor": "middle",
          "dominant-baseline": "central"
        }, String(pct)));
      }

      // Bottom axis: % C2H6 (0 at bottom-right, 100 at bottom-left)
      const pBot = toXY(0, 100 - pct, pct);
      ticksGroup.appendChild(el("line", {
        x1: pBot.x.toFixed(2),
        y1: pBot.y.toFixed(2),
        x2: pBot.x.toFixed(2),
        y2: (pBot.y + tickLen).toFixed(2),
        stroke: "#111827",
        "stroke-width": 1.2
      }));
      if (pct % 20 === 0) {
        ticksGroup.appendChild(el("text", {
          x: pBot.x.toFixed(2),
          y: (pBot.y + 18).toFixed(2),
          "text-anchor": "middle",
          "dominant-baseline": "central"
        }, String(pct)));
      }
    }
    svg.appendChild(ticksGroup);

    const axisLabelsGroup = el("g", {
      "font-family": "sans-serif",
      "font-size": 14,
      "font-weight": "bold",
      fill: "#111827"
    });

    const midLeftX = (xLeft + xTop) / 2 - 44;
    const midLeftY = (yLeft + yTop) / 2 - 24;
    axisLabelsGroup.appendChild(el("text", {
      x: midLeftX.toFixed(2),
      y: midLeftY.toFixed(2),
      "text-anchor": "middle",
      "dominant-baseline": "central",
      transform: "rotate(-60 " + midLeftX.toFixed(2) + " " + midLeftY.toFixed(2) + ")"
    }, "% CH4"));

    const midRightX = (xTop + xRight) / 2 + 44;
    const midRightY = (yTop + yRight) / 2 - 24;
    axisLabelsGroup.appendChild(el("text", {
      x: midRightX.toFixed(2),
      y: midRightY.toFixed(2),
      "text-anchor": "middle",
      "dominant-baseline": "central",
      transform: "rotate(60 " + midRightX.toFixed(2) + " " + midRightY.toFixed(2) + ")"
    }, "% C2H4"));

    axisLabelsGroup.appendChild(el("text", {
      x: 300,
      y: 496,
      "text-anchor": "middle",
      "dominant-baseline": "central"
    }, "% C2H6"));

    svg.appendChild(axisLabelsGroup);

    const zoneLabelsGroup = el("g", {
      "font-family": "sans-serif",
      "font-size": 14,
      "font-weight": "bold",
      fill: "#111827"
    });

    for (let i = 0; i < zones.length; i++) {
      const z = zones[i];
      if (z.labelPos) {
        const pt = toXY(z.labelPos[0], z.labelPos[1], z.labelPos[2]);
        zoneLabelsGroup.appendChild(el("text", {
          x: pt.x.toFixed(2),
          y: pt.y.toFixed(2),
          "text-anchor": "middle",
          "dominant-baseline": "central"
        }, z.code));
      } else {
        const pdCenter = toXY(99, 0.5, 0.5);
        const labelX = xTop;
        const labelY = yTop - 22;
        zoneLabelsGroup.appendChild(el("line", {
          x1: pdCenter.x.toFixed(2),
          y1: pdCenter.y.toFixed(2),
          x2: labelX.toFixed(2),
          y2: (labelY + 8).toFixed(2),
          stroke: "#111827",
          "stroke-width": 1
        }));
        zoneLabelsGroup.appendChild(el("text", {
          x: labelX.toFixed(2),
          y: labelY.toFixed(2),
          "text-anchor": "middle",
          "dominant-baseline": "central"
        }, "PD"));
      }
    }
    svg.appendChild(zoneLabelsGroup);

    if (sample && typeof sample === "object") {
      const total = sample.ch4 + sample.c2h4 + sample.c2h6;
      if (total > 0) {
        const pt = toXY(
          (sample.ch4 / total) * 100,
          (sample.c2h4 / total) * 100,
          (sample.c2h6 / total) * 100
        );
        svg.appendChild(el("circle", {
          cx: pt.x.toFixed(2),
          cy: pt.y.toFixed(2),
          r: 5.5,
          fill: "#111827",
          stroke: "#ffffff",
          "stroke-width": 2
        }));
      }
    }
  }

  return { classify, render };
})();
