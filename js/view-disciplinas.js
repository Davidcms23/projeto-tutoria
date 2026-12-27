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

    document.title = `Disciplinas · ${semestre.titulo} — Tutoria`;

    const wrap = document.createElement("div");
    wrap.className = "view-fade";

    // Cabeçalho gamificado compacto (sem repetir "1º Semestre", pois S1/S2 já está no topo)
    const painelTopo = document.createElement("section");
    painelTopo.className = "resumo-gamificado";
    painelTopo.setAttribute("aria-label", "Resumo de constância e domínio");

    const linhaStreak = document.createElement("div");
    linhaStreak.className = "streak-linha";

    const pillStreak = document.createElement("span");
    pillStreak.id = "pill-streak";
    pillStreak.className = "pill-streak";
    pillStreak.append(Icones.criar("flame", "icone-ui-sm"));
    const txtStreak = document.createElement("span");
    txtStreak.textContent = "0d seguidos";
    pillStreak.appendChild(txtStreak);

    const pillHoje = document.createElement("span");
    pillHoje.id = "pill-revisoes-hoje";
    pillHoje.className = "pill-meta-dia";
    pillHoje.textContent = "0 revisões hoje";

    linhaStreak.append(pillStreak, pillHoje);

    const slotGeral = document.createElement("div");
    slotGeral.className = "semestre-barra-topo";

    painelTopo.append(linhaStreak, slotGeral);

    const lista = document.createElement("nav");
    lista.className = "lista-disciplinas lista-disciplinas-amigavel";
    lista.setAttribute("aria-label", "Disciplinas do semestre");

    const mapaSlots = new Map();
    const mapaQtd = new Map();
    const mapaPend = new Map();

    semestre.disciplinas.forEach((disc) => {
      const link = document.createElement("a");
      link.className = "card-disciplina card-disciplina-amigavel";
      link.href = `#disciplina/${encodeURIComponent(disc.id)}`;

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

      const slot = document.createElement("div");
      slot.className = "progresso-slot";
      slot.dataset.progressoDisciplina = disc.id;

      mapaSlots.set(disc.id, slot);
      mapaQtd.set(disc.id, pillCards);
      mapaPend.set(disc.id, pillPend);

      link.append(topoLinha, slot);
      lista.appendChild(link);
    });

    wrap.append(painelTopo, lista);
    container.replaceChildren(wrap);

    const [mapaCardsSemestre, mapaFsrs, revlogTodos] = await Promise.all([
      obterCardsSemestre(semestreId),
      Banco ? Banco.obterMapaCards() : Promise.resolve({}),
      Banco ? Banco.listarRevlog() : Promise.resolve([])
    ]);

    if (!container.contains(wrap)) return;

    const seq = Tutoria.calcularSequenciaDias(revlogTodos);
    txtStreak.textContent = seq.diasSeguidos === 1
      ? "1 dia seguido"
      : `${seq.diasSeguidos} dias seguidos`;
    pillStreak.classList.toggle("ativo", seq.ativoHoje);
    pillHoje.textContent = seq.revisoesHoje === 1
      ? "1 revisão hoje"
      : `${seq.revisoesHoje} revisões hoje`;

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

    const progSem = Tutoria.calcularProgressoFSRSSemestre(listaParaSemestre, mapaFsrs);
    slotGeral.replaceChildren(
      Tutoria.criarBarraProgressoDupla({
        rotulo: "Domínio geral",
        ...progSem,
        compacta: false
      })
    );
  }

  window.TutoriaViews = window.TutoriaViews || {};
  window.TutoriaViews.disciplinas = { renderizar };
})();
