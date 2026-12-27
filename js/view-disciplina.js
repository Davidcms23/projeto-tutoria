(function () {
  const Tutoria = window.Tutoria;
  const Banco = window.TutoriaBanco;
  const Sessao = window.TutoriaSessao;
  const Icones = window.TutoriaIcones;

  async function renderizar(container, ctx, disciplinaId) {
    const { semestreId, catalogo, obterCardsDisciplina, obterQuizzesDisciplina, registrarUltimaDisciplina, atualizarStreakTopo } = ctx;
    const semestre = catalogo[semestreId];
    const disc = semestre?.disciplinas.find((d) => d.id === disciplinaId);

    if (!disc) {
      Tutoria.mostrarAviso(container, "Disciplina não encontrada neste semestre.");
      return;
    }

    registrarUltimaDisciplina(disciplinaId);
    document.title = `${disc.nome} — Tutoria`;

    const wrap = document.createElement("div");
    wrap.className = "view-fade";

    // Botão voltar circular só com ícone (sem texto redundante)
    const barraVoltar = document.createElement("div");
    barraVoltar.className = "barra-voltar-topo";

    const voltar = document.createElement("a");
    voltar.className = "btn-voltar-circulo";
    voltar.href = "#disciplinas";
    voltar.setAttribute("aria-label", "Voltar para disciplinas");
    voltar.title = "Voltar";
    voltar.appendChild(Icones.criar("arrow-left", "icone-ui"));

    const selo = document.createElement("span");
    selo.id = "selo-pendentes";
    selo.className = "selo-status";
    selo.textContent = "...";

    barraVoltar.append(voltar, selo);

    const intro = document.createElement("section");
    intro.className = "intro intro-disciplina";

    const h1 = document.createElement("h1");
    h1.id = "titulo-disciplina";
    h1.textContent = disc.nome;

    intro.appendChild(h1);

    const hub = document.createElement("div");
    hub.className = "hub-aberto";

    // Eixo principal: Cards + Sessão diária + Estudo personalizado
    const secCards = document.createElement("section");
    secCards.className = "secao-aberta";
    secCards.setAttribute("aria-label", "Domínio de memória e sessão de cards");

    const slotProgresso = document.createElement("div");
    slotProgresso.id = "hub-progresso-cards";

    const resumoSessao = document.createElement("p");
    resumoSessao.id = "resumo-sessao-dia";
    resumoSessao.className = "resumo-sessao-dia";

    const acoes = document.createElement("div");
    acoes.className = "hub-acoes";

    const btnSessao = document.createElement("button");
    btnSessao.type = "button";
    btnSessao.id = "btn-iniciar-sessao";
    btnSessao.className = "btn-acao-primaria btn-com-icone";
    btnSessao.disabled = true;
    btnSessao.textContent = "Carregando sessão...";

    const btnRefazer = document.createElement("button");
    btnRefazer.type = "button";
    btnRefazer.id = "btn-refazer-sessao";
    btnRefazer.className = "btn-acao-secundaria btn-com-icone";
    btnRefazer.hidden = true;
    btnRefazer.append(Icones.criar("refresh-cw", "icone-ui-sm"));
    const txtRefazer = document.createElement("span");
    txtRefazer.textContent = "Refazer sessão de hoje";
    btnRefazer.appendChild(txtRefazer);

    const btnPersonalizado = document.createElement("button");
    btnPersonalizado.type = "button";
    btnPersonalizado.id = "btn-estudo-personalizado";
    btnPersonalizado.className = "btn-acao-secundaria btn-com-icone";
    btnPersonalizado.append(Icones.criar("sliders", "icone-ui-sm"));
    const txtPers = document.createElement("span");
    txtPers.textContent = "Estudo personalizado";
    btnPersonalizado.appendChild(txtPers);

    const btnExplorar = document.createElement("button");
    btnExplorar.type = "button";
    btnExplorar.id = "btn-explorar-cards";
    btnExplorar.className = "btn-acao-secundaria btn-com-icone";
    btnExplorar.disabled = true;
    btnExplorar.append(Icones.criar("book-open", "icone-ui-sm"));
    const txtExp = document.createElement("span");
    txtExp.textContent = "Explorar cards";
    btnExplorar.appendChild(txtExp);

    acoes.append(btnSessao, btnRefazer, btnPersonalizado, btnExplorar);
    secCards.append(slotProgresso, resumoSessao, acoes);

    // Eixo secundário de prática: Quiz (card amigável arredondado)
    const secQuiz = document.createElement("section");
    secQuiz.className = "secao-aberta secao-dividida secao-quiz-hub";
    secQuiz.setAttribute("aria-label", "Prática com questões");

    const linkQuiz = document.createElement("a");
    linkQuiz.id = "link-quiz";
    linkQuiz.className = "card-quiz-amigavel";
    linkQuiz.href = `#quiz/${encodeURIComponent(disciplinaId)}`;

    const quizEsq = document.createElement("div");
    quizEsq.className = "card-quiz-esq";
    quizEsq.appendChild(Icones.criar("quiz", "icone-ui"));

    const h2Quiz = document.createElement("h2");
    h2Quiz.textContent = "Quiz";
    quizEsq.appendChild(h2Quiz);

    const metaQuiz = document.createElement("span");
    metaQuiz.id = "resumo-quiz";
    metaQuiz.className = "pill-contagem-cards";

    linkQuiz.append(quizEsq, metaQuiz);
    secQuiz.appendChild(linkQuiz);

    hub.append(secCards, secQuiz);
    wrap.append(barraVoltar, intro, hub);
    container.replaceChildren(wrap);

    const [cardsPorUnidade, quizzesPorUnidade] = await Promise.all([
      obterCardsDisciplina(semestreId, disciplinaId),
      obterQuizzesDisciplina(semestreId, disciplinaId)
    ]);

    if (!container.contains(wrap)) return;

    let ultimoMapaFsrs = {};
    let ultimaSessaoInfo = null;

    async function atualizarEstado() {
      const [mapaFsrs, revlog] = await Promise.all([
        Banco ? Banco.obterMapaCards() : Promise.resolve({}),
        Banco ? Banco.listarRevlog(disciplinaId) : Promise.resolve([])
      ]);
      if (!container.contains(wrap)) return;

      ultimoMapaFsrs = mapaFsrs;
      const { geral } = Tutoria.calcularProgressoFSRSDisciplina(cardsPorUnidade, mapaFsrs);
      const metaNovos = Tutoria.obterMetaNovos(disciplinaId);
      const sessaoInfo = Tutoria.montarFilaSessaoDiaria({
        metaNovos,
        cardsPorUnidade,
        mapaFsrs,
        revlog
      });
      ultimaSessaoInfo = sessaoInfo;

      const metaDisc = Tutoria.obterMetaDisciplina(disciplinaId, disc.nome);
      slotProgresso.replaceChildren(
        Tutoria.criarBarraHud({
          nomeDetalhe: metaDisc.nomeCurto,
          ...geral,
          destaqueGeral: false
        })
      );

      if (geral.pendentes > 0) {
        selo.textContent = geral.pendentes === 1 ? "1 PENDENTE" : `${geral.pendentes} PENDENTES`;
      } else if (sessaoInfo.metaConcluida) {
        selo.textContent = "META CONCLUÍDA";
      } else {
        selo.textContent = geral.iniciados > 0 ? "EM DIA" : `${geral.total} CARDS`;
      }

      if (geral.total === 0) {
        resumoSessao.textContent = "";
        btnSessao.disabled = true;
        btnSessao.replaceChildren(Icones.criar("play", "icone-ui-sm"));
        const sp = document.createElement("span");
        sp.textContent = "Sem cards cadastrados";
        btnSessao.appendChild(sp);
        btnRefazer.hidden = true;
      } else if (sessaoInfo.fila.length > 0) {
        const partes = [];
        if (sessaoInfo.totalPendentesNaFila > 0) {
          partes.push(`${sessaoInfo.totalPendentesNaFila} pendente${sessaoInfo.totalPendentesNaFila > 1 ? "s" : ""}`);
        }
        if (sessaoInfo.totalNovosNaFila > 0) {
          partes.push(`${sessaoInfo.totalNovosNaFila} novo${sessaoInfo.totalNovosNaFila > 1 ? "s" : ""}`);
        }
        resumoSessao.textContent = `Sessão de hoje: ${partes.join(" · ")}`;

        btnSessao.disabled = false;
        btnSessao.replaceChildren(Icones.criar("play", "icone-ui-sm"));
        const sp = document.createElement("span");
        sp.textContent = sessaoInfo.feitosHoje > 0
          ? `Continuar sessão (${sessaoInfo.fila.length})`
          : `Iniciar sessão (${sessaoInfo.fila.length} cards)`;
        btnSessao.appendChild(sp);
        btnRefazer.hidden = sessaoInfo.cardsFeitosHoje.length === 0;
      } else {
        resumoSessao.textContent = `${sessaoInfo.feitosHoje} card(s) concluído(s) hoje · meta de ${metaNovos} novos/dia`;
        btnSessao.disabled = true;
        btnSessao.replaceChildren(Icones.criar("check", "icone-ui-sm"));
        const sp = document.createElement("span");
        sp.textContent = "Sessão de hoje concluída";
        btnSessao.appendChild(sp);
        btnRefazer.hidden = sessaoInfo.cardsFeitosHoje.length === 0;
      }

      btnPersonalizado.disabled = geral.total === 0;
      btnExplorar.disabled = geral.total === 0;

      const progQuiz = Tutoria.calcularProgressoQuizDisciplina(
        quizzesPorUnidade,
        Tutoria.lerProgresso().quiz
      );
      metaQuiz.textContent =
        progQuiz.total > 0
          ? `${progQuiz.acertadas}/${progQuiz.total} acertadas`
          : "0 questões";
    }

    async function aoEncerrarSessao() {
      if (typeof atualizarStreakTopo === "function") {
        await atualizarStreakTopo();
      }
      await atualizarEstado();
    }

    btnSessao.addEventListener("click", () => {
      if (!ultimaSessaoInfo || ultimaSessaoInfo.fila.length === 0) return;
      Sessao.iniciarSessao({
        tipo: "diaria",
        gravarFsrs: true,
        disciplinaId,
        nomeDisciplina: disc.nome,
        cardsPorUnidade,
        mapaFsrs: ultimoMapaFsrs,
        fila: ultimaSessaoInfo.fila,
        aoEncerrar: aoEncerrarSessao
      });
    });

    btnRefazer.addEventListener("click", () => {
      if (!ultimaSessaoInfo || ultimaSessaoInfo.cardsFeitosHoje.length === 0) return;
      Sessao.iniciarSessao({
        tipo: "treino",
        gravarFsrs: false,
        disciplinaId,
        nomeDisciplina: disc.nome,
        cardsPorUnidade,
        mapaFsrs: ultimoMapaFsrs,
        fila: ultimaSessaoInfo.cardsFeitosHoje,
        aoEncerrar: aoEncerrarSessao
      });
    });

    btnPersonalizado.addEventListener("click", () => {
      Sessao.abrirEstudoPersonalizado({
        disciplinaId,
        nomeDisciplina: disc.nome,
        cardsPorUnidade,
        mapaFsrs: ultimoMapaFsrs,
        aoEncerrar: aoEncerrarSessao
      });
    });

    btnExplorar.addEventListener("click", () => {
      Sessao.abrirExploradorCards({
        disciplinaId,
        nomeDisciplina: disc.nome,
        cardsPorUnidade
      });
    });

    await atualizarEstado();
  }

  window.TutoriaViews = window.TutoriaViews || {};
  window.TutoriaViews.disciplina = { renderizar };
})();
