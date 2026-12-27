(function () {
  const Tutoria = window.Tutoria;
  const cacheSemestres = new Map();
  let eventoInstalacao = null;

  function appEstaInstalado() {
    return (
      window.matchMedia("(display-mode: standalone)").matches ||
      window.matchMedia("(display-mode: fullscreen)").matches ||
      window.navigator.standalone === true
    );
  }

  function configurarBotaoInstalacao() {
    const btnInstalar = document.getElementById("btn-instalar-app");
    if (!btnInstalar) return;

    const atualizarVisibilidade = () => {
      if (appEstaInstalado() || !eventoInstalacao) {
        btnInstalar.hidden = true;
      } else {
        btnInstalar.hidden = false;
      }
    };

    atualizarVisibilidade();

    window.addEventListener("beforeinstallprompt", (evento) => {
      evento.preventDefault();
      if (appEstaInstalado()) {
        eventoInstalacao = null;
        btnInstalar.hidden = true;
        return;
      }
      eventoInstalacao = evento;
      atualizarVisibilidade();
    });

    window.addEventListener("appinstalled", () => {
      eventoInstalacao = null;
      btnInstalar.hidden = true;
    });

    btnInstalar.addEventListener("click", async () => {
      if (!eventoInstalacao || appEstaInstalado()) {
        btnInstalar.hidden = true;
        return;
      }

      const promptAtual = eventoInstalacao;
      eventoInstalacao = null;
      btnInstalar.disabled = true;

      try {
        await promptAtual.prompt();
        const escolha = await promptAtual.userChoice;
        if (escolha && escolha.outcome === "accepted") {
          btnInstalar.hidden = true;
        } else {
          btnInstalar.hidden = true;
        }
      } catch {
        btnInstalar.hidden = true;
      } finally {
        btnInstalar.disabled = false;
      }
    });
  }

  async function renderizarSemestres() {
    const mapaFsrs = window.TutoriaBanco ? await window.TutoriaBanco.obterMapaCards() : {};

    cacheSemestres.forEach((listaCardsPorDisciplina, semestreId) => {
      const slot = document.querySelector(`[data-progresso-semestre="${semestreId}"]`);
      if (!slot) return;
      const progresso = Tutoria.calcularProgressoFSRSSemestre(listaCardsPorDisciplina, mapaFsrs);
      const barra = Tutoria.criarBarraProgressoDupla({
        rotulo: "Domínio",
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

  function configurarSeletorTemas() {
    const botoes = document.querySelectorAll(".btn-tema");
    if (!botoes.length) return;

    const atualizarAtivo = (temaAtual) => {
      botoes.forEach((btn) => {
        const ativo = btn.dataset.temaOpcao === temaAtual;
        btn.classList.toggle("ativo", ativo);
        btn.setAttribute("aria-pressed", String(ativo));
      });
    };

    atualizarAtivo(Tutoria.lerTema());

    botoes.forEach((btn) => {
      btn.addEventListener("click", () => {
        const escolhido = Tutoria.aplicarTema(btn.dataset.temaOpcao);
        atualizarAtivo(escolhido);
      });
    });
  }

  configurarSeletorTemas();
  configurarBotaoInstalacao();
  carregarProgressoSemestres();
})();
