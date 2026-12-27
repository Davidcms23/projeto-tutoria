(function () {
  const Tutoria = window.Tutoria;
  const Banco = window.TutoriaBanco;
  const Icones = window.TutoriaIcones;
  const SVG_NS = "http://www.w3.org/2000/svg";
  const MS_DIA = 24 * 60 * 60 * 1000;

  function criarSvg(tag, attrs = {}, texto = null) {
    const el = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs).forEach((k) => el.setAttribute(k, String(attrs[k])));
    if (texto !== null) el.textContent = texto;
    return el;
  }

  function formatarDataCurta(ms) {
    if (!ms) return "—";
    const d = new Date(ms);
    const dia = String(d.getDate()).padStart(2, "0");
    const mes = String(d.getMonth() + 1).padStart(2, "0");
    return `${dia}/${mes}`;
  }

  async function renderizar(container, ctx, disciplinaInicialId) {
    const { semestreId, catalogo, obterCardsDisciplina, abrirGraficoFullscreen, ultimaDisciplinaId, registrarUltimaDisciplina } = ctx;
    const semestre = catalogo[semestreId];
    const disciplinas = semestre?.disciplinas || [];

    if (disciplinas.length === 0) {
      Tutoria.mostrarAviso(container, "Nenhuma disciplina encontrada neste semestre.");
      return;
    }

    let disciplinaId = disciplinas.some((d) => d.id === disciplinaInicialId)
      ? disciplinaInicialId
      : (disciplinas.some((d) => d.id === ultimaDisciplinaId) ? ultimaDisciplinaId : disciplinas[0].id);

    registrarUltimaDisciplina(disciplinaId);
    document.title = "Plano — Tutoria";

    const estado = {
      disciplinaId,
      escopo: "geral",
      cardsPorUnidade: { 1: [], 2: [], 3: [] },
      mapaFsrs: {},
      revlog: [],
      sim: null
    };

    const wrap = document.createElement("div");
    wrap.className = "view-fade";

    const intro = document.createElement("section");
    intro.className = "intro intro-compacta";

    const h1 = document.createElement("h1");
    h1.textContent = "Plano";

    const selectDisc = document.createElement("select");
    selectDisc.id = "seletor-disciplina-plano";
    selectDisc.className = "campo-baralho seletor-escopo-topo";
    selectDisc.setAttribute("aria-label", "Selecionar disciplina do plano");

    disciplinas.forEach((d) => {
      const opt = document.createElement("option");
      opt.value = d.id;
      opt.textContent = d.nome;
      selectDisc.appendChild(opt);
    });
    selectDisc.value = disciplinaId;

    intro.append(h1, selectDisc);

    const doc = document.createElement("div");
    doc.className = "est-documento";

    // 1. Meta de cards novos por dia
    const secMeta = document.createElement("section");
    secMeta.className = "est-secao est-secao-primeira";
    const rotMeta = document.createElement("p");
    rotMeta.className = "rotulo-secao";
    rotMeta.textContent = "META DE CARDS NOVOS / DIA";

    const elHojeTexto = document.createElement("p");
    elHojeTexto.id = "plano-hoje-texto";
    elHojeTexto.className = "meta-resumo-principal";

    const elBarraHoje = document.createElement("div");
    elBarraHoje.className = "meta-barra-wrap";

    const elDivisaoTexto = document.createElement("p");
    elDivisaoTexto.id = "plano-divisao-texto";
    elDivisaoTexto.className = "meta-detalhe";

    const editor = document.createElement("div");
    editor.className = "plano-editor";

    const presetsWrap = document.createElement("div");
    presetsWrap.className = "meta-presets";
    const btnsPreset = [];
    [5, 10, 15, 20].forEach((val) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn-preset-meta";
      b.dataset.planoMeta = String(val);
      b.textContent = `${val}/dia`;
      b.addEventListener("click", () => {
        Tutoria.salvarMetaNovos(estado.disciplinaId, val);
        elInputMeta.value = String(val);
        recalcularERenderizar();
      });
      btnsPreset.push(b);
      presetsWrap.appendChild(b);
    });

    const linhaInput = document.createElement("div");
    linhaInput.className = "meta-input-linha";
    const elInputMeta = document.createElement("input");
    elInputMeta.id = "input-plano-meta";
    elInputMeta.className = "campo-baralho";
    elInputMeta.type = "number";
    elInputMeta.min = "1";
    elInputMeta.max = "100";
    elInputMeta.step = "1";
    elInputMeta.setAttribute("aria-label", "Cards novos por dia");

    const btnSalvar = document.createElement("button");
    btnSalvar.type = "button";
    btnSalvar.id = "btn-salvar-plano-meta";
    btnSalvar.className = "btn-acao-primaria btn-salvar-meta";
    btnSalvar.textContent = "Salvar";
    btnSalvar.addEventListener("click", () => {
      const salvo = Tutoria.salvarMetaNovos(estado.disciplinaId, elInputMeta.value);
      elInputMeta.value = String(salvo);
      recalcularERenderizar();
    });

    linhaInput.append(elInputMeta, btnSalvar);
    editor.append(presetsWrap, linhaInput);
    secMeta.append(rotMeta, elHojeTexto, elBarraHoje, elDivisaoTexto, editor);

    // 2. Gráfico de projeção probabilística FSRS-5
    const secGraf = document.createElement("section");
    secGraf.className = "est-secao";

    const topoGraf = document.createElement("div");
    topoGraf.className = "est-secao-topo";
    const rotGraf = document.createElement("p");
    rotGraf.className = "rotulo-secao";
    rotGraf.textContent = "PROJEÇÃO PROBABILÍSTICA (FSRS-5)";

    const btnFs = document.createElement("button");
    btnFs.type = "button";
    btnFs.id = "btn-plano-fs";
    btnFs.className = "btn-tela-cheia";
    btnFs.setAttribute("aria-label", "Ampliar gráfico de projeção");
    btnFs.title = "Tela cheia";
    btnFs.appendChild(Icones.criar("maximize", "icone-tela-cheia"));
    topoGraf.append(rotGraf, btnFs);

    const abas = document.createElement("div");
    abas.className = "plano-abas";
    abas.setAttribute("role", "tablist");
    const btnsAba = [];
    [
      { id: "geral", label: "Geral" },
      { id: "1", label: "Unid. 1" },
      { id: "2", label: "Unid. 2" },
      { id: "3", label: "Unid. 3" }
    ].forEach((a) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = a.id === "geral" ? "btn-aba-plano ativo" : "btn-aba-plano";
      b.dataset.escopo = a.id;
      b.setAttribute("role", "tab");
      b.setAttribute("aria-selected", String(a.id === "geral"));
      b.textContent = a.label;
      b.addEventListener("click", () => {
        estado.escopo = a.id;
        renderizarGrafico();
        renderizarListaUnidades();
      });
      btnsAba.push(b);
      abas.appendChild(b);
    });

    const elResumoEscopo = document.createElement("p");
    elResumoEscopo.id = "plano-resumo-escopo";
    elResumoEscopo.className = "meta-previsao plano-resumo-escopo";

    const elCargaTexto = document.createElement("p");
    elCargaTexto.id = "plano-carga-texto";
    elCargaTexto.className = "meta-previsao plano-carga-texto";

    const elGrafico = document.createElement("div");
    elGrafico.id = "grafico-plano";
    elGrafico.className = "est-grafico-wrap";

    const legenda = document.createElement("div");
    legenda.className = "progresso-legenda plano-legenda";
    legenda.setAttribute("aria-hidden", "true");
    [
      { cls: "legenda-linha legenda-linha-solida", txt: "Consolidados (S ≥ 21d)" },
      { cls: "legenda-linha legenda-linha-tracejada", txt: "Vistos" }
    ].forEach((item) => {
      const sp = document.createElement("span");
      sp.className = "progresso-legenda-item";
      const ln = document.createElement("span");
      ln.className = item.cls;
      const lb = document.createElement("span");
      lb.textContent = item.txt;
      sp.append(ln, lb);
      legenda.appendChild(sp);
    });

    secGraf.append(topoGraf, abas, elResumoEscopo, elCargaTexto, elGrafico, legenda);

    // 3. Lista Geral e por Unidade
    const secLista = document.createElement("section");
    secLista.className = "est-secao";
    const rotLista = document.createElement("p");
    rotLista.className = "rotulo-secao";
    rotLista.textContent = "GERAL E POR UNIDADE";
    const elLista = document.createElement("div");
    elLista.id = "lista-previsao-unidades";
    elLista.className = "est-tabela-aberta plano-lista-unidades";
    secLista.append(rotLista, elLista);

    // 4. Probabilidade de dificuldade por tema / assunto
    const secTemas = document.createElement("section");
    secTemas.className = "est-secao";
    const rotTemas = document.createElement("p");
    rotTemas.className = "rotulo-secao";
    rotTemas.textContent = "PROBABILIDADE DE DIFICULDADE POR TEMA";

    const elResumoProbs = document.createElement("p");
    elResumoProbs.id = "plano-probs-geral";
    elResumoProbs.className = "meta-previsao plano-resumo-escopo";

    const elListaTemas = document.createElement("div");
    elListaTemas.id = "lista-dificuldade-temas";
    elListaTemas.className = "est-tabela-aberta plano-lista-unidades";

    const legendaProbs = document.createElement("div");
    legendaProbs.className = "progresso-legenda plano-legenda";
    legendaProbs.setAttribute("aria-hidden", "true");
    [
      { cls: "amostra-prob prob-errei", txt: "Errei" },
      { cls: "amostra-prob prob-dificil", txt: "Difícil" },
      { cls: "amostra-prob prob-bom", txt: "Bom" },
      { cls: "amostra-prob prob-facil", txt: "Fácil" }
    ].forEach((item) => {
      const sp = document.createElement("span");
      sp.className = "progresso-legenda-item";
      const dot = document.createElement("span");
      dot.className = item.cls;
      const lb = document.createElement("span");
      lb.textContent = item.txt;
      sp.append(dot, lb);
      legendaProbs.appendChild(sp);
    });

    secTemas.append(rotTemas, elResumoProbs, elListaTemas, legendaProbs);

    doc.append(secMeta, secGraf, secLista, secTemas);
    wrap.append(intro, doc);
    container.replaceChildren(wrap);

    function obterAlvoEscopo() {
      if (!estado.sim) return null;
      if (estado.escopo === "geral") {
        return { rotulo: "GERAL", dados: estado.sim.geral };
      }
      const u = Number(estado.escopo);
      return { rotulo: `UNIDADE ${u}`, dados: estado.sim.unidades[u] };
    }

    function renderizarMeta() {
      const s = estado.sim;
      const totalSessaoHoje = s.pendentesHoje + s.novosRestantesHoje;
      const pctNovosHoje = s.metaNovos > 0
        ? Math.min(100, Math.round((s.novosFeitosHoje / s.metaNovos) * 100))
        : 100;

      elHojeTexto.textContent = `Novos hoje: ${s.novosFeitosHoje}/${s.metaNovos} cards`;
      elBarraHoje.replaceChildren(
        Tutoria.criarBarraProgresso({
          rotulo: "Meta de novos hoje",
          revisados: Math.min(s.novosFeitosHoje, s.metaNovos),
          total: s.metaNovos,
          porcentagem: pctNovosHoje,
          compacta: true
        })
      );

      if (s.geral.total === 0) {
        elDivisaoTexto.textContent = "Sem cards cadastrados nesta disciplina.";
      } else if (totalSessaoHoje === 0) {
        elDivisaoTexto.textContent = `Sessão de hoje concluída (${s.feitosHoje} revisados hoje).`;
      } else {
        elDivisaoTexto.textContent = `Sessão restante hoje: ${s.pendentesHoje} pendente(s) + ${s.novosRestantesHoje} novo(s) = ${totalSessaoHoje} cards`;
      }

      if (document.activeElement !== elInputMeta) {
        elInputMeta.value = String(s.metaNovos);
      }
      btnsPreset.forEach((b) => {
        b.classList.toggle("ativo", Number(b.dataset.planoMeta) === s.metaNovos);
      });
    }

    function renderizarGrafico() {
      const alvo = obterAlvoEscopo();
      const s = estado.sim;

      btnsAba.forEach((b) => {
        const ativo = b.dataset.escopo === estado.escopo;
        b.classList.toggle("ativo", ativo);
        b.setAttribute("aria-selected", String(ativo));
      });

      if (!alvo || !alvo.dados || alvo.dados.total === 0 || !alvo.dados.serie.length) {
        elResumoEscopo.textContent = "Sem cards cadastrados neste escopo.";
        elCargaTexto.textContent = "";
        elGrafico.replaceChildren();
        btnFs.hidden = true;
        return;
      }

      btnFs.hidden = false;
      const d = alvo.dados;
      const sufixoDom = d.estimativaAlemHorizonte ? "+" : "";
      if (d.concluido) {
        elResumoEscopo.textContent = `Concluída (${d.total}/${d.total} consolidados).`;
      } else if (d.novos > 0) {
        elResumoEscopo.textContent = `Vistos até ${formatarDataCurta(d.dataVerTodos)} (${d.diasVerTodos}d) · domínio em ${formatarDataCurta(d.dataConsolidar)}${sufixoDom}`;
      } else {
        elResumoEscopo.textContent = `Todos vistos · domínio estimado em ${formatarDataCurta(d.dataConsolidar)}${sufixoDom}`;
      }

      const est = s.estimativaNotas;
      const origemProb = est.usaPrior ? "base inicial" : `${est.totalReal} avaliações`;
      elCargaTexto.textContent = `Carga estimada: média ~${s.cargaMediaDia}/dia · pico ~${s.picoRevisoesDia}/dia (${origemProb})`;

      const serie = d.serie;
      const agora = Date.now();
      const diasMax = Math.max(1, serie[serie.length - 1].dia);
      const largura = 560;
      const altura = 220;
      const padL = 38;
      const padR = 18;
      const padT = 22;
      const padB = 32;
      const areaW = largura - padL - padR;
      const areaH = altura - padT - padB;
      const mapX = (dia) => padL + (dia / diasMax) * areaW;
      const mapY = (pct) => padT + (1 - pct / 100) * areaH;

      const svg = criarSvg("svg", {
        class: "est-svg",
        viewBox: `0 0 ${largura} ${altura}`,
        role: "img",
        "aria-label": `Projeção probabilística (${alvo.rotulo})`
      });

      [100, 50, 0].forEach((nivel) => {
        const y = mapY(nivel);
        svg.appendChild(criarSvg("line", {
          x1: padL, y1: y.toFixed(1), x2: largura - padR, y2: y.toFixed(1),
          class: nivel === 0 ? "svg-eixo" : "svg-grade"
        }));
        svg.appendChild(criarSvg("text", {
          x: padL - 6, y: (y + 3).toFixed(1), "text-anchor": "end", class: "svg-rotulo"
        }, `${nivel}%`));
      });

      if (estado.escopo === "geral") {
        const unidadesComNovos = Tutoria.UNIDADES_PADRAO
          .map((u) => s.unidades[u])
          .filter((du) => du && du.novos > 0);
        if (unidadesComNovos.length > 1) {
          unidadesComNovos.forEach((du) => {
            if (du.diasVerTodos > 0 && du.diasVerTodos < diasMax) {
              const xm = mapX(du.diasVerTodos);
              svg.appendChild(criarSvg("line", {
                x1: xm.toFixed(1), y1: padT, x2: xm.toFixed(1), y2: padT + areaH,
                class: "svg-grade"
              }));
              svg.appendChild(criarSvg("text", {
                x: xm.toFixed(1), y: padT - 6, "text-anchor": "middle", class: "svg-rotulo"
              }, `U${du.unidade}`));
            }
          });
        }
      }

      const ptsVistos = serie.map((p) => `${mapX(p.dia).toFixed(1)},${mapY(p.pctVistos).toFixed(1)}`).join(" ");
      svg.appendChild(criarSvg("polyline", { points: ptsVistos, fill: "none", class: "svg-curva-secundaria" }));

      const ptsCons = serie.map((p) => `${mapX(p.dia).toFixed(1)},${mapY(p.pctConsolidados).toFixed(1)}`).join(" ");
      svg.appendChild(criarSvg("polyline", { points: ptsCons, fill: "none", class: "svg-curva" }));

      if (d.novos > 0 && d.diasVerTodos > 0 && d.diasVerTodos <= diasMax) {
        svg.appendChild(criarSvg("circle", {
          cx: mapX(d.diasVerTodos).toFixed(1), cy: mapY(100).toFixed(1), r: 3.6, class: "svg-ponto-meta"
        }));
      }
      if (!d.concluido && d.diasConsolidar > 0 && d.diasConsolidar <= diasMax) {
        const ptFinal = serie[Math.min(serie.length - 1, d.diasConsolidar)];
        svg.appendChild(criarSvg("circle", {
          cx: mapX(d.diasConsolidar).toFixed(1), cy: mapY(ptFinal.pctConsolidados).toFixed(1), r: 4.4, class: "svg-ponto-atual"
        }));
      }

      const diaMeio = Math.round(diasMax / 2);
      [0, diaMeio, diasMax].forEach((dia, idx) => {
        const rotulo = idx === 0 ? "Hoje" : formatarDataCurta(agora + dia * MS_DIA);
        svg.appendChild(criarSvg("text", {
          x: mapX(dia).toFixed(1),
          y: altura - 8,
          "text-anchor": idx === 0 ? "start" : (idx === 2 ? "end" : "middle"),
          class: "svg-rotulo"
        }, rotulo));
      });

      elGrafico.replaceChildren(svg);
    }

    function criarLinhaEscopo(idEscopo, titulo, dados) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = estado.escopo === idEscopo ? "est-linha-aberta ativo" : "est-linha-aberta";
      btn.dataset.linhaEscopo = idEscopo;

      const topo = document.createElement("div");
      topo.className = "est-linha-topo";
      const nomeEl = document.createElement("span");
      nomeEl.className = "est-linha-id";
      nomeEl.textContent = titulo;
      const contagem = document.createElement("span");
      contagem.className = "est-linha-metricas";
      contagem.textContent = `${dados.consolidados}/${dados.total} consolidados`;
      topo.append(nomeEl, contagem);

      const barraWrap = document.createElement("div");
      barraWrap.className = "plano-linha-barra";
      const trilha = document.createElement("span");
      trilha.className = "btn-unidade-trilha";
      const apr = document.createElement("span");
      apr.className = "btn-unidade-camada-aprendendo";
      apr.style.width = `${dados.pctIniciado || 0}%`;
      const cons = document.createElement("span");
      cons.className = "btn-unidade-preenchimento";
      cons.style.width = `${dados.pctConsolidado || 0}%`;
      trilha.append(apr, cons);
      barraWrap.appendChild(trilha);

      const prev = document.createElement("p");
      prev.className = "est-linha-metricas";
      if (dados.total === 0) prev.textContent = "Sem cards";
      else if (dados.concluido) prev.textContent = "Concluída";
      else if (dados.novos > 0) prev.textContent = `Vistos até ${formatarDataCurta(dados.dataVerTodos)} · Domínio ${formatarDataCurta(dados.dataConsolidar)}`;
      else prev.textContent = `Todos vistos · Domínio ${formatarDataCurta(dados.dataConsolidar)}`;

      btn.append(topo, barraWrap, prev);
      btn.addEventListener("click", () => {
        estado.escopo = idEscopo;
        renderizarGrafico();
        renderizarListaUnidades();
      });
      return btn;
    }

    function renderizarListaUnidades() {
      const s = estado.sim;
      const itens = [
        criarLinhaEscopo("geral", "Geral (todas as unidades)", s.geral)
      ];
      Tutoria.UNIDADES_PADRAO.forEach((u) => {
        itens.push(criarLinhaEscopo(String(u), `Unidade ${u}`, s.unidades[u]));
      });
      elLista.replaceChildren(...itens);
    }

    function renderizarDificuldadeTemas() {
      const s = estado.sim;
      const est = s.estimativaNotas;
      elResumoProbs.textContent = est.usaPrior
        ? `Disciplina (estimativa inicial): Errei ${est.pct[1]}% · Difícil ${est.pct[2]}% · Bom ${est.pct[3]}% · Fácil ${est.pct[4]}%`
        : `Disciplina (${est.totalReal} revisões): Errei ${est.pct[1]}% · Difícil ${est.pct[2]}% · Bom ${est.pct[3]}% · Fácil ${est.pct[4]}%`;

      if (!s.perfilTemas || s.perfilTemas.length === 0) {
        const p = document.createElement("p");
        p.className = "est-nota-rodape";
        p.textContent = "Sem temas cadastrados nesta disciplina.";
        elListaTemas.replaceChildren(p);
        return;
      }

      const linhas = s.perfilTemas.map((tema) => {
        const row = document.createElement("div");
        row.className = "tema-prob-linha";

        const topo = document.createElement("div");
        topo.className = "est-linha-topo";

        const nome = document.createElement("span");
        nome.className = "est-linha-id";
        nome.textContent = tema.rotulo;

        const meta = document.createElement("span");
        meta.className = "est-linha-metricas";
        meta.textContent = tema.totalRevisoes > 0
          ? `${tema.totalCards} cards · ${tema.totalRevisoes} rev.`
          : `${tema.totalCards} cards · inicial`;

        topo.append(nome, meta);

        // Barra empilhada 4 cores (Errei / Difícil / Bom / Fácil)
        const barra = document.createElement("div");
        barra.className = "barra-prob-4";
        barra.setAttribute(
          "aria-label",
          `${tema.rotulo}: Errei ${tema.pct[1]}%, Difícil ${tema.pct[2]}%, Bom ${tema.pct[3]}%, Fácil ${tema.pct[4]}%`
        );

        [
          { cls: "prob-seg prob-errei", val: tema.probs[1] * 100 },
          { cls: "prob-seg prob-dificil", val: tema.probs[2] * 100 },
          { cls: "prob-seg prob-bom", val: tema.probs[3] * 100 },
          { cls: "prob-seg prob-facil", val: tema.probs[4] * 100 }
        ].forEach((seg) => {
          const sp = document.createElement("span");
          sp.className = seg.cls;
          sp.style.width = `${seg.val.toFixed(1)}%`;
          barra.appendChild(sp);
        });

        const detalhes = document.createElement("p");
        detalhes.className = "est-linha-metricas";
        detalhes.textContent = `Errei ${tema.pct[1]}% · Difícil ${tema.pct[2]}% · Bom ${tema.pct[3]}% · Fácil ${tema.pct[4]}%`;

        row.append(topo, barra, detalhes);
        return row;
      });

      elListaTemas.replaceChildren(...linhas);
    }

    function recalcularERenderizar() {
      const metaNovos = Tutoria.obterMetaNovos(estado.disciplinaId);
      estado.sim = Tutoria.simularProjecaoFSRS({
        metaNovos,
        cardsPorUnidade: estado.cardsPorUnidade,
        mapaFsrs: estado.mapaFsrs,
        revlog: estado.revlog
      });
      renderizarMeta();
      renderizarGrafico();
      renderizarListaUnidades();
      renderizarDificuldadeTemas();
    }

    async function carregarDisciplina(novaDiscId) {
      estado.disciplinaId = novaDiscId;
      estado.escopo = "geral";
      registrarUltimaDisciplina(novaDiscId);

      const [cardsPorUnidade, mapaFsrs, revlog] = await Promise.all([
        obterCardsDisciplina(semestreId, novaDiscId),
        Banco ? Banco.obterMapaCards() : Promise.resolve({}),
        Banco ? Banco.listarRevlog(novaDiscId) : Promise.resolve([])
      ]);
      if (!container.contains(wrap)) return;

      estado.cardsPorUnidade = cardsPorUnidade;
      estado.mapaFsrs = mapaFsrs;
      estado.revlog = revlog;
      recalcularERenderizar();
    }

    selectDisc.addEventListener("change", () => {
      carregarDisciplina(selectDisc.value);
    });

    btnFs.addEventListener("click", () => {
      const svg = elGrafico.querySelector("svg");
      const alvo = obterAlvoEscopo();
      if (!svg || !alvo) return;
      abrirGraficoFullscreen({
        tag: "PLANO",
        titulo: `PROJEÇÃO · ${alvo.rotulo}`,
        desc: `${elResumoEscopo.textContent} · ${elCargaTexto.textContent}`,
        svg
      });
    });

    await carregarDisciplina(disciplinaId);
  }

  window.TutoriaViews = window.TutoriaViews || {};
  window.TutoriaViews.plano = { renderizar };
})();
