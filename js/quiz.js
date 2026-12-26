(function () {
  const Tutoria = window.Tutoria;

  const estado = {
    semestreId: "1",
    disciplinaId: "",
    unidadesSelecionadas: new Set([1]),
    itens: [],
    indiceAtual: 0,
    respostaEscolhida: null,
    requisicaoId: 0
  };

  const elTitulo = document.getElementById("titulo-disciplina");
  const elVoltar = document.getElementById("link-voltar");
  const elFiltro = document.querySelector(".filtro-unidades");
  const elArea = document.getElementById("area-estudo");
  const botoesUnidade = document.querySelectorAll(".btn-unidade");

  async function iniciar() {
    const { semestreId, disciplinaId } = Tutoria.obterParametrosEstudo();
    estado.semestreId = semestreId;
    estado.disciplinaId = disciplinaId;

    if (!disciplinaId) {
      elTitulo.textContent = "Disciplina não informada";
      elVoltar.href = `disciplinas.html?semestre=${encodeURIComponent(semestreId)}`;
      const textoVoltar = elVoltar.querySelector("span");
      if (textoVoltar) textoVoltar.textContent = "Disciplinas";
      if (elFiltro) elFiltro.hidden = true;
      Tutoria.mostrarAviso(elArea, "Selecione uma disciplina na lista anterior.");
      return;
    }

    elVoltar.href = `estudo.html?${Tutoria.montarQueryEstudo(semestreId, disciplinaId)}`;
    await Tutoria.carregarTituloDisciplina(semestreId, disciplinaId, elTitulo, "Quiz");
    configurarControles();
    await carregarUnidades();
  }

  function atualizarBotoesUnidade() {
    botoesUnidade.forEach((btn) => {
      const unidade = Number(btn.dataset.unidade);
      const ativo = estado.unidadesSelecionadas.has(unidade);
      btn.classList.toggle("ativo", ativo);
      btn.setAttribute("aria-pressed", String(ativo));
    });
  }

  function configurarControles() {
    atualizarBotoesUnidade();

    botoesUnidade.forEach((btn) => {
      btn.addEventListener("click", async () => {
        const unidade = Number(btn.dataset.unidade);
        if (estado.unidadesSelecionadas.has(unidade)) {
          estado.unidadesSelecionadas.delete(unidade);
        } else {
          estado.unidadesSelecionadas.add(unidade);
        }
        atualizarBotoesUnidade();
        await carregarUnidades();
      });
    });
  }

  async function carregarUnidades() {
    const idAtual = ++estado.requisicaoId;
    const unidades = Array.from(estado.unidadesSelecionadas).sort((a, b) => a - b);

    estado.itens = [];
    estado.indiceAtual = 0;
    estado.respostaEscolhida = null;

    if (unidades.length === 0) {
      Tutoria.mostrarAviso(elArea, "Selecione ao menos uma unidade para iniciar o quiz.");
      return;
    }

    try {
      const listas = await Promise.all(
        unidades.map((u) =>
          Tutoria.buscarArquivoUnidade(estado.semestreId, estado.disciplinaId, u, "quiz.json")
        )
      );

      if (idAtual !== estado.requisicaoId) return;

      estado.itens = Tutoria.embaralhar(listas.flat());
      renderizarTela(unidades);
    } catch (erro) {
      if (idAtual !== estado.requisicaoId) return;
      Tutoria.mostrarAviso(elArea, `Erro ao carregar quiz.json: ${erro.message}`);
      console.error(erro);
    }
  }

  function renderizarTela(unidadesAlvo) {
    const itens = estado.itens;

    if (itens.length === 0) {
      const unidades = unidadesAlvo || Array.from(estado.unidadesSelecionadas).sort((a, b) => a - b);
      Tutoria.mostrarAviso(
        elArea,
        `Ainda não há questões cadastradas para ${Tutoria.formatarUnidades(unidades)}.`
      );
      return;
    }

    if (estado.indiceAtual >= itens.length) {
      estado.indiceAtual = 0;
    }

    const questao = itens[estado.indiceAtual];
    renderizarQuiz(questao, itens.length);
    Tutoria.renderizarMath(elArea);
  }

  function renderizarQuiz(questao, total) {
    const progresso = Tutoria.lerProgresso().quiz || {};
    const jaAcertou = progresso[questao.id] === true;

    const caixa = document.createElement("article");
    caixa.className = "bloco-conteudo";

    const cabecalho = document.createElement("div");
    cabecalho.className = "bloco-topo";

    const meta = document.createElement("span");
    meta.className = "bloco-meta";
    meta.textContent = `UNIDADE ${questao.unidade} · ${estado.indiceAtual + 1} / ${total}`;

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
        const acertou = idx === questao.correta;
        Tutoria.salvarProgresso("quiz", questao.id, acertou);
        renderizarTela();
      });

      listaAlt.appendChild(btn);
    });

    caixa.append(cabecalho, enunciado, listaAlt);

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
      caixa.appendChild(feedback);
    }

    const nav = Tutoria.criarNavegacao(estado.indiceAtual, total, (novoIndice) => {
      estado.indiceAtual = novoIndice;
      estado.respostaEscolhida = null;
      renderizarTela();
    });

    elArea.replaceChildren(caixa, nav);
  }

  iniciar();
})();
