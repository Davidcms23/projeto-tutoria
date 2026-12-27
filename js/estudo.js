(function () {
  const Tutoria = window.Tutoria;
  const Banco = window.TutoriaBanco;

  const elTitulo = document.getElementById("titulo-disciplina");
  const elVoltar = document.getElementById("link-voltar");
  const elHub = document.getElementById("lista-modos");
  const elSeloPendentes = document.getElementById("selo-pendentes");
  const elProgressoCards = document.getElementById("hub-progresso-cards");
  const elLinkRevisarHoje = document.getElementById("link-revisar-hoje");
  const elLinkCards = document.getElementById("link-cards");
  const elLinkQuiz = document.getElementById("link-quiz");
  const elResumoQuiz = document.getElementById("resumo-quiz");
  const elLinkPlano = document.getElementById("link-plano");
  const elResumoPlanoHoje = document.getElementById("resumo-plano-hoje");
  const elLinkEstatisticas = document.getElementById("link-estatisticas");
  const elAreaAviso = document.getElementById("area-aviso");

  let disciplinaAtual = "";
  let cacheCards = null;
  let cacheQuizzes = null;

  async function atualizarResumo() {
    if (!cacheCards || !cacheQuizzes) return;

    const [mapaFsrs, revlogDisciplina] = await Promise.all([
      Banco ? Banco.obterMapaCards() : Promise.resolve({}),
      Banco ? Banco.listarRevlog(disciplinaAtual) : Promise.resolve([])
    ]);

    const { geral } = Tutoria.calcularProgressoFSRSDisciplina(cacheCards, mapaFsrs);
    const todosCards = [
      ...(cacheCards[1] || []),
      ...(cacheCards[2] || []),
      ...(cacheCards[3] || [])
    ];

    if (elProgressoCards) {
      const barra = Tutoria.criarBarraProgressoDupla({
        rotulo: "Domínio de memória",
        ...geral,
        compacta: false,
        mostrarLegenda: true
      });
      elProgressoCards.replaceChildren(barra);
    }

    if (geral.pendentes > 0) {
      elSeloPendentes.textContent =
        geral.pendentes === 1 ? "1 PENDENTE" : `${geral.pendentes} PENDENTES`;
      elLinkRevisarHoje.hidden = false;
      elLinkRevisarHoje.textContent = `Revisar agora (${geral.pendentes})`;
      elLinkCards.className = "btn-acao-secundaria link-botao";
    } else {
      elSeloPendentes.textContent = geral.iniciados > 0 ? "EM DIA" : `${geral.total} CARDS`;
      elLinkRevisarHoje.hidden = true;
      elLinkCards.className = "btn-acao-primaria link-botao";
    }

    const metaDiaria = Tutoria.obterMetaDiaria(disciplinaAtual);
    const plano = Tutoria.calcularPlanoDiario({
      metaDiaria,
      cards: todosCards,
      mapaFsrs,
      revlog: revlogDisciplina
    });
    if (elResumoPlanoHoje) {
      elResumoPlanoHoje.textContent = `${plano.feitosHoje}/${plano.metaDiaria} hoje`;
    }

    const progQuiz = Tutoria.calcularProgressoQuizDisciplina(
      cacheQuizzes,
      Tutoria.lerProgresso().quiz
    );
    if (elResumoQuiz) {
      elResumoQuiz.textContent =
        progQuiz.total > 0
          ? `${progQuiz.acertadas}/${progQuiz.total} acertadas`
          : "Sem questões";
    }
  }

  async function iniciar() {
    const { semestreId, disciplinaId } = Tutoria.obterParametrosEstudo();
    disciplinaAtual = disciplinaId;
    elVoltar.href = `disciplinas.html?semestre=${encodeURIComponent(semestreId)}`;

    if (!disciplinaId) {
      elTitulo.textContent = "Disciplina não informada";
      elSeloPendentes.hidden = true;
      elHub.hidden = true;
      Tutoria.mostrarAviso(elAreaAviso, "Selecione uma disciplina na lista anterior.");
      return;
    }

    const query = Tutoria.montarQueryEstudo(semestreId, disciplinaId);
    elLinkRevisarHoje.href = `cards.html?${query}&visao=revisao`;
    elLinkCards.href = `cards.html?${query}&visao=unidades`;
    elLinkQuiz.href = `quiz.html?${query}`;
    elLinkPlano.href = `plano.html?${query}`;
    elLinkEstatisticas.href = `estatisticas.html?${query}`;

    await Tutoria.carregarTituloDisciplina(semestreId, disciplinaId, elTitulo);

    const [cardsPorUnidade, quizzesPorUnidade] = await Promise.all([
      Tutoria.carregarCardsDisciplina(semestreId, disciplinaId),
      Tutoria.carregarQuizzesDisciplina(semestreId, disciplinaId)
    ]);
    cacheCards = cardsPorUnidade;
    cacheQuizzes = quizzesPorUnidade;

    await atualizarResumo();
  }

  window.addEventListener("pageshow", () => {
    if (cacheCards && cacheQuizzes) {
      atualizarResumo();
    }
  });

  iniciar();
})();
