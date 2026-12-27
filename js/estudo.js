(function () {
  const Tutoria = window.Tutoria;
  const Banco = window.TutoriaBanco;

  const elTitulo = document.getElementById("titulo-disciplina");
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

  // Meta diária
  const elMetaHojeTexto = document.getElementById("meta-hoje-texto");
  const elBarraMetaHoje = document.getElementById("barra-meta-hoje");
  const elMetaDivisaoTexto = document.getElementById("meta-divisao-texto");
  const elMetaPrevisaoTexto = document.getElementById("meta-previsao-texto");
  const elBtnToggleMeta = document.getElementById("btn-toggle-meta");
  const elEditorMeta = document.getElementById("editor-meta");
  const elInputMeta = document.getElementById("input-meta-diaria");
  const elBtnSalvarMeta = document.getElementById("btn-salvar-meta");
  const btnsPreset = document.querySelectorAll(".btn-preset-meta");

  let disciplinaAtual = "";
  let cacheCards = null;
  let cacheQuizzes = null;

  function formatarDataCurta(ms) {
    if (!ms) return "";
    const d = new Date(ms);
    const dia = String(d.getDate()).padStart(2, "0");
    const mes = String(d.getMonth() + 1).padStart(2, "0");
    return `${dia}/${mes}`;
  }

  function renderizarPlanoMeta(cardsLista, mapaFsrs, revlogDisciplina) {
    const metaDiaria = Tutoria.obterMetaDiaria(disciplinaAtual);
    const plano = Tutoria.calcularPlanoDiario({
      metaDiaria,
      cards: cardsLista,
      mapaFsrs,
      revlog: revlogDisciplina
    });

    elMetaHojeTexto.textContent = `Hoje: ${plano.feitosHoje}/${plano.metaDiaria} cards`;

    const barraHoje = Tutoria.criarBarraProgresso({
      rotulo: "Progresso da meta de hoje",
      revisados: Math.min(plano.feitosHoje, plano.metaDiaria),
      total: plano.metaDiaria,
      porcentagem: plano.pctMetaHoje,
      compacta: true
    });
    elBarraMetaHoje.replaceChildren(barraHoje);

    if (plano.total === 0) {
      elMetaDivisaoTexto.textContent = "Ainda não há cards cadastrados nesta disciplina.";
      elMetaPrevisaoTexto.textContent = "";
    } else if (plano.feitosHoje >= plano.metaDiaria) {
      elMetaDivisaoTexto.textContent = "Meta de hoje atingida. Você pode descansar ou avançar se quiser.";
    } else {
      elMetaDivisaoTexto.textContent = `Sugestão restante para hoje: ${plano.pendentesHoje} pendente(s) + ${plano.novosHoje} novo(s).`;
    }

    if (plano.total > 0) {
      if (plano.concluido) {
        elMetaPrevisaoTexto.textContent = "Disciplina consolidada: todos os cards atingiram domínio estável.";
      } else if (plano.novosTotal > 0) {
        elMetaPrevisaoTexto.textContent =
          `Previsão (~${plano.ritmoNovosDia} novos/dia na média): ver todos os ${plano.novosTotal} novos até ${formatarDataCurta(plano.dataVerTodos)} (~${plano.diasVerTodos}d) · domínio estimado em ${formatarDataCurta(plano.dataConsolidar)}.`;
      } else {
        elMetaPrevisaoTexto.textContent =
          `Todos os ${plano.total} cards já foram iniciados · consolidação estimada até ${formatarDataCurta(plano.dataConsolidar)}.`;
      }
    }

    if (elInputMeta && document.activeElement !== elInputMeta) {
      elInputMeta.value = String(plano.metaDiaria);
    }
    btnsPreset.forEach((b) => {
      b.classList.toggle("ativo", Number(b.dataset.meta) === plano.metaDiaria);
    });
  }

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

    renderizarPlanoMeta(todosCards, mapaFsrs, revlogDisciplina);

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

  function configurarEditorMeta() {
    if (!elBtnToggleMeta || !elEditorMeta) return;

    elBtnToggleMeta.addEventListener("click", () => {
      const abrir = elEditorMeta.hidden;
      elEditorMeta.hidden = !abrir;
      elBtnToggleMeta.setAttribute("aria-expanded", String(abrir));
      elBtnToggleMeta.textContent = abrir ? "Fechar" : "Ajustar meta";
    });

    btnsPreset.forEach((btn) => {
      btn.addEventListener("click", async () => {
        const valor = Number(btn.dataset.meta);
        Tutoria.salvarMetaDiaria(disciplinaAtual, valor);
        elInputMeta.value = String(valor);
        await atualizarResumo();
      });
    });

    elBtnSalvarMeta.addEventListener("click", async () => {
      const salvo = Tutoria.salvarMetaDiaria(disciplinaAtual, elInputMeta.value);
      elInputMeta.value = String(salvo);
      elEditorMeta.hidden = true;
      elBtnToggleMeta.setAttribute("aria-expanded", "false");
      elBtnToggleMeta.textContent = "Ajustar meta";
      await atualizarResumo();
    });
  }

  async function iniciar() {
    const { semestreId, disciplinaId } = Tutoria.obterParametrosEstudo();
    disciplinaAtual = disciplinaId;
    elVoltar.href = `disciplinas.html?semestre=${encodeURIComponent(semestreId)}`;

    if (!disciplinaId) {
      elTitulo.textContent = "Disciplina não informada";
      elDescRevisao.textContent = "";
      elSeloPendentes.hidden = true;
      elHub.hidden = true;
      Tutoria.mostrarAviso(elAreaAviso, "Selecione uma disciplina na lista anterior.");
      return;
    }

    const query = Tutoria.montarQueryEstudo(semestreId, disciplinaId);
    elLinkRevisarHoje.href = `cards.html?${query}&visao=revisao`;
    elLinkCards.href = `cards.html?${query}&visao=unidades`;
    elLinkQuiz.href = `quiz.html?${query}`;
    elLinkEstatisticas.href = `estatisticas.html?${query}`;

    configurarEditorMeta();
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
