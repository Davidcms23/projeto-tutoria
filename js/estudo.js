(function () {
  const Tutoria = window.Tutoria;

  const elTitulo = document.getElementById("titulo-disciplina");
  const elSubtitulo = document.getElementById("subtitulo-disciplina");
  const elVoltar = document.getElementById("link-voltar");
  const elListaModos = document.getElementById("lista-modos");
  const elLinkCards = document.getElementById("link-cards");
  const elLinkQuiz = document.getElementById("link-quiz");
  const elAreaAviso = document.getElementById("area-aviso");

  async function iniciar() {
    const { semestreId, disciplinaId } = Tutoria.obterParametrosEstudo();
    elVoltar.href = `disciplinas.html?semestre=${encodeURIComponent(semestreId)}`;

    if (!disciplinaId) {
      elTitulo.textContent = "Disciplina não informada";
      elSubtitulo.textContent = "";
      elListaModos.hidden = true;
      Tutoria.mostrarAviso(elAreaAviso, "Selecione uma disciplina na lista anterior.");
      return;
    }

    const query = Tutoria.montarQueryEstudo(semestreId, disciplinaId);
    elLinkCards.href = `cards.html?${query}`;
    elLinkQuiz.href = `quiz.html?${query}`;

    await Tutoria.carregarTituloDisciplina(semestreId, disciplinaId, elTitulo);
  }

  iniciar();
})();
