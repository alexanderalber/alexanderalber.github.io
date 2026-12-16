// Duval Pentagon 1. Boundary coordinates are reconstructed from memory.
const DuvalPentagon = (() => {
  const gases = ["H₂", "C₂H₆", "CH₄", "C₂H₄", "C₂H₂"];
  const axes = gases.map((_, i) => {
    const angle = Math.PI / 2 + i * 2 * Math.PI / 5;
    return [Math.cos(angle), Math.sin(angle)];
  });
  const [top, left, bottomLeft, bottomRight, right] =
    axes.map(([x, y]) => [40 * x, 40 * y]);
  function onEdge(a, b, x) {
    return [x, a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])];
  }
  const pdTop = onEdge(top, left, -1);
  const t1Left = onEdge(left, bottomLeft, -35);
  const d2Right = onEdge(right, bottomRight, 32);
  const junction = [0, 1.5];
  const thermal = [-6, -4];
  const zones = [
    ["PD", "#ead2ff", [top, pdTop, [-1,24.5], [0,24.5]], [-0.5,31]],
    ["S", "#a9d8a6", [pdTop,left,t1Left,thermal,junction,[0,24.5],[-1,24.5]], [-15,12]],
    ["T1", "#ffe795", [t1Left,bottomLeft,[-15,bottomLeft[1]],[-11,-8],thermal], [-24,-13]],
    ["T2", "#ffba71", [[-15,bottomLeft[1]],[1,bottomRight[1]],[1,-10],thermal,[-11,-8]], [-6,-20]],
    ["T3", "#f78179", [[1,bottomRight[1]],bottomRight,[24,-8],[4,0],junction,thermal,[1,-10]], [12,-18]],
    ["D2", "#9eb2ed", [bottomRight,d2Right,[4,0],[24,-8]], [26,-11]],
    ["D1", "#bce4f2", [d2Right,right,top,junction,[4,0]], [14,12]]
  ];
  function point(h2, ch4, c2h6, c2h4, c2h2) {
    const values = [h2,c2h6,ch4,c2h4,c2h2];
    const max = Math.max(...values);
    const scaled = values.map(v => v / max);
    const total = scaled.reduce((a,b) => a+b, 0);
    const vertices = axes.map(([x,y],i) => [100*x*scaled[i]/total,100*y*scaled[i]/total]);
    let area = 0, cx = 0, cy = 0;
    for (let i=0; i<5; i++) {
      const [x,y] = vertices[i], [u,v] = vertices[(i+1)%5];
      const cross = x*v-y*u;
      area += cross;
      cx += (x+u)*cross;
      cy += (y+v)*cross;
    }
    if (area > 0) return [cx/(3*area),cy/(3*area)];
    return vertices.reduce(([x,y],[u,v]) => [x+u/3,y+v/3], [0,0]);
  }
  function contains(poly,x,y) {
    let inside = false;
    for (let i=0,j=poly.length-1;i<poly.length;j=i++) {
      const [a,b]=poly[j], [c,d]=poly[i];
      if (Math.abs((x-a)*(d-b)-(y-b)*(c-a)) < 1e-8 &&
          (x-a)*(x-c)+(y-b)*(y-d) <= 1e-8) return true;
      if ((b>y)!==(d>y) && x<(c-a)*(y-b)/(d-b)+a) inside=!inside;
    }
    return inside;
  }
  return {
    classify(h2,ch4,c2h6,c2h4,c2h2) {
      const [x,y]=point(h2,ch4,c2h6,c2h4,c2h2);
      return zones.find(zone => contains(zone[2],x,y))[0];
    },
    render(svg,sample) {
      function add(tag,attrs,label) {
        const el=document.createElementNS("http://www.w3.org/2000/svg",tag);
        for (const [k,v] of Object.entries(attrs)) el.setAttribute(k,v);
        if (label !== undefined) el.textContent=label;
        svg.appendChild(el);
      }
      const px=x=>300+5.8*x, py=y=>306-5.8*y;
      function label(x,y,s,size) {
        add("text",{x:px(x),y:py(y),"text-anchor":"middle","dominant-baseline":"middle",
          "font-family":"sans-serif","font-size":size,fill:"#162634"},s);
      }
      for (const [,fill,poly] of zones) {
        add("polygon",{points:poly.map(([x,y])=>px(x)+","+py(y)).join(" "),
          fill,stroke:"#384451","stroke-width":1.2});
      }
      axes.forEach(([x,y],i)=>{
        add("line",{x1:px(0),y1:py(0),x2:px(40*x),y2:py(40*y),
          stroke:"#53616b","stroke-dasharray":"4 4"});
        label(46*x,46*y,gases[i],17);
      });
      for (const [code,,,pos] of zones) label(...pos,code,14);
      if (sample) {
        const {h2,ch4,c2h6,c2h4,c2h2}=sample;
        const [x,y]=point(h2,ch4,c2h6,c2h4,c2h2);
        add("circle",{cx:px(x),cy:py(y),r:5,fill:"#151515",stroke:"white","stroke-width":2});
      }
    }
  };
})();
