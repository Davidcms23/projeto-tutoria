(function () {
  const Tutoria = window.Tutoria;
  const cacheDisciplinas = new Map();

  function criarIconeSeta() {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "icone-seta");
    svg.setAttribute("viewBox", "0 0 20 20");
    svg.setAttribute("fill", "none");
    svg.setAttribute("aria-hidden", "true");

    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", "M4 10H16M11 5L16 10L11 15");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "1.5");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");

    svg.appendChild(path);
    return svg;
  }

  async function renderizarProgressoDisciplinas() {
    const mapaFsrs = window.TutoriaBanco ? await window.TutoriaBanco.obterMapaCards() : {};

    cacheDisciplinas.forEach((cardsPorUnidade, disciplinaId) => {
      const slot = document.querySelector(`[data-progresso-disciplina="${disciplinaId}"]`);
      if (!slot) return;
      const { geral } = Tutoria.calcularProgressoFSRSDisciplina(cardsPorUnidade, mapaFsrs);
      const barra = Tutoria.criarBarraProgressoDupla({
        rotulo: "Domínio",
        ...geral,
        compacta: true
      });
      slot.replaceChildren(barra);
    });
  }

  async function carregarDisciplinas() {
    const params = new URLSearchParams(window.location.search);
    const semestreId = params.get("semestre") || "1";

    const listaEl = document.getElementById("lista-disciplinas");
    const tituloEl = document.getElementById("titulo-semestre");
    const descEl = document.getElementById("desc-semestre");

    try {
      const catalogo = await Tutoria.carregarCatalogo();
      const semestre = catalogo[semestreId];

      if (!semestre) {
        tituloEl.textContent = "Semestre inválido";
        Tutoria.mostrarAviso(listaEl, `Semestre "${semestreId}" não encontrado.`);
        return;
      }

      document.title = `${semestre.titulo} — Tutoria`;
      tituloEl.textContent = semestre.titulo;
      descEl.textContent = semestre.descricao;

      const fragmento = document.createDocumentFragment();

      semestre.disciplinas.forEach((disciplina) => {
        const link = document.createElement("a");
        link.className = "card-disciplina";
        link.href = `estudo.html?${Tutoria.montarQueryEstudo(semestreId, disciplina.id)}`;

        const cantoSE = document.createElement("span");
        cantoSE.className = "canto canto-se";
        cantoSE.setAttribute("aria-hidden", "true");

        const cantoID = document.createElement("span");
        cantoID.className = "canto canto-id";
        cantoID.setAttribute("aria-hidden", "true");

        const info = document.createElement("div");
        info.className = "card-disciplina-info";

        const titulo = document.createElement("h2");
        titulo.textContent = disciplina.nome;

        const carga = document.createElement("p");
        carga.className = "card-detalhe";
        carga.textContent = `${disciplina.cargaHoraria}h`;

        const slotProgresso = document.createElement("div");
        slotProgresso.className = "progresso-slot";
        slotProgresso.dataset.progressoDisciplina = disciplina.id;

        info.append(titulo, carga, slotProgresso);
        link.append(cantoSE, cantoID, info, criarIconeSeta());
        fragmento.appendChild(link);
      });

      listaEl.replaceChildren(fragmento);

      await Promise.all(
        semestre.disciplinas.map(async (disciplina) => {
          const cardsPorUnidade = await Tutoria.carregarCardsDisciplina(semestreId, disciplina.id);
          cacheDisciplinas.set(disciplina.id, cardsPorUnidade);
        })
      );

      renderizarProgressoDisciplinas();
    } catch (erro) {
      tituloEl.textContent = "Erro ao carregar";
      Tutoria.mostrarAviso(listaEl, `Detalhe técnico: ${erro.message}`);
      console.error(erro);
    }
  }

  window.addEventListener("pageshow", () => {
    if (cacheDisciplinas.size > 0) {
      renderizarProgressoDisciplinas();
    }
  });

  carregarDisciplinas();
})();
