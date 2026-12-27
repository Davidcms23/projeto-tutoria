(function () {
  const Tutoria = window.Tutoria;
  const FSRS = window.TutoriaFSRS;
  const Banco = window.TutoriaBanco;
  const SVG_NS = "http://www.w3.org/2000/svg";

  const estado = {
    semestreId: "1",
    disciplinaId: "",
    nomeDisciplina: "",
    escopoGeral: false,
    catalogo: null,
    cardsEscopo: [],
    mapaFsrs: {},
    revlog: [],
    cardSelecionadoId: "__media__",
    graficoFullscreen: null
  };

  const elVoltar = document.getElementById("link-voltar");
  const elTextoVoltar = document.getElementById("texto-voltar");
  const elSubtitulo = document.getElementById("subtitulo-estatisticas");
  const elBtnEscopo = document.getElementById("btn-alternar-escopo");
  const elBarraGeral = document.getElementById("est-barra-geral");
  const elKpis = document.getElementById("est-kpis");
  const elPersistencia = document.getElementById("est-persistencia");

  // Meta
  const elSecaoMeta = document.getElementById("est-secao-meta");
  const elMetaHoje = document.getElementById("est-meta-hoje");
  const elMetaDivisao = document.getElementById("est-meta-divisao");
  const elMetaPrevisao = document.getElementById("est-meta-previsao");
  const btnsMetaPreset = document.querySelectorAll("[data-est-meta]");

  // Gráficos
  const elPrevisaoResumo = document.getElementById("est-previsao-resumo");
  const elGraficoPrevisao = document.getElementById("grafico-previsao");
  const elFormula = document.getElementById("est-formula");
  const elMetricasFsrs = document.getElementById("est-metricas-fsrs");
  const elSeletorCurva = document.getElementById("seletor-card-curva");
  const elGraficoCurva = document.getElementById("grafico-curva");
  const elTabelaCards = document.getElementById("tabela-cards-fsrs");
  const elFixacaoResumo = document.getElementById("est-fixacao-resumo");
  const elGraficoFixacao = document.getElementById("grafico-fixacao");

  // Fullscreen gráficos
  const elOverlayGrafico = document.getElementById("overlay-grafico-fs");
  const elGraficoFsTitulo = document.getElementById("grafico-fs-titulo");
  const elGraficoFsDesc = document.getElementById("grafico-fs-desc");
  const elGraficoFsSlot = document.getElementById("grafico-fs-slot");
  const elBtnFecharGrafico = document.getElementById("btn-fechar-grafico-fs");
  const btnsAbrirGraficoFs = document.querySelectorAll("[data-grafico-fs]");

  // Backup e Reset
  const elUltimoBackup = document.getElementById("est-ultimo-backup");
  const elBtnExportar = document.getElementById("btn-exportar-backup");
  const elBtnImportar = document.getElementById("btn-importar-backup");
  const elInputImportar = document.getElementById("input-importar-backup");
  const elStatusBackup = document.getElementById("status-backup");

  const elAcoesResetInicial = document.getElementById("acoes-reset-inicial");
  const elAcoesResetConfirmar = document.getElementById("acoes-reset-confirmar");
  const elTextoConfirmarReset = document.getElementById("texto-confirmar-reset");
  const elBtnPedirReset = document.getElementById("btn-pedir-reset-fsrs");
  const elBtnConfirmarReset = document.getElementById("btn-confirmar-reset-fsrs");
  const elBtnCancelarReset = document.getElementById("btn-cancelar-reset-fsrs");
  const elStatusReset = document.getElementById("status-reset");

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

  function formatarDataCurta(ms) {
    if (!ms) return "—";
    const d = new Date(ms);
    const dia = String(d.getDate()).padStart(2, "0");
    const mes = String(d.getMonth() + 1).padStart(2, "0");
    return `${dia}/${mes}`;
  }

  function inicioDoDiaMs(ms) {
    const d = new Date(ms);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }

  async function carregarCardsDoEscopo() {
    if (!estado.catalogo) {
      estado.catalogo = await Tutoria.carregarCatalogo();
    }

    if (!estado.escopoGeral && estado.disciplinaId) {
      const porUnid = await Tutoria.carregarCardsDisciplina(estado.semestreId, estado.disciplinaId);
      const lista = [];
      Tutoria.UNIDADES_PADRAO.forEach((u) => {
        (porUnid[u] || []).forEach((c) => lista.push({ ...c, disciplinaId: estado.disciplinaId }));
      });
      return lista;
    }

    const todos = [];
    const promessas = [];
    Object.keys(estado.catalogo).forEach((semId) => {
      const sem = estado.catalogo[semId];
      (sem.disciplinas || []).forEach((disc) => {
        promessas.push(
          Tutoria.carregarCardsDisciplina(semId, disc.id).then((porUnid) => {
            Tutoria.UNIDADES_PADRAO.forEach((u) => {
              (porUnid[u] || []).forEach((c) => todos.push({ ...c, disciplinaId: disc.id }));
            });
          })
        );
      });
    });
    await Promise.all(promessas);
    return todos;
  }

  async function recarregarTudo() {
    const [cardsEscopo, mapaFsrs, revlogTodos, persistInfo, ultimoBackup] = await Promise.all([
      carregarCardsDoEscopo(),
      Banco.obterMapaCards(),
      Banco.listarRevlog(),
      Banco.obterStatusPersistencia(),
      Banco.obterMeta("ultimo_backup")
    ]);

    estado.cardsEscopo = cardsEscopo;
    estado.mapaFsrs = mapaFsrs;

    const idsNoEscopo = new Set(cardsEscopo.map((c) => c.id));
    estado.revlog = estado.escopoGeral
      ? revlogTodos
      : revlogTodos.filter((l) => l.disciplinaId === estado.disciplinaId || idsNoEscopo.has(l.cardId));

    elSubtitulo.textContent = estado.escopoGeral
      ? `Visão geral · ${cardsEscopo.length} cards disponíveis`
      : `${estado.nomeDisciplina} · ${cardsEscopo.length} cards disponíveis`;

    if (elBtnEscopo && estado.disciplinaId) {
      elBtnEscopo.hidden = false;
      elBtnEscopo.textContent = estado.escopoGeral ? "Só esta disciplina" : "Todas as disciplinas";
    }

    renderizarResumo(persistInfo);
    renderizarPlanoMeta();
    renderizarPrevisao14Dias();
    renderizarModeloECurva();
    renderizarFixacao28Dias();
    renderizarInfoBackup(ultimoBackup);
    Tutoria.renderizarMath(elFormula);
  }

  function renderizarResumo(persistInfo) {
    const prog = Tutoria.calcularProgressoFSRSLista(estado.cardsEscopo, estado.mapaFsrs);

    const barra = Tutoria.criarBarraProgressoDupla({
      rotulo: "Domínio de memória",
      ...prog,
      compacta: false,
      mostrarLegenda: true
    });
    elBarraGeral.replaceChildren(barra);

    const totalRev = estado.revlog.length;
    const acertosRev = estado.revlog.filter((l) => l.rating >= 2).length;
    const retencaoTexto = totalRev > 0 ? `${Math.round((acertosRev / totalRev) * 100)}%` : "—";

    elKpis.replaceChildren(
      criarKpi("Consolidados (S ≥ 21d)", String(prog.consolidados)),
      criarKpi("Aprendendo", String(prog.aprendendo)),
      criarKpi("Novos", String(prog.novos)),
      criarKpi("Retenção real", retencaoTexto)
    );

    if (!persistInfo.suportado) {
      elPersistencia.textContent = "Armazenamento: IndexedDB local.";
    } else if (persistInfo.persistente) {
      elPersistencia.textContent = "Armazenamento: IndexedDB com persistência protegida ativa.";
    } else {
      elPersistencia.textContent =
        "Armazenamento: IndexedDB padrão. Instale como app e faça backups .json periodicamente.";
    }
  }

  function renderizarPlanoMeta() {
    if (!elSecaoMeta) return;
    if (estado.escopoGeral || !estado.disciplinaId) {
      elSecaoMeta.hidden = true;
      return;
    }

    elSecaoMeta.hidden = false;
    const metaDiaria = Tutoria.obterMetaDiaria(estado.disciplinaId);
    const plano = Tutoria.calcularPlanoDiario({
      metaDiaria,
      cards: estado.cardsEscopo,
      mapaFsrs: estado.mapaFsrs,
      revlog: estado.revlog
    });

    elMetaHoje.textContent = `Hoje: ${plano.feitosHoje}/${plano.metaDiaria} cards`;
    elMetaDivisao.textContent =
      plano.feitosHoje >= plano.metaDiaria
        ? "Meta de hoje concluída."
        : `Divisão sugerida restante hoje: ${plano.pendentesHoje} pendente(s) + ${plano.novosHoje} novo(s).`;

    if (plano.total === 0) {
      elMetaPrevisao.textContent = "Sem cards cadastrados nesta disciplina.";
    } else if (plano.concluido) {
      elMetaPrevisao.textContent = "Meta concluída: todos os cards consolidados.";
    } else if (plano.novosTotal > 0) {
      elMetaPrevisao.textContent =
        `Previsão (~${plano.ritmoNovosDia} novos/dia): ver todos até ${formatarDataCurta(plano.dataVerTodos)} (~${plano.diasVerTodos}d) · domínio estimado em ${formatarDataCurta(plano.dataConsolidar)}.`;
    } else {
      elMetaPrevisao.textContent =
        `Todos os ${plano.total} cards iniciados · domínio estimado até ${formatarDataCurta(plano.dataConsolidar)}.`;
    }

    btnsMetaPreset.forEach((b) => {
      b.classList.toggle("ativo", Number(b.dataset.estMeta) === metaDiaria);
    });
  }

  function renderizarPrevisao14Dias() {
    const agora = Date.now();
    const hojeInicio = inicioDoDiaMs(agora);
    const contagens = new Array(14).fill(0);

    estado.cardsEscopo.forEach((card) => {
      const st = estado.mapaFsrs[card.id];
      if (!st || st.state === "new" || typeof st.due !== "number") return;
      const diffDias = Math.floor((inicioDoDiaMs(st.due) - hojeInicio) / FSRS.MS_POR_DIA);
      if (diffDias <= 0) {
        contagens[0] += 1;
      } else if (diffDias < 14) {
        contagens[diffDias] += 1;
      }
    });

    const total14 = contagens.reduce((a, b) => a + b, 0);
    elPrevisaoResumo.textContent =
      total14 > 0
        ? `${contagens[0]} pendente(s) hoje · ${total14} revisão(ões) previstas nos próximos 14 dias.`
        : "Nenhuma revisão agendada para os próximos 14 dias. Avalie cards para gerar previsões.";

    const largura = 560;
    const altura = 190;
    const padL = 24;
    const padR = 14;
    const padT = 24;
    const padB = 30;
    const areaW = largura - padL - padR;
    const areaH = altura - padT - padB;
    const maxVal = Math.max(1, ...contagens);
    const passo = areaW / 14;
    const barW = Math.max(12, passo * 0.6);

    const svg = criarSvg("svg", {
      class: "est-svg",
      viewBox: `0 0 ${largura} ${altura}`,
      role: "img",
      "aria-label": "Gráfico de barras de revisões previstas nos próximos 14 dias"
    });

    svg.appendChild(criarSvg("line", {
      x1: padL, y1: padT + areaH, x2: largura - padR, y2: padT + areaH,
      class: "svg-eixo"
    }));
    svg.appendChild(criarSvg("line", {
      x1: padL, y1: padT + areaH / 2, x2: largura - padR, y2: padT + areaH / 2,
      class: "svg-grade"
    }));

    contagens.forEach((qtd, i) => {
      const x = padL + i * passo + (passo - barW) / 2;
      const h = qtd > 0 ? Math.max(4, (qtd / maxVal) * areaH) : 2;
      const y = padT + areaH - h;

      svg.appendChild(criarSvg("rect", {
        x: x.toFixed(1),
        y: y.toFixed(1),
        width: barW.toFixed(1),
        height: h.toFixed(1),
        rx: 2,
        class: qtd > 0 ? "svg-barra" : "svg-barra-vazia"
      }));

      if (qtd > 0) {
        svg.appendChild(criarSvg("text", {
          x: (x + barW / 2).toFixed(1),
          y: (y - 6).toFixed(1),
          "text-anchor": "middle",
          class: "svg-valor"
        }, String(qtd)));
      }

      if (i === 0 || i === 3 || i === 6 || i === 9 || i === 13) {
        svg.appendChild(criarSvg("text", {
          x: (x + barW / 2).toFixed(1),
          y: altura - 8,
          "text-anchor": "middle",
          class: "svg-rotulo"
        }, i === 0 ? "Hoje" : `+${i}d`));
      }
    });

    elGraficoPrevisao.replaceChildren(svg);
  }

  function renderizarModeloECurva() {
    const agora = Date.now();
    const estudados = estado.cardsEscopo
      .map((card) => ({ card, st: estado.mapaFsrs[card.id] }))
      .filter(({ st }) => st && st.state !== "new" && st.stability > 0);

    let mediaS = 0;
    let mediaD = 0;
    let mediaR = 0;

    if (estudados.length > 0) {
      mediaS = estudados.reduce((acc, x) => acc + x.st.stability, 0) / estudados.length;
      mediaD = estudados.reduce((acc, x) => acc + (x.st.difficulty || 5), 0) / estudados.length;
      const rs = estudados.map((x) => FSRS.calcularRetentividade(x.st, agora) || 0);
      mediaR = rs.reduce((a, b) => a + b, 0) / rs.length;
    }

    elMetricasFsrs.replaceChildren(
      criarKpi("Estab. (S)", estudados.length > 0 ? `${mediaS.toFixed(1)}d` : "—"),
      criarKpi("Dific. (D)", estudados.length > 0 ? mediaD.toFixed(1) : "—"),
      criarKpi("Retenção (R)", estudados.length > 0 ? `${Math.round(mediaR * 100)}%` : "—")
    );

    const optMedia = document.createElement("option");
    optMedia.value = "__media__";
    optMedia.textContent =
      estudados.length > 0
        ? `Média do escopo (S = ${mediaS.toFixed(1)}d)`
        : "Exemplo FSRS inicial (S = 3.2d)";

    const opcoes = [optMedia];
    estudados.slice(0, 40).forEach(({ card, st }) => {
      const opt = document.createElement("option");
      opt.value = card.id;
      const trecho = (card.frente || card.id).slice(0, 42);
      opt.textContent = `${card.id} · S=${st.stability.toFixed(1)}d · ${trecho}`;
      opcoes.push(opt);
    });

    const idsValidos = new Set(opcoes.map((o) => o.value));
    if (!idsValidos.has(estado.cardSelecionadoId)) {
      estado.cardSelecionadoId = "__media__";
    }
    elSeletorCurva.replaceChildren(...opcoes);
    elSeletorCurva.value = estado.cardSelecionadoId;

    desenharCurvaSelecionada(estudados, mediaS, agora);
    renderizarTabelaCardsFsrs(estudados, agora);
  }

  function desenharCurvaSelecionada(estudados, mediaS, agora) {
    let sAlvo = estudados.length > 0 ? mediaS : 3.173;
    let diasDecorridosPonto = null;

    if (estado.cardSelecionadoId !== "__media__") {
      const encontrado = estudados.find((x) => x.card.id === estado.cardSelecionadoId);
      if (encontrado) {
        sAlvo = encontrado.st.stability;
        if (encontrado.st.lastReview) {
          diasDecorridosPonto = Math.max(0, (agora - encontrado.st.lastReview) / FSRS.MS_POR_DIA);
        }
      }
    }

    const diasMax = Math.max(30, Math.min(180, Math.ceil(sAlvo * 1.5)));
    const serie = FSRS.gerarCurvaEsquecimento(sAlvo, diasMax, 41);

    const largura = 560;
    const altura = 210;
    const padL = 38;
    const padR = 16;
    const padT = 20;
    const padB = 30;
    const areaW = largura - padL - padR;
    const areaH = altura - padT - padB;

    const mapX = (dia) => padL + (dia / diasMax) * areaW;
    const mapY = (r) => padT + (1 - r) * areaH;

    const svg = criarSvg("svg", {
      class: "est-svg",
      viewBox: `0 0 ${largura} ${altura}`,
      role: "img",
      "aria-label": `Curva de esquecimento FSRS para estabilidade S igual a ${sAlvo.toFixed(1)} dias`
    });

    [1, 0.5, 0].forEach((nivel) => {
      const y = mapY(nivel);
      svg.appendChild(criarSvg("line", {
        x1: padL, y1: y.toFixed(1), x2: largura - padR, y2: y.toFixed(1),
        class: nivel === 0 ? "svg-eixo" : "svg-grade"
      }));
      svg.appendChild(criarSvg("text", {
        x: padL - 6, y: (y + 3).toFixed(1), "text-anchor": "end", class: "svg-rotulo"
      }, `${Math.round(nivel * 100)}%`));
    });

    const y90 = mapY(0.9);
    svg.appendChild(criarSvg("line", {
      x1: padL, y1: y90.toFixed(1), x2: largura - padR, y2: y90.toFixed(1),
      class: "svg-meta-90"
    }));
    svg.appendChild(criarSvg("text", {
      x: largura - padR, y: (y90 - 5).toFixed(1), "text-anchor": "end", class: "svg-rotulo"
    }, "meta 90%"));

    const pontosStr = serie.map((p) => `${mapX(p.dia).toFixed(1)},${mapY(p.retentividade).toFixed(1)}`).join(" ");
    svg.appendChild(criarSvg("polyline", {
      points: pontosStr,
      fill: "none",
      class: "svg-curva"
    }));

    if (sAlvo <= diasMax) {
      svg.appendChild(criarSvg("circle", {
        cx: mapX(sAlvo).toFixed(1),
        cy: mapY(0.9).toFixed(1),
        r: 3.8,
        class: "svg-ponto-meta"
      }));
    }

    if (diasDecorridosPonto !== null && diasDecorridosPonto <= diasMax) {
      const rHoje = Math.pow(1 + (FSRS.FATOR * diasDecorridosPonto) / sAlvo, FSRS.DECAIMENTO);
      svg.appendChild(criarSvg("circle", {
        cx: mapX(diasDecorridosPonto).toFixed(1),
        cy: mapY(rHoje).toFixed(1),
        r: 4.8,
        class: "svg-ponto-atual"
      }));
    }

    [0, Math.round(diasMax / 2), diasMax].forEach((dia) => {
      svg.appendChild(criarSvg("text", {
        x: mapX(dia).toFixed(1), y: altura - 8, "text-anchor": "middle", class: "svg-rotulo"
      }, `${dia}d`));
    });

    elGraficoCurva.replaceChildren(svg);
  }

  function renderizarTabelaCardsFsrs(estudados, agora) {
    if (estudados.length === 0) {
      const p = document.createElement("p");
      p.className = "est-nota-rodape";
      p.textContent = "Avalie ao menos um card para ver os parâmetros individuais (S, D, R e próxima revisão).";
      elTabelaCards.replaceChildren(p);
      return;
    }

    const ordenados = estudados.slice().sort((a, b) => (a.st.due || 0) - (b.st.due || 0)).slice(0, 20);
    const lista = document.createElement("div");
    lista.className = "est-tabela-aberta";

    ordenados.forEach(({ card, st }) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className =
        estado.cardSelecionadoId === card.id ? "est-linha-aberta ativo" : "est-linha-aberta";

      const nivel = FSRS.classificarDominio(st);
      const rHoje = FSRS.calcularRetentividade(st, agora);
      const rPct = rHoje === null ? "—" : `${Math.round(rHoje * 100)}%`;

      const topo = document.createElement("div");
      topo.className = "est-linha-topo";

      const idEl = document.createElement("span");
      idEl.className = "est-linha-id";
      idEl.textContent = `${card.id} · Unid. ${card.unidade}`;

      const selo = document.createElement("span");
      selo.className = nivel === "consolidado" ? "selo-status selo-consolidado" : "selo-status";
      selo.textContent = nivel === "consolidado" ? "CONSOLIDADO" : "APRENDENDO";

      topo.append(idEl, selo);

      const dados = document.createElement("p");
      dados.className = "est-linha-metricas";
      dados.textContent = `S ${st.stability.toFixed(1)}d · D ${st.difficulty.toFixed(1)} · R ${rPct} · Próx. ${formatarDataCurta(st.due)}`;

      btn.append(topo, dados);
      btn.addEventListener("click", () => {
        estado.cardSelecionadoId = card.id;
        elSeletorCurva.value = card.id;
        renderizarModeloECurva();
      });

      lista.appendChild(btn);
    });

    elTabelaCards.replaceChildren(lista);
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

    const total = dias.reduce((acc, d) => acc + d.acertos + d.lapsos, 0);
    const acertos = dias.reduce((acc, d) => acc + d.acertos, 0);
    const pct = total > 0 ? Math.round((acertos / total) * 100) : 0;

    elFixacaoResumo.textContent =
      total > 0
        ? `${total} revisão(ões) nos últimos 28 dias · ${acertos} acertos (${pct}% de fixação).`
        : "Nenhuma revisão registrada nos últimos 28 dias.";

    const largura = 560;
    const altura = 170;
    const padL = 20;
    const padR = 14;
    const padT = 18;
    const padB = 28;
    const areaW = largura - padL - padR;
    const areaH = altura - padT - padB;
    const maxVal = Math.max(1, ...dias.map((d) => d.acertos + d.lapsos));
    const passo = areaW / 28;
    const barW = Math.max(8, passo * 0.68);

    const svg = criarSvg("svg", {
      class: "est-svg",
      viewBox: `0 0 ${largura} ${altura}`,
      role: "img",
      "aria-label": "Gráfico de revisões diárias e fixação nos últimos 28 dias"
    });

    svg.appendChild(criarSvg("line", {
      x1: padL, y1: padT + areaH, x2: largura - padR, y2: padT + areaH,
      class: "svg-eixo"
    }));

    dias.forEach((d, i) => {
      const soma = d.acertos + d.lapsos;
      const x = padL + i * passo + (passo - barW) / 2;

      if (soma === 0) {
        svg.appendChild(criarSvg("rect", {
          x: x.toFixed(1),
          y: (padT + areaH - 2).toFixed(1),
          width: barW.toFixed(1),
          height: 2,
          class: "svg-barra-vazia"
        }));
      } else {
        const hTotal = Math.max(4, (soma / maxVal) * areaH);
        const hAcertos = (d.acertos / soma) * hTotal;
        const hLapsos = hTotal - hAcertos;
        const yTopo = padT + areaH - hTotal;

        if (hLapsos > 0.5) {
          svg.appendChild(criarSvg("rect", {
            x: x.toFixed(1),
            y: yTopo.toFixed(1),
            width: barW.toFixed(1),
            height: hLapsos.toFixed(1),
            rx: 1.5,
            class: "svg-barra-lapso"
          }));
        }
        if (hAcertos > 0.5) {
          svg.appendChild(criarSvg("rect", {
            x: x.toFixed(1),
            y: (yTopo + hLapsos).toFixed(1),
            width: barW.toFixed(1),
            height: hAcertos.toFixed(1),
            rx: 1.5,
            class: "svg-barra"
          }));
        }
      }

      if (i === 0 || i === 13 || i === 27) {
        const rotulo = i === 27 ? "Hoje" : `-${27 - i}d`;
        svg.appendChild(criarSvg("text", {
          x: (x + barW / 2).toFixed(1),
          y: altura - 8,
          "text-anchor": "middle",
          class: "svg-rotulo"
        }, rotulo));
      }
    });

    elGraficoFixacao.replaceChildren(svg);
  }

  function renderizarInfoBackup(ultimoBackup) {
    if (!ultimoBackup) {
      elUltimoBackup.textContent = "Último backup: nenhum backup realizado ainda.";
      return;
    }
    const d = new Date(ultimoBackup);
    const dataFmt = isNaN(d.getTime())
      ? String(ultimoBackup)
      : d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
    elUltimoBackup.textContent = `Último backup: ${dataFmt}`;
  }

  function abrirGraficoFullscreen(tipo) {
    const mapa = {
      previsao: {
        titulo: "PREVISÃO (14 DIAS)",
        desc: elPrevisaoResumo.textContent,
        origem: elGraficoPrevisao
      },
      curva: {
        titulo: "CURVA FSRS-5",
        desc: elSeletorCurva.selectedOptions[0]?.textContent || "Curva de esquecimento R(t)",
        origem: elGraficoCurva
      },
      fixacao: {
        titulo: "FIXAÇÃO (28 DIAS)",
        desc: elFixacaoResumo.textContent,
        origem: elGraficoFixacao
      }
    };

    const alvo = mapa[tipo];
    if (!alvo || !alvo.origem) return;
    const svgOriginal = alvo.origem.querySelector("svg");
    if (!svgOriginal) return;

    estado.graficoFullscreen = tipo;
    elGraficoFsTitulo.textContent = alvo.titulo;
    elGraficoFsDesc.textContent = alvo.desc;
    const clone = svgOriginal.cloneNode(true);
    clone.classList.add("est-svg-ampliado");
    elGraficoFsSlot.replaceChildren(clone);
    elOverlayGrafico.hidden = false;
    document.body.classList.add("cards-tela-cheia-ativa");
  }

  function fecharGraficoFullscreen() {
    if (!estado.graficoFullscreen) return;
    estado.graficoFullscreen = null;
    elOverlayGrafico.hidden = true;
    document.body.classList.remove("cards-tela-cheia-ativa");
    elGraficoFsSlot.replaceChildren();
  }

  function fecharConfirmacaoReset() {
    elAcoesResetConfirmar.hidden = true;
    elAcoesResetInicial.hidden = false;
  }

  function configurarEventos() {
    if (elBtnEscopo) {
      elBtnEscopo.addEventListener("click", async () => {
        estado.escopoGeral = !estado.escopoGeral;
        estado.cardSelecionadoId = "__media__";
        fecharConfirmacaoReset();
        await recarregarTudo();
      });
    }

    btnsMetaPreset.forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!estado.disciplinaId) return;
        Tutoria.salvarMetaDiaria(estado.disciplinaId, Number(btn.dataset.estMeta));
        renderizarPlanoMeta();
      });
    });

    if (elSeletorCurva) {
      elSeletorCurva.addEventListener("change", () => {
        estado.cardSelecionadoId = elSeletorCurva.value;
        renderizarModeloECurva();
      });
    }

    btnsAbrirGraficoFs.forEach((btn) => {
      btn.addEventListener("click", () => abrirGraficoFullscreen(btn.dataset.graficoFs));
    });

    if (elBtnFecharGrafico) {
      elBtnFecharGrafico.addEventListener("click", fecharGraficoFullscreen);
    }

    window.addEventListener("keydown", (evento) => {
      if (evento.key === "Escape" && estado.graficoFullscreen) {
        evento.preventDefault();
        fecharGraficoFullscreen();
      }
    });

    if (elBtnExportar) {
      elBtnExportar.addEventListener("click", async () => {
        try {
          const dados = await Banco.exportarBackup();
          const json = JSON.stringify(dados, null, 2);
          const blob = new Blob([json], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          const hoje = new Date().toISOString().slice(0, 10);
          a.href = url;
          a.download = `tutoria-backup-${hoje}.json`;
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
    }

    if (elBtnImportar && elInputImportar) {
      elBtnImportar.addEventListener("click", () => {
        elInputImportar.value = "";
        elInputImportar.click();
      });

      elInputImportar.addEventListener("change", async () => {
        const arquivo = elInputImportar.files && elInputImportar.files[0];
        if (!arquivo) return;
        try {
          const texto = await arquivo.text();
          const dados = JSON.parse(texto);
          const res = await Banco.importarBackup(dados);
          elStatusBackup.textContent = `Backup restaurado: ${res.cardsImportados} cards e ${res.revisoesImportadas} revisões.`;
          await recarregarTudo();
        } catch (erro) {
          elStatusBackup.textContent = `Erro ao importar backup: ${erro.message}`;
        }
      });
    }

    // Reset FSRS em 2 cliques (sem confirm() nativo)
    if (elBtnPedirReset) {
      elBtnPedirReset.addEventListener("click", () => {
        const alvoTexto = estado.escopoGeral
          ? "todas as disciplinas"
          : estado.nomeDisciplina;
        elTextoConfirmarReset.textContent =
          `Tem certeza? Isso apagará todos os cálculos e o histórico FSRS de ${alvoTexto}.`;
        elAcoesResetInicial.hidden = true;
        elAcoesResetConfirmar.hidden = false;
        elStatusReset.textContent = "";
      });
    }

    if (elBtnCancelarReset) {
      elBtnCancelarReset.addEventListener("click", fecharConfirmacaoReset);
    }

    if (elBtnConfirmarReset) {
      elBtnConfirmarReset.addEventListener("click", async () => {
        try {
          const escopoDisc = estado.escopoGeral ? null : estado.disciplinaId;
          const idsEscopo = estado.escopoGeral ? null : estado.cardsEscopo.map((c) => c.id);
          const res = await Banco.resetarDadosFsrs(escopoDisc, idsEscopo);
          fecharConfirmacaoReset();
          estado.cardSelecionadoId = "__media__";
          elStatusReset.textContent = `Cálculos FSRS resetados (${res.cardsRemovidos} card(s) e ${res.revisoesRemovidas} revisão(ões) removidos).`;
          await recarregarTudo();
        } catch (erro) {
          elStatusReset.textContent = `Erro ao resetar FSRS: ${erro.message}`;
        }
      });
    }
  }

  async function iniciar() {
    const { semestreId, disciplinaId } = Tutoria.obterParametrosEstudo();
    estado.semestreId = semestreId;
    estado.disciplinaId = disciplinaId;
    estado.escopoGeral = !disciplinaId;

    if (disciplinaId) {
      elVoltar.href = `estudo.html?${Tutoria.montarQueryEstudo(semestreId, disciplinaId)}`;
      elTextoVoltar.textContent = "Disciplina";
      const disc = await Tutoria.buscarDisciplina(semestreId, disciplinaId);
      estado.nomeDisciplina = disc ? disc.nome : disciplinaId;
      document.title = `${estado.nomeDisciplina} · Estatísticas — Tutoria`;
    } else {
      elVoltar.href = "index.html";
      elTextoVoltar.textContent = "Semestres";
    }

    configurarEventos();
    await recarregarTudo();
  }

  iniciar();
})();
