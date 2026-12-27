(function () {
  const Tutoria = window.Tutoria;
  const Banco = window.TutoriaBanco;

  async function renderizar(container, ctx) {
    const { semestreId, catalogo, obterCardsSemestre } = ctx;
    const semestre = catalogo[semestreId];

    if (!semestre) {
      Tutoria.mostrarAviso(container, `Semestre "${semestreId}" não encontrado.`);
      return;
    }

    document.title = `Disciplinas · ${semestre.titulo} — Tutoria`;

    const wrap = document.createElement("div");
    wrap.className = "view-fade";

    // Domínio geral fica apenas em Início; aqui exibimos direto a lista limpa de disciplinas
    const lista = document.createElement("nav");
    lista.className = "lista-disciplinas lista-disciplinas-amigavel";
    lista.setAttribute("aria-label", "Disciplinas do semestre");

    const mapaSlots = new Map();
    const mapaQtd = new Map();
    const mapaPend = new Map();

    semestre.disciplinas.forEach((disc) => {
      const card = document.createElement("article");
      card.className = "card-disciplina card-disciplina-amigavel card-disciplina-clicavel";
      card.dataset.disciplinaCard = disc.id;

      const topoLink = document.createElement("a");
      topoLink.className = "card-disciplina-link";
      topoLink.href = `#disciplina/${encodeURIComponent(disc.id)}`;

      const topoLinha = document.createElement("div");
      topoLinha.className = "card-disciplina-topo";

      const titulo = document.createElement("h2");
      titulo.textContent = disc.nome;

      const pillsWrap = document.createElement("div");
      pillsWrap.className = "card-disciplina-pills";

      const pillPend = document.createElement("span");
      pillPend.className = "pill-pendentes";
      pillPend.hidden = true;

      const pillCards = document.createElement("span");
      pillCards.className = "pill-contagem-cards";
      pillCards.textContent = "...";

      pillsWrap.append(pillPend, pillCards);
      topoLinha.append(titulo, pillsWrap);
      topoLink.appendChild(topoLinha);

      const slot = document.createElement("div");
      slot.className = "progresso-slot";
      slot.dataset.progressoDisciplina = disc.id;

      mapaSlots.set(disc.id, slot);
      mapaQtd.set(disc.id, pillCards);
      mapaPend.set(disc.id, pillPend);

      // Clicar no card (fora da barra interativa) abre a disciplina
      card.addEventListener("click", (ev) => {
        if (ev.target.closest("button") || ev.target.closest("a")) return;
        window.location.hash = `#disciplina/${encodeURIComponent(disc.id)}`;
      });

      card.append(topoLink, slot);
      lista.appendChild(card);
    });

    wrap.appendChild(lista);
    container.replaceChildren(wrap);

    const [mapaCardsSemestre, mapaFsrs] = await Promise.all([
      obterCardsSemestre(semestreId),
      Banco ? Banco.obterMapaCards() : Promise.resolve({})
    ]);

    if (!container.contains(wrap)) return;

    semestre.disciplinas.forEach((disc) => {
      const cardsPorUnid = mapaCardsSemestre.get(disc.id) || { 1: [], 2: [], 3: [] };
      const { geral } = Tutoria.calcularProgressoFSRSDisciplina(cardsPorUnid, mapaFsrs);
      const meta = Tutoria.obterMetaDisciplina(disc.id, disc.nome);

      const slot = mapaSlots.get(disc.id);
      if (slot) {
        slot.replaceChildren(
          Tutoria.criarBarraHud({
            nomeDetalhe: meta.nomeCurto,
            ...geral,
            destaqueGeral: false
          })
        );
      }

      const pillCards = mapaQtd.get(disc.id);
      if (pillCards) {
        pillCards.textContent = geral.total === 1 ? "1 card" : `${geral.total} cards`;
      }

      const pillPend = mapaPend.get(disc.id);
      if (pillPend) {
        if (geral.pendentes > 0) {
          pillPend.hidden = false;
          pillPend.textContent = geral.pendentes === 1 ? "1 pendente" : `${geral.pendentes} pendentes`;
        } else {
          pillPend.hidden = true;
        }
      }
    });
  }

  window.TutoriaViews = window.TutoriaViews || {};
  window.TutoriaViews.disciplinas = { renderizar };
})();
