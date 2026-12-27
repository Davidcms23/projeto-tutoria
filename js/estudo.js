(function () {
  const Tutoria = window.Tutoria;
  const Banco = window.TutoriaBanco;

  const elTitulo = document.getElementById("titulo-disciplina");
  const elSubtitulo = document.getElementById("subtitulo-disciplina");
  const elVoltar = document.getElementById("link-voltar");
  const elHub = document.getElementById("lista-modos");
  const elSeloPendentes = document.getElementById("selo-pendentes");
  const elDescRevisao = document.getElementById("desc-revisao");
  const elProgressoCards = document.getElementById("hub-progresso-cards");
  const elLinkRevisarHoje = document.getElementById("link-revisar-hoje");
  const elLinkCards = document.getElementById("link-cards");
  const elLinkQuiz = document.getElementById("link-quiz");
  const elResumoQuiz = document.getElementById("resumo-quiz");
  const elLinkEstatisticas = document.getElementById("link-estatisticas");
  const elAreaAviso = document.getElementById("area-aviso");

  let cacheCards = null;
  let cacheQuizzes = null;

  async function atualizarResumo() {
    if (!cacheCards || !cacheQuizzes) return;

    const mapaFsrs = Banco ? await Banco.obterMapaCards() : {};
    const { geral } = Tutoria.calcularProgressoFSRSDisciplina(cacheCards, mapaFsrs);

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
        geral.pendentes === 1 ? "1 PENDENTE HOJE" : `${geral.pendentes} PENDENTES HOJE`;
      elDescRevisao.textContent = "Você tem revisões agendadas pelo FSRS prontas para reforço.";
      elLinkRevisarHoje.hidden = false;
      elLinkRevisarHoje.textContent = `Revisar agora (${geral.pendentes})`;
      elLinkCards.className = "btn-acao-secundaria link-botao";
    } else {
      elSeloPendentes.textContent = geral.iniciados > 0 ? "REVISÕES EM DIA" : `${geral.total} CARDS`;
      elDescRevisao.textContent =
        geral.iniciados > 0
          ? "Nenhuma revisão pendente agora. Continue avançando pelas unidades."
          : "Comece pela Unidade 1 para iniciar sua fila de revisão FSRS.";
      elLinkRevisarHoje.hidden = true;
      elLinkCards.className = "btn-acao-primaria link-botao";
    }

    const progQuiz = Tutoria.calcularProgressoQuizDisciplina(
      cacheQuizzes,
      Tutoria.lerProgresso().quiz
    );
    if (elResumoQuiz) {
      elResumoQuiz.textContent =
        progQuiz.total > 0
          ? `${progQuiz.acertadas}/${progQuiz.total} acertadas (${progQuiz.porcentagem}%)`
          : "Problemas por unidade";
    }
  }

  async function iniciar() {
    const { semestreId, disciplinaId } = Tutoria.obterParametrosEstudo();
    elVoltar.href = `disciplinas.html?semestre=${encodeURIComponent(semestreId)}`;

    if (!disciplinaId) {
      elTitulo.textContent = "Disciplina não informada";
      elSubtitulo.textContent = "";
      elHub.hidden = true;
      Tutoria.mostrarAviso(elAreaAviso, "Selecione uma disciplina na lista anterior.");
      return;
    }

    const query = Tutoria.montarQueryEstudo(semestreId, disciplinaId);
    elLinkRevisarHoje.href = `cards.html?${query}&visao=revisao`;
    elLinkCards.href = `cards.html?${query}&visao=unidades`;
    elLinkQuiz.href = `quiz.html?${query}`;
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
