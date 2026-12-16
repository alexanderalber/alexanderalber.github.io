// Coordinates below are percentages of ethylene and ethane, respectively.
// Zone boundaries are reconstructed from memory and have not been verified.
const DuvalTriangle5 = (() => {
  const zones = [
    ["PD", "#afceff", [[0,2],[1,2],[1,14],[0,14]], [0.5,8]],
    ["O", "#a9dfad", [[0,30],[10,30],[10,90],[0,100]], [4,55]],
    ["S", "#ffe795", [[0,0],[10,0],[10,30],[0,30],[0,14],[1,14],[1,2],[0,2]], [5,17]],
    ["T2-H", "#ffba76", [[10,0],[35,0],[35,12],[10,12]], [22,6]],
    ["C", "#c1a8da", [[10,12],[35,12],[35,30],[70,30],[10,90]], [26,35]],
    ["T3-H", "#f3948b", [[35,0],[100,0],[70,30],[35,30]], [59,13]]
  ];

  function percentages(ch4, c2h4, c2h6) {
    const scale = Math.max(ch4, c2h4, c2h6);
    const total = ch4 / scale + c2h4 / scale + c2h6 / scale;
    return [100 * (c2h4 / scale) / total, 100 * (c2h6 / scale) / total];
  }

  function contains(points, x, y) {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [a,b] = points[j], [c,d] = points[i];
      const cross = (x-a)*(d-b) - (y-b)*(c-a);
      if (Math.abs(cross) < 1e-9 && (x-a)*(x-c) + (y-b)*(y-d) < 1e-9) return true;
      if ((b > y) !== (d > y) && x < a + (y-b)*(c-a)/(d-b)) inside = !inside;
    }
    return inside;
  }

  function project(e, a) {
    return [300 + 2.4*(e-a), 45 + 4.16*(e+a)];
  }

  return {
    classify(ch4, c2h4, c2h6) {
      const [x,y] = percentages(ch4,c2h4,c2h6);
      return zones.find(zone => contains(zone[2],x,y))[0];
    },
    render(svg, sample) {
      function add(name, attrs, value) {
        const el = document.createElementNS("http://www.w3.org/2000/svg",name);
        for (const [k,v] of Object.entries(attrs)) el.setAttribute(k,v);
        if (value !== undefined) el.textContent = value;
        svg.appendChild(el);
      }
      function label(x,y,value,size=12) {
        add("text",{x,y,"font-family":"sans-serif","font-size":size,"text-anchor":"middle"},value);
      }
      function tick(x,y,dx,dy) {
        add("line",{x1:x,y1:y,x2:x+dx,y2:y+dy,stroke:"#333"});
      }
      for (const [,fill,points] of zones) {
        add("polygon",{points:points.map(p => project(...p).join(",")).join(" "),fill,stroke:"#333"});
      }
      for (const [code,,,center] of zones) {
        const [x,y] = project(...center);
        if (code === "PD") {
          tick(x,y,-32,-12);
          label(x-44,y-12,code);
        } else label(x,y+4,code,14);
      }
      for (let n=0; n<=100; n+=10) {
        const [x,y] = project(0,100-n);
        tick(x,y,-5,-3);
        label(x-18,y-3,n,10);
        const [u,v] = project(100-n,n);
        tick(u,v,0,6);
        label(u,v+19,n,10);
        const [s,t] = project(n,0);
        tick(s,t,5,-3);
        label(s+18,t-3,n,10);
      }
      label(111,237,"CH₄ (%)");
      label(486,237,"C₂H₄ (%)");
      label(300,510,"C₂H₆ (%)");
      if (sample) {
        const [cx,cy] = project(...percentages(sample.ch4,sample.c2h4,sample.c2h6));
        add("circle",{cx,cy,r:5,fill:"#101010",stroke:"white","stroke-width":2});
      }
    }
  };
})();
