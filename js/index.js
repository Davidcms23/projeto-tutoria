(function () {
  const Tutoria = window.Tutoria;
  const cacheSemestres = new Map();

  function renderizarSemestres() {
    const ankiExportados = Tutoria.lerProgresso().ankiExportados;

    cacheSemestres.forEach((listaCardsPorDisciplina, semestreId) => {
      const slot = document.querySelector(`[data-progresso-semestre="${semestreId}"]`);
      if (!slot) return;
      const progresso = Tutoria.calcularProgressoSemestre(listaCardsPorDisciplina, ankiExportados);
      const barra = Tutoria.criarBarraProgresso({
        rotulo: "Cards no Anki",
        ...progresso,
        compacta: true
      });
      slot.replaceChildren(barra);
    });
  }

  async function carregarProgressoSemestres() {
    try {
      const catalogo = await Tutoria.carregarCatalogo();
      const slots = Array.from(document.querySelectorAll("[data-progresso-semestre]"));

      await Promise.all(
        slots.map(async (slot) => {
          const semestreId = slot.dataset.progressoSemestre;
          const semestre = catalogo[semestreId];
          if (!semestre || !Array.isArray(semestre.disciplinas)) return;

          const listaCards = await Promise.all(
            semestre.disciplinas.map((disc) =>
              Tutoria.carregarCardsDisciplina(semestreId, disc.id)
            )
          );
          cacheSemestres.set(semestreId, listaCards);
        })
      );

      renderizarSemestres();
    } catch (erro) {
      console.error("Erro ao calcular progresso dos semestres:", erro);
    }
  }

  window.addEventListener("pageshow", () => {
    if (cacheSemestres.size > 0) {
      renderizarSemestres();
    }
  });

  carregarProgressoSemestres();
})();
