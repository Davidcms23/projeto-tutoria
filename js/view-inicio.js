(function () {
  const Tutoria = window.Tutoria;
  const Banco = window.TutoriaBanco;
  const Sessao = window.TutoriaSessao;
  const Icones = window.TutoriaIcones;

  async function renderizar(container, ctx) {
    const { semestreId, catalogo, obterCardsSemestre, atualizarStreakTopo } = ctx;
    const semestre = catalogo[semestreId];

    if (!semestre) {
      Tutoria.mostrarAviso(container, `Semestre "${semestreId}" não encontrado.`);
      return;
    }

    document.title = "Início — Tutoria";

    const wrap = document.createElement("div");
    wrap.className = "view-fade";

    const slotGeral = document.createElement("section");
    slotGeral.className = "secao-hud-geral";
    slotGeral.setAttribute("aria-label", "Domínio geral do semestre");

    const secSessoes = document.createElement("section");
    secSessoes.className = "secao-inicio-rapido";
    secSessoes.setAttribute("aria-label", "Sessões rápidas de hoje");

    const rot = document.createElement("p");
    rot.className = "rotulo-secao";
    rot.textContent = "SESSÕES DE HOJE";

    const grade = document.createElement("div");
    grade.id = "grade-inicio-rapido";
    grade.className = "grade-inicio-rapido";

    secSessoes.append(rot, grade);
    wrap.append(slotGeral, secSessoes);
    container.replaceChildren(wrap);

    async function atualizarTela() {
      const [mapaCardsSemestre, mapaFsrs, revlogTodos] = await Promise.all([
        obterCardsSemestre(semestreId),
        Banco ? Banco.obterMapaCards() : Promise.resolve({}),
        Banco ? Banco.listarRevlog() : Promise.resolve([])
      ]);
      if (!container.contains(wrap)) return;

      const listaParaSemestre = [];
      const tiles = [];

      semestre.disciplinas.forEach((disc) => {
        const cardsPorUnidade = mapaCardsSemestre.get(disc.id) || { 1: [], 2: [], 3: [] };
        listaParaSemestre.push(cardsPorUnidade);

        const meta = Tutoria.obterMetaDisciplina(disc.id, disc.nome);
        const revDisc = revlogTodos.filter((l) => l.disciplinaId === disc.id);
        const metaNovos = Tutoria.obterMetaNovos(disc.id);
        const sessaoInfo = Tutoria.montarFilaSessaoDiaria({
          metaNovos,
          cardsPorUnidade,
          mapaFsrs,
          revlog: revDisc
        });

        const semCards = sessaoInfo.totalCardsDisciplina === 0;
        const concluidaHoje = !semCards && sessaoInfo.fila.length === 0;

        const tile = document.createElement("button");
        tile.type = "button";
        tile.dataset.inicioDisciplina = disc.id;

        if (semCards) {
          tile.className = "bloco-rapido vazio";
          tile.disabled = true;
        } else if (concluidaHoje) {
          tile.className = "bloco-rapido concluido";
          tile.disabled = true;
          tile.setAttribute("aria-label", `${meta.nomeCurto}: sessão de hoje concluída`);
        } else {
          tile.className = "bloco-rapido disponivel";
          tile.setAttribute("aria-label", `Iniciar sessão de ${meta.nomeCurto}: ${sessaoInfo.fila.length} cards`);
        }

        const emblema = document.createElement("span");
        emblema.className = "bloco-rapido-emblema";
        if (concluidaHoje) {
          emblema.appendChild(Icones.criar("check", "icone-ui"));
        } else {
          emblema.textContent = meta.sigla;
        }

        const nomeEl = document.createElement("span");
        nomeEl.className = "bloco-rapido-nome";
        nomeEl.textContent = meta.nomeCurto;

        const statusEl = document.createElement("span");
        statusEl.className = "bloco-rapido-status";
        if (semCards) {
          statusEl.textContent = "Sem cards";
        } else if (concluidaHoje) {
          statusEl.textContent = "Concluída";
        } else {
          statusEl.textContent = sessaoInfo.fila.length === 1
            ? "1 card"
            : `${sessaoInfo.fila.length} cards`;
        }

        tile.append(emblema, nomeEl, statusEl);

        if (!semCards && !concluidaHoje) {
          tile.addEventListener("click", () => {
            Sessao.iniciarSessao({
              tipo: "diaria",
              gravarFsrs: true,
              disciplinaId: disc.id,
              nomeDisciplina: disc.nome,
              cardsPorUnidade,
              mapaFsrs,
              fila: sessaoInfo.fila,
              aoEncerrar: async () => {
                if (typeof atualizarStreakTopo === "function") {
                  await atualizarStreakTopo();
                }
                await atualizarTela();
              }
            });
          });
        }

        tiles.push({ tile, ordem: semCards ? 2 : (concluidaHoje ? 1 : 0) });
      });

      // Mantém disciplinas com sessão pronta em primeiro lugar, depois concluídas, depois vazias
      tiles.sort((a, b) => a.ordem - b.ordem);
      grade.replaceChildren(...tiles.map((t) => t.tile));

      const progSem = Tutoria.calcularProgressoFSRSSemestre(listaParaSemestre, mapaFsrs);
      slotGeral.replaceChildren(
        Tutoria.criarBarraHud({
          titulo: "Domínio geral",
          ...progSem,
          destaqueGeral: true
        })
      );
    }

    await atualizarTela();
  }

  window.TutoriaViews = window.TutoriaViews || {};
  window.TutoriaViews.inicio = { renderizar };
})();
