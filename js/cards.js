(function () {
  const Tutoria = window.Tutoria;
  const FSRS = window.TutoriaFSRS;
  const Banco = window.TutoriaBanco;
  const TutoriaAnki = window.TutoriaAnki;

  const estado = {
    semestreId: "1",
    disciplinaId: "",
    nomePadraoBaralho: "",
    visao: "unidades", // "unidades" | "revisao"
    unidade: 1,
    cardsPorUnidade: { 1: [], 2: [], 3: [] },
    mapaFsrs: {},
    filaRevisao: [],
    concluidosSessao: 0,
    indiceAtual: 0,
    revelado: false,
    salvandoAvaliacao: false,
    exportando: false,
    telaCheia: false
  };

  const elTitulo = document.getElementById("titulo-disciplina");
  const elVoltar = document.getElementById("link-voltar");
  const elProgressoGeral = document.getElementById("progresso-geral");
  const elBarraVisao = document.getElementById("barra-visao-cards");
  const elBtnRevisao = document.getElementById("btn-modo-revisao");
  const elContadorPendentes = document.getElementById("contador-pendentes");
  const elArea = document.getElementById("area-estudo");
  const elPainelAnki = document.getElementById("painel-anki");
  const elInputBaralho = document.getElementById("input-baralho");
  const elBtnExportar = document.getElementById("btn-exportar-anki");
  const elStatusAnki = document.getElementById("status-anki");
  const botoesUnidade = document.querySelectorAll(".btn-unidade");

  function obterItensAtuais() {
    if (estado.visao === "revisao") {
      return estado.filaRevisao;
    }
    return estado.cardsPorUnidade[estado.unidade] || [];
  }

  function obterCardAtual() {
    const itens = obterItensAtuais();
    if (itens.length === 0) return null;
    if (estado.visao === "revisao") {
      return itens[0];
    }
    if (estado.indiceAtual >= itens.length) {
      estado.indiceAtual = 0;
    }
    return itens[estado.indiceAtual];
  }

  function reconstruirFilaRevisao() {
    const agora = Date.now();
    const pendentes = [];

    Tutoria.UNIDADES_PADRAO.forEach((u) => {
      (estado.cardsPorUnidade[u] || []).forEach((card) => {
        const st = estado.mapaFsrs[card.id];
        if (FSRS && FSRS.estaPendente(st, agora)) {
          pendentes.push({ card, due: st.due || 0 });
        }
      });
    });

    pendentes.sort((a, b) => a.due - b.due);
    estado.filaRevisao = pendentes.map((p) => p.card);
    estado.concluidosSessao = 0;
  }

  function limparStatusAnki() {
    if (elStatusAnki) elStatusAnki.textContent = "";
  }

  function definirStatusAnki(mensagem) {
    if (elStatusAnki) elStatusAnki.textContent = mensagem;
  }

  function criarIconeSvg(caminhos) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "icone-tela-cheia");
    svg.setAttribute("viewBox", "0 0 20 20");
    svg.setAttribute("fill", "none");
    svg.setAttribute("aria-hidden", "true");

    caminhos.forEach((d) => {
      const path = document.createElementNS(ns, "path");
      path.setAttribute("d", d);
      path.setAttribute("stroke", "currentColor");
      path.setAttribute("stroke-width", "1.5");
      path.setAttribute("stroke-linecap", "round");
      path.setAttribute("stroke-linejoin", "round");
      svg.appendChild(path);
    });

    return svg;
  }

  function criarIconeExpandir() {
    return criarIconeSvg([
      "M3.5 8V3.5H8",
      "M16.5 8V3.5H12",
      "M3.5 12V16.5H8",
      "M16.5 12V16.5H12"
    ]);
  }

  function criarIconeFechar() {
    return criarIconeSvg(["M5 5L15 15", "M15 5L5 15"]);
  }

  function abrirTelaCheia() {
    if (!obterCardAtual()) return;
    estado.telaCheia = true;
    document.body.classList.add("cards-tela-cheia-ativa");
    renderizarTela();
  }

  function fecharTelaCheia() {
    if (!estado.telaCheia) return;
    estado.telaCheia = false;
    document.body.classList.remove("cards-tela-cheia-ativa");
    renderizarTela();
  }

  function navegarPara(novoIndice) {
    if (estado.visao !== "unidades") return;
    const itens = obterItensAtuais();
    if (novoIndice < 0 || novoIndice >= itens.length) return;
    estado.indiceAtual = novoIndice;
    estado.revelado = false;
    limparStatusAnki();
    renderizarTela();
  }

  function configurarAtalhosTeclado() {
    window.addEventListener("keydown", (evento) => {
      if (!estado.telaCheia) return;

      const tag = evento.target && evento.target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;

      if (evento.key === "Escape") {
        evento.preventDefault();
        fecharTelaCheia();
        return;
      }

      if (estado.visao === "unidades" && evento.key === "ArrowRight") {
        evento.preventDefault();
        navegarPara(estado.indiceAtual + 1);
        return;
      }

      if (estado.visao === "unidades" && evento.key === "ArrowLeft") {
        evento.preventDefault();
        navegarPara(estado.indiceAtual - 1);
        return;
      }

      if (evento.key === " " && tag !== "BUTTON" && !estado.revelado) {
        evento.preventDefault();
        estado.revelado = true;
        renderizarTela();
        return;
      }

      if (estado.revelado && ["1", "2", "3", "4"].includes(evento.key)) {
        evento.preventDefault();
        avaliarCardAtual(Number(evento.key));
      }
    });
  }

  async function iniciar() {
    const params = new URLSearchParams(window.location.search);
    const { semestreId, disciplinaId } = Tutoria.obterParametrosEstudo();
    estado.semestreId = semestreId;
    estado.disciplinaId = disciplinaId;
    estado.visao = params.get("visao") === "revisao" ? "revisao" : "unidades";

    if (!disciplinaId) {
      elTitulo.textContent = "Disciplina não informada";
      elVoltar.href = `disciplinas.html?semestre=${encodeURIComponent(semestreId)}`;
      const textoVoltar = elVoltar.querySelector("span");
      if (textoVoltar) textoVoltar.textContent = "Disciplinas";
      if (elProgressoGeral) elProgressoGeral.hidden = true;
      if (elBarraVisao) elBarraVisao.hidden = true;
      if (elPainelAnki) elPainelAnki.hidden = true;
      Tutoria.mostrarAviso(elArea, "Selecione uma disciplina na lista anterior.");
      return;
    }

    elVoltar.href = `estudo.html?${Tutoria.montarQueryEstudo(semestreId, disciplinaId)}`;
    const disc = await Tutoria.carregarTituloDisciplina(semestreId, disciplinaId, elTitulo, "Cards");
    estado.nomePadraoBaralho = (disc ? disc.nome : disciplinaId).replace(/\u00A0/g, " ");

    configurarPainelAnki();
    configurarControlesVisao();
    configurarAtalhosTeclado();
    await carregarDadosIniciais();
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

  function atualizarControlesVisao() {
    const emRevisao = estado.visao === "revisao";
    if (elBtnRevisao) {
      elBtnRevisao.classList.toggle("ativo", emRevisao);
      elBtnRevisao.setAttribute("aria-pressed", String(emRevisao));
    }

    botoesUnidade.forEach((btn) => {
      const ativo = !emRevisao && Number(btn.dataset.unidade) === estado.unidade;
      btn.classList.toggle("ativo", ativo);
      btn.setAttribute("aria-checked", String(ativo));
    });
  }

  function configurarControlesVisao() {
    atualizarControlesVisao();

    if (elBtnRevisao) {
      elBtnRevisao.addEventListener("click", () => {
        estado.visao = "revisao";
        estado.revelado = false;
        limparStatusAnki();
        reconstruirFilaRevisao();
        atualizarControlesVisao();
        renderizarTela();
      });
    }

    botoesUnidade.forEach((btn) => {
      btn.addEventListener("click", () => {
        const escolhida = Number(btn.dataset.unidade);
        if (estado.visao === "unidades" && estado.unidade === escolhida) return;
        estado.visao = "unidades";
        estado.unidade = escolhida;
        estado.indiceAtual = 0;
        estado.revelado = false;
        limparStatusAnki();
        atualizarControlesVisao();
        renderizarTela();
      });
    });
  }

  async function carregarDadosIniciais() {
    try {
      const [cardsPorUnidade, mapaFsrs] = await Promise.all([
        Tutoria.carregarCardsDisciplina(estado.semestreId, estado.disciplinaId),
        Banco ? Banco.obterMapaCards() : Promise.resolve({})
      ]);

      estado.cardsPorUnidade = cardsPorUnidade;
      estado.mapaFsrs = mapaFsrs;
      estado.indiceAtual = 0;
      estado.revelado = false;

      if (estado.visao === "revisao") {
        reconstruirFilaRevisao();
      }

      atualizarControlesVisao();
      atualizarProgressoVisual();
      renderizarTela();
    } catch (erro) {
      Tutoria.mostrarAviso(elArea, `Erro ao carregar cards.json: ${erro.message}`);
      console.error(erro);
    }
  }

  function atualizarProgressoVisual() {
    const { geral, unidades } = Tutoria.calcularProgressoFSRSDisciplina(
      estado.cardsPorUnidade,
      estado.mapaFsrs
    );

    if (elProgressoGeral) {
      const barraGeral = Tutoria.criarBarraProgressoDupla({
        rotulo: "DOMÍNIO DE MEMÓRIA",
        ...geral,
        compacta: false,
        mostrarLegenda: true
      });
      elProgressoGeral.replaceChildren(barraGeral);
    }

    if (elContadorPendentes) {
      elContadorPendentes.textContent = String(geral.pendentes);
    }

    botoesUnidade.forEach((btn) => {
      const u = Number(btn.dataset.unidade);
      const dados = unidades[u] || {
        consolidados: 0,
        aprendendo: 0,
        total: 0,
        pctConsolidado: 0,
        pctIniciado: 0
      };
      const elPct = btn.querySelector(".btn-unidade-pct");
      const elApr = btn.querySelector(".btn-unidade-camada-aprendendo");
      const elFill = btn.querySelector(".btn-unidade-preenchimento");

      if (elPct) elPct.textContent = `${dados.pctConsolidado}%`;
      if (elApr) elApr.style.width = `${dados.pctIniciado}%`;
      if (elFill) elFill.style.width = `${dados.pctConsolidado}%`;
      btn.setAttribute(
        "aria-label",
        `Unidade ${u}: ${dados.pctConsolidado}% consolidados, ${dados.aprendendo} aprendendo, de ${dados.total} cards`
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

      renderizarTela();
    } catch (erro) {
      definirStatusAnki(erro?.message || "Erro ao exportar card para o Anki.");
    } finally {
      estado.exportando = false;
      atualizarBotaoExportar();
    }
  }

  async function avaliarCardAtual(nota) {
    const card = obterCardAtual();
    if (!card || estado.salvandoAvaliacao || !Banco) return;

    estado.salvandoAvaliacao = true;
    try {
      const { estado: novoEstado } = await Banco.registrarRevisao(
        card,
        estado.disciplinaId,
        card.unidade,
        nota
      );
      estado.mapaFsrs[card.id] = novoEstado;
      atualizarProgressoVisual();

      if (estado.visao === "revisao") {
        const atual = estado.filaRevisao.shift();
        if (nota === 1 && atual) {
          estado.filaRevisao.push(atual);
        } else {
          estado.concluidosSessao += 1;
        }
        estado.revelado = false;
        limparStatusAnki();
      } else {
        const itens = obterItensAtuais();
        estado.revelado = false;
        if (estado.indiceAtual < itens.length - 1) {
          estado.indiceAtual += 1;
          limparStatusAnki();
        }
      }

      renderizarTela();
    } catch (erro) {
      console.error("Erro ao registrar avaliação FSRS:", erro);
    } finally {
      estado.salvandoAvaliacao = false;
    }
  }

  function criarSelosCard(card) {
    const st = estado.mapaFsrs[card.id];
    const nivel = FSRS ? FSRS.classificarDominio(st) : "novo";
    if (nivel === "novo") return null;

    const selos = document.createElement("div");
    selos.className = "bloco-selos";

    const selo = document.createElement("span");
    selo.className = nivel === "consolidado" ? "selo-status selo-consolidado" : "selo-status";
    selo.textContent = nivel === "consolidado" ? "CONSOLIDADO" : "APRENDENDO";
    selos.appendChild(selo);

    return selos;
  }

  function criarVersoCard(card) {
    const verso = document.createElement("div");
    verso.className = "bloco-explicacao";

    const rotulo = document.createElement("p");
    rotulo.className = "explicacao-titulo";
    rotulo.textContent = "RESPOSTA";

    const textoVerso = document.createElement("p");
    textoVerso.className = "explicacao-texto";
    textoVerso.textContent = card.verso;

    verso.append(rotulo, textoVerso);
    return verso;
  }

  function criarControlesResposta(card, classeExtra) {
    if (!estado.revelado) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = classeExtra ? `btn-acao-primaria ${classeExtra}` : "btn-acao-primaria";
      btn.textContent = "Mostrar resposta";
      btn.addEventListener("click", () => {
        estado.revelado = true;
        renderizarTela();
      });
      return btn;
    }

    const stAtual =
      estado.mapaFsrs[card.id] ||
      FSRS.criarEstadoInicial(card.id, estado.disciplinaId, card.unidade);
    const opcoes = FSRS.simularOpcoes(stAtual, Date.now());

    const grade = document.createElement("div");
    grade.className = classeExtra ? `grade-fsrs ${classeExtra}` : "grade-fsrs";
    grade.setAttribute("role", "group");
    grade.setAttribute("aria-label", "Avaliar lembrança do card");

    [1, 2, 3, 4].forEach((nota) => {
      const op = opcoes[nota];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = nota === 3 ? "btn-fsrs btn-fsrs-destaque" : "btn-fsrs";
      btn.dataset.nota = String(nota);

      const titulo = document.createElement("span");
      titulo.className = "fsrs-rotulo";
      titulo.textContent = op.rotulo;

      const intervalo = document.createElement("span");
      intervalo.className = "fsrs-intervalo";
      intervalo.textContent = op.rotuloIntervalo;

      btn.append(titulo, intervalo);
      btn.addEventListener("click", () => avaliarCardAtual(nota));
      grade.appendChild(btn);
    });

    return grade;
  }

  function renderizarRevisaoConcluida() {
    if (estado.telaCheia) {
      estado.telaCheia = false;
      document.body.classList.remove("cards-tela-cheia-ativa");
    }

    const caixa = document.createElement("article");
    caixa.className = "bloco-conteudo bloco-concluido";

    const titulo = document.createElement("h2");
    titulo.className = "concluido-titulo";
    titulo.textContent =
      estado.concluidosSessao > 0 ? "Revisão do dia concluída" : "Nenhuma revisão pendente hoje";

    const desc = document.createElement("p");
    desc.className = "subtitulo";
    desc.textContent =
      estado.concluidosSessao > 0
        ? `Você concluiu ${estado.concluidosSessao} revisão(ões) nesta sessão. Volte amanhã ou avance pelas unidades.`
        : "Todos os cards já iniciados estão em dia no FSRS. Explore as unidades para adicionar novos cards à sua fila.";

    const acoes = document.createElement("div");
    acoes.className = "hub-acoes";

    const btnUnid = document.createElement("button");
    btnUnid.type = "button";
    btnUnid.className = "btn-acao-primaria";
    btnUnid.textContent = "Explorar Unidade 1";
    btnUnid.addEventListener("click", () => {
      estado.visao = "unidades";
      estado.unidade = 1;
      estado.indiceAtual = 0;
      estado.revelado = false;
      atualizarControlesVisao();
      renderizarTela();
    });

    const linkEst = document.createElement("a");
    linkEst.className = "btn-acao-secundaria link-botao";
    linkEst.href = `estatisticas.html?${Tutoria.montarQueryEstudo(estado.semestreId, estado.disciplinaId)}`;
    linkEst.textContent = "Ver estatísticas FSRS";

    acoes.append(btnUnid, linkEst);
    caixa.append(titulo, desc, acoes);
    elArea.replaceChildren(caixa);
  }

  function renderizarTela() {
    const itens = obterItensAtuais();
    atualizarBotaoExportar();

    if (estado.visao === "revisao" && itens.length === 0) {
      renderizarRevisaoConcluida();
      return;
    }

    if (itens.length === 0) {
      if (estado.telaCheia) {
        estado.telaCheia = false;
        document.body.classList.remove("cards-tela-cheia-ativa");
      }
      Tutoria.mostrarAviso(elArea, `Ainda não há cards cadastrados para a Unidade ${estado.unidade}.`);
      return;
    }

    const card = obterCardAtual();
    if (estado.telaCheia) {
      renderizarCardTelaCheia(card, itens.length);
    } else {
      renderizarCard(card, itens.length);
    }
    Tutoria.renderizarMath(elArea);
  }

  function textoReferenciaCard(total) {
    if (estado.visao === "revisao") {
      return `Restantes: ${total}`;
    }
    return `${estado.indiceAtual + 1}/${total}`;
  }

  function renderizarCard(card, total) {
    const caixa = document.createElement("article");
    caixa.className = estado.revelado
      ? "bloco-conteudo bloco-card-minimizado bloco-card-revelado"
      : "bloco-conteudo bloco-card-minimizado";

    const btnTelaCheia = document.createElement("button");
    btnTelaCheia.type = "button";
    btnTelaCheia.className = "btn-tela-cheia";
    btnTelaCheia.setAttribute("aria-label", "Abrir em tela cheia");
    btnTelaCheia.title = "Tela cheia";
    btnTelaCheia.appendChild(criarIconeExpandir());
    btnTelaCheia.addEventListener("click", abrirTelaCheia);

    const cabecalho = document.createElement("div");
    cabecalho.className = "bloco-topo";

    const meta = document.createElement("span");
    meta.className = "bloco-meta";
    meta.textContent = textoReferenciaCard(total);

    cabecalho.appendChild(meta);

    const selos = criarSelosCard(card);
    if (selos) cabecalho.appendChild(selos);

    const corpo = document.createElement("div");
    corpo.className = "bloco-card-corpo";

    const frente = document.createElement("p");
    frente.className = "texto-principal";
    frente.textContent = card.frente;
    corpo.appendChild(frente);

    if (estado.revelado) {
      corpo.appendChild(criarVersoCard(card));
    }

    caixa.append(btnTelaCheia, cabecalho, corpo, criarControlesResposta(card));

    if (estado.visao === "unidades") {
      const nav = Tutoria.criarNavegacao(estado.indiceAtual, total, navegarPara);
      elArea.replaceChildren(caixa, nav);
    } else {
      elArea.replaceChildren(caixa);
    }
  }

  function renderizarCardTelaCheia(card, total) {
    const overlay = document.createElement("div");
    overlay.className = "tela-cheia-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Modo tela cheia de cards");

    const topo = document.createElement("header");
    topo.className = "tela-cheia-topo";

    const info = document.createElement("div");
    info.className = "tela-cheia-info";

    const meta = document.createElement("span");
    meta.className = "bloco-meta";
    meta.textContent = textoReferenciaCard(total);
    info.appendChild(meta);

    const selos = criarSelosCard(card);
    if (selos) info.appendChild(selos);

    const unidadeTitulo = document.createElement("span");
    unidadeTitulo.className = "tela-cheia-unidade";
    unidadeTitulo.textContent = `UNIDADE ${card.unidade}`;

    const btnSair = document.createElement("button");
    btnSair.type = "button";
    btnSair.className = "btn-tela-cheia btn-sair-tela-cheia";
    btnSair.setAttribute("aria-label", "Sair da tela cheia");
    btnSair.title = "Sair";
    btnSair.appendChild(criarIconeFechar());
    btnSair.addEventListener("click", fecharTelaCheia);

    topo.append(info, unidadeTitulo, btnSair);

    const corpo = document.createElement("div");
    corpo.className = "tela-cheia-corpo";

    const conteudo = document.createElement("div");
    conteudo.className = "tela-cheia-conteudo";

    const frente = document.createElement("p");
    frente.className = "texto-principal tela-cheia-frente";
    frente.textContent = card.frente;
    conteudo.appendChild(frente);

    if (estado.revelado) {
      conteudo.appendChild(criarVersoCard(card));
    }

    corpo.appendChild(conteudo);

    const rodape = document.createElement("footer");
    rodape.className = "tela-cheia-rodape";

    const controles = document.createElement("div");
    controles.className = "tela-cheia-controles";

    const acao = criarControlesResposta(card, "btn-tela-cheia-acao");
    controles.appendChild(acao);

    if (estado.visao === "unidades") {
      const nav = Tutoria.criarNavegacao(estado.indiceAtual, total, navegarPara);
      nav.classList.add("tela-cheia-nav");
      controles.appendChild(nav);
    }

    rodape.appendChild(controles);
    overlay.append(topo, corpo, rodape);
    elArea.replaceChildren(overlay);
  }

  iniciar();
})();
