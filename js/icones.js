(function () {
  // Ícones baseados no conjunto Lucide Icons (licença MIT / ISC — lucide.dev)
  // Construídos via DOM SVG puro (100% offline no PWA).
  const SVG_NS = "http://www.w3.org/2000/svg";

  const DEFINICOES = {
    search: [
      { tag: "circle", cx: "11", cy: "11", r: "8" },
      { tag: "path", d: "m21 21-4.3-4.3" }
    ],
    layers: [
      { tag: "path", d: "m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z" },
      { tag: "path", d: "m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65" },
      { tag: "path", d: "m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65" }
    ],
    calendar: [
      { tag: "path", d: "M8 2v4" },
      { tag: "path", d: "M16 2v4" },
      { tag: "rect", width: "18", height: "18", x: "3", y: "4", rx: "2" },
      { tag: "path", d: "M3 10h18" }
    ],
    "bar-chart": [
      { tag: "path", d: "M3 3v18h18" },
      { tag: "path", d: "M18 17V9" },
      { tag: "path", d: "M13 17V5" },
      { tag: "path", d: "M8 17v-3" }
    ],
    play: [
      { tag: "polygon", points: "6 3 20 12 6 21 6 3" }
    ],
    sliders: [
      { tag: "line", x1: "21", x2: "14", y1: "4", y2: "4" },
      { tag: "line", x1: "10", x2: "3", y1: "4", y2: "4" },
      { tag: "line", x1: "21", x2: "12", y1: "12", y2: "12" },
      { tag: "line", x1: "8", x2: "3", y1: "12", y2: "12" },
      { tag: "line", x1: "21", x2: "16", y1: "20", y2: "20" },
      { tag: "line", x1: "12", x2: "3", y1: "20", y2: "20" },
      { tag: "line", x1: "14", x2: "14", y1: "2", y2: "6" },
      { tag: "line", x1: "8", x2: "8", y1: "10", y2: "14" },
      { tag: "line", x1: "16", x2: "16", y1: "18", y2: "22" }
    ],
    quiz: [
      { tag: "circle", cx: "12", cy: "12", r: "10" },
      { tag: "path", d: "M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" },
      { tag: "path", d: "M12 17h.01" }
    ],
    "arrow-left": [
      { tag: "path", d: "m12 19-7-7 7-7" },
      { tag: "path", d: "M19 12H5" }
    ],
    "arrow-right": [
      { tag: "path", d: "M5 12h14" },
      { tag: "path", d: "m12 5 7 7-7 7" }
    ],
    "chevron-right": [
      { tag: "path", d: "m9 18 6-6-6-6" }
    ],
    x: [
      { tag: "path", d: "M18 6 6 18" },
      { tag: "path", d: "m6 6 12 12" }
    ],
    maximize: [
      { tag: "polyline", points: "15 3 21 3 21 9" },
      { tag: "polyline", points: "9 21 3 21 3 15" },
      { tag: "line", x1: "21", x2: "14", y1: "3", y2: "10" },
      { tag: "line", x1: "3", x2: "10", y1: "21", y2: "14" }
    ],
    download: [
      { tag: "path", d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" },
      { tag: "polyline", points: "7 10 12 15 17 10" },
      { tag: "line", x1: "12", x2: "12", y1: "15", y2: "3" }
    ],
    upload: [
      { tag: "path", d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" },
      { tag: "polyline", points: "17 8 12 3 7 8" },
      { tag: "line", x1: "12", x2: "12", y1: "3", y2: "15" }
    ],
    "rotate-ccw": [
      { tag: "path", d: "M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" },
      { tag: "path", d: "M3 3v5h5" }
    ],
    check: [
      { tag: "path", d: "M20 6 9 17l-5-5" }
    ],
    smartphone: [
      { tag: "rect", width: "14", height: "20", x: "5", y: "2", rx: "2", ry: "2" },
      { tag: "path", d: "M12 18h.01" }
    ],
    flame: [
      { tag: "path", d: "M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" }
    ],
    "refresh-cw": [
      { tag: "path", d: "M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" },
      { tag: "path", d: "M21 3v5h-5" },
      { tag: "path", d: "M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" },
      { tag: "path", d: "M8 16H3v5" }
    ],
    home: [
      { tag: "path", d: "M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" },
      { tag: "path", d: "M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" }
    ],
    lock: [
      { tag: "rect", width: "18", height: "11", x: "3", y: "11", rx: "2", ry: "2" },
      { tag: "path", d: "M7 11V7a5 5 0 0 1 10 0v4" }
    ],
    eye: [
      { tag: "path", d: "M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" },
      { tag: "circle", cx: "12", cy: "12", r: "3" }
    ],
    "chevron-down": [
      { tag: "path", d: "m6 9 6 6 6-6" }
    ],
    "book-open": [
      { tag: "path", d: "M12 7v14" },
      { tag: "path", d: "M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z" }
    ],
    "external-link": [
      { tag: "path", d: "M15 3h6v6" },
      { tag: "path", d: "M10 14 21 3" },
      { tag: "path", d: "M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" }
    ],
    sparkles: [
      { tag: "path", d: "M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" },
      { tag: "path", d: "M20 3v4" },
      { tag: "path", d: "M22 5h-4" }
    ],
    "share-2": [
      { tag: "circle", cx: "18", cy: "5", r: "3" },
      { tag: "circle", cx: "6", cy: "12", r: "3" },
      { tag: "circle", cx: "18", cy: "19", r: "3" },
      { tag: "line", x1: "8.59", y1: "13.51", x2: "15.42", y2: "17.49" },
      { tag: "line", x1: "15.41", y1: "6.51", x2: "8.59", y2: "10.49" }
    ],
    copy: [
      { tag: "rect", width: "14", height: "14", x: "8", y: "8", rx: "2", ry: "2" },
      { tag: "path", d: "M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" }
    ],
    "notebook-pen": [
      { tag: "path", d: "M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4" },
      { tag: "path", d: "M2 6h4" },
      { tag: "path", d: "M2 10h4" },
      { tag: "path", d: "M2 14h4" },
      { tag: "path", d: "M2 18h4" },
      { tag: "path", d: "M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z" }
    ],
    mic: [
      { tag: "path", d: "M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" },
      { tag: "path", d: "M19 10v2a7 7 0 0 1-14 0v-2" },
      { tag: "line", x1: "12", x2: "12", y1: "19", y2: "22" }
    ],
    square: [
      { tag: "rect", width: "14", height: "14", x: "5", y: "5", rx: "2" }
    ]
  };

  function criar(nome, classe = "icone-ui") {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", classe);
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.75");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");

    const formas = DEFINICOES[nome] || [];
    formas.forEach((def) => {
      const el = document.createElementNS(SVG_NS, def.tag);
      Object.keys(def).forEach((k) => {
        if (k !== "tag") el.setAttribute(k, def[k]);
      });
      svg.appendChild(el);
    });

    return svg;
  }

  window.TutoriaIcones = { criar };
})();
