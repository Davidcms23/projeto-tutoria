(function () {
  const Tutoria = window.Tutoria;
  const Banco = window.TutoriaBanco;
  const Icones = window.TutoriaIcones;

  async function renderizar(container, ctx) {
    const { semestreId, catalogo, obterCardsSemestre } = ctx;
    const semestre = catalogo[semestreId];

    if (!semestre) {
      Tutoria.mostrarAviso(container, `Semestre "${semestreId}" não encontrado.`);
      return;
    }

    document.title = `${semestre.titulo} — Tutoria`;

    const wrap = document.createElement("div");
    wrap.className = "view-fade";

    const intro = document.createElement("section");
    intro.className = "intro intro-compacta";

    const h1 = document.createElement("h1");
    h1.textContent = semestre.titulo;

    const slotGeral = document.createElement("div");
    slotGeral.className = "semestre-barra-topo";

    intro.append(h1, slotGeral);

    const lista = document.createElement("nav");
    lista.className = "lista-disciplinas";
    lista.setAttribute("aria-label", "Disciplinas do semestre");

    const mapaSlots = new Map();
    const mapaBadges = new Map();

    semestre.disciplinas.forEach((disc) => {
      const link = document.createElement("a");
      link.className = "card-disciplina";
      link.href = `#disciplina/${encodeURIComponent(disc.id)}`;

      const cantoSE = document.createElement("span");
      cantoSE.className = "canto canto-se";
      cantoSE.setAttribute("aria-hidden", "true");

      const cantoID = document.createElement("span");
      cantoID.className = "canto canto-id";
      cantoID.setAttribute("aria-hidden", "true");

      const info = document.createElement("div");
      info.className = "card-disciplina-info";

      const topoLinha = document.createElement("div");
      topoLinha.className = "card-disciplina-topo";

      const titulo = document.createElement("h2");
      titulo.textContent = disc.nome;

      const badge = document.createElement("span");
      badge.className = "card-disciplina-badge";
      badge.textContent = `${disc.cargaHoraria}h`;

      topoLinha.append(titulo, badge);

      const slot = document.createElement("div");
      slot.className = "progresso-slot";
      slot.dataset.progressoDisciplina = disc.id;

      mapaSlots.set(disc.id, slot);
      mapaBadges.set(disc.id, badge);

      info.append(topoLinha, slot);
      link.append(cantoSE, cantoID, info, Icones.criar("chevron-right", "icone-seta"));
      lista.appendChild(link);
    });

    wrap.append(intro, lista);
    container.replaceChildren(wrap);

    const [mapaCardsSemestre, mapaFsrs] = await Promise.all([
      obterCardsSemestre(semestreId),
      Banco ? Banco.obterMapaCards() : Promise.resolve({})
    ]);

    if (!container.contains(wrap)) return;

    const listaParaSemestre = [];
    semestre.disciplinas.forEach((disc) => {
      const cardsPorUnid = mapaCardsSemestre.get(disc.id) || { 1: [], 2: [], 3: [] };
      listaParaSemestre.push(cardsPorUnid);
      const { geral } = Tutoria.calcularProgressoFSRSDisciplina(cardsPorUnid, mapaFsrs);

      const slot = mapaSlots.get(disc.id);
      if (slot) {
        slot.replaceChildren(
          Tutoria.criarBarraProgressoDupla({
            rotulo: "Domínio",
            ...geral,
            compacta: true
          })
        );
      }

      const badge = mapaBadges.get(disc.id);
      if (badge) {
        if (geral.pendentes > 0) {
          badge.textContent = geral.pendentes === 1 ? "1 pendente" : `${geral.pendentes} pendentes`;
          badge.classList.add("ativo");
        } else if (geral.total > 0) {
          badge.textContent = `${geral.total} cards`;
          badge.classList.remove("ativo");
        }
      }
    });

    const progSem = Tutoria.calcularProgressoFSRSSemestre(listaParaSemestre, mapaFsrs);
    slotGeral.replaceChildren(
      Tutoria.criarBarraProgressoDupla({
        rotulo: "Domínio do semestre",
        ...progSem,
        compacta: true
      })
    );
  }

  window.TutoriaViews = window.TutoriaViews || {};
  window.TutoriaViews.disciplinas = { renderizar };
})();
