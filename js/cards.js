(function () {
  const Tutoria = window.Tutoria;
  const TutoriaAnki = window.TutoriaAnki;

  const estado = {
    semestreId: "1",
    disciplinaId: "",
    nomePadraoBaralho: "",
    unidade: 1,
    cardsPorUnidade: { 1: [], 2: [], 3: [] },
    indiceAtual: 0,
    revelado: false,
    exportando: false
  };

  const elTitulo = document.getElementById("titulo-disciplina");
  const elVoltar = document.getElementById("link-voltar");
  const elProgressoGeral = document.getElementById("progresso-geral");
  const elFiltro = document.querySelector(".filtro-unidades");
  const elArea = document.getElementById("area-estudo");
  const elPainelAnki = document.getElementById("painel-anki");
  const elInputBaralho = document.getElementById("input-baralho");
  const elBtnExportar = document.getElementById("btn-exportar-anki");
  const elStatusAnki = document.getElementById("status-anki");
  const botoesUnidade = document.querySelectorAll(".btn-unidade");

  function obterItensUnidadeAtual() {
    return estado.cardsPorUnidade[estado.unidade] || [];
  }

  function obterCardAtual() {
    const itens = obterItensUnidadeAtual();
    if (itens.length === 0) return null;
    if (estado.indiceAtual >= itens.length) {
      estado.indiceAtual = 0;
    }
    return itens[estado.indiceAtual];
  }

  function limparStatusAnki() {
    if (elStatusAnki) {
      elStatusAnki.textContent = "";
    }
  }

  function definirStatusAnki(mensagem) {
    if (elStatusAnki) {
      elStatusAnki.textContent = mensagem;
    }
  }

  async function iniciar() {
    const { semestreId, disciplinaId } = Tutoria.obterParametrosEstudo();
    estado.semestreId = semestreId;
    estado.disciplinaId = disciplinaId;

    if (!disciplinaId) {
      elTitulo.textContent = "Disciplina não informada";
      elVoltar.href = `disciplinas.html?semestre=${encodeURIComponent(semestreId)}`;
      const textoVoltar = elVoltar.querySelector("span");
      if (textoVoltar) textoVoltar.textContent = "Disciplinas";
      if (elProgressoGeral) elProgressoGeral.hidden = true;
      if (elFiltro) elFiltro.hidden = true;
      if (elPainelAnki) elPainelAnki.hidden = true;
      Tutoria.mostrarAviso(elArea, "Selecione uma disciplina na lista anterior.");
      return;
    }

    elVoltar.href = `estudo.html?${Tutoria.montarQueryEstudo(semestreId, disciplinaId)}`;
    const disc = await Tutoria.carregarTituloDisciplina(semestreId, disciplinaId, elTitulo, "Cards");
    estado.nomePadraoBaralho = disc ? disc.nome : disciplinaId;

    configurarPainelAnki();
    configurarControlesUnidade();
    await carregarTodasUnidades();
  }

  function configurarPainelAnki() {
    const progresso = Tutoria.lerProgresso();
    const salvo = progresso.ankiDecks[estado.disciplinaId];
    elInputBaralho.value = salvo && salvo.trim() ? salvo : estado.nomePadraoBaralho;

    elInputBaralho.addEventListener("input", () => {
      const valor = elInputBaralho.value.trim();
      if (valor) {
        Tutoria.salvarProgresso("ankiDecks", estado.disciplinaId, valor);
      }
    });

    elInputBaralho.addEventListener("blur", () => {
      const valor = elInputBaralho.value.trim();
      if (!valor) {
        elInputBaralho.value = estado.nomePadraoBaralho;
        Tutoria.salvarProgresso("ankiDecks", estado.disciplinaId, estado.nomePadraoBaralho);
      } else {
        elInputBaralho.value = valor;
        Tutoria.salvarProgresso("ankiDecks", estado.disciplinaId, valor);
      }
    });

    elBtnExportar.addEventListener("click", exportarCardAtual);
  }

  function atualizarBotoesUnidade() {
    botoesUnidade.forEach((btn) => {
      const ativo = Number(btn.dataset.unidade) === estado.unidade;
      btn.classList.toggle("ativo", ativo);
      btn.setAttribute("aria-checked", String(ativo));
    });
  }

  function configurarControlesUnidade() {
    atualizarBotoesUnidade();

    botoesUnidade.forEach((btn) => {
      btn.addEventListener("click", () => {
        const escolhida = Number(btn.dataset.unidade);
        if (estado.unidade === escolhida) return;
        estado.unidade = escolhida;
        estado.indiceAtual = 0;
        estado.revelado = false;
        limparStatusAnki();
        atualizarBotoesUnidade();
        renderizarTela();
      });
    });
  }

  async function carregarTodasUnidades() {
    try {
      estado.cardsPorUnidade = await Tutoria.carregarCardsDisciplina(
        estado.semestreId,
        estado.disciplinaId
      );
      estado.indiceAtual = 0;
      estado.revelado = false;
      atualizarProgressoVisual();
      renderizarTela();
    } catch (erro) {
      Tutoria.mostrarAviso(elArea, `Erro ao carregar cards.json: ${erro.message}`);
      console.error(erro);
    }
  }

  function atualizarProgressoVisual() {
    const ankiExportados = Tutoria.lerProgresso().ankiExportados;
    const { geral, unidades } = Tutoria.calcularProgressoDisciplina(
      estado.cardsPorUnidade,
      ankiExportados
    );

    if (elProgressoGeral) {
      const barraGeral = Tutoria.criarBarraProgresso({
        rotulo: "IMPORTAÇÃO ANKI",
        ...geral,
        compacta: false
      });
      elProgressoGeral.replaceChildren(barraGeral);
    }

    botoesUnidade.forEach((btn) => {
      const u = Number(btn.dataset.unidade);
      const dados = unidades[u] || { exportados: 0, total: 0, porcentagem: 0 };
      const elPct = btn.querySelector(".btn-unidade-pct");
      const elFill = btn.querySelector(".btn-unidade-preenchimento");

      if (elPct) elPct.textContent = `${dados.porcentagem}%`;
      if (elFill) elFill.style.width = `${dados.porcentagem}%`;
      btn.setAttribute(
        "aria-label",
        `Unidade ${u}: ${dados.porcentagem}% (${dados.exportados} de ${dados.total} cards exportados)`
      );
    });
  }

  function atualizarBotaoExportar() {
    if (!elBtnExportar) return;
    const card = obterCardAtual();

    if (!card) {
      elBtnExportar.disabled = true;
      elBtnExportar.textContent = "Exportar para o Anki";
      return;
    }

    if (estado.exportando) {
      elBtnExportar.disabled = true;
      elBtnExportar.textContent = "Exportando...";
      return;
    }

    const exportado = Tutoria.lerProgresso().ankiExportados[card.id] === true;
    elBtnExportar.disabled = false;
    elBtnExportar.textContent = exportado ? "Reenviar para o Anki" : "Exportar para o Anki";
  }

  async function exportarCardAtual() {
    const card = obterCardAtual();
    if (!card || estado.exportando || !TutoriaAnki) return;

    const deckName = (elInputBaralho.value || "").trim() || estado.nomePadraoBaralho;
    elInputBaralho.value = deckName;
    Tutoria.salvarProgresso("ankiDecks", estado.disciplinaId, deckName);

    estado.exportando = true;
    atualizarBotaoExportar();
    definirStatusAnki("Enviando card para o Anki...");

    try {
      const resultado = await TutoriaAnki.exportarCard({
        deckName,
        card,
        disciplinaId: estado.disciplinaId,
        unidade: card.unidade
      });

      Tutoria.salvarProgresso("ankiExportados", card.id, true);

      if (resultado.status === "duplicado") {
        definirStatusAnki(`Este card já existe no baralho "${resultado.deckName}".`);
      } else {
        definirStatusAnki(`Card adicionado ao baralho "${resultado.deckName}".`);
      }

      atualizarProgressoVisual();
      renderizarTela();
    } catch (erro) {
      definirStatusAnki(erro?.message || "Erro ao exportar card para o Anki.");
    } finally {
      estado.exportando = false;
      atualizarBotaoExportar();
    }
  }

  function renderizarTela() {
    const itens = obterItensUnidadeAtual();
    atualizarBotaoExportar();

    if (itens.length === 0) {
      Tutoria.mostrarAviso(elArea, `Ainda não há cards cadastrados para a Unidade ${estado.unidade}.`);
      return;
    }

    const card = obterCardAtual();
    renderizarCard(card, itens.length);
    Tutoria.renderizarMath(elArea);
  }

  function renderizarCard(card, total) {
    const progresso = Tutoria.lerProgresso();
    const revisado = progresso.cards[card.id] === true;
    const exportado = progresso.ankiExportados[card.id] === true;

    const caixa = document.createElement("article");
    caixa.className = "bloco-conteudo";

    const cabecalho = document.createElement("div");
    cabecalho.className = "bloco-topo";

    const meta = document.createElement("span");
    meta.className = "bloco-meta";
    meta.textContent = `UNIDADE ${card.unidade} · ${estado.indiceAtual + 1} / ${total}`;

    cabecalho.appendChild(meta);

    if (revisado || exportado) {
      const selos = document.createElement("div");
      selos.className = "bloco-selos";

      if (exportado) {
        const seloAnki = document.createElement("span");
        seloAnki.className = "selo-status";
        seloAnki.textContent = "NO ANKI";
        selos.appendChild(seloAnki);
      }

      if (revisado) {
        const seloRev = document.createElement("span");
        seloRev.className = "selo-status";
        seloRev.textContent = "REVISADO";
        selos.appendChild(seloRev);
      }

      cabecalho.appendChild(selos);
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
      limparStatusAnki();
      renderizarTela();
    });

    elArea.replaceChildren(caixa, nav);
  }

  iniciar();
})();
