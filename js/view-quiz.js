(function () {
  const Tutoria = window.Tutoria;
  const Icones = window.TutoriaIcones;

  async function renderizar(container, ctx, disciplinaId) {
    const { semestreId, catalogo, obterQuizzesDisciplina, registrarUltimaDisciplina } = ctx;
    const semestre = catalogo[semestreId];
    const disc = semestre?.disciplinas.find((d) => d.id === disciplinaId);

    if (!disc) {
      Tutoria.mostrarAviso(container, "Disciplina não encontrada neste semestre.");
      return;
    }

    registrarUltimaDisciplina(disciplinaId);
    document.title = `${disc.nome} · Quiz — Tutoria`;

    const estado = {
      unidadesSelecionadas: new Set([1]),
      quizzesPorUnidade: { 1: [], 2: [], 3: [] },
      itens: [],
      indiceAtual: 0,
      respostaEscolhida: null
    };

    const wrap = document.createElement("div");
    wrap.className = "view-fade";

    const barraVoltar = document.createElement("div");
    barraVoltar.className = "barra-voltar-topo";

    const voltar = document.createElement("a");
    voltar.className = "btn-voltar-circulo";
    voltar.href = `#disciplina/${encodeURIComponent(disciplinaId)}`;
    voltar.setAttribute("aria-label", "Voltar para a disciplina");
    voltar.title = "Voltar";
    voltar.appendChild(Icones.criar("arrow-left", "icone-ui"));

    const tagQuiz = document.createElement("span");
    tagQuiz.className = "selo-status";
    tagQuiz.textContent = "QUIZ";

    barraVoltar.append(voltar, tagQuiz);

    const intro = document.createElement("section");
    intro.className = "intro intro-compacta";
    const h1 = document.createElement("h1");
    h1.textContent = disc.nome;
    intro.appendChild(h1);

    const filtro = document.createElement("div");
    filtro.className = "filtro-unidades filtro-unidades-multi";
    filtro.setAttribute("role", "group");
    filtro.setAttribute("aria-label", "Selecionar unidades");

    const btnsUnidade = [];
    [1, 2, 3].forEach((u) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = u === 1 ? "btn-unidade btn-unidade-multi ativo" : "btn-unidade btn-unidade-multi";
      btn.dataset.unidade = String(u);
      btn.setAttribute("aria-pressed", String(u === 1));

      const marca = document.createElement("span");
      marca.className = "caixa-marca";
      marca.setAttribute("aria-hidden", "true");

      const lbl = document.createElement("span");
      lbl.textContent = `Unid. ${u}`;

      btn.append(marca, lbl);
      btn.addEventListener("click", () => {
        if (estado.unidadesSelecionadas.has(u)) {
          estado.unidadesSelecionadas.delete(u);
        } else {
          estado.unidadesSelecionadas.add(u);
        }
        atualizarBotoes();
        montarLista();
      });
      btnsUnidade.push(btn);
      filtro.appendChild(btn);
    });

    const elArea = document.createElement("section");
    elArea.id = "area-estudo";
    elArea.className = "area-estudo";
    elArea.setAttribute("aria-live", "polite");

    wrap.append(barraVoltar, intro, filtro, elArea);
    container.replaceChildren(wrap);

    function atualizarBotoes() {
      btnsUnidade.forEach((btn) => {
        const u = Number(btn.dataset.unidade);
        const ativo = estado.unidadesSelecionadas.has(u);
        btn.classList.toggle("ativo", ativo);
        btn.setAttribute("aria-pressed", String(ativo));
      });
    }

    function montarLista() {
      const unidades = Array.from(estado.unidadesSelecionadas).sort((a, b) => a - b);
      estado.indiceAtual = 0;
      estado.respostaEscolhida = null;

      if (unidades.length === 0) {
        estado.itens = [];
        Tutoria.mostrarAviso(elArea, "Selecione ao menos uma unidade para iniciar o quiz.");
        return;
      }

      const combinados = [];
      unidades.forEach((u) => {
        (estado.quizzesPorUnidade[u] || []).forEach((q) => combinados.push(q));
      });
      estado.itens = Tutoria.embaralhar(combinados);
      renderizarQuestao(unidades);
    }

    function renderizarQuestao(unidadesAlvo) {
      const itens = estado.itens;
      if (itens.length === 0) {
        const unidades = unidadesAlvo || Array.from(estado.unidadesSelecionadas).sort((a, b) => a - b);
        Tutoria.mostrarAviso(
          elArea,
          `Ainda não há questões cadastradas para ${Tutoria.formatarUnidades(unidades)}.`
        );
        return;
      }

      if (estado.indiceAtual >= itens.length) estado.indiceAtual = 0;
      const questao = itens[estado.indiceAtual];
      const progresso = Tutoria.lerProgresso().quiz || {};
      const jaAcertou = progresso[questao.id] === true;

      const caixa = document.createElement("article");
      caixa.className = "bloco-conteudo";

      const cabecalho = document.createElement("div");
      cabecalho.className = "bloco-topo";

      const meta = document.createElement("span");
      meta.className = "bloco-meta";
      meta.textContent = `UNIDADE ${questao.unidade} · ${estado.indiceAtual + 1} / ${itens.length}`;
      cabecalho.appendChild(meta);

      if (jaAcertou) {
        const selo = document.createElement("span");
        selo.className = "selo-status";
        selo.textContent = "CONCLUÍDA";
        cabecalho.appendChild(selo);
      }

      const enunciado = document.createElement("p");
      enunciado.className = "texto-principal";
      enunciado.textContent = questao.enunciado;

      const listaAlt = document.createElement("div");
      listaAlt.className = "lista-alternativas";

      const letras = ["A", "B", "C", "D", "E"];
      const respondida = estado.respostaEscolhida !== null;

      questao.alternativas.forEach((textoAlt, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn-alternativa";
        btn.disabled = respondida;

        const letra = document.createElement("span");
        letra.className = "alt-letra";
        letra.textContent = letras[idx] || String(idx + 1);

        const conteudo = document.createElement("span");
        conteudo.className = "alt-texto";
        conteudo.textContent = textoAlt;

        btn.append(letra, conteudo);

        if (respondida) {
          if (idx === questao.correta) {
            btn.classList.add("alt-correta");
          } else if (idx === estado.respostaEscolhida) {
            btn.classList.add("alt-errada");
          }
        }

        btn.addEventListener("click", () => {
          estado.respostaEscolhida = idx;
          Tutoria.salvarProgresso("quiz", questao.id, idx === questao.correta);
          renderizarQuestao();
        });

        listaAlt.appendChild(btn);
      });

      caixa.append(cabecalho, enunciado);
      if (questao.grafico && window.TutoriaGraficos) {
        const figQ = window.TutoriaGraficos.renderizarGrafico(questao.grafico);
        if (figQ) caixa.appendChild(figQ);
      }
      caixa.appendChild(listaAlt);

      if (respondida) {
        const acertou = estado.respostaEscolhida === questao.correta;
        const feedback = document.createElement("div");
        feedback.className = "bloco-explicacao";

        const tituloFb = document.createElement("p");
        tituloFb.className = "explicacao-titulo";
        tituloFb.textContent = acertou ? "RESPOSTA CORRETA" : "RESPOSTA INCORRETA";

        const textoFb = document.createElement("p");
        textoFb.className = "explicacao-texto";
        textoFb.textContent = questao.explicacao;

        feedback.append(tituloFb, textoFb);
        if (questao.graficoExplicacao && window.TutoriaGraficos) {
          const figExp = window.TutoriaGraficos.renderizarGrafico(questao.graficoExplicacao);
          if (figExp) feedback.appendChild(figExp);
        }
        if (window.TutoriaIA) {
          feedback.appendChild(
            window.TutoriaIA.criarBotaoDuvida({
              tipo: "quiz",
              disciplina: disc.nome,
              unidade: questao.unidade,
              enunciado: questao.enunciado,
              alternativas: questao.alternativas,
              explicacao: questao.explicacao,
              grafico: questao.grafico
            })
          );
        }
        caixa.appendChild(feedback);
      }

      const nav = Tutoria.criarNavegacao(estado.indiceAtual, itens.length, (novoIndice) => {
        estado.indiceAtual = novoIndice;
        estado.respostaEscolhida = null;
        renderizarQuestao();
      });

      elArea.replaceChildren(caixa, nav);
      Tutoria.renderizarMath(elArea);
    }

    estado.quizzesPorUnidade = await obterQuizzesDisciplina(semestreId, disciplinaId);
    if (!container.contains(wrap)) return;
    montarLista();
  }

  window.TutoriaViews = window.TutoriaViews || {};
  window.TutoriaViews.quiz = { renderizar };
})();
