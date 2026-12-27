(function () {
  const Tutoria = window.Tutoria;
  const Banco = window.TutoriaBanco;
  const Sessao = window.TutoriaSessao;
  const Icones = window.TutoriaIcones;

  async function renderizar(container, ctx, disciplinaId) {
    const { semestreId, catalogo, obterCardsDisciplina, obterQuizzesDisciplina, registrarUltimaDisciplina } = ctx;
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

    const voltar = document.createElement("a");
    voltar.className = "link-voltar";
    voltar.href = "#disciplinas";
    voltar.append(Icones.criar("arrow-left", "icone-voltar"));
    const spanVoltar = document.createElement("span");
    spanVoltar.textContent = "Disciplinas";
    voltar.appendChild(spanVoltar);

    const intro = document.createElement("section");
    intro.className = "intro intro-disciplina";

    const cab = document.createElement("div");
    cab.className = "disciplina-cabecalho-limpo";

    const h1 = document.createElement("h1");
    h1.id = "titulo-disciplina";
    h1.textContent = disc.nome;

    const selo = document.createElement("span");
    selo.id = "selo-pendentes";
    selo.className = "selo-status";
    selo.textContent = "...";

    cab.append(h1, selo);
    intro.appendChild(cab);

    const hub = document.createElement("div");
    hub.className = "hub-aberto";

    // Eixo principal: Cards + Sessão diária + Estudo personalizado
    const secCards = document.createElement("section");
    secCards.className = "secao-aberta";
    secCards.setAttribute("aria-label", "Domínio de memória e sessão de cards");

    const slotProgresso = document.createElement("div");
    slotProgresso.id = "hub-progresso-cards";

    const acoes = document.createElement("div");
    acoes.className = "hub-acoes";

    const btnSessao = document.createElement("button");
    btnSessao.type = "button";
    btnSessao.id = "btn-iniciar-sessao";
    btnSessao.className = "btn-acao-primaria btn-com-icone";
    btnSessao.disabled = true;
    btnSessao.textContent = "Carregando sessão...";

    const btnPersonalizado = document.createElement("button");
    btnPersonalizado.type = "button";
    btnPersonalizado.id = "btn-estudo-personalizado";
    btnPersonalizado.className = "btn-acao-secundaria btn-com-icone";
    btnPersonalizado.append(Icones.criar("sliders", "icone-ui-sm"));
    const txtPers = document.createElement("span");
    txtPers.textContent = "Estudo personalizado";
    btnPersonalizado.appendChild(txtPers);

    acoes.append(btnSessao, btnPersonalizado);
    secCards.append(slotProgresso, acoes);

    // Eixo secundário de prática: Quiz
    const secQuiz = document.createElement("section");
    secQuiz.className = "secao-aberta secao-dividida secao-quiz-hub";
    secQuiz.setAttribute("aria-label", "Prática com questões");

    const linkQuiz = document.createElement("a");
    linkQuiz.id = "link-quiz";
    linkQuiz.className = "acao-quiz";
    linkQuiz.href = `#quiz/${encodeURIComponent(disciplinaId)}`;

    const quizInfo = document.createElement("div");
    quizInfo.className = "acao-quiz-info";

    const h2Quiz = document.createElement("h2");
    h2Quiz.textContent = "Quiz";

    const metaQuiz = document.createElement("span");
    metaQuiz.id = "resumo-quiz";
    metaQuiz.className = "acao-quiz-meta";

    quizInfo.append(h2Quiz, metaQuiz);
    linkQuiz.append(quizInfo, Icones.criar("chevron-right", "icone-seta"));
    secQuiz.appendChild(linkQuiz);

    // Atalhos discretos para Plano e Estatísticas já filtrados nessa disciplina
    const util = document.createElement("nav");
    util.className = "links-utilitarios";
    util.setAttribute("aria-label", "Planejamento e estatísticas da disciplina");

    const linkPlano = document.createElement("a");
    linkPlano.id = "link-plano";
    linkPlano.className = "link-utilitario";
    linkPlano.href = `#plano/${encodeURIComponent(disciplinaId)}`;
    linkPlano.append(Icones.criar("calendar", "icone-utilitario"));
    const rotPlano = document.createElement("span");
    rotPlano.textContent = "Plano diário";
    const valPlano = document.createElement("span");
    valPlano.id = "resumo-plano-hoje";
    valPlano.className = "link-utilitario-valor";
    linkPlano.append(rotPlano, valPlano);

    const linkEst = document.createElement("a");
    linkEst.id = "link-estatisticas";
    linkEst.className = "link-utilitario";
    linkEst.href = `#estatisticas/${encodeURIComponent(disciplinaId)}`;
    linkEst.append(Icones.criar("bar-chart", "icone-utilitario"));
    const rotEst = document.createElement("span");
    rotEst.textContent = "Estatísticas FSRS";
    linkEst.appendChild(rotEst);

    util.append(linkPlano, linkEst);

    hub.append(secCards, secQuiz, util);
    wrap.append(voltar, intro, hub);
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
      const metaDiaria = Tutoria.obterMetaDiaria(disciplinaId);
      const sessaoInfo = Tutoria.montarFilaSessaoDiaria({
        metaDiaria,
        cardsPorUnidade,
        mapaFsrs,
        revlog
      });
      ultimaSessaoInfo = sessaoInfo;

      slotProgresso.replaceChildren(
        Tutoria.criarBarraProgressoDupla({
          rotulo: "Domínio de memória",
          ...geral,
          compacta: false,
          mostrarLegenda: true
        })
      );

      if (geral.pendentes > 0) {
        selo.textContent = geral.pendentes === 1 ? "1 PENDENTE" : `${geral.pendentes} PENDENTES`;
      } else {
        selo.textContent = geral.iniciados > 0 ? "EM DIA" : `${geral.total} CARDS`;
      }

      btnSessao.replaceChildren(Icones.criar("play", "icone-ui-sm"));
      const txtBtn = document.createElement("span");
      if (geral.total === 0) {
        btnSessao.disabled = true;
        txtBtn.textContent = "Sem cards cadastrados";
      } else if (sessaoInfo.metaConcluida) {
        btnSessao.disabled = true;
        txtBtn.textContent = `Meta de hoje concluída (${sessaoInfo.feitosHoje}/${metaDiaria})`;
      } else if (sessaoInfo.fila.length === 0) {
        btnSessao.disabled = true;
        txtBtn.textContent = "Revisões em dia";
      } else if (sessaoInfo.feitosHoje > 0) {
        btnSessao.disabled = false;
        txtBtn.textContent = `Continuar sessão (${sessaoInfo.fila.length} restantes)`;
      } else {
        btnSessao.disabled = false;
        txtBtn.textContent = `Iniciar sessão (${sessaoInfo.fila.length} cards)`;
      }
      btnSessao.appendChild(txtBtn);

      btnPersonalizado.disabled = geral.total === 0;
      valPlano.textContent = `${sessaoInfo.feitosHoje}/${metaDiaria} hoje`;

      const progQuiz = Tutoria.calcularProgressoQuizDisciplina(
        quizzesPorUnidade,
        Tutoria.lerProgresso().quiz
      );
      metaQuiz.textContent =
        progQuiz.total > 0
          ? `${progQuiz.acertadas}/${progQuiz.total} acertadas`
          : "Sem questões";
    }

    btnSessao.addEventListener("click", () => {
      if (!ultimaSessaoInfo || ultimaSessaoInfo.fila.length === 0) return;
      Sessao.iniciarSessao({
        tipo: "diaria",
        disciplinaId,
        nomeDisciplina: disc.nome,
        cardsPorUnidade,
        mapaFsrs: ultimoMapaFsrs,
        fila: ultimaSessaoInfo.fila,
        aoEncerrar: atualizarEstado
      });
    });

    btnPersonalizado.addEventListener("click", () => {
      Sessao.abrirEstudoPersonalizado({
        disciplinaId,
        nomeDisciplina: disc.nome,
        cardsPorUnidade,
        mapaFsrs: ultimoMapaFsrs,
        aoEncerrar: atualizarEstado
      });
    });

    await atualizarEstado();
  }

  window.TutoriaViews = window.TutoriaViews || {};
  window.TutoriaViews.disciplina = { renderizar };
})();
