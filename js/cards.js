(function () {
  const Tutoria = window.Tutoria;

  const estado = {
    semestreId: "1",
    disciplinaId: "",
    unidade: 1,
    itens: [],
    indiceAtual: 0,
    revelado: false,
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
    await Tutoria.carregarTituloDisciplina(semestreId, disciplinaId, elTitulo, "Cards");
    configurarControles();
    await carregarUnidade();
  }

  function atualizarBotoesUnidade() {
    botoesUnidade.forEach((btn) => {
      const ativo = Number(btn.dataset.unidade) === estado.unidade;
      btn.classList.toggle("ativo", ativo);
      btn.setAttribute("aria-checked", String(ativo));
    });
  }

  function configurarControles() {
    atualizarBotoesUnidade();

    botoesUnidade.forEach((btn) => {
      btn.addEventListener("click", async () => {
        const escolhida = Number(btn.dataset.unidade);
        if (estado.unidade === escolhida) return;
        estado.unidade = escolhida;
        atualizarBotoesUnidade();
        await carregarUnidade();
      });
    });
  }

  async function carregarUnidade() {
    const idAtual = ++estado.requisicaoId;
    const unidadeAlvo = estado.unidade;

    estado.itens = [];
    estado.indiceAtual = 0;
    estado.revelado = false;

    try {
      const itens = await Tutoria.buscarArquivoUnidade(
        estado.semestreId,
        estado.disciplinaId,
        unidadeAlvo,
        "cards.json"
      );

      if (idAtual !== estado.requisicaoId) return;

      estado.itens = itens;
      renderizarTela();
    } catch (erro) {
      if (idAtual !== estado.requisicaoId) return;
      Tutoria.mostrarAviso(elArea, `Erro ao carregar cards.json: ${erro.message}`);
      console.error(erro);
    }
  }

  function renderizarTela() {
    const itens = estado.itens;

    if (itens.length === 0) {
      Tutoria.mostrarAviso(elArea, `Ainda não há cards cadastrados para a Unidade ${estado.unidade}.`);
      return;
    }

    if (estado.indiceAtual >= itens.length) {
      estado.indiceAtual = 0;
    }

    const card = itens[estado.indiceAtual];
    renderizarCard(card, itens.length);
    Tutoria.renderizarMath(elArea);
  }

  function renderizarCard(card, total) {
    const progresso = Tutoria.lerProgresso().cards || {};
    const revisado = progresso[card.id] === true;

    const caixa = document.createElement("article");
    caixa.className = "bloco-conteudo";

    const cabecalho = document.createElement("div");
    cabecalho.className = "bloco-topo";

    const meta = document.createElement("span");
    meta.className = "bloco-meta";
    meta.textContent = `UNIDADE ${card.unidade} · ${estado.indiceAtual + 1} / ${total}`;

    cabecalho.appendChild(meta);

    if (revisado) {
      const selo = document.createElement("span");
      selo.className = "selo-status";
      selo.textContent = "REVISADO";
      cabecalho.appendChild(selo);
    }

    const frente = document.createElement("p");
    frente.className = "texto-principal";
    frente.textContent = card.frente;

    caixa.append(cabecalho, frente);

    if (!estado.revelado) {
      const btnVer = document.createElement("button");
      btnVer.type = "button";
      btnVer.className = "btn-acao-primaria";
      btnVer.textContent = "Mostrar resposta";
      btnVer.addEventListener("click", () => {
        estado.revelado = true;
        renderizarTela();
      });
      caixa.appendChild(btnVer);
    } else {
      const verso = document.createElement("div");
      verso.className = "bloco-explicacao";

      const rotulo = document.createElement("p");
      rotulo.className = "explicacao-titulo";
      rotulo.textContent = "RESPOSTA";

      const textoVerso = document.createElement("p");
      textoVerso.className = "explicacao-texto";
      textoVerso.textContent = card.verso;

      verso.append(rotulo, textoVerso);

      const btnRevisado = document.createElement("button");
      btnRevisado.type = "button";
      btnRevisado.className = revisado ? "btn-acao-secundaria" : "btn-acao-primaria";
      btnRevisado.textContent = revisado ? "Desmarcar revisão" : "Marcar como revisado";
      btnRevisado.addEventListener("click", () => {
        Tutoria.salvarProgresso("cards", card.id, !revisado);
        renderizarTela();
      });

      caixa.append(verso, btnRevisado);
    }

    const nav = Tutoria.criarNavegacao(estado.indiceAtual, total, (novoIndice) => {
      estado.indiceAtual = novoIndice;
      estado.revelado = false;
      renderizarTela();
    });

    elArea.replaceChildren(caixa, nav);
  }

  iniciar();
})();
