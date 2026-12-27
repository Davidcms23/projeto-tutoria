(function () {
  const SVG_NS = "http://www.w3.org/2000/svg";

  const TIPOS_VALIDOS = new Set([
    "funcao",
    "barras",
    "histograma",
    "boxplot",
    "dispersao",
    "vetores",
    "imagem"
  ]);

  const CORES_CSS = {
    acento: "var(--acento)",
    secundaria: "var(--tinta-media)",
    azul: "var(--cor-novos)",
    verde: "var(--cor-revisados)",
    vermelho: "var(--cor-errei)",
    amarelo: "var(--cor-dificil)"
  };

  function criarSvg(tag, attrs = {}, texto = null) {
    const el = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs).forEach((k) => el.setAttribute(k, String(attrs[k])));
    if (texto !== null) el.textContent = String(texto);
    return el;
  }

  function resolverCor(nome, fallback = "acento") {
    return CORES_CSS[nome] || CORES_CSS[fallback] || "var(--acento)";
  }

  function numValido(v) {
    return typeof v === "number" && Number.isFinite(v);
  }

  function formatarTick(v) {
    if (!numValido(v)) return "";
    const limpo = Math.abs(v) < 1e-9 ? 0 : v;
    if (Number.isInteger(limpo)) return String(limpo);
    return String(Math.round(limpo * 100) / 100);
  }

  function calcularDominio(valores, explicit, margemPct = 0.12) {
    if (Array.isArray(explicit) && explicit.length === 2 && numValido(explicit[0]) && numValido(explicit[1]) && explicit[1] > explicit[0]) {
      return [explicit[0], explicit[1]];
    }
    const validos = (valores || []).filter(numValido);
    if (validos.length === 0) return [-5, 5];
    let min = Math.min(...validos);
    let max = Math.max(...validos);
    if (min === max) {
      min -= 1;
      max += 1;
    }
    const span = max - min;
    const pad = span * margemPct;
    return [min - pad, max + pad];
  }

  function gerarTicks(min, max, qtd = 5) {
    if (max <= min) return [min];
    const passoBruto = (max - min) / Math.max(1, qtd - 1);
    const mag = Math.pow(10, Math.floor(Math.log10(passoBruto)));
    const norm = passoBruto / mag;
    let passo = mag;
    if (norm >= 5) passo = 5 * mag;
    else if (norm >= 2) passo = 2 * mag;

    const inicio = Math.ceil(min / passo) * passo;
    const ticks = [];
    for (let v = inicio; v <= max + passo * 0.001; v += passo) {
      if (ticks.length > 10) break;
      ticks.push(Math.abs(v) < 1e-9 ? 0 : Math.round(v * 10000) / 10000);
    }
    return ticks.length >= 2 ? ticks : [min, (min + max) / 2, max];
  }

  function desenharPlanoCartesiano(svg, { xDom, yDom, padL, padR, padT, padB, largura, altura, rotuloX = "", rotuloY = "" }) {
    const areaW = largura - padL - padR;
    const areaH = altura - padT - padB;
    const mapX = (x) => padL + ((x - xDom[0]) / (xDom[1] - xDom[0])) * areaW;
    const mapY = (y) => padT + (1 - (y - yDom[0]) / (yDom[1] - yDom[0])) * areaH;

    const xTicks = gerarTicks(xDom[0], xDom[1], 5);
    const yTicks = gerarTicks(yDom[0], yDom[1], 5);

    xTicks.forEach((tx) => {
      const px = mapX(tx);
      svg.appendChild(criarSvg("line", {
        x1: px.toFixed(1), y1: padT, x2: px.toFixed(1), y2: padT + areaH,
        class: "svg-grade"
      }));
      svg.appendChild(criarSvg("text", {
        x: px.toFixed(1), y: (padT + areaH + 15).toFixed(1),
        "text-anchor": "middle", class: "svg-rotulo"
      }, formatarTick(tx)));
    });

    yTicks.forEach((ty) => {
      const py = mapY(ty);
      svg.appendChild(criarSvg("line", {
        x1: padL, y1: py.toFixed(1), x2: padL + areaW, y2: py.toFixed(1),
        class: "svg-grade"
      }));
      svg.appendChild(criarSvg("text", {
        x: (padL - 7).toFixed(1), y: (py + 3.5).toFixed(1),
        "text-anchor": "end", class: "svg-rotulo"
      }, formatarTick(ty)));
    });

    // Eixo X (y = 0 se estiver no intervalo; senão borda inferior)
    const yEixo = (yDom[0] <= 0 && yDom[1] >= 0) ? mapY(0) : (padT + areaH);
    svg.appendChild(criarSvg("line", {
      x1: padL, y1: yEixo.toFixed(1), x2: padL + areaW, y2: yEixo.toFixed(1),
      class: "svg-eixo"
    }));

    // Eixo Y (x = 0 se estiver no intervalo; senão borda esquerda)
    const xEixo = (xDom[0] <= 0 && xDom[1] >= 0) ? mapX(0) : padL;
    svg.appendChild(criarSvg("line", {
      x1: xEixo.toFixed(1), y1: padT, x2: xEixo.toFixed(1), y2: padT + areaH,
      class: "svg-eixo"
    }));

    if (rotuloX) {
      svg.appendChild(criarSvg("text", {
        x: (padL + areaW).toFixed(1), y: (altura - 4).toFixed(1),
        "text-anchor": "end", class: "svg-rotulo"
      }, rotuloX));
    }
    if (rotuloY) {
      svg.appendChild(criarSvg("text", {
        x: (padL + 4).toFixed(1), y: (padT - 6).toFixed(1),
        "text-anchor": "start", class: "svg-rotulo"
      }, rotuloY));
    }

    return { mapX, mapY, areaW, areaH, yEixo, xEixo };
  }

  function desenharSeta(svg, x1, y1, x2, y2, cor, tracejada = false) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const comp = Math.hypot(dx, dy);
    if (comp < 1) return;

    const tamPonta = Math.min(9, comp * 0.35);
    const ux = dx / comp;
    const uy = dy / comp;
    const bx = x2 - ux * tamPonta;
    const by = y2 - uy * tamPonta;
    const px = -uy * (tamPonta * 0.48);
    const py = ux * (tamPonta * 0.48);

    const linhaAttrs = {
      x1: x1.toFixed(1),
      y1: y1.toFixed(1),
      x2: bx.toFixed(1),
      y2: by.toFixed(1),
      stroke: cor,
      "stroke-width": "2.2",
      "stroke-linecap": "round"
    };
    if (tracejada) linhaAttrs["stroke-dasharray"] = "5 4";
    svg.appendChild(criarSvg("line", linhaAttrs));

    const pts = [
      `${x2.toFixed(1)},${y2.toFixed(1)}`,
      `${(bx + px).toFixed(1)},${(by + py).toFixed(1)}`,
      `${(bx - px).toFixed(1)},${(by - py).toFixed(1)}`
    ].join(" ");
    svg.appendChild(criarSvg("polygon", { points: pts, fill: cor }));
  }

  function renderizarFuncao(spec) {
    const largura = 360;
    const altura = 220;
    const padL = 36;
    const padR = 16;
    const padT = 18;
    const padB = 28;

    const xs = [];
    const ys = [];
    const curvas = Array.isArray(spec.curvas) ? spec.curvas : [];
    const pontos = Array.isArray(spec.pontos) ? spec.pontos : [];
    const assintotas = Array.isArray(spec.assintotas) ? spec.assintotas : [];

    curvas.forEach((c) => {
      (Array.isArray(c?.pontos) ? c.pontos : []).forEach((pt) => {
        if (Array.isArray(pt) && numValido(pt[0]) && numValido(pt[1])) {
          xs.push(pt[0]);
          ys.push(pt[1]);
        }
      });
    });
    pontos.forEach((p) => {
      if (p && numValido(p.x) && numValido(p.y)) {
        xs.push(p.x);
        ys.push(p.y);
      }
    });
    assintotas.forEach((a) => {
      if (a && numValido(a.x)) xs.push(a.x);
      if (a && numValido(a.y)) ys.push(a.y);
    });

    const xDom = calcularDominio(xs, spec.x, 0.08);
    const yDom = calcularDominio(ys, spec.y, 0.14);

    const svg = criarSvg("svg", {
      class: "card-grafico-svg",
      viewBox: `0 0 ${largura} ${altura}`,
      role: "img",
      "aria-label": spec.titulo || spec.legenda || "Gráfico de função"
    });

    const { mapX, mapY, areaW, areaH } = desenharPlanoCartesiano(svg, {
      xDom, yDom, padL, padR, padT, padB, largura, altura,
      rotuloX: spec.rotuloX || "x",
      rotuloY: spec.rotuloY || "y"
    });

    // Assíntotas tracejadas
    assintotas.forEach((a) => {
      if (!a) return;
      if (numValido(a.x)) {
        const px = mapX(a.x);
        svg.appendChild(criarSvg("line", {
          x1: px.toFixed(1), y1: padT, x2: px.toFixed(1), y2: padT + areaH,
          class: "svg-meta-90"
        }));
        if (a.rotulo) {
          svg.appendChild(criarSvg("text", {
            x: (px + 4).toFixed(1), y: (padT + 11).toFixed(1),
            class: "svg-rotulo"
          }, a.rotulo));
        }
      }
      if (numValido(a.y)) {
        const py = mapY(a.y);
        svg.appendChild(criarSvg("line", {
          x1: padL, y1: py.toFixed(1), x2: padL + areaW, y2: py.toFixed(1),
          class: "svg-meta-90"
        }));
        if (a.rotulo) {
          svg.appendChild(criarSvg("text", {
            x: (padL + areaW - 3).toFixed(1), y: (py - 4).toFixed(1),
            "text-anchor": "end", class: "svg-rotulo"
          }, a.rotulo));
        }
      }
    });

    // Curvas (com área sombreada opcional para integrais e distribuições)
    const yZeroClamped = Math.min(padT + areaH, Math.max(padT, mapY(0)));
    curvas.forEach((c, idx) => {
      const ptsValidos = (Array.isArray(c?.pontos) ? c.pontos : [])
        .filter((pt) => Array.isArray(pt) && numValido(pt[0]) && numValido(pt[1]));
      if (ptsValidos.length < 2) return;

      const cor = resolverCor(c.cor, idx === 0 ? "acento" : "azul");

      if (c.area) {
        const primeiro = ptsValidos[0];
        const ultimo = ptsValidos[ptsValidos.length - 1];
        const polyPts = [
          `${mapX(primeiro[0]).toFixed(1)},${yZeroClamped.toFixed(1)}`,
          ...ptsValidos.map((p) => `${mapX(p[0]).toFixed(1)},${mapY(p[1]).toFixed(1)}`),
          `${mapX(ultimo[0]).toFixed(1)},${yZeroClamped.toFixed(1)}`
        ].join(" ");
        svg.appendChild(criarSvg("polygon", {
          points: polyPts,
          fill: cor,
          "fill-opacity": "0.2"
        }));
      }

      const lineAttrs = {
        points: ptsValidos.map((p) => `${mapX(p[0]).toFixed(1)},${mapY(p[1]).toFixed(1)}`).join(" "),
        fill: "none",
        stroke: cor,
        "stroke-width": "2.2",
        "stroke-linecap": "round",
        "stroke-linejoin": "round"
      };
      if (c.estilo === "tracejada") {
        lineAttrs["stroke-dasharray"] = "5 4";
      }
      svg.appendChild(criarSvg("polyline", lineAttrs));

      if (c.rotulo) {
        const ult = ptsValidos[ptsValidos.length - 1];
        const lx = Math.min(padL + areaW - 4, mapX(ult[0]) + 4);
        const ly = Math.max(padT + 10, mapY(ult[1]) - 6);
        svg.appendChild(criarSvg("text", {
          x: lx.toFixed(1), y: ly.toFixed(1),
          "text-anchor": lx > padL + areaW - 32 ? "end" : "start",
          fill: cor,
          class: "svg-rotulo grafico-rotulo-destaque"
        }, c.rotulo));
      }
    });

    // Pontos abertos e fechados (limites, descontinuidades, vértices)
    pontos.forEach((p) => {
      if (!p || !numValido(p.x) || !numValido(p.y)) return;
      const px = mapX(p.x);
      const py = mapY(p.y);
      const cor = resolverCor(p.cor, "acento");
      svg.appendChild(criarSvg("circle", {
        cx: px.toFixed(1),
        cy: py.toFixed(1),
        r: "4.2",
        fill: p.aberto ? "var(--fundo)" : cor,
        stroke: cor,
        "stroke-width": "2"
      }));
      if (p.rotulo) {
        svg.appendChild(criarSvg("text", {
          x: (px + 7).toFixed(1),
          y: (py - 6).toFixed(1),
          class: "svg-rotulo"
        }, p.rotulo));
      }
    });

    return svg;
  }

  function renderizarBarras(spec) {
    const ehHist = spec.tipo === "histograma";
    const valores = Array.isArray(spec.valores) ? spec.valores.map(Number) : [];
    if (valores.length === 0 || valores.some((v) => !Number.isFinite(v))) return null;

    const categorias = Array.isArray(spec.categorias) ? spec.categorias : valores.map((_, i) => String(i + 1));
    const destaques = new Set(
      Array.isArray(spec.destaque)
        ? spec.destaque.map(Number)
        : (Number.isInteger(spec.destaque) ? [spec.destaque] : [])
    );

    const largura = 360;
    const altura = 210;
    const padL = 34;
    const padR = 14;
    const padT = 22;
    const padB = 34;
    const areaW = largura - padL - padR;
    const areaH = altura - padT - padB;
    const maxVal = Math.max(1, ...valores);

    const svg = criarSvg("svg", {
      class: "card-grafico-svg",
      viewBox: `0 0 ${largura} ${altura}`,
      role: "img",
      "aria-label": spec.titulo || spec.legenda || (ehHist ? "Histograma" : "Gráfico de barras")
    });

    svg.appendChild(criarSvg("line", { x1: padL, y1: padT + areaH, x2: padL + areaW, y2: padT + areaH, class: "svg-eixo" }));
    svg.appendChild(criarSvg("line", { x1: padL, y1: padT + areaH / 2, x2: padL + areaW, y2: padT + areaH / 2, class: "svg-grade" }));
    svg.appendChild(criarSvg("text", { x: padL - 6, y: padT + areaH + 3, "text-anchor": "end", class: "svg-rotulo" }, "0"));
    svg.appendChild(criarSvg("text", { x: padL - 6, y: padT + 4, "text-anchor": "end", class: "svg-rotulo" }, formatarTick(maxVal)));

    const passo = areaW / valores.length;
    const barW = ehHist ? Math.max(4, passo - 1.2) : Math.max(8, passo * 0.64);

    valores.forEach((val, i) => {
      const h = Math.max(2, (Math.max(0, val) / maxVal) * areaH);
      const x = padL + i * passo + (passo - barW) / 2;
      const y = padT + areaH - h;
      const corDestaque = destaques.has(i) ? resolverCor(spec.corDestaque, "amarelo") : resolverCor(spec.cor, "acento");

      svg.appendChild(criarSvg("rect", {
        x: x.toFixed(1),
        y: y.toFixed(1),
        width: barW.toFixed(1),
        height: h.toFixed(1),
        rx: ehHist ? "1.5" : "4",
        fill: corDestaque,
        "fill-opacity": destaques.has(i) ? "0.95" : "0.78"
      }));

      if (valores.length <= 10) {
        svg.appendChild(criarSvg("text", {
          x: (x + barW / 2).toFixed(1),
          y: (y - 5).toFixed(1),
          "text-anchor": "middle",
          class: "svg-valor"
        }, formatarTick(val)));
      }

      const cat = categorias[i] !== undefined ? String(categorias[i]) : "";
      if (cat && (valores.length <= 8 || i % 2 === 0)) {
        svg.appendChild(criarSvg("text", {
          x: (x + barW / 2).toFixed(1),
          y: (padT + areaH + 16).toFixed(1),
          "text-anchor": "middle",
          class: "svg-rotulo"
        }, cat));
      }
    });

    if (spec.rotuloX) {
      svg.appendChild(criarSvg("text", { x: (padL + areaW / 2).toFixed(1), y: (altura - 4).toFixed(1), "text-anchor": "middle", class: "svg-rotulo" }, spec.rotuloX));
    }

    return svg;
  }

  function renderizarBoxplot(spec) {
    const grupos = Array.isArray(spec.grupos) && spec.grupos.length > 0
      ? spec.grupos
      : (numValido(spec.min) && numValido(spec.q1) && numValido(spec.mediana) && numValido(spec.q3) && numValido(spec.max)
        ? [spec]
        : []);

    if (grupos.length === 0) return null;

    const todosNums = [];
    grupos.forEach((g) => {
      [g.min, g.q1, g.mediana, g.q3, g.max].forEach((v) => { if (numValido(v)) todosNums.push(v); });
      (Array.isArray(g.outliers) ? g.outliers : []).forEach((o) => { if (numValido(o)) todosNums.push(o); });
    });

    const xDom = calcularDominio(todosNums, spec.x, 0.1);
    const largura = 360;
    const temRotuloEsq = grupos.some((g) => g.rotulo);
    const padL = temRotuloEsq ? 56 : 22;
    const padR = 18;
    const padT = 16;
    const padB = 30;
    const altLinha = 46;
    const altura = Math.max(120, padT + padB + grupos.length * altLinha);
    const areaW = largura - padL - padR;
    const mapX = (x) => padL + ((x - xDom[0]) / (xDom[1] - xDom[0])) * areaW;

    const svg = criarSvg("svg", {
      class: "card-grafico-svg",
      viewBox: `0 0 ${largura} ${altura}`,
      role: "img",
      "aria-label": spec.titulo || spec.legenda || "Diagrama de caixa (boxplot)"
    });

    const yBase = altura - padB;
    svg.appendChild(criarSvg("line", { x1: padL, y1: yBase, x2: padL + areaW, y2: yBase, class: "svg-eixo" }));

    gerarTicks(xDom[0], xDom[1], 5).forEach((tx) => {
      const px = mapX(tx);
      svg.appendChild(criarSvg("line", { x1: px.toFixed(1), y1: padT, x2: px.toFixed(1), y2: yBase, class: "svg-grade" }));
      svg.appendChild(criarSvg("text", { x: px.toFixed(1), y: yBase + 16, "text-anchor": "middle", class: "svg-rotulo" }, formatarTick(tx)));
    });

    grupos.forEach((g, idx) => {
      const cy = padT + idx * altLinha + altLinha / 2;
      const boxH = 22;
      const cor = resolverCor(g.cor || spec.cor, "acento");
      const xMin = mapX(g.min);
      const xQ1 = mapX(g.q1);
      const xMed = mapX(g.mediana);
      const xQ3 = mapX(g.q3);
      const xMax = mapX(g.max);

      if (g.rotulo) {
        svg.appendChild(criarSvg("text", {
          x: padL - 8, y: cy + 3.5, "text-anchor": "end", class: "svg-rotulo"
        }, String(g.rotulo)));
      }

      // Bigodes
      svg.appendChild(criarSvg("line", { x1: xMin.toFixed(1), y1: cy, x2: xQ1.toFixed(1), y2: cy, stroke: cor, "stroke-width": "1.8" }));
      svg.appendChild(criarSvg("line", { x1: xQ3.toFixed(1), y1: cy, x2: xMax.toFixed(1), y2: cy, stroke: cor, "stroke-width": "1.8" }));
      svg.appendChild(criarSvg("line", { x1: xMin.toFixed(1), y1: cy - 7, x2: xMin.toFixed(1), y2: cy + 7, stroke: cor, "stroke-width": "1.8" }));
      svg.appendChild(criarSvg("line", { x1: xMax.toFixed(1), y1: cy - 7, x2: xMax.toFixed(1), y2: cy + 7, stroke: cor, "stroke-width": "1.8" }));

      // Caixa Q1..Q3
      svg.appendChild(criarSvg("rect", {
        x: Math.min(xQ1, xQ3).toFixed(1),
        y: (cy - boxH / 2).toFixed(1),
        width: Math.max(2, Math.abs(xQ3 - xQ1)).toFixed(1),
        height: boxH,
        rx: "4",
        fill: cor,
        "fill-opacity": "0.22",
        stroke: cor,
        "stroke-width": "2"
      }));

      // Mediana
      svg.appendChild(criarSvg("line", {
        x1: xMed.toFixed(1), y1: (cy - boxH / 2).toFixed(1),
        x2: xMed.toFixed(1), y2: (cy + boxH / 2).toFixed(1),
        stroke: cor, "stroke-width": "2.8"
      }));

      // Outliers
      (Array.isArray(g.outliers) ? g.outliers : []).forEach((o) => {
        if (!numValido(o)) return;
        svg.appendChild(criarSvg("circle", {
          cx: mapX(o).toFixed(1), cy: cy.toFixed(1), r: "3.6",
          fill: "var(--fundo)", stroke: resolverCor("vermelho"), "stroke-width": "1.8"
        }));
      });
    });

    return svg;
  }

  function renderizarDispersao(spec) {
    const pts = (Array.isArray(spec.pontos) ? spec.pontos : [])
      .filter((p) => Array.isArray(p) && numValido(p[0]) && numValido(p[1]));
    if (pts.length === 0) return null;

    const largura = 360;
    const altura = 220;
    const padL = 36;
    const padR = 16;
    const padT = 18;
    const padB = 28;

    const xDom = calcularDominio(pts.map((p) => p[0]), spec.x, 0.12);
    const yDom = calcularDominio(pts.map((p) => p[1]), spec.y, 0.14);

    const svg = criarSvg("svg", {
      class: "card-grafico-svg",
      viewBox: `0 0 ${largura} ${altura}`,
      role: "img",
      "aria-label": spec.titulo || spec.legenda || "Gráfico de dispersão"
    });

    const { mapX, mapY } = desenharPlanoCartesiano(svg, {
      xDom, yDom, padL, padR, padT, padB, largura, altura,
      rotuloX: spec.rotuloX || "x",
      rotuloY: spec.rotuloY || "y"
    });

    // Reta de tendência opcional (y = a + b*x ou dois pontos)
    if (spec.reta && typeof spec.reta === "object") {
      let x1, y1, x2, y2;
      if (numValido(spec.reta.a) && numValido(spec.reta.b)) {
        x1 = xDom[0];
        y1 = spec.reta.a + spec.reta.b * x1;
        x2 = xDom[1];
        y2 = spec.reta.a + spec.reta.b * x2;
      } else if (Array.isArray(spec.reta.pontos) && spec.reta.pontos.length >= 2) {
        [x1, y1] = spec.reta.pontos[0];
        [x2, y2] = spec.reta.pontos[1];
      }
      if (numValido(x1) && numValido(y1) && numValido(x2) && numValido(y2)) {
        svg.appendChild(criarSvg("line", {
          x1: mapX(x1).toFixed(1), y1: mapY(y1).toFixed(1),
          x2: mapX(x2).toFixed(1), y2: mapY(y2).toFixed(1),
          stroke: resolverCor(spec.reta.cor, "azul"),
          "stroke-width": "1.9",
          "stroke-dasharray": "5 4"
        }));
      }
    }

    const cor = resolverCor(spec.cor, "acento");
    pts.forEach((p) => {
      svg.appendChild(criarSvg("circle", {
        cx: mapX(p[0]).toFixed(1),
        cy: mapY(p[1]).toFixed(1),
        r: "3.8",
        fill: cor,
        "fill-opacity": "0.86"
      }));
    });

    return svg;
  }

  function renderizarVetores(spec) {
    const vetores = Array.isArray(spec.vetores) ? spec.vetores : [];
    if (vetores.length === 0) return null;

    const xs = [0];
    const ys = [0];
    vetores.forEach((v) => {
      const de = Array.isArray(v?.de) ? v.de : [0, 0];
      const para = Array.isArray(v?.para) ? v.para : null;
      if (numValido(de[0]) && numValido(de[1])) {
        xs.push(de[0]);
        ys.push(de[1]);
      }
      if (para && numValido(para[0]) && numValido(para[1])) {
        xs.push(para[0]);
        ys.push(para[1]);
      }
    });

    const xDom = calcularDominio(xs, spec.x, 0.18);
    const yDom = calcularDominio(ys, spec.y, 0.18);

    const largura = 360;
    const altura = 220;
    const padL = 36;
    const padR = 16;
    const padT = 18;
    const padB = 28;

    const svg = criarSvg("svg", {
      class: "card-grafico-svg",
      viewBox: `0 0 ${largura} ${altura}`,
      role: "img",
      "aria-label": spec.titulo || spec.legenda || "Representação de vetores no plano"
    });

    const { mapX, mapY } = desenharPlanoCartesiano(svg, {
      xDom, yDom, padL, padR, padT, padB, largura, altura,
      rotuloX: spec.rotuloX || "x",
      rotuloY: spec.rotuloY || "y"
    });

    const coresPadrao = ["acento", "azul", "verde", "amarelo", "vermelho"];
    vetores.forEach((v, idx) => {
      const de = Array.isArray(v?.de) && numValido(v.de[0]) && numValido(v.de[1]) ? v.de : [0, 0];
      const para = Array.isArray(v?.para) && numValido(v.para[0]) && numValido(v.para[1]) ? v.para : null;
      if (!para) return;

      const x1 = mapX(de[0]);
      const y1 = mapY(de[1]);
      const x2 = mapX(para[0]);
      const y2 = mapY(para[1]);
      const cor = resolverCor(v.cor, coresPadrao[idx % coresPadrao.length]);

      desenharSeta(svg, x1, y1, x2, y2, cor, v.estilo === "tracejada");

      if (v.rotulo) {
        svg.appendChild(criarSvg("text", {
          x: ((x1 + x2) / 2 + 6).toFixed(1),
          y: ((y1 + y2) / 2 - 6).toFixed(1),
          fill: cor,
          class: "svg-rotulo grafico-rotulo-destaque"
        }, v.rotulo));
      }
    });

    return svg;
  }

  function caminhoImagemLocalSeguro(src) {
    const limpo = String(src || "").trim();
    if (!limpo) return null;
    if (/^(?:https?:|javascript:|data:|\/\/)/i.test(limpo)) return null;
    if (limpo.includes("..")) return null;
    return limpo.startsWith("./") ? limpo : `./${limpo.replace(/^\/+/, "")}`;
  }

  function renderizarGrafico(spec) {
    if (!spec || typeof spec !== "object" || !TIPOS_VALIDOS.has(spec.tipo)) {
      return null;
    }

    const fig = document.createElement("figure");
    fig.className = "card-grafico-wrap";
    fig.dataset.graficoTipo = spec.tipo;

    if (spec.tipo === "imagem") {
      const srcSeguro = caminhoImagemLocalSeguro(spec.src);
      if (!srcSeguro) return null;
      const img = document.createElement("img");
      img.className = "card-grafico-img";
      img.src = srcSeguro;
      img.alt = String(spec.alt || spec.legenda || "Ilustração do card");
      img.loading = "lazy";
      fig.appendChild(img);
    } else {
      let svg = null;
      if (spec.tipo === "funcao") svg = renderizarFuncao(spec);
      else if (spec.tipo === "barras" || spec.tipo === "histograma") svg = renderizarBarras(spec);
      else if (spec.tipo === "boxplot") svg = renderizarBoxplot(spec);
      else if (spec.tipo === "dispersao") svg = renderizarDispersao(spec);
      else if (spec.tipo === "vetores") svg = renderizarVetores(spec);

      if (!svg) return null;
      fig.appendChild(svg);
    }

    const textoLegenda = spec.legenda || spec.titulo || "";
    if (textoLegenda) {
      const cap = document.createElement("figcaption");
      cap.className = "card-grafico-legenda";
      cap.textContent = String(textoLegenda);
      fig.appendChild(cap);
    }

    return fig;
  }

  function descreverGraficoTexto(spec) {
    if (!spec || typeof spec !== "object" || !TIPOS_VALIDOS.has(spec.tipo)) return "";
    const partes = [`tipo ${spec.tipo}`];
    if (spec.titulo || spec.legenda) partes.push(`"${spec.titulo || spec.legenda}"`);
    if (spec.tipo === "barras" || spec.tipo === "histograma") {
      if (Array.isArray(spec.valores)) partes.push(`valores=[${spec.valores.join(", ")}]`);
    } else if (spec.tipo === "boxplot") {
      const g = Array.isArray(spec.grupos) ? spec.grupos[0] : spec;
      if (g && numValido(g.mediana)) {
        partes.push(`min=${g.min}, Q1=${g.q1}, med=${g.mediana}, Q3=${g.q3}, max=${g.max}`);
      }
    } else if (spec.tipo === "funcao" && Array.isArray(spec.pontos) && spec.pontos.length > 0) {
      const descPts = spec.pontos
        .slice(0, 4)
        .map((p) => `(${p.x},${p.y})${p.aberto ? " aberto" : " fechado"}`)
        .join(", ");
      partes.push(`pontos: ${descPts}`);
    } else if (spec.tipo === "vetores" && Array.isArray(spec.vetores)) {
      const descV = spec.vetores
        .slice(0, 4)
        .map((v) => `${v.rotulo || "v"}=(${(v.para || []).join(",")})`)
        .join(", ");
      if (descV) partes.push(descV);
    }
    return `[Gráfico: ${partes.join("; ")}]`;
  }

  window.TutoriaGraficos = {
    TIPOS_VALIDOS: Array.from(TIPOS_VALIDOS),
    renderizarGrafico,
    descreverGraficoTexto
  };
})();
