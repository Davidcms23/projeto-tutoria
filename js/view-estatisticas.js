(function () {
  const Tutoria = window.Tutoria;
  const FSRS = window.TutoriaFSRS;
  const Banco = window.TutoriaBanco;
  const Icones = window.TutoriaIcones;
  const SVG_NS = "http://www.w3.org/2000/svg";

  function criarSvg(tag, attrs = {}, texto = null) {
    const el = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs).forEach((k) => el.setAttribute(k, String(attrs[k])));
    if (texto !== null) el.textContent = texto;
    return el;
  }

  function criarKpi(rotulo, valor) {
    const item = document.createElement("div");
    item.className = "kpi-limpo";
    const v = document.createElement("p");
    v.className = "kpi-valor";
    v.textContent = valor;
    const r = document.createElement("p");
    r.className = "kpi-rotulo";
    r.textContent = rotulo;
    item.append(v, r);
    return item;
  }

  function inicioDoDiaMs(ms) {
    const d = new Date(ms);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }

  function abrirJanelaCardSelecionado(card, st, rotuloCurto) {
    const ov = document.getElementById("overlay-modal-ui");
    if (!ov || !card) return;

    const backdrop = document.createElement("div");
    backdrop.className = "sheet-backdrop";
    backdrop.addEventListener("click", () => Tutoria.fecharModalSimples("overlay-modal-ui"));

    const painel = document.createElement("div");
    painel.className = "sheet-painel modal-card-preview";
    painel.setAttribute("role", "dialog");
    painel.setAttribute("aria-modal", "true");
    painel.setAttribute("aria-label", rotuloCurto || "Visualizar card");

    const topo = document.createElement("div");
    topo.className = "sheet-topo";

    const h2 = document.createElement("h2");
    h2.textContent = rotuloCurto || card.id;

    const btnX = document.createElement("button");
    btnX.type = "button";
    btnX.className = "btn-icone-compacto";
    btnX.setAttribute("aria-label", "Fechar visualização do card");
    btnX.appendChild(Icones.criar("x", "icone-ui"));
    btnX.addEventListener("click", () => Tutoria.fecharModalSimples("overlay-modal-ui"));
    topo.append(h2, btnX);

    const frente = document.createElement("p");
    frente.className = "texto-principal";
    frente.textContent = card.frente;

    const verso = document.createElement("div");
    verso.className = "bloco-explicacao";
    const rotResp = document.createElement("p");
    rotResp.className = "explicacao-titulo";
    rotResp.textContent = "RESPOSTA";
    const txtResp = document.createElement("p");
    txtResp.className = "explicacao-texto";
    txtResp.textContent = card.verso;
    verso.append(rotResp, txtResp);
    if (card.graficoVerso && window.TutoriaGraficos) {
      const figV = window.TutoriaGraficos.renderizarGrafico(card.graficoVerso);
      if (figV) verso.appendChild(figV);
    }

    const metricas = document.createElement("p");
    metricas.className = "est-nota-rodape";
    if (st) {
      const r = FSRS.calcularRetentividade(st, Date.now());
      const rPct = r === null ? "—" : `${Math.round(r * 100)}%`;
      metricas.textContent = `S = ${st.stability.toFixed(1)}d · D = ${st.difficulty.toFixed(1)} · R = ${rPct}`;
    }

    painel.append(topo, frente);
    if (card.graficoFrente && window.TutoriaGraficos) {
      const figF = window.TutoriaGraficos.renderizarGrafico(card.graficoFrente);
      if (figF) painel.appendChild(figF);
    }
    painel.append(verso, metricas);
    ov.replaceChildren(backdrop, painel);
    ov.hidden = false;
    document.body.classList.add("cards-tela-cheia-ativa");
    Tutoria.renderizarMath(painel);
  }

  async function renderizar(container, ctx, disciplinaInicialId) {
    const { semestreId, catalogo, obterCardsSemestre, abrirGraficoFullscreen, registrarUltimaDisciplina } = ctx;
    const semestre = catalogo[semestreId];
    const disciplinas = semestre?.disciplinas || [];

    const escopoInicial = disciplinas.some((d) => d.id === disciplinaInicialId)
      ? disciplinaInicialId
      : "__semestre__";

    if (escopoInicial !== "__semestre__") {
      registrarUltimaDisciplina(escopoInicial);
    }
    document.title = "Estatísticas & FSRS — Tutoria";

    const estado = {
      escopoId: escopoInicial,
      cardsEscopo: [],
      estudadosAtual: [],
      mapaFsrs: {},
      revlog: [],
      cardSelecionadoId: "__media__"
    };

    const wrap = document.createElement("div");
    wrap.className = "view-fade";

    const intro = document.createElement("section");
    intro.className = "intro intro-compacta";

    const h1 = document.createElement("h1");
    h1.textContent = "Estatísticas & FSRS";

    // Seletor suave customizado de escopo (sem <select> pontudo)
    const seletorEscopo = Tutoria.criarSeletorSuave({
      id: "seletor-escopo-est",
      ariaLabel: "Selecionar escopo das estatísticas",
      tituloModal: "Escolher escopo",
      aoMudar: (novoEscopo) => {
        estado.escopoId = novoEscopo;
        estado.cardSelecionadoId = "__media__";
        if (estado.escopoId !== "__semestre__") registrarUltimaDisciplina(estado.escopoId);
        fecharConfirmacao();
        recarregarTudo();
      }
    });

    const opcoesEscopo = [
      { value: "__semestre__", label: `${semestre ? semestre.titulo : "Semestre"} (todas)` },
      ...disciplinas.map((d) => ({ value: d.id, label: d.nome }))
    ];
    seletorEscopo.definirOpcoes(opcoesEscopo, estado.escopoId);
    seletorEscopo.el.classList.add("seletor-escopo-topo");

    intro.append(h1, seletorEscopo.el);

    const doc = document.createElement("div");
    doc.className = "est-documento";

    // 1. Domínio e Retenção
    const secDom = document.createElement("section");
    secDom.className = "est-secao est-secao-primeira";
    const titDom = document.createElement("h2");
    titDom.className = "titulo-secao";
    titDom.textContent = "Domínio e retenção";
    const elBarraGeral = document.createElement("div");
    const elKpis = document.createElement("div");
    elKpis.id = "est-kpis";
    elKpis.className = "grade-kpis-aberta";
    const elPersistencia = document.createElement("p");
    elPersistencia.className = "est-nota-rodape";
    secDom.append(titDom, elBarraGeral, elKpis, elPersistencia);

    // 2. Previsão 14 dias
    const secPrev = document.createElement("section");
    secPrev.className = "est-secao";
    const topoPrev = document.createElement("div");
    topoPrev.className = "est-secao-topo";
    const titPrev = document.createElement("h2");
    titPrev.className = "titulo-secao";
    titPrev.textContent = "Previsão de revisões";
    const btnFsPrev = document.createElement("button");
    btnFsPrev.type = "button";
    btnFsPrev.className = "btn-tela-cheia";
    btnFsPrev.dataset.graficoFs = "previsao";
    btnFsPrev.setAttribute("aria-label", "Ampliar gráfico de previsão");
    btnFsPrev.appendChild(Icones.criar("maximize", "icone-tela-cheia"));
    topoPrev.append(titPrev, btnFsPrev);
    const elGraficoPrevisao = document.createElement("div");
    elGraficoPrevisao.id = "grafico-previsao";
    elGraficoPrevisao.className = "est-grafico-wrap";
    const elPrevisaoResumo = document.createElement("p");
    elPrevisaoResumo.className = "est-nota-rodape";
    secPrev.append(topoPrev, elGraficoPrevisao, elPrevisaoResumo);

    // 3. Curva FSRS-5 (seletor único suave + botão de olho para ver frente e verso do card)
    const secCurva = document.createElement("section");
    secCurva.className = "est-secao";
    const topoCurva = document.createElement("div");
    topoCurva.className = "est-secao-topo";
    const titCurva = document.createElement("h2");
    titCurva.className = "titulo-secao";
    titCurva.textContent = "Curva de esquecimento";
    const btnFsCurva = document.createElement("button");
    btnFsCurva.type = "button";
    btnFsCurva.className = "btn-tela-cheia";
    btnFsCurva.dataset.graficoFs = "curva";
    btnFsCurva.setAttribute("aria-label", "Ampliar curva de esquecimento");
    btnFsCurva.appendChild(Icones.criar("maximize", "icone-tela-cheia"));
    topoCurva.append(titCurva, btnFsCurva);

    const elFormula = document.createElement("p");
    elFormula.className = "est-formula";
    elFormula.textContent = "$$R(t) = \\left(1 + \\frac{19}{81}\\cdot\\frac{t}{S}\\right)^{-0.5}$$";

    const elMetricasFsrs = document.createElement("div");
    elMetricasFsrs.className = "grade-kpis-aberta grade-kpis-3";

    const linhaSeletorCurva = document.createElement("div");
    linhaSeletorCurva.className = "curva-seletor-linha";

    const seletorCurva = Tutoria.criarSeletorSuave({
      id: "seletor-card-curva",
      ariaLabel: "Inspecionar curva de retenção",
      tituloModal: "Curva de retenção",
      aoMudar: (novoId) => {
        estado.cardSelecionadoId = novoId;
        atualizarBotaoVerCard();
        renderizarModeloECurva(false);
      }
    });

    const btnVerCard = document.createElement("button");
    btnVerCard.type = "button";
    btnVerCard.id = "btn-ver-card-curva";
    btnVerCard.className = "btn-tela-cheia btn-ver-card";
    btnVerCard.setAttribute("aria-label", "Ver frente e verso do card selecionado");
    btnVerCard.title = "Ver card";
    btnVerCard.disabled = true;
    btnVerCard.appendChild(Icones.criar("eye", "icone-ui"));

    linhaSeletorCurva.append(seletorCurva.el, btnVerCard);

    const elGraficoCurva = document.createElement("div");
    elGraficoCurva.id = "grafico-curva";
    elGraficoCurva.className = "est-grafico-wrap";

    const notaCurva = document.createElement("p");
    notaCurva.className = "est-nota-rodape";
    notaCurva.textContent = "Modelo FSRS-5 · meta de 90% de retenção.";

    secCurva.append(topoCurva, elFormula, elMetricasFsrs, linhaSeletorCurva, elGraficoCurva, notaCurva);

    // 4. Fixação 28 dias
    const secFix = document.createElement("section");
    secFix.className = "est-secao";
    const topoFix = document.createElement("div");
    topoFix.className = "est-secao-topo";
    const titFix = document.createElement("h2");
    titFix.className = "titulo-secao";
    titFix.textContent = "Fixação e constância";
    const btnFsFix = document.createElement("button");
    btnFsFix.type = "button";
    btnFsFix.className = "btn-tela-cheia";
    btnFsFix.dataset.graficoFs = "fixacao";
    btnFsFix.setAttribute("aria-label", "Ampliar gráfico de fixação");
    btnFsFix.appendChild(Icones.criar("maximize", "icone-tela-cheia"));
    topoFix.append(titFix, btnFsFix);
    const elGraficoFixacao = document.createElement("div");
    elGraficoFixacao.id = "grafico-fixacao";
    elGraficoFixacao.className = "est-grafico-wrap";
    const elFixacaoResumo = document.createElement("p");
    elFixacaoResumo.className = "est-nota-rodape";
    secFix.append(topoFix, elGraficoFixacao, elFixacaoResumo);

    // 5. Backup local
    const secBackup = document.createElement("section");
    secBackup.className = "est-secao";
    const titBk = document.createElement("h2");
    titBk.className = "titulo-secao";
    titBk.textContent = "Backup local";
    const descBk = document.createElement("p");
    descBk.className = "est-descricao";
    descBk.textContent = "Exporte ou restaure seu histórico FSRS, metas e quizzes em .json.";
    const elUltimoBackup = document.createElement("p");
    elUltimoBackup.className = "est-nota-rodape";

    const acoesBk = document.createElement("div");
    acoesBk.className = "acoes-backup";
    const btnExp = document.createElement("button");
    btnExp.type = "button";
    btnExp.id = "btn-exportar-backup";
    btnExp.className = "btn-acao-primaria btn-com-icone";
    btnExp.append(Icones.criar("download", "icone-ui-sm"));
    const spExp = document.createElement("span");
    spExp.textContent = "Exportar backup";
    btnExp.appendChild(spExp);

    const btnImp = document.createElement("button");
    btnImp.type = "button";
    btnImp.id = "btn-importar-backup";
    btnImp.className = "btn-acao-secundaria btn-com-icone";
    btnImp.append(Icones.criar("upload", "icone-ui-sm"));
    const spImp = document.createElement("span");
    spImp.textContent = "Importar backup";
    btnImp.appendChild(spImp);

    const inputImp = document.createElement("input");
    inputImp.type = "file";
    inputImp.accept = "application/json,.json";
    inputImp.hidden = true;

    const elStatusBackup = document.createElement("p");
    elStatusBackup.className = "status-anki";
    elStatusBackup.setAttribute("aria-live", "polite");

    acoesBk.append(btnExp, btnImp, inputImp);
    secBackup.append(titBk, descBk, acoesBk, elUltimoBackup, elStatusBackup);

    // 6. Reset FSRS
    const secReset = document.createElement("section");
    secReset.className = "est-secao";
    const titReset = document.createElement("h2");
    titReset.className = "titulo-secao";
    titReset.textContent = "Resetar FSRS";
    const descReset = document.createElement("p");
    descReset.className = "est-descricao";
    descReset.textContent = "Zera estabilidade, dificuldade e histórico do escopo atual. Quizzes e metas são mantidos.";

    const acoesResetIni = document.createElement("div");
    acoesResetIni.id = "acoes-reset-inicial";
    const btnPedirReset = document.createElement("button");
    btnPedirReset.type = "button";
    btnPedirReset.id = "btn-pedir-reset-fsrs";
    btnPedirReset.className = "btn-acao-secundaria btn-com-icone";
    btnPedirReset.append(Icones.criar("rotate-ccw", "icone-ui-sm"));
    const spReset = document.createElement("span");
    spReset.textContent = "Resetar cálculos";
    btnPedirReset.appendChild(spReset);
    acoesResetIni.appendChild(btnPedirReset);

    const acoesResetConf = document.createElement("div");
    acoesResetConf.id = "acoes-reset-confirmar";
    acoesResetConf.className = "acoes-reset-confirmar";
    acoesResetConf.hidden = true;
    const txtConf = document.createElement("p");
    txtConf.className = "est-nota-rodape";
    const btnsConf = document.createElement("div");
    btnsConf.className = "acoes-backup";
    const btnConfReset = document.createElement("button");
    btnConfReset.type = "button";
    btnConfReset.id = "btn-confirmar-reset-fsrs";
    btnConfReset.className = "btn-acao-primaria";
    btnConfReset.textContent = "Confirmar reset";
    const btnCancReset = document.createElement("button");
    btnCancReset.type = "button";
    btnCancReset.id = "btn-cancelar-reset-fsrs";
    btnCancReset.className = "btn-acao-secundaria";
    btnCancReset.textContent = "Cancelar";
    btnsConf.append(btnConfReset, btnCancReset);
    acoesResetConf.append(txtConf, btnsConf);

    const elStatusReset = document.createElement("p");
    elStatusReset.id = "status-reset";
    elStatusReset.className = "status-anki";
    elStatusReset.setAttribute("aria-live", "polite");

    secReset.append(titReset, descReset, acoesResetIni, acoesResetConf, elStatusReset);

    doc.append(secDom, secPrev, secCurva, secFix, secBackup, secReset);
    wrap.append(intro, doc);
    container.replaceChildren(wrap);

    function fecharConfirmacao() {
      acoesResetConf.hidden = true;
      acoesResetIni.hidden = false;
    }

    function atualizarBotaoVerCard() {
      const temCard = estado.cardSelecionadoId !== "__media__" &&
        estado.estudadosAtual.some((x) => x.card.id === estado.cardSelecionadoId);
      btnVerCard.disabled = !temCard;
    }

    async function recarregarTudo() {
      const [mapaCardsSem, mapaFsrs, revlogTodos, persistInfo, ultimoBackup] = await Promise.all([
        obterCardsSemestre(semestreId),
        Banco.obterMapaCards(),
        Banco.listarRevlog(),
        Banco.obterStatusPersistencia(),
        Banco.obterMeta("ultimo_backup")
      ]);
      if (!container.contains(wrap)) return;

      const cardsEscopo = [];
      const listaDisc = estado.escopoId === "__semestre__"
        ? disciplinas
        : disciplinas.filter((d) => d.id === estado.escopoId);

      listaDisc.forEach((d) => {
        const metaDisc = Tutoria.obterMetaDisciplina(d.id, d.nome);
        const porUnid = mapaCardsSem.get(d.id) || { 1: [], 2: [], 3: [] };
        Tutoria.UNIDADES_PADRAO.forEach((u) => {
          (porUnid[u] || []).forEach((c, idx) => {
            cardsEscopo.push({
              ...c,
              disciplinaId: d.id,
              nomeCurtoDisc: metaDisc.nomeCurto,
              numNaUnidade: idx + 1
            });
          });
        });
      });

      estado.cardsEscopo = cardsEscopo;
      estado.mapaFsrs = mapaFsrs;
      const idsEscopo = new Set(cardsEscopo.map((c) => c.id));
      estado.revlog = revlogTodos.filter((l) => idsEscopo.has(l.cardId) || (estado.escopoId !== "__semestre__" && l.disciplinaId === estado.escopoId));

      renderizarResumo(persistInfo);
      renderizarPrevisao14Dias();
      renderizarModeloECurva(true);
      renderizarFixacao28Dias();
      renderizarInfoBackup(ultimoBackup);
      Tutoria.renderizarMath(elFormula);
    }

    function renderizarResumo(persistInfo) {
      const prog = Tutoria.calcularProgressoFSRSLista(estado.cardsEscopo, estado.mapaFsrs);
      elBarraGeral.replaceChildren(
        Tutoria.criarBarraHud({
          nomeDetalhe: seletorEscopo.obterRotuloAtual() || "Domínio",
          ...prog,
          destaqueGeral: false
        })
      );
      const totalRev = estado.revlog.length;
      const acertosRev = estado.revlog.filter((l) => l.rating >= 2).length;
      const retTexto = totalRev > 0 ? `${Math.round((acertosRev / totalRev) * 100)}%` : "—";
      elKpis.replaceChildren(
        criarKpi("Consolidados (S ≥ 21d)", String(prog.consolidados)),
        criarKpi("Aprendendo", String(prog.aprendendo)),
        criarKpi("Novos", String(prog.novos)),
        criarKpi("Retenção real", retTexto)
      );
      if (!persistInfo.suportado) elPersistencia.textContent = "Dados locais (IndexedDB).";
      else if (persistInfo.persistente) elPersistencia.textContent = "IndexedDB com persistência protegida ativa.";
      else elPersistencia.textContent = "Dados locais (IndexedDB) · recomenda-se backup .json periódico.";
    }

    function renderizarPrevisao14Dias() {
      const hojeInicio = inicioDoDiaMs(Date.now());
      const contagens = new Array(14).fill(0);
      estado.cardsEscopo.forEach((card) => {
        const st = estado.mapaFsrs[card.id];
        if (!st || st.state === "new" || typeof st.due !== "number") return;
        const diff = Math.floor((inicioDoDiaMs(st.due) - hojeInicio) / FSRS.MS_POR_DIA);
        if (diff <= 0) contagens[0] += 1;
        else if (diff < 14) contagens[diff] += 1;
      });
      const total14 = contagens.reduce((a, b) => a + b, 0);
      elPrevisaoResumo.textContent = total14 > 0
        ? `${contagens[0]} pendente(s) hoje · ${total14} nos próximos 14 dias.`
        : "Sem revisões previstas nos próximos 14 dias.";

      const largura = 560, altura = 190, padL = 24, padR = 14, padT = 24, padB = 30;
      const areaW = largura - padL - padR, areaH = altura - padT - padB;
      const maxVal = Math.max(1, ...contagens);
      const passo = areaW / 14, barW = Math.max(12, passo * 0.6);

      const svg = criarSvg("svg", { class: "est-svg", viewBox: `0 0 ${largura} ${altura}`, role: "img", "aria-label": "Revisões previstas nos próximos 14 dias" });
      svg.appendChild(criarSvg("line", { x1: padL, y1: padT + areaH, x2: largura - padR, y2: padT + areaH, class: "svg-eixo" }));
      svg.appendChild(criarSvg("line", { x1: padL, y1: padT + areaH / 2, x2: largura - padR, y2: padT + areaH / 2, class: "svg-grade" }));

      contagens.forEach((qtd, i) => {
        const x = padL + i * passo + (passo - barW) / 2;
        const h = qtd > 0 ? Math.max(4, (qtd / maxVal) * areaH) : 2;
        const y = padT + areaH - h;
        svg.appendChild(criarSvg("rect", { x: x.toFixed(1), y: y.toFixed(1), width: barW.toFixed(1), height: h.toFixed(1), rx: 3, class: qtd > 0 ? "svg-barra" : "svg-barra-vazia" }));
        if (qtd > 0) svg.appendChild(criarSvg("text", { x: (x + barW / 2).toFixed(1), y: (y - 6).toFixed(1), "text-anchor": "middle", class: "svg-valor" }, String(qtd)));
        if (i === 0 || i === 3 || i === 6 || i === 9 || i === 13) {
          svg.appendChild(criarSvg("text", { x: (x + barW / 2).toFixed(1), y: altura - 8, "text-anchor": "middle", class: "svg-rotulo" }, i === 0 ? "Hoje" : `+${i}d`));
        }
      });
      elGraficoPrevisao.replaceChildren(svg);
    }

    function renderizarModeloECurva(atualizarOpcoes = true) {
      const agora = Date.now();
      const estudados = estado.cardsEscopo
        .map((card) => ({ card, st: estado.mapaFsrs[card.id] }))
        .filter(({ st }) => st && st.state !== "new" && st.stability > 0);

      estado.estudadosAtual = estudados;

      let mediaS = 0, mediaD = 0, mediaR = 0;
      if (estudados.length > 0) {
        mediaS = estudados.reduce((a, x) => a + x.st.stability, 0) / estudados.length;
        mediaD = estudados.reduce((a, x) => a + (x.st.difficulty || 5), 0) / estudados.length;
        mediaR = estudados.reduce((a, x) => a + (FSRS.calcularRetentividade(x.st, agora) || 0), 0) / estudados.length;
      }

      elMetricasFsrs.replaceChildren(
        criarKpi("Estab. (S)", estudados.length > 0 ? `${mediaS.toFixed(1)}d` : "—"),
        criarKpi("Dific. (D)", estudados.length > 0 ? mediaD.toFixed(1) : "—"),
        criarKpi("Retenção (R)", estudados.length > 0 ? `${Math.round(mediaR * 100)}%` : "—")
      );

      if (atualizarOpcoes) {
        const opcoes = [
          {
            value: "__media__",
            label: estudados.length > 0
              ? `Média do escopo (S = ${mediaS.toFixed(1)}d)`
              : "Exemplo FSRS inicial (S = 3.2d)"
          }
        ];

        const mostrarDisc = estado.escopoId === "__semestre__";
        estudados.slice(0, 60).forEach(({ card, st }) => {
          const pref = mostrarDisc ? `${card.nomeCurtoDisc} · ` : "";
          opcoes.push({
            value: card.id,
            label: `${pref}Unid. ${card.unidade} · Card ${card.numNaUnidade} (S=${st.stability.toFixed(1)}d)`
          });
        });

        if (!opcoes.some((o) => o.value === estado.cardSelecionadoId)) {
          estado.cardSelecionadoId = "__media__";
        }
        seletorCurva.definirOpcoes(opcoes, estado.cardSelecionadoId);
      }

      atualizarBotaoVerCard();
      desenharCurva(estudados, mediaS, agora);
    }

    function desenharCurva(estudados, mediaS, agora) {
      let sAlvo = estudados.length > 0 ? mediaS : 3.173;
      let diasDecorridosPonto = null;
      if (estado.cardSelecionadoId !== "__media__") {
        const enc = estudados.find((x) => x.card.id === estado.cardSelecionadoId);
        if (enc) {
          sAlvo = enc.st.stability;
          if (enc.st.lastReview) diasDecorridosPonto = Math.max(0, (agora - enc.st.lastReview) / FSRS.MS_POR_DIA);
        }
      }

      const diasMax = Math.max(30, Math.min(180, Math.ceil(sAlvo * 1.5)));
      const serie = FSRS.gerarCurvaEsquecimento(sAlvo, diasMax, 41);
      const largura = 560, altura = 210, padL = 38, padR = 16, padT = 20, padB = 30;
      const areaW = largura - padL - padR, areaH = altura - padT - padB;
      const mapX = (dia) => padL + (dia / diasMax) * areaW;
      const mapY = (r) => padT + (1 - r) * areaH;

      const svg = criarSvg("svg", { class: "est-svg", viewBox: `0 0 ${largura} ${altura}`, role: "img", "aria-label": `Curva de esquecimento FSRS (S = ${sAlvo.toFixed(1)}d)` });
      [1, 0.5, 0].forEach((nivel) => {
        const y = mapY(nivel);
        svg.appendChild(criarSvg("line", { x1: padL, y1: y.toFixed(1), x2: largura - padR, y2: y.toFixed(1), class: nivel === 0 ? "svg-eixo" : "svg-grade" }));
        svg.appendChild(criarSvg("text", { x: padL - 6, y: (y + 3).toFixed(1), "text-anchor": "end", class: "svg-rotulo" }, `${Math.round(nivel * 100)}%`));
      });
      const y90 = mapY(0.9);
      svg.appendChild(criarSvg("line", { x1: padL, y1: y90.toFixed(1), x2: largura - padR, y2: y90.toFixed(1), class: "svg-meta-90" }));
      svg.appendChild(criarSvg("text", { x: largura - padR, y: (y90 - 5).toFixed(1), "text-anchor": "end", class: "svg-rotulo" }, "meta 90%"));

      const pts = serie.map((p) => `${mapX(p.dia).toFixed(1)},${mapY(p.retentividade).toFixed(1)}`).join(" ");
      svg.appendChild(criarSvg("polyline", { points: pts, fill: "none", class: "svg-curva" }));
      if (sAlvo <= diasMax) svg.appendChild(criarSvg("circle", { cx: mapX(sAlvo).toFixed(1), cy: mapY(0.9).toFixed(1), r: 3.8, class: "svg-ponto-meta" }));
      if (diasDecorridosPonto !== null && diasDecorridosPonto <= diasMax) {
        const rHoje = Math.pow(1 + (FSRS.FATOR * diasDecorridosPonto) / sAlvo, FSRS.DECAIMENTO);
        svg.appendChild(criarSvg("circle", { cx: mapX(diasDecorridosPonto).toFixed(1), cy: mapY(rHoje).toFixed(1), r: 4.8, class: "svg-ponto-atual" }));
      }
      [0, Math.round(diasMax / 2), diasMax].forEach((dia) => {
        svg.appendChild(criarSvg("text", { x: mapX(dia).toFixed(1), y: altura - 8, "text-anchor": "middle", class: "svg-rotulo" }, `${dia}d`));
      });
      elGraficoCurva.replaceChildren(svg);
    }

    function renderizarFixacao28Dias() {
      const hojeInicio = inicioDoDiaMs(Date.now());
      const dias = Array.from({ length: 28 }, () => ({ acertos: 0, lapsos: 0 }));
      estado.revlog.forEach((log) => {
        if (typeof log.timestamp !== "number") return;
        const diff = Math.floor((hojeInicio - inicioDoDiaMs(log.timestamp)) / FSRS.MS_POR_DIA);
        if (diff >= 0 && diff < 28) {
          const idx = 27 - diff;
          if (log.rating >= 2) dias[idx].acertos += 1;
          else dias[idx].lapsos += 1;
        }
      });

      const total = dias.reduce((a, d) => a + d.acertos + d.lapsos, 0);
      const acertos = dias.reduce((a, d) => a + d.acertos, 0);
      const pct = total > 0 ? Math.round((acertos / total) * 100) : 0;
      elFixacaoResumo.textContent = total > 0
        ? `${total} revisão(ões) nos últimos 28 dias · ${acertos} acertos (${pct}%).`
        : "Sem revisões nos últimos 28 dias.";

      const largura = 560, altura = 170, padL = 20, padR = 14, padT = 18, padB = 28;
      const areaW = largura - padL - padR, areaH = altura - padT - padB;
      const maxVal = Math.max(1, ...dias.map((d) => d.acertos + d.lapsos));
      const passo = areaW / 28, barW = Math.max(8, passo * 0.68);
      const svg = criarSvg("svg", { class: "est-svg", viewBox: `0 0 ${largura} ${altura}`, role: "img", "aria-label": "Fixação nos últimos 28 dias" });
      svg.appendChild(criarSvg("line", { x1: padL, y1: padT + areaH, x2: largura - padR, y2: padT + areaH, class: "svg-eixo" }));

      dias.forEach((d, i) => {
        const soma = d.acertos + d.lapsos;
        const x = padL + i * passo + (passo - barW) / 2;
        if (soma === 0) {
          svg.appendChild(criarSvg("rect", { x: x.toFixed(1), y: (padT + areaH - 2).toFixed(1), width: barW.toFixed(1), height: 2, class: "svg-barra-vazia" }));
        } else {
          const hTotal = Math.max(4, (soma / maxVal) * areaH);
          const hAcertos = (d.acertos / soma) * hTotal;
          const hLapsos = hTotal - hAcertos;
          const yTopo = padT + areaH - hTotal;
          if (hLapsos > 0.5) svg.appendChild(criarSvg("rect", { x: x.toFixed(1), y: yTopo.toFixed(1), width: barW.toFixed(1), height: hLapsos.toFixed(1), rx: 2, class: "svg-barra-lapso" }));
          if (hAcertos > 0.5) svg.appendChild(criarSvg("rect", { x: x.toFixed(1), y: (yTopo + hLapsos).toFixed(1), width: barW.toFixed(1), height: hAcertos.toFixed(1), rx: 2, class: "svg-barra" }));
        }
        if (i === 0 || i === 13 || i === 27) {
          svg.appendChild(criarSvg("text", { x: (x + barW / 2).toFixed(1), y: altura - 8, "text-anchor": "middle", class: "svg-rotulo" }, i === 27 ? "Hoje" : `-${27 - i}d`));
        }
      });
      elGraficoFixacao.replaceChildren(svg);
    }

    function renderizarInfoBackup(ultimoBackup) {
      if (!ultimoBackup) {
        elUltimoBackup.textContent = "Nenhum backup realizado.";
        return;
      }
      const d = new Date(ultimoBackup);
      elUltimoBackup.textContent = `Último backup: ${isNaN(d.getTime()) ? String(ultimoBackup) : d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`;
    }

    btnVerCard.addEventListener("click", () => {
      const enc = estado.estudadosAtual.find((x) => x.card.id === estado.cardSelecionadoId);
      if (!enc) return;
      abrirJanelaCardSelecionado(enc.card, enc.st, seletorCurva.obterRotuloAtual());
    });

    [
      { btn: btnFsPrev, titulo: "PREVISÃO (14 DIAS)", getDesc: () => elPrevisaoResumo.textContent, el: elGraficoPrevisao },
      { btn: btnFsCurva, titulo: "CURVA FSRS-5", getDesc: () => seletorCurva.obterRotuloAtual() || "Curva R(t)", el: elGraficoCurva },
      { btn: btnFsFix, titulo: "FIXAÇÃO (28 DIAS)", getDesc: () => elFixacaoResumo.textContent, el: elGraficoFixacao }
    ].forEach((cfg) => {
      cfg.btn.addEventListener("click", () => {
        const svg = cfg.el.querySelector("svg");
        if (!svg) return;
        abrirGraficoFullscreen({ tag: "GRÁFICO", titulo: cfg.titulo, desc: cfg.getDesc(), svg });
      });
    });

    btnExp.addEventListener("click", async () => {
      try {
        const dados = await Banco.exportarBackup();
        const blob = new Blob([JSON.stringify(dados, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `tutoria-backup-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        renderizarInfoBackup(dados.exportadoEm);
        elStatusBackup.textContent = `Backup exportado (${dados.cardsFsrs.length} cards e ${dados.revlog.length} revisões).`;
      } catch (erro) {
        elStatusBackup.textContent = `Erro ao exportar backup: ${erro.message}`;
      }
    });

    btnImp.addEventListener("click", () => {
      inputImp.value = "";
      inputImp.click();
    });

    inputImp.addEventListener("change", async () => {
      const arquivo = inputImp.files && inputImp.files[0];
      if (!arquivo) return;
      try {
        const dados = JSON.parse(await arquivo.text());
        const res = await Banco.importarBackup(dados);
        elStatusBackup.textContent = `Backup restaurado: ${res.cardsImportados} cards e ${res.revisoesImportadas} revisões.`;
        await recarregarTudo();
      } catch (erro) {
        elStatusBackup.textContent = `Erro ao importar backup: ${erro.message}`;
      }
    });

    btnPedirReset.addEventListener("click", () => {
      const alvoTexto = estado.escopoId === "__semestre__"
        ? (semestre ? semestre.titulo : "este semestre")
        : (disciplinas.find((d) => d.id === estado.escopoId)?.nome || estado.escopoId);
      txtConf.textContent = `Tem certeza? Isso apagará os cálculos e histórico FSRS de ${alvoTexto}.`;
      acoesResetIni.hidden = true;
      acoesResetConf.hidden = false;
      elStatusReset.textContent = "";
    });

    btnCancReset.addEventListener("click", fecharConfirmacao);

    btnConfReset.addEventListener("click", async () => {
      try {
        const idsEscopo = estado.cardsEscopo.map((c) => c.id);
        const discAlvo = estado.escopoId === "__semestre__" ? null : estado.escopoId;
        const res = await Banco.resetarDadosFsrs(discAlvo, idsEscopo);
        fecharConfirmacao();
        estado.cardSelecionadoId = "__media__";
        elStatusReset.textContent = `Cálculos FSRS resetados (${res.cardsRemovidos} card(s) e ${res.revisoesRemovidas} revisão(ões) removidos).`;
        await recarregarTudo();
      } catch (erro) {
        elStatusReset.textContent = `Erro ao resetar FSRS: ${erro.message}`;
      }
    });

    await recarregarTudo();
  }

  window.TutoriaViews = window.TutoriaViews || {};
  window.TutoriaViews.estatisticas = { renderizar };
})();
