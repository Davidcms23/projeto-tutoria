(function () {
  const Tutoria = window.Tutoria;
  const Banco = window.TutoriaBanco;
  const Icones = window.TutoriaIcones;

  const NOTAS = [
    { nota: 1, rotulo: "Errei", destaque: false },
    { nota: 2, rotulo: "Difícil", destaque: false },
    { nota: 3, rotulo: "Bom", destaque: true },
    { nota: 4, rotulo: "Fácil", destaque: false }
  ];

  const estado = {
    ativa: false,
    tipo: "diaria", // "diaria" | "personalizada" | "treino" | "preview"
    gravarFsrs: true,
    disciplinaId: "",
    nomeDisciplina: "",
    cardsPorUnidade: null,
    mapaFsrs: {},
    filaOriginal: [],
    fila: [],
    totalInicial: 0,
    concluidos: 0,
    errouNaSessao: new Set(),
    acertosPrimeira: 0,
    revelado: false,
    salvando: false,
    aoEncerrar: null,
    explorar: null
  };

  let tecladoConfigurado = false;

  function obterOverlaySessao() {
    return document.getElementById("overlay-sessao");
  }

  function obterOverlayPersonalizado() {
    return document.getElementById("overlay-personalizado");
  }

  function obterNumeroCardNaUnidade(card, cardsPorUnidade) {
    if (!card) return null;
    const lista = cardsPorUnidade?.[card.unidade];
    if (Array.isArray(lista)) {
      const idx = lista.findIndex((c) => c && c.id === card.id);
      if (idx >= 0) return idx + 1;
    }
    const m = String(card.id || "").match(/(\d+)$/);
    return m ? Number(m[1]) : null;
  }

  function configurarTeclado() {
    if (tecladoConfigurado) return;
    tecladoConfigurado = true;

    window.addEventListener("keydown", (evento) => {
      const ovModal = document.getElementById("overlay-modal-ui");
      if (ovModal && !ovModal.hidden) return;

      const ovWiki = document.getElementById("overlay-wiki");
      if (ovWiki && !ovWiki.hidden) return;

      const ovPers = obterOverlayPersonalizado();
      if (ovPers && !ovPers.hidden && evento.key === "Escape") {
        evento.preventDefault();
        fecharPersonalizado();
        return;
      }

      if (!estado.ativa) return;
      const tag = evento.target && evento.target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;

      if (evento.key === "Escape") {
        evento.preventDefault();
        fecharSessao();
        return;
      }

      if (estado.tipo === "explorar") {
        if (evento.key === "ArrowRight") {
          evento.preventDefault();
          navegarExplorador(1);
        } else if (evento.key === "ArrowLeft") {
          evento.preventDefault();
          navegarExplorador(-1);
        } else if (evento.key === " " && tag !== "BUTTON") {
          evento.preventDefault();
          if (estado.explorar) {
            estado.explorar.revelado = !estado.explorar.revelado;
            renderizarExplorador();
          }
        }
        return;
      }

      if (estado.tipo === "preview" || estado.fila.length === 0) return;

      if (evento.key === " " && tag !== "BUTTON" && !estado.revelado) {
        evento.preventDefault();
        estado.revelado = true;
        renderizarSessao();
        return;
      }

      if (estado.revelado && ["1", "2", "3", "4"].includes(evento.key)) {
        evento.preventDefault();
        avaliarAtual(Number(evento.key));
      }
    });
  }

  function bloquearScrollFundo(travar) {
    document.body.classList.toggle("cards-tela-cheia-ativa", Boolean(travar));
  }

  function fecharSessao() {
    const ov = obterOverlaySessao();
    if (!estado.ativa && (!ov || ov.hidden)) return;
    const callback = estado.aoEncerrar;
    estado.ativa = false;
    estado.aoEncerrar = null;
    if (ov) {
      ov.hidden = true;
      ov.replaceChildren();
    }
    bloquearScrollFundo(false);
    if (typeof callback === "function") {
      callback();
    }
  }

  function fecharPersonalizado() {
    const ov = obterOverlayPersonalizado();
    if (!ov || ov.hidden) return;
    ov.hidden = true;
    ov.replaceChildren();
    if (!estado.ativa) bloquearScrollFundo(false);
  }

  async function avaliarAtual(nota) {
    if (!estado.ativa || estado.salvando || estado.fila.length === 0) return;
    const card = estado.fila[0];
    estado.salvando = true;

    try {
      if (estado.gravarFsrs && Banco) {
        const { estado: novoEstado } = await Banco.registrarRevisao(
          card,
          estado.disciplinaId,
          card.unidade,
          nota
        );
        estado.mapaFsrs[card.id] = novoEstado;
      }

      const atual = estado.fila.shift();
      if (nota === 1 && atual) {
        estado.errouNaSessao.add(atual.id);
        estado.fila = Tutoria.reinserirCardErrei(estado.fila, atual);
      } else {
        estado.concluidos += 1;
        if (atual && !estado.errouNaSessao.has(atual.id)) {
          estado.acertosPrimeira += 1;
        }
      }

      estado.revelado = false;
      renderizarSessao();
    } catch (erro) {
      console.error("Erro ao salvar avaliação FSRS:", erro);
    } finally {
      estado.salvando = false;
    }
  }

  function criarContadoresAnki(cardAtual) {
    let naoVistos = 0;
    let paraRever = 0;

    estado.fila.forEach((c) => {
      if (estado.errouNaSessao.has(c.id)) paraRever += 1;
      else naoVistos += 1;
    });

    const revisados = estado.concluidos;
    const atualEhRever = Boolean(cardAtual && estado.errouNaSessao.has(cardAtual.id));

    const grupo = document.createElement("div");
    grupo.className = "sessao-contadores";
    grupo.setAttribute(
      "aria-label",
      `${naoVistos} não vistos, ${paraRever} para rever, ${revisados} concluídos`
    );

    const elNovos = document.createElement("span");
    elNovos.className = cardAtual && !atualEhRever
      ? "sessao-contador sessao-contador-novos ativo"
      : "sessao-contador sessao-contador-novos";
    elNovos.dataset.contador = "novos";
    elNovos.title = "Ainda não vistos na sessão";
    elNovos.textContent = String(naoVistos);

    const elErrei = document.createElement("span");
    elErrei.className = atualEhRever
      ? "sessao-contador sessao-contador-errei ativo"
      : "sessao-contador sessao-contador-errei";
    elErrei.dataset.contador = "errei";
    elErrei.title = "Marcados como Errei (voltam nesta sessão)";
    elErrei.textContent = String(paraRever);

    const elRev = document.createElement("span");
    elRev.className = "sessao-contador sessao-contador-revisados";
    elRev.dataset.contador = "revisados";
    elRev.title = "Concluídos nesta sessão";
    elRev.textContent = String(revisados);

    grupo.append(elNovos, elErrei, elRev);
    return grupo;
  }

  function renderizarSessao() {
    const ov = obterOverlaySessao();
    if (!ov) return;

    const cardAtual = estado.fila[0] || null;

    const topo = document.createElement("header");
    topo.className = "tela-cheia-topo";

    const info = document.createElement("div");
    info.className = "tela-cheia-info";

    if (estado.tipo === "preview") {
      const meta = document.createElement("span");
      meta.className = "bloco-meta";
      meta.textContent = estado.nomeDisciplina || "CARD";
      info.appendChild(meta);
    } else {
      info.appendChild(criarContadoresAnki(cardAtual));
      if (estado.tipo === "treino") {
        const seloTreino = document.createElement("span");
        seloTreino.className = "selo-status";
        seloTreino.textContent = "TREINO";
        info.appendChild(seloTreino);
      }
    }

    const centro = document.createElement("span");
    centro.className = "tela-cheia-unidade";
    if (cardAtual) {
      centro.textContent = `UNIDADE ${cardAtual.unidade}`;
      const numCard = obterNumeroCardNaUnidade(cardAtual, estado.cardsPorUnidade);
      if (numCard !== null) {
        const numEl = document.createElement("span");
        numEl.className = "tela-cheia-card-num";
        numEl.dataset.cardNumero = String(numCard);
        numEl.textContent = ` · #${numCard}`;
        centro.appendChild(numEl);
      }
    } else {
      centro.textContent = estado.tipo === "diaria" ? "META CONCLUÍDA" : "SESSÃO CONCLUÍDA";
    }

    const btnFechar = document.createElement("button");
    btnFechar.type = "button";
    btnFechar.className = "btn-tela-cheia btn-sair-tela-cheia";
    btnFechar.setAttribute("aria-label", "Fechar sessão");
    btnFechar.title = "Fechar";
    btnFechar.appendChild(Icones.criar("x", "icone-tela-cheia"));
    btnFechar.addEventListener("click", fecharSessao);

    topo.append(info, centro, btnFechar);

    // Barra fina de progresso da sessão no topo
    const barraSessao = document.createElement("div");
    barraSessao.className = "sessao-barra-topo";
    const pct = estado.totalInicial > 0
      ? Math.min(100, Math.round((estado.concluidos / estado.totalInicial) * 100))
      : 100;
    const preench = document.createElement("span");
    preench.className = "sessao-barra-preenchimento";
    preench.style.width = `${estado.tipo === "preview" ? 100 : pct}%`;
    barraSessao.appendChild(preench);

    const corpo = document.createElement("div");
    corpo.className = "tela-cheia-corpo";

    const conteudo = document.createElement("div");
    conteudo.className = "tela-cheia-conteudo";

    if (!cardAtual) {
      const blocoFim = document.createElement("div");
      blocoFim.className = "sessao-concluida";

      const iconeWrap = document.createElement("div");
      iconeWrap.className = "sessao-concluida-icone";
      iconeWrap.appendChild(Icones.criar("check", "icone-ui-lg"));

      const titulo = document.createElement("h2");
      titulo.className = "concluido-titulo";
      titulo.textContent = estado.tipo === "diaria"
        ? "Sessão do dia concluída"
        : (estado.tipo === "treino" ? "Treino concluído" : "Sessão concluída");

      const pctAcerto = estado.totalInicial > 0
        ? Math.round((estado.acertosPrimeira / estado.totalInicial) * 100)
        : 100;

      const resumo = document.createElement("p");
      resumo.className = "subtitulo";
      resumo.textContent = `${estado.concluidos} card(s) concluído(s) · ${pctAcerto}% de acerto de primeira`;

      const acoes = document.createElement("div");
      acoes.className = "hub-acoes sessao-fim-acoes";

      const btnVoltar = document.createElement("button");
      btnVoltar.type = "button";
      btnVoltar.className = "btn-acao-primaria";
      btnVoltar.textContent = "Concluir";
      btnVoltar.addEventListener("click", fecharSessao);

      const btnRefazer = document.createElement("button");
      btnRefazer.type = "button";
      btnRefazer.id = "btn-refazer-sessao-fim";
      btnRefazer.className = "btn-acao-secundaria btn-com-icone";
      btnRefazer.append(Icones.criar("refresh-cw", "icone-ui-sm"));
      const spRef = document.createElement("span");
      spRef.textContent = "Refazer sessão (treino)";
      btnRefazer.appendChild(spRef);
      btnRefazer.addEventListener("click", () => {
        const cardsReplay = estado.filaOriginal.slice();
        const cb = estado.aoEncerrar;
        iniciarSessao({
          tipo: "treino",
          gravarFsrs: false,
          disciplinaId: estado.disciplinaId,
          nomeDisciplina: estado.nomeDisciplina,
          cardsPorUnidade: estado.cardsPorUnidade,
          mapaFsrs: estado.mapaFsrs,
          fila: cardsReplay,
          aoEncerrar: cb
        });
      });

      acoes.append(btnVoltar, btnRefazer);
      blocoFim.append(iconeWrap, titulo, resumo, acoes);
      conteudo.appendChild(blocoFim);
      corpo.appendChild(conteudo);
      ov.replaceChildren(topo, barraSessao, corpo);
      return;
    }

    const frente = document.createElement("p");
    frente.className = "texto-principal tela-cheia-frente";
    frente.textContent = cardAtual.frente;
    conteudo.appendChild(frente);

    if (cardAtual.graficoFrente && window.TutoriaGraficos) {
      const figFrente = window.TutoriaGraficos.renderizarGrafico(cardAtual.graficoFrente);
      if (figFrente) conteudo.appendChild(figFrente);
    }

    if (estado.revelado || estado.tipo === "preview") {
      const verso = document.createElement("div");
      verso.className = "bloco-explicacao";

      const rotulo = document.createElement("p");
      rotulo.className = "explicacao-titulo";
      rotulo.textContent = "RESPOSTA";

      const textoVerso = document.createElement("p");
      textoVerso.className = "explicacao-texto";
      textoVerso.textContent = cardAtual.verso;

      verso.append(rotulo, textoVerso);
      if (cardAtual.graficoVerso && window.TutoriaGraficos) {
        const figVerso = window.TutoriaGraficos.renderizarGrafico(cardAtual.graficoVerso);
        if (figVerso) verso.appendChild(figVerso);
      }
      if (window.TutoriaIA) {
        const barraExtras = document.createElement("div");
        barraExtras.className = "sessao-acoes-extras";
        barraExtras.append(
          window.TutoriaIA.criarBotaoIconeNota(cardAtual),
          window.TutoriaIA.criarBotaoIconeIA({
            tipo: "card",
            cardId: cardAtual.id,
            disciplina: estado.nomeDisciplina,
            unidade: cardAtual.unidade,
            frente: cardAtual.frente,
            verso: cardAtual.verso,
            graficoFrente: cardAtual.graficoFrente,
            graficoVerso: cardAtual.graficoVerso
          })
        );
        verso.appendChild(barraExtras);
      }
      conteudo.appendChild(verso);
    }

    corpo.appendChild(conteudo);

    const rodape = document.createElement("footer");
    rodape.className = "tela-cheia-rodape";

    const controles = document.createElement("div");
    controles.className = "tela-cheia-controles";

    if (estado.tipo === "preview") {
      const btnAbrirDisc = document.createElement("button");
      btnAbrirDisc.type = "button";
      btnAbrirDisc.className = "btn-acao-primaria btn-tela-cheia-acao";
      btnAbrirDisc.textContent = `Ir para ${estado.nomeDisciplina}`;
      btnAbrirDisc.addEventListener("click", () => {
        const discId = estado.disciplinaId;
        fecharSessao();
        if (discId) {
          window.location.hash = `#disciplina/${encodeURIComponent(discId)}`;
        }
      });
      controles.appendChild(btnAbrirDisc);
    } else if (!estado.revelado) {
      const btnMostrar = document.createElement("button");
      btnMostrar.type = "button";
      btnMostrar.className = "btn-acao-primaria btn-tela-cheia-acao";
      btnMostrar.textContent = "Mostrar resposta";
      btnMostrar.addEventListener("click", () => {
        estado.revelado = true;
        renderizarSessao();
      });
      controles.appendChild(btnMostrar);
    } else {
      const grade = document.createElement("div");
      grade.className = "grade-fsrs btn-tela-cheia-acao";
      grade.setAttribute("role", "group");
      grade.setAttribute("aria-label", "Avaliar lembrança do card");

      NOTAS.forEach((item) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = item.destaque ? "btn-fsrs btn-fsrs-destaque" : "btn-fsrs";
        btn.dataset.nota = String(item.nota);

        const lbl = document.createElement("span");
        lbl.className = "fsrs-rotulo";
        lbl.textContent = item.rotulo;

        btn.appendChild(lbl);
        btn.addEventListener("click", () => avaliarAtual(item.nota));
        grade.appendChild(btn);
      });

      controles.appendChild(grade);
    }

    rodape.appendChild(controles);
    ov.replaceChildren(topo, barraSessao, corpo, rodape);
    Tutoria.renderizarMath(ov);
  }

  function iniciarSessao({
    tipo = "diaria",
    gravarFsrs = true,
    disciplinaId,
    nomeDisciplina = "",
    cardsPorUnidade = null,
    mapaFsrs = {},
    fila = [],
    aoEncerrar = null
  }) {
    configurarTeclado();
    const ov = obterOverlaySessao();
    if (!ov) return;

    estado.ativa = true;
    estado.tipo = tipo;
    estado.gravarFsrs = tipo === "treino" ? false : Boolean(gravarFsrs);
    estado.disciplinaId = disciplinaId || "";
    estado.nomeDisciplina = nomeDisciplina;
    estado.cardsPorUnidade = cardsPorUnidade;
    estado.mapaFsrs = { ...mapaFsrs };
    estado.filaOriginal = fila.slice();
    estado.fila = fila.slice();
    estado.totalInicial = fila.length;
    estado.concluidos = 0;
    estado.errouNaSessao = new Set();
    estado.acertosPrimeira = 0;
    estado.revelado = tipo === "preview";
    estado.salvando = false;
    estado.aoEncerrar = aoEncerrar;

    ov.hidden = false;
    bloquearScrollFundo(true);
    renderizarSessao();
  }

  function abrirPreviewCard({ card, disciplinaId, nomeDisciplina }) {
    iniciarSessao({
      tipo: "preview",
      gravarFsrs: false,
      disciplinaId,
      nomeDisciplina,
      fila: [card]
    });
  }

  function abrirEstudoPersonalizado({
    disciplinaId,
    nomeDisciplina,
    cardsPorUnidade,
    mapaFsrs,
    aoEncerrar
  }) {
    configurarTeclado();
    const ov = obterOverlayPersonalizado();
    if (!ov) return;

    const cfg = {
      unidades: new Set([1, 2, 3]),
      filtro: "todos",
      limite: 20,
      ordem: "linear"
    };

    const backdrop = document.createElement("div");
    backdrop.className = "sheet-backdrop";
    backdrop.addEventListener("click", fecharPersonalizado);

    const painel = document.createElement("div");
    painel.className = "sheet-painel";
    painel.setAttribute("role", "dialog");
    painel.setAttribute("aria-modal", "true");
    painel.setAttribute("aria-label", "Estudo personalizado");

    const topo = document.createElement("div");
    topo.className = "sheet-topo";

    const titulo = document.createElement("h2");
    titulo.textContent = "Estudo personalizado";

    const btnFechar = document.createElement("button");
    btnFechar.type = "button";
    btnFechar.className = "btn-icone-compacto";
    btnFechar.setAttribute("aria-label", "Fechar estudo personalizado");
    btnFechar.appendChild(Icones.criar("x", "icone-ui"));
    btnFechar.addEventListener("click", fecharPersonalizado);

    topo.append(titulo, btnFechar);

    const secUnid = document.createElement("div");
    secUnid.className = "sheet-grupo";
    const rotUnid = document.createElement("p");
    rotUnid.className = "rotulo-grupo";
    rotUnid.textContent = "Unidades";
    const gradeUnid = document.createElement("div");
    gradeUnid.className = "sheet-chips sheet-chips-3";

    const btnsUnid = [];
    [1, 2, 3].forEach((u) => {
      const qtd = (cardsPorUnidade?.[u] || []).length;
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn-chip ativo";
      b.dataset.persUnidade = String(u);
      b.textContent = `Unid. ${u} (${qtd})`;
      b.addEventListener("click", () => {
        if (cfg.unidades.has(u)) {
          if (cfg.unidades.size > 1) cfg.unidades.delete(u);
        } else {
          cfg.unidades.add(u);
        }
        atualizarPreview();
      });
      btnsUnid.push({ u, el: b });
      gradeUnid.appendChild(b);
    });
    secUnid.append(rotUnid, gradeUnid);

    const secFiltro = document.createElement("div");
    secFiltro.className = "sheet-grupo";
    const rotFiltro = document.createElement("p");
    rotFiltro.className = "rotulo-grupo";
    rotFiltro.textContent = "Filtro";
    const gradeFiltro = document.createElement("div");
    gradeFiltro.className = "sheet-chips sheet-chips-2";

    const btnsFiltro = [];
    [
      { id: "todos", label: "Todos" },
      { id: "novos", label: "Só novos" },
      { id: "pendentes", label: "Pendentes" },
      { id: "aprendendo", label: "Aprendendo" }
    ].forEach((f) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = f.id === cfg.filtro ? "btn-chip ativo" : "btn-chip";
      b.dataset.persFiltro = f.id;
      b.textContent = f.label;
      b.addEventListener("click", () => {
        cfg.filtro = f.id;
        atualizarPreview();
      });
      btnsFiltro.push({ id: f.id, el: b });
      gradeFiltro.appendChild(b);
    });
    secFiltro.append(rotFiltro, gradeFiltro);

    const secQtd = document.createElement("div");
    secQtd.className = "sheet-grupo";
    const rotQtd = document.createElement("p");
    rotQtd.className = "rotulo-grupo";
    rotQtd.textContent = "Quantidade";
    const gradeQtd = document.createElement("div");
    gradeQtd.className = "sheet-chips sheet-chips-4";

    const btnsQtd = [];
    [
      { val: 10, label: "10" },
      { val: 20, label: "20" },
      { val: 30, label: "30" },
      { val: 0, label: "Todos" }
    ].forEach((q) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = q.val === cfg.limite ? "btn-chip ativo" : "btn-chip";
      b.dataset.persQtd = String(q.val);
      b.textContent = q.label;
      b.addEventListener("click", () => {
        cfg.limite = q.val;
        atualizarPreview();
      });
      btnsQtd.push({ val: q.val, el: b });
      gradeQtd.appendChild(b);
    });
    secQtd.append(rotQtd, gradeQtd);

    const secOrdem = document.createElement("div");
    secOrdem.className = "sheet-grupo";
    const rotOrdem = document.createElement("p");
    rotOrdem.className = "rotulo-grupo";
    rotOrdem.textContent = "Ordem";
    const gradeOrdem = document.createElement("div");
    gradeOrdem.className = "sheet-chips sheet-chips-2";

    const btnsOrdem = [];
    [
      { id: "linear", label: "Sequencial" },
      { id: "aleatoria", label: "Aleatória" }
    ].forEach((o) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = o.id === cfg.ordem ? "btn-chip ativo" : "btn-chip";
      b.dataset.persOrdem = o.id;
      b.textContent = o.label;
      b.addEventListener("click", () => {
        cfg.ordem = o.id;
        atualizarPreview();
      });
      btnsOrdem.push({ id: o.id, el: b });
      gradeOrdem.appendChild(b);
    });
    secOrdem.append(rotOrdem, gradeOrdem);

    const btnIniciar = document.createElement("button");
    btnIniciar.type = "button";
    btnIniciar.id = "btn-iniciar-personalizado";
    btnIniciar.className = "btn-acao-primaria";

    let filaAtual = [];

    function atualizarPreview() {
      btnsUnid.forEach((x) => x.el.classList.toggle("ativo", cfg.unidades.has(x.u)));
      btnsFiltro.forEach((x) => x.el.classList.toggle("ativo", cfg.filtro === x.id));
      btnsQtd.forEach((x) => x.el.classList.toggle("ativo", cfg.limite === x.val));
      btnsOrdem.forEach((x) => x.el.classList.toggle("ativo", cfg.ordem === x.id));

      filaAtual = Tutoria.montarFilaPersonalizada({
        cardsPorUnidade,
        mapaFsrs,
        unidades: Array.from(cfg.unidades),
        filtro: cfg.filtro,
        limite: cfg.limite,
        ordem: cfg.ordem
      });

      if (filaAtual.length === 0) {
        btnIniciar.disabled = true;
        btnIniciar.textContent = "Nenhum card neste filtro";
      } else {
        btnIniciar.disabled = false;
        btnIniciar.textContent = `Iniciar (${filaAtual.length} card${filaAtual.length > 1 ? "s" : ""})`;
      }
    }

    btnIniciar.addEventListener("click", () => {
      if (filaAtual.length === 0) return;
      const filaEscolhida = Tutoria.montarFilaPersonalizada({
        cardsPorUnidade,
        mapaFsrs,
        unidades: Array.from(cfg.unidades),
        filtro: cfg.filtro,
        limite: cfg.limite,
        ordem: cfg.ordem
      });
      fecharPersonalizado();
      iniciarSessao({
        tipo: "personalizada",
        gravarFsrs: true,
        disciplinaId,
        nomeDisciplina,
        cardsPorUnidade,
        mapaFsrs,
        fila: filaEscolhida,
        aoEncerrar
      });
    });

    painel.append(topo, secUnid, secFiltro, secQtd, secOrdem, btnIniciar);
    ov.replaceChildren(backdrop, painel);
    ov.hidden = false;
    bloquearScrollFundo(true);
    atualizarPreview();
  }

  function navegarExplorador(delta) {
    if (!estado.ativa || estado.tipo !== "explorar" || !estado.explorar) return;
    const lista = estado.cardsPorUnidade?.[estado.explorar.unidadeAtual] || [];
    if (lista.length === 0) return;
    const novoIdx = Math.max(0, Math.min(lista.length - 1, estado.explorar.indiceAtual + delta));
    if (novoIdx === estado.explorar.indiceAtual) return;
    estado.explorar.indiceAtual = novoIdx;
    estado.explorar.revelado = false;
    renderizarExplorador();
  }

  function renderizarExplorador() {
    const ov = obterOverlaySessao();
    if (!ov || !estado.explorar) return;

    const { unidadeAtual, indiceAtual, revelado, metaDisc } = estado.explorar;
    const lista = estado.cardsPorUnidade?.[unidadeAtual] || [];
    const total = lista.length;
    const idxSeguro = total > 0 ? Math.max(0, Math.min(total - 1, indiceAtual)) : 0;
    estado.explorar.indiceAtual = idxSeguro;
    const cardAtual = total > 0 ? lista[idxSeguro] : null;
    const numCard = total > 0 ? idxSeguro + 1 : null;

    const topo = document.createElement("header");
    topo.className = "tela-cheia-topo";

    const contador = document.createElement("span");
    contador.id = "explorar-contador";
    contador.className = "bloco-meta";
    contador.textContent = total > 0 ? `${numCard} / ${total}` : metaDisc.nomeCurto;

    const centro = document.createElement("span");
    centro.className = "tela-cheia-unidade";
    centro.textContent = `UNIDADE ${unidadeAtual}`;
    if (numCard !== null) {
      const numEl = document.createElement("span");
      numEl.className = "tela-cheia-card-num";
      numEl.dataset.cardNumero = String(numCard);
      numEl.textContent = ` · #${numCard}`;
      centro.appendChild(numEl);
    }

    const btnFechar = document.createElement("button");
    btnFechar.type = "button";
    btnFechar.className = "btn-tela-cheia btn-sair-tela-cheia";
    btnFechar.setAttribute("aria-label", "Fechar explorador de cards");
    btnFechar.title = "Fechar";
    btnFechar.appendChild(Icones.criar("x", "icone-tela-cheia"));
    btnFechar.addEventListener("click", fecharSessao);

    topo.append(contador, centro, btnFechar);

    // Barra compacta de unidades logo abaixo do topo
    const barraUnid = document.createElement("div");
    barraUnid.className = "explorar-barra-unidades";
    const abas = document.createElement("div");
    abas.className = "largura-padrao explorar-abas";
    abas.setAttribute("role", "tablist");
    abas.setAttribute("aria-label", "Unidades");

    Tutoria.UNIDADES_PADRAO.forEach((u) => {
      const qtd = (estado.cardsPorUnidade?.[u] || []).length;
      const b = document.createElement("button");
      b.type = "button";
      b.className = u === unidadeAtual ? "btn-aba-plano ativo" : "btn-aba-plano";
      b.dataset.explorarUnidade = String(u);
      b.setAttribute("role", "tab");
      b.setAttribute("aria-selected", String(u === unidadeAtual));
      b.textContent = `Unid. ${u} (${qtd})`;
      b.addEventListener("click", () => {
        if (estado.explorar.unidadeAtual === u) return;
        estado.explorar.unidadeAtual = u;
        estado.explorar.indiceAtual = 0;
        estado.explorar.revelado = false;
        renderizarExplorador();
      });
      abas.appendChild(b);
    });
    barraUnid.appendChild(abas);

    const corpo = document.createElement("div");
    corpo.className = "tela-cheia-corpo";

    const conteudo = document.createElement("div");
    conteudo.className = "tela-cheia-conteudo";

    if (!cardAtual) {
      const aviso = document.createElement("p");
      aviso.className = "est-nota-rodape";
      aviso.textContent = `Nenhum card cadastrado na Unidade ${unidadeAtual}.`;
      conteudo.appendChild(aviso);
      corpo.appendChild(conteudo);
      ov.replaceChildren(topo, barraUnid, corpo);
      return;
    }

    const frente = document.createElement("p");
    frente.className = "texto-principal tela-cheia-frente";
    frente.textContent = cardAtual.frente;
    conteudo.appendChild(frente);

    if (cardAtual.graficoFrente && window.TutoriaGraficos) {
      const figFrente = window.TutoriaGraficos.renderizarGrafico(cardAtual.graficoFrente);
      if (figFrente) conteudo.appendChild(figFrente);
    }

    if (revelado) {
      const verso = document.createElement("div");
      verso.className = "bloco-explicacao";

      const rotulo = document.createElement("p");
      rotulo.className = "explicacao-titulo";
      rotulo.textContent = "RESPOSTA";

      const textoVerso = document.createElement("p");
      textoVerso.className = "explicacao-texto";
      textoVerso.textContent = cardAtual.verso;

      verso.append(rotulo, textoVerso);
      if (cardAtual.graficoVerso && window.TutoriaGraficos) {
        const figVerso = window.TutoriaGraficos.renderizarGrafico(cardAtual.graficoVerso);
        if (figVerso) verso.appendChild(figVerso);
      }

      if (window.TutoriaIA) {
        const barraExtras = document.createElement("div");
        barraExtras.className = "sessao-acoes-extras";
        barraExtras.append(
          window.TutoriaIA.criarBotaoIconeNota(cardAtual),
          window.TutoriaIA.criarBotaoIconeIA({
            tipo: "card",
            cardId: cardAtual.id,
            disciplina: estado.nomeDisciplina,
            unidade: unidadeAtual,
            frente: cardAtual.frente,
            verso: cardAtual.verso,
            graficoFrente: cardAtual.graficoFrente,
            graficoVerso: cardAtual.graficoVerso
          })
        );
        verso.appendChild(barraExtras);
      }
      conteudo.appendChild(verso);
    }

    corpo.appendChild(conteudo);

    // Rodapé fixo de navegação livre (Anterior · Mostrar/Ocultar resposta · Próximo — SEM botões de dificuldade!)
    const rodape = document.createElement("footer");
    rodape.className = "tela-cheia-rodape";

    const controles = document.createElement("div");
    controles.className = "explorar-controles";

    const btnAnt = document.createElement("button");
    btnAnt.type = "button";
    btnAnt.id = "btn-explorar-ant";
    btnAnt.className = "btn-acao-secundaria btn-explorar-nav";
    btnAnt.disabled = idxSeguro <= 0;
    btnAnt.setAttribute("aria-label", "Card anterior");
    btnAnt.title = "Anterior";
    btnAnt.appendChild(Icones.criar("arrow-left", "icone-ui"));
    btnAnt.addEventListener("click", () => navegarExplorador(-1));

    const btnRevelar = document.createElement("button");
    btnRevelar.type = "button";
    btnRevelar.id = "btn-explorar-revelar";
    btnRevelar.className = revelado
      ? "btn-acao-secundaria btn-tela-cheia-acao"
      : "btn-acao-primaria btn-tela-cheia-acao";
    btnRevelar.textContent = revelado ? "Ocultar resposta" : "Mostrar resposta";
    btnRevelar.addEventListener("click", () => {
      estado.explorar.revelado = !estado.explorar.revelado;
      renderizarExplorador();
    });

    const btnProx = document.createElement("button");
    btnProx.type = "button";
    btnProx.id = "btn-explorar-prox";
    btnProx.className = "btn-acao-secundaria btn-explorar-nav";
    btnProx.disabled = idxSeguro >= total - 1;
    btnProx.setAttribute("aria-label", "Próximo card");
    btnProx.title = "Próximo";
    btnProx.appendChild(Icones.criar("arrow-right", "icone-ui"));
    btnProx.addEventListener("click", () => navegarExplorador(1));

    controles.append(btnAnt, btnRevelar, btnProx);
    rodape.appendChild(controles);

    ov.replaceChildren(topo, barraUnid, corpo, rodape);
    Tutoria.renderizarMath(ov);
  }

  function abrirExploradorCards({ disciplinaId, nomeDisciplina = "", cardsPorUnidade }) {
    configurarTeclado();
    const ov = obterOverlaySessao();
    if (!ov) return;

    const metaDisc = Tutoria.obterMetaDisciplina(disciplinaId, nomeDisciplina);
    const unidadesComCards = Tutoria.UNIDADES_PADRAO.filter((u) => (cardsPorUnidade?.[u] || []).length > 0);

    estado.ativa = true;
    estado.tipo = "explorar";
    estado.gravarFsrs = false;
    estado.disciplinaId = disciplinaId || "";
    estado.nomeDisciplina = nomeDisciplina;
    estado.cardsPorUnidade = cardsPorUnidade;
    estado.fila = [];
    estado.aoEncerrar = null;
    estado.explorar = {
      unidadeAtual: unidadesComCards[0] || 1,
      indiceAtual: 0,
      revelado: false,
      metaDisc
    };

    ov.hidden = false;
    bloquearScrollFundo(true);
    renderizarExplorador();
  }

  window.TutoriaSessao = {
    iniciarSessao,
    abrirEstudoPersonalizado,
    abrirExploradorCards,
    abrirPreviewCard,
    fecharSessao,
    fecharPersonalizado
  };
})();
