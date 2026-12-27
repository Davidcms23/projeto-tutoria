(function () {
  const Tutoria = window.Tutoria;
  const Banco = window.TutoriaBanco;
  const SVG_NS = "http://www.w3.org/2000/svg";
  const MS_DIA = 24 * 60 * 60 * 1000;

  const estado = {
    semestreId: "1",
    disciplinaId: "",
    nomeDisciplina: "",
    escopo: "geral", // "geral" | "1" | "2" | "3"
    cardsPorUnidade: { 1: [], 2: [], 3: [] },
    mapaFsrs: {},
    revlog: [],
    plano: null,
    telaCheia: false
  };

  const elVoltar = document.getElementById("link-voltar");
  const elSubtitulo = document.getElementById("subtitulo-plano");
  const elConteudo = document.getElementById("conteudo-plano");
  const elAreaAviso = document.getElementById("area-aviso");

  const elHojeTexto = document.getElementById("plano-hoje-texto");
  const elBarraHoje = document.getElementById("plano-barra-hoje");
  const elDivisaoTexto = document.getElementById("plano-divisao-texto");
  const elInputMeta = document.getElementById("input-plano-meta");
  const elBtnSalvarMeta = document.getElementById("btn-salvar-plano-meta");
  const btnsPreset = document.querySelectorAll("[data-plano-meta]");

  const btnsAba = document.querySelectorAll(".btn-aba-plano");
  const elResumoEscopo = document.getElementById("plano-resumo-escopo");
  const elGraficoPlano = document.getElementById("grafico-plano");
  const elListaUnidades = document.getElementById("lista-previsao-unidades");

  const elBtnFs = document.getElementById("btn-plano-fs");
  const elOverlayFs = document.getElementById("overlay-plano-fs");
  const elFsTitulo = document.getElementById("plano-fs-titulo");
  const elFsDesc = document.getElementById("plano-fs-desc");
  const elFsSlot = document.getElementById("plano-fs-slot");
  const elBtnFecharFs = document.getElementById("btn-fechar-plano-fs");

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

  function obterAlvoEscopo() {
    if (!estado.plano) return null;
    if (estado.escopo === "geral") {
      return {
        rotulo: "GERAL",
        dados: estado.plano.geral,
        inicioDia: 0,
        concluido: estado.plano.geral.concluido,
        novos: estado.plano.geral.novosTotal
      };
    }
    const u = Number(estado.escopo);
    const du = estado.plano.unidades[u];
    return {
      rotulo: `UNIDADE ${u}`,
      dados: du,
      inicioDia: du ? du.inicioDia : 0,
      concluido: Boolean(du && du.concluida),
      novos: du ? du.novos : 0
    };
  }

  function textoPrevisaoCurta(dados, ritmo, concluido, novosQtd) {
    if (!dados || dados.total === 0) return "Sem cards cadastrados.";
    if (concluido) return `Concluída (${dados.total}/${dados.total} consolidados).`;
    if (novosQtd > 0) {
      return `~${ritmo} novos/dia · vistos até ${formatarDataCurta(dados.dataVerTodos)} (${dados.diasVerTodos}d) · domínio em ${formatarDataCurta(dados.dataConsolidar)}`;
    }
    return `Todos vistos · domínio estimado em ${formatarDataCurta(dados.dataConsolidar)}`;
  }

  function renderizarMeta() {
    const g = estado.plano.geral;
    elHojeTexto.textContent = `Hoje: ${g.feitosHoje}/${g.metaDiaria} cards`;

    const barra = Tutoria.criarBarraProgresso({
      rotulo: "Meta de hoje",
      revisados: Math.min(g.feitosHoje, g.metaDiaria),
      total: g.metaDiaria,
      porcentagem: g.pctMetaHoje,
      compacta: true
    });
    elBarraHoje.replaceChildren(barra);

    if (g.total === 0) {
      elDivisaoTexto.textContent = "Sem cards cadastrados nesta disciplina.";
    } else if (g.feitosHoje >= g.metaDiaria) {
      elDivisaoTexto.textContent = "Meta de hoje atingida.";
    } else {
      elDivisaoTexto.textContent = `Restante hoje: ${g.pendentesHoje} pendente(s) · ${g.novosHoje} novo(s)`;
    }

    if (elInputMeta && document.activeElement !== elInputMeta) {
      elInputMeta.value = String(g.metaDiaria);
    }

    btnsPreset.forEach((btn) => {
      btn.classList.toggle("ativo", Number(btn.dataset.planoMeta) === g.metaDiaria);
    });
  }

  function renderizarGrafico() {
    const alvo = obterAlvoEscopo();
    const g = estado.plano.geral;

    btnsAba.forEach((btn) => {
      const ativo = btn.dataset.escopo === estado.escopo;
      btn.classList.toggle("ativo", ativo);
      btn.setAttribute("aria-selected", String(ativo));
    });

    if (!alvo || !alvo.dados || alvo.dados.total === 0) {
      elResumoEscopo.textContent = "Sem cards cadastrados neste escopo.";
      elGraficoPlano.replaceChildren();
      if (elBtnFs) elBtnFs.hidden = true;
      return;
    }

    if (elBtnFs) elBtnFs.hidden = false;
    elResumoEscopo.textContent = textoPrevisaoCurta(
      alvo.dados,
      g.ritmoNovosDia,
      alvo.concluido,
      alvo.novos
    );

    const d = alvo.dados;
    const serie = Tutoria.gerarSerieProjecaoPlano({
      total: d.total,
      consolidados: d.consolidados,
      aprendendo: d.aprendendo,
      novos: alvo.novos,
      ritmoNovosDia: g.ritmoNovosDia,
      inicioDia: alvo.inicioDia,
      diasConsolidar: d.diasConsolidar
    });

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
      "aria-label": `Projeção de conclusão (${alvo.rotulo})`
    });

    // Linhas de grade horizontais (0%, 50%, 100%)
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

    // Marcos de unidades na visão Geral (quando mais de 1 unidade tem cards novos)
    if (estado.escopo === "geral") {
      const unidadesComNovos = Tutoria.UNIDADES_PADRAO
        .map((u) => estado.plano.unidades[u])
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

    // Curva Vistos (tracejada)
    const ptsVistos = serie.map((p) => `${mapX(p.dia).toFixed(1)},${mapY(p.pctVistos).toFixed(1)}`).join(" ");
    svg.appendChild(criarSvg("polyline", {
      points: ptsVistos,
      fill: "none",
      class: "svg-curva-secundaria"
    }));

    // Curva Consolidados (sólida em destaque)
    const ptsCons = serie.map((p) => `${mapX(p.dia).toFixed(1)},${mapY(p.pctConsolidados).toFixed(1)}`).join(" ");
    svg.appendChild(criarSvg("polyline", {
      points: ptsCons,
      fill: "none",
      class: "svg-curva"
    }));

    // Ponto de todos vistos
    if (alvo.novos > 0 && d.diasVerTodos > 0 && d.diasVerTodos <= diasMax) {
      svg.appendChild(criarSvg("circle", {
        cx: mapX(d.diasVerTodos).toFixed(1),
        cy: mapY(100).toFixed(1),
        r: 3.6,
        class: "svg-ponto-meta"
      }));
    }

    // Ponto de consolidação
    if (!alvo.concluido && d.diasConsolidar > 0 && d.diasConsolidar <= diasMax) {
      svg.appendChild(criarSvg("circle", {
        cx: mapX(d.diasConsolidar).toFixed(1),
        cy: mapY(100).toFixed(1),
        r: 4.4,
        class: "svg-ponto-atual"
      }));
    }

    // Rótulos do eixo X (datas)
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

    elGraficoPlano.replaceChildren(svg);
  }

  function criarLinhaEscopo(idEscopo, titulo, dados, concluido, novosQtd) {
    const g = estado.plano.geral;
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
    if (dados.total === 0) {
      prev.textContent = "Sem cards";
    } else if (concluido) {
      prev.textContent = "Concluída";
    } else if (novosQtd > 0) {
      prev.textContent = `Vistos até ${formatarDataCurta(dados.dataVerTodos)} · Domínio ${formatarDataCurta(dados.dataConsolidar)}`;
    } else {
      prev.textContent = `Todos vistos · Domínio ${formatarDataCurta(dados.dataConsolidar)}`;
    }

    btn.append(topo, barraWrap, prev);
    btn.addEventListener("click", () => {
      estado.escopo = idEscopo;
      renderizarGrafico();
      renderizarListaUnidades();
    });

    return btn;
  }

  function renderizarListaUnidades() {
    const g = estado.plano.geral;
    const itens = [
      criarLinhaEscopo("geral", "Geral (todas as unidades)", g, g.concluido, g.novosTotal)
    ];

    Tutoria.UNIDADES_PADRAO.forEach((u) => {
      const du = estado.plano.unidades[u];
      itens.push(criarLinhaEscopo(String(u), `Unidade ${u}`, du, du.concluida, du.novos));
    });

    elListaUnidades.replaceChildren(...itens);
  }

  function recalcularERenderizar() {
    const metaDiaria = Tutoria.obterMetaDiaria(estado.disciplinaId);
    estado.plano = Tutoria.calcularPlanoDisciplina({
      metaDiaria,
      cardsPorUnidade: estado.cardsPorUnidade,
      mapaFsrs: estado.mapaFsrs,
      revlog: estado.revlog
    });

    renderizarMeta();
    renderizarGrafico();
    renderizarListaUnidades();
  }

  function abrirFullscreen() {
    const svg = elGraficoPlano.querySelector("svg");
    const alvo = obterAlvoEscopo();
    if (!svg || !alvo) return;
    estado.telaCheia = true;
    elFsTitulo.textContent = `PROJEÇÃO · ${alvo.rotulo}`;
    elFsDesc.textContent = elResumoEscopo.textContent;
    const clone = svg.cloneNode(true);
    clone.classList.add("est-svg-ampliado");
    elFsSlot.replaceChildren(clone);
    elOverlayFs.hidden = false;
    document.body.classList.add("cards-tela-cheia-ativa");
  }

  function fecharFullscreen() {
    if (!estado.telaCheia) return;
    estado.telaCheia = false;
    elOverlayFs.hidden = true;
    document.body.classList.remove("cards-tela-cheia-ativa");
    elFsSlot.replaceChildren();
  }

  function configurarEventos() {
    btnsPreset.forEach((btn) => {
      btn.addEventListener("click", () => {
        const valor = Number(btn.dataset.planoMeta);
        Tutoria.salvarMetaDiaria(estado.disciplinaId, valor);
        elInputMeta.value = String(valor);
        recalcularERenderizar();
      });
    });

    if (elBtnSalvarMeta) {
      elBtnSalvarMeta.addEventListener("click", () => {
        const salvo = Tutoria.salvarMetaDiaria(estado.disciplinaId, elInputMeta.value);
        elInputMeta.value = String(salvo);
        recalcularERenderizar();
      });
    }

    btnsAba.forEach((btn) => {
      btn.addEventListener("click", () => {
        estado.escopo = btn.dataset.escopo;
        renderizarGrafico();
        renderizarListaUnidades();
      });
    });

    if (elBtnFs) elBtnFs.addEventListener("click", abrirFullscreen);
    if (elBtnFecharFs) elBtnFecharFs.addEventListener("click", fecharFullscreen);

    window.addEventListener("keydown", (evento) => {
      if (evento.key === "Escape" && estado.telaCheia) {
        evento.preventDefault();
        fecharFullscreen();
      }
    });
  }

  async function iniciar() {
    const { semestreId, disciplinaId } = Tutoria.obterParametrosEstudo();
    estado.semestreId = semestreId;
    estado.disciplinaId = disciplinaId;

    if (!disciplinaId) {
      elVoltar.href = `disciplinas.html?semestre=${encodeURIComponent(semestreId)}`;
      elSubtitulo.textContent = "";
      elConteudo.hidden = true;
      Tutoria.mostrarAviso(elAreaAviso, "Selecione uma disciplina na lista anterior.");
      return;
    }

    elVoltar.href = `estudo.html?${Tutoria.montarQueryEstudo(semestreId, disciplinaId)}`;
    const disc = await Tutoria.buscarDisciplina(semestreId, disciplinaId);
    estado.nomeDisciplina = disc ? disc.nome : disciplinaId;
    elSubtitulo.textContent = estado.nomeDisciplina;
    document.title = `${estado.nomeDisciplina} · Plano diário — Tutoria`;

    configurarEventos();

    const [cardsPorUnidade, mapaFsrs, revlog] = await Promise.all([
      Tutoria.carregarCardsDisciplina(semestreId, disciplinaId),
      Banco ? Banco.obterMapaCards() : Promise.resolve({}),
      Banco ? Banco.listarRevlog(disciplinaId) : Promise.resolve([])
    ]);

    estado.cardsPorUnidade = cardsPorUnidade;
    estado.mapaFsrs = mapaFsrs;
    estado.revlog = revlog;

    recalcularERenderizar();
  }

  iniciar();
})();
