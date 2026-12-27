(function () {
  const CHAVE_STORAGE = "tutoria_progresso_v1";
  const CHAVE_TEMA = "tutoria_tema_v1";
  const UNIDADES_PADRAO = [1, 2, 3];
  const META_DIARIA_PADRAO = 20;
  const TEMAS_DISPONIVEIS = ["grafite", "azul", "musgo", "ambar", "claro"];

  function lerTema() {
    try {
      const salvo = localStorage.getItem(CHAVE_TEMA);
      return TEMAS_DISPONIVEIS.includes(salvo) ? salvo : "grafite";
    } catch {
      return "grafite";
    }
  }

  function aplicarTema(temaId) {
    const valido = TEMAS_DISPONIVEIS.includes(temaId) ? temaId : "grafite";
    if (document.documentElement) {
      document.documentElement.dataset.tema = valido;
    }
    try {
      localStorage.setItem(CHAVE_TEMA, valido);
    } catch {
      // Ignora bloqueio de localStorage
    }
    return valido;
  }

  function objetoSeguro(valor) {
    return valor && typeof valor === "object" && !Array.isArray(valor) ? valor : {};
  }

  /* ===== Persistência local (localStorage) ===== */
  function lerProgresso() {
    try {
      const bruto = localStorage.getItem(CHAVE_STORAGE);
      if (!bruto) {
        return { quiz: {}, cards: {}, ankiExportados: {}, ankiDecks: {}, metasDiarias: {} };
      }
      const parsed = JSON.parse(bruto);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return { quiz: {}, cards: {}, ankiExportados: {}, ankiDecks: {}, metasDiarias: {} };
      }
      return {
        ...parsed,
        quiz: objetoSeguro(parsed.quiz),
        cards: objetoSeguro(parsed.cards),
        ankiExportados: objetoSeguro(parsed.ankiExportados),
        ankiDecks: objetoSeguro(parsed.ankiDecks),
        metasDiarias: objetoSeguro(parsed.metasDiarias)
      };
    } catch {
      return { quiz: {}, cards: {}, ankiExportados: {}, ankiDecks: {}, metasDiarias: {} };
    }
  }

  function obterMetaDiaria(disciplinaId) {
    const metas = lerProgresso().metasDiarias;
    const salvo = Number(metas[disciplinaId]);
    if (Number.isFinite(salvo) && salvo >= 5 && salvo <= 200) {
      return Math.round(salvo);
    }
    return META_DIARIA_PADRAO;
  }

  function salvarMetaDiaria(disciplinaId, valor) {
    const num = Math.round(Number(valor));
    const limpo = Number.isFinite(num) ? Math.min(200, Math.max(5, num)) : META_DIARIA_PADRAO;
    if (disciplinaId) {
      salvarProgresso("metasDiarias", disciplinaId, limpo);
    }
    return limpo;
  }

  function salvarProgresso(tipo, id, valor) {
    try {
      const progresso = lerProgresso();
      if (!progresso[tipo] || typeof progresso[tipo] !== "object" || Array.isArray(progresso[tipo])) {
        progresso[tipo] = {};
      }
      progresso[tipo][id] = valor;
      localStorage.setItem(CHAVE_STORAGE, JSON.stringify(progresso));
    } catch {
      // Ignora caso o navegador bloqueie armazenamento local
    }
  }

  /* ===== Renderização do MathJax ===== */
  function renderizarMath(elemento) {
    if (!elemento) return;

    if (window.MathJax && window.MathJax.startup && window.MathJax.startup.promise) {
      window.MathJax.startup.promise
        .then(() => {
          if (window.MathJax.typesetClear) {
            window.MathJax.typesetClear([elemento]);
          }
          return window.MathJax.typesetPromise([elemento]);
        })
        .catch((erro) => console.error("Erro no MathJax:", erro));
      return;
    }

    const script = document.getElementById("MathJax-script");
    if (script) {
      script.addEventListener("load", () => renderizarMath(elemento), { once: true });
    }
  }

  /* ===== Parâmetros e navegação ===== */
  function obterParametrosEstudo() {
    const params = new URLSearchParams(window.location.search);
    return {
      semestreId: params.get("semestre") || "1",
      disciplinaId: params.get("disciplina") || ""
    };
  }

  function montarQueryEstudo(semestreId, disciplinaId) {
    return `semestre=${encodeURIComponent(semestreId)}&disciplina=${encodeURIComponent(disciplinaId)}`;
  }

  /* ===== Leitura do catálogo e arquivos de unidade ===== */
  async function carregarCatalogo() {
    const resp = await fetch("./data/disciplinas.json", { cache: "no-store" });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status} ao buscar ./data/disciplinas.json`);
    }
    return resp.json();
  }

  async function buscarDisciplina(semestreId, disciplinaId) {
    const resp = await fetch("./data/disciplinas.json", { cache: "no-store" });
    if (!resp.ok) return null;
    const catalogo = await resp.json();
    const semestre = catalogo[semestreId];
    return semestre?.disciplinas.find((d) => d.id === disciplinaId) || null;
  }

  async function carregarTituloDisciplina(semestreId, disciplinaId, elTitulo, sufixoTitulo) {
    try {
      const disc = await buscarDisciplina(semestreId, disciplinaId);
      const nome = disc ? disc.nome : disciplinaId;
      elTitulo.textContent = nome;
      document.title = sufixoTitulo ? `${nome} · ${sufixoTitulo} — Tutoria` : `${nome} — Tutoria`;
      return disc;
    } catch {
      elTitulo.textContent = disciplinaId;
      document.title = sufixoTitulo ? `${disciplinaId} · ${sufixoTitulo} — Tutoria` : `${disciplinaId} — Tutoria`;
      return null;
    }
  }

  async function buscarArquivoUnidade(semestreId, disciplinaId, unidadeNum, arquivo) {
    const url = `./data/semestre-${encodeURIComponent(semestreId)}/${encodeURIComponent(disciplinaId)}/unidade-${unidadeNum}/${arquivo}`;

    const resp = await fetch(url, { cache: "no-store" });
    if (resp.status === 404) return [];
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status} em ${url}`);
    }

    const texto = (await resp.text()).trim();
    if (!texto) return [];

    let dados;
    try {
      dados = JSON.parse(texto);
    } catch (erro) {
      throw new Error(`JSON inválido em ${url}: ${erro.message}`);
    }

    if (!Array.isArray(dados)) {
      throw new Error(`Formato inválido em ${url}: esperado um array []`);
    }

    return dados.map((item) => ({ ...item, unidade: unidadeNum }));
  }

  async function carregarCardsDisciplina(semestreId, disciplinaId) {
    const listas = await Promise.all(
      UNIDADES_PADRAO.map((u) =>
        buscarArquivoUnidade(semestreId, disciplinaId, u, "cards.json").catch(() => [])
      )
    );
    return {
      1: listas[0],
      2: listas[1],
      3: listas[2]
    };
  }

  async function carregarQuizzesDisciplina(semestreId, disciplinaId) {
    const listas = await Promise.all(
      UNIDADES_PADRAO.map((u) =>
        buscarArquivoUnidade(semestreId, disciplinaId, u, "quiz.json").catch(() => [])
      )
    );
    return {
      1: listas[0],
      2: listas[1],
      3: listas[2]
    };
  }

  function calcularProgressoQuizDisciplina(questoesPorUnidade, quizProgresso) {
    const mapa = objetoSeguro(quizProgresso);
    const todas = [];
    UNIDADES_PADRAO.forEach((u) => {
      if (Array.isArray(questoesPorUnidade?.[u])) {
        todas.push(...questoesPorUnidade[u]);
      }
    });
    const total = todas.length;
    const acertadas = total > 0
      ? todas.reduce((acc, q) => acc + (q && mapa[q.id] === true ? 1 : 0), 0)
      : 0;
    const porcentagem = total > 0 ? Math.round((acertadas / total) * 100) : 0;
    return { acertadas, total, porcentagem };
  }

  /* ===== Progresso hierárquico FSRS em 2 camadas (Consolidados + Aprendendo) ===== */
  function calcularProgressoFSRSLista(cards, mapaFsrs, agoraMs = Date.now()) {
    const mapa = objetoSeguro(mapaFsrs);
    const FSRS = window.TutoriaFSRS;
    const lista = Array.isArray(cards) ? cards : [];
    const total = lista.length;

    let consolidados = 0;
    let aprendendo = 0;
    let pendentes = 0;

    lista.forEach((card) => {
      if (!card) return;
      const st = mapa[card.id];
      const nivel = FSRS ? FSRS.classificarDominio(st) : (st ? "aprendendo" : "novo");
      if (nivel === "consolidado") consolidados += 1;
      else if (nivel === "aprendendo") aprendendo += 1;
      if (FSRS && FSRS.estaPendente(st, agoraMs)) pendentes += 1;
    });

    const iniciados = consolidados + aprendendo;
    const novos = Math.max(0, total - iniciados);
    const pctConsolidado = total > 0 ? Math.round((consolidados / total) * 100) : 0;
    const pctIniciado = total > 0 ? Math.round((iniciados / total) * 100) : 0;
    const pctAprendendo = Math.max(0, pctIniciado - pctConsolidado);

    return {
      novos,
      aprendendo,
      consolidados,
      iniciados,
      pendentes,
      total,
      pctConsolidado,
      pctIniciado,
      pctAprendendo
    };
  }

  function calcularProgressoFSRSDisciplina(cardsPorUnidade, mapaFsrs, agoraMs = Date.now()) {
    const unidades = {};
    const todos = [];

    UNIDADES_PADRAO.forEach((u) => {
      const lista = Array.isArray(cardsPorUnidade?.[u]) ? cardsPorUnidade[u] : [];
      unidades[u] = calcularProgressoFSRSLista(lista, mapaFsrs, agoraMs);
      todos.push(...lista);
    });

    return {
      geral: calcularProgressoFSRSLista(todos, mapaFsrs, agoraMs),
      unidades
    };
  }

  function calcularProgressoFSRSSemestre(listaCardsPorDisciplina, mapaFsrs, agoraMs = Date.now()) {
    const todos = [];
    (listaCardsPorDisciplina || []).forEach((cardsPorUnidade) => {
      UNIDADES_PADRAO.forEach((u) => {
        if (Array.isArray(cardsPorUnidade?.[u])) {
          todos.push(...cardsPorUnidade[u]);
        }
      });
    });
    return calcularProgressoFSRSLista(todos, mapaFsrs, agoraMs);
  }

  function criarBarraProgressoDupla({
    rotulo,
    consolidados,
    aprendendo,
    iniciados,
    total,
    pctConsolidado,
    pctIniciado,
    compacta = false,
    mostrarLegenda = false
  }) {
    const bloco = document.createElement("div");
    bloco.className = compacta ? "progresso-bloco progresso-bloco-compacto" : "progresso-bloco";

    const cabecalho = document.createElement("div");
    cabecalho.className = "progresso-cabecalho";

    const elRotulo = document.createElement("span");
    elRotulo.className = "progresso-rotulo";
    elRotulo.textContent = rotulo;

    const elValor = document.createElement("span");
    elValor.className = "progresso-valor";
    elValor.textContent = compacta
      ? `${pctConsolidado}% · ${iniciados}/${total}`
      : `${pctConsolidado}% · ${consolidados}/${total}`;

    cabecalho.append(elRotulo, elValor);

    const trilha = document.createElement("div");
    trilha.className = "progresso-trilha progresso-trilha-dupla";
    trilha.setAttribute("role", "progressbar");
    trilha.setAttribute(
      "aria-label",
      `${rotulo}: ${consolidados} consolidados (${pctConsolidado}%), ${aprendendo} aprendendo, de ${total} cards`
    );
    trilha.setAttribute("aria-valuemin", "0");
    trilha.setAttribute("aria-valuemax", "100");
    trilha.setAttribute("aria-valuenow", String(pctConsolidado));

    const camadaAprendendo = document.createElement("span");
    camadaAprendendo.className = "progresso-camada-aprendendo";
    camadaAprendendo.style.width = `${pctIniciado}%`;

    const camadaConsolidado = document.createElement("span");
    camadaConsolidado.className = "progresso-camada-consolidado";
    camadaConsolidado.style.width = `${pctConsolidado}%`;

    trilha.append(camadaAprendendo, camadaConsolidado);
    bloco.append(cabecalho, trilha);

    if (mostrarLegenda) {
      const legenda = document.createElement("div");
      legenda.className = "progresso-legenda";

      const itemCons = document.createElement("span");
      itemCons.className = "progresso-legenda-item";
      const amostraCons = document.createElement("span");
      amostraCons.className = "progresso-amostra progresso-amostra-consolidado";
      amostraCons.setAttribute("aria-hidden", "true");
      const txtCons = document.createElement("span");
      txtCons.textContent = `Consolidados: ${consolidados}`;
      itemCons.append(amostraCons, txtCons);

      const itemApr = document.createElement("span");
      itemApr.className = "progresso-legenda-item";
      const amostraApr = document.createElement("span");
      amostraApr.className = "progresso-amostra progresso-amostra-aprendendo";
      amostraApr.setAttribute("aria-hidden", "true");
      const txtApr = document.createElement("span");
      txtApr.textContent = `Aprendendo: ${aprendendo}`;
      itemApr.append(amostraApr, txtApr);

      legenda.append(itemCons, itemApr);
      bloco.appendChild(legenda);
    }

    return bloco;
  }

  /* ===== Progresso hierárquico (somente cards revisados) ===== */
  function calcularProgressoLista(cards, mapaRevisados) {
    const mapa = objetoSeguro(mapaRevisados);
    const total = Array.isArray(cards) ? cards.length : 0;
    const revisados = total > 0
      ? cards.reduce((acc, card) => acc + (card && mapa[card.id] === true ? 1 : 0), 0)
      : 0;
    const porcentagem = total > 0 ? Math.round((revisados / total) * 100) : 0;
    return { revisados, total, porcentagem };
  }

  function calcularProgressoDisciplina(cardsPorUnidade, mapaRevisados) {
    const unidades = {};
    const todos = [];

    UNIDADES_PADRAO.forEach((u) => {
      const lista = Array.isArray(cardsPorUnidade?.[u]) ? cardsPorUnidade[u] : [];
      unidades[u] = calcularProgressoLista(lista, mapaRevisados);
      todos.push(...lista);
    });

    return {
      geral: calcularProgressoLista(todos, mapaRevisados),
      unidades
    };
  }

  function calcularProgressoSemestre(listaCardsPorDisciplina, mapaRevisados) {
    const todos = [];
    (listaCardsPorDisciplina || []).forEach((cardsPorUnidade) => {
      UNIDADES_PADRAO.forEach((u) => {
        if (Array.isArray(cardsPorUnidade?.[u])) {
          todos.push(...cardsPorUnidade[u]);
        }
      });
    });
    return calcularProgressoLista(todos, mapaRevisados);
  }

  function criarBarraProgresso({ rotulo, revisados, total, porcentagem, compacta = false }) {
    const bloco = document.createElement("div");
    bloco.className = compacta ? "progresso-bloco progresso-bloco-compacto" : "progresso-bloco";

    const cabecalho = document.createElement("div");
    cabecalho.className = "progresso-cabecalho";

    const elRotulo = document.createElement("span");
    elRotulo.className = "progresso-rotulo";
    elRotulo.textContent = rotulo;

    const elValor = document.createElement("span");
    elValor.className = "progresso-valor";
    elValor.textContent = `${porcentagem}% · ${revisados}/${total}`;

    cabecalho.append(elRotulo, elValor);

    const trilha = document.createElement("div");
    trilha.className = "progresso-trilha";
    trilha.setAttribute("role", "progressbar");
    trilha.setAttribute("aria-label", `${rotulo}: ${porcentagem}% (${revisados} de ${total} cards)`);
    trilha.setAttribute("aria-valuemin", "0");
    trilha.setAttribute("aria-valuemax", "100");
    trilha.setAttribute("aria-valuenow", String(porcentagem));

    const preenchimento = document.createElement("span");
    preenchimento.className = "progresso-preenchimento";
    preenchimento.style.width = `${porcentagem}%`;

    trilha.appendChild(preenchimento);
    bloco.append(cabecalho, trilha);
    return bloco;
  }

  /* ===== Utilidades ===== */
  function embaralhar(itens) {
    const copia = itens.slice();
    for (let i = copia.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const temp = copia[i];
      copia[i] = copia[j];
      copia[j] = temp;
    }
    return copia;
  }

  function formatarUnidades(unidades) {
    const ordenadas = unidades.slice().sort((a, b) => a - b);
    if (ordenadas.length === 0) return "";
    if (ordenadas.length === 1) return `a Unidade ${ordenadas[0]}`;
    if (ordenadas.length === 2) return `as Unidades ${ordenadas[0]} e ${ordenadas[1]}`;
    return `as Unidades ${ordenadas.slice(0, -1).join(", ")} e ${ordenadas[ordenadas.length - 1]}`;
  }

  function mostrarAviso(container, mensagem) {
    const p = document.createElement("p");
    p.className = "estado-aviso";
    p.textContent = mensagem;
    container.replaceChildren(p);
  }

  function criarNavegacao(indiceAtual, total, aoNavegar) {
    const nav = document.createElement("div");
    nav.className = "nav-itens";

    const btnAnt = document.createElement("button");
    btnAnt.type = "button";
    btnAnt.className = "btn-nav";
    btnAnt.textContent = "Anterior";
    btnAnt.disabled = indiceAtual <= 0;
    btnAnt.addEventListener("click", () => {
      if (indiceAtual > 0) aoNavegar(indiceAtual - 1);
    });

    const btnProx = document.createElement("button");
    btnProx.type = "button";
    btnProx.className = "btn-nav";
    btnProx.textContent = "Próximo";
    btnProx.disabled = indiceAtual >= total - 1;
    btnProx.addEventListener("click", () => {
      if (indiceAtual < total - 1) aoNavegar(indiceAtual + 1);
    });

    nav.append(btnAnt, btnProx);
    return nav;
  }

  function calcularPlanoDiario({ metaDiaria, cards, mapaFsrs, revlog, agoraMs = Date.now() }) {
    const MS_DIA = 24 * 60 * 60 * 1000;
    const meta = Math.min(200, Math.max(5, Math.round(Number(metaDiaria) || META_DIARIA_PADRAO)));
    const prog = calcularProgressoFSRSLista(cards, mapaFsrs, agoraMs);

    const inicioHoje = new Date(agoraMs);
    inicioHoje.setHours(0, 0, 0, 0);
    const hojeMs = inicioHoje.getTime();

    const idsNoEscopo = new Set((cards || []).map((c) => c.id));
    const feitosHojeSet = new Set();
    (revlog || []).forEach((log) => {
      if (
        log &&
        typeof log.timestamp === "number" &&
        log.timestamp >= hojeMs &&
        (idsNoEscopo.size === 0 || idsNoEscopo.has(log.cardId))
      ) {
        feitosHojeSet.add(log.cardId);
      }
    });

    const feitosHoje = feitosHojeSet.size;
    const restanteHoje = Math.max(0, meta - feitosHoje);
    const pendentesHoje = Math.min(prog.pendentes, restanteHoje);
    const novosHoje = Math.min(prog.novos, Math.max(0, restanteHoje - pendentesHoje));
    const pctMetaHoje = meta > 0 ? Math.min(100, Math.round((feitosHoje / meta) * 100)) : 0;

    // Ritmo sustentável de novos/dia (40% da meta diária na média, pois revisões crescem junto)
    const ritmoNovosDia = Math.max(1, Math.round(meta * 0.4));
    const concluido = prog.total > 0 && prog.consolidados === prog.total;

    let diasVerTodos = 0;
    let diasConsolidar = 0;

    if (prog.novos > 0) {
      diasVerTodos = Math.ceil(prog.novos / ritmoNovosDia);
      diasConsolidar = diasVerTodos + 18;
    } else if (prog.aprendendo > 0) {
      diasVerTodos = 0;
      diasConsolidar = 14;
    }

    return {
      metaDiaria: meta,
      feitosHoje,
      pendentesHoje,
      novosHoje,
      pendentesTotal: prog.pendentes,
      novosTotal: prog.novos,
      consolidados: prog.consolidados,
      aprendendo: prog.aprendendo,
      total: prog.total,
      pctConsolidado: prog.pctConsolidado,
      pctIniciado: prog.pctIniciado,
      pctAprendendo: prog.pctAprendendo,
      pctMetaHoje,
      ritmoNovosDia,
      diasVerTodos,
      dataVerTodos: diasVerTodos > 0 ? agoraMs + diasVerTodos * MS_DIA : null,
      diasConsolidar,
      dataConsolidar: diasConsolidar > 0 ? agoraMs + diasConsolidar * MS_DIA : null,
      concluido
    };
  }

  function calcularPlanoDisciplina({ metaDiaria, cardsPorUnidade, mapaFsrs, revlog, agoraMs = Date.now() }) {
    const MS_DIA = 24 * 60 * 60 * 1000;
    const todosCards = [];
    UNIDADES_PADRAO.forEach((u) => {
      if (Array.isArray(cardsPorUnidade?.[u])) {
        todosCards.push(...cardsPorUnidade[u]);
      }
    });

    const geral = calcularPlanoDiario({
      metaDiaria,
      cards: todosCards,
      mapaFsrs,
      revlog,
      agoraMs
    });

    const ritmo = geral.ritmoNovosDia;
    const unidades = {};
    let diaOffset = 0;

    UNIDADES_PADRAO.forEach((u) => {
      const lista = Array.isArray(cardsPorUnidade?.[u]) ? cardsPorUnidade[u] : [];
      const prog = calcularProgressoFSRSLista(lista, mapaFsrs, agoraMs);
      const diasPropriosNovos = prog.novos > 0 ? Math.ceil(prog.novos / ritmo) : 0;
      const inicioDia = diaOffset;
      const fimNovosDia = diaOffset + diasPropriosNovos;
      const concluida = prog.total > 0 && prog.consolidados === prog.total;

      let diasConsolidar = 0;
      if (prog.total > 0 && !concluida) {
        diasConsolidar = prog.novos > 0 ? fimNovosDia + 18 : 14;
      }

      unidades[u] = {
        unidade: u,
        ...prog,
        inicioDia,
        diasPropriosNovos,
        diasVerTodos: prog.novos > 0 ? fimNovosDia : 0,
        dataVerTodos: prog.novos > 0 ? agoraMs + fimNovosDia * MS_DIA : null,
        diasConsolidar,
        dataConsolidar: diasConsolidar > 0 ? agoraMs + diasConsolidar * MS_DIA : null,
        concluida
      };

      diaOffset = fimNovosDia;
    });

    return { geral, unidades };
  }

  function gerarSerieProjecaoPlano({
    total,
    consolidados,
    aprendendo,
    novos,
    ritmoNovosDia,
    inicioDia = 0,
    diasConsolidar = 0
  }) {
    if (!total || total <= 0) return [];

    const ritmo = Math.max(1, ritmoNovosDia || 1);
    const iniciadosBase = consolidados + aprendendo;
    const horizonte = Math.max(14, diasConsolidar || 0);
    const pontos = [];

    for (let dia = 0; dia <= horizonte; dia += 1) {
      const diasAtivosNovos = Math.max(0, dia - inicioDia);
      const novosVistos = Math.min(novos, diasAtivosNovos * ritmo);
      const vistos = Math.min(total, iniciadosBase + novosVistos);

      const consDeAprendendo = aprendendo > 0 ? aprendendo * Math.min(1, dia / 14) : 0;
      const diasPosJanela = Math.max(0, dia - inicioDia - 18);
      const consDeNovos = Math.min(novos, diasPosJanela * ritmo);
      const cons = Math.min(total, consolidados + consDeAprendendo + consDeNovos);

      pontos.push({
        dia,
        vistos,
        consolidados: cons,
        pctVistos: Math.min(100, (vistos / total) * 100),
        pctConsolidados: Math.min(100, (cons / total) * 100)
      });
    }

    return pontos;
  }

  /* ===== Registro do Service Worker (PWA) ===== */
  function registrarServiceWorker() {
    if (!("serviceWorker" in navigator)) return;

    const registrar = () => {
      navigator.serviceWorker.register("./sw.js").catch((erro) => {
        console.error("Erro ao registrar Service Worker:", erro);
      });
    };

    if (document.readyState === "complete") {
      registrar();
    } else {
      window.addEventListener("load", registrar, { once: true });
    }
  }

  window.Tutoria = {
    CHAVE_STORAGE,
    CHAVE_TEMA,
    UNIDADES_PADRAO,
    META_DIARIA_PADRAO,
    TEMAS_DISPONIVEIS,
    lerTema,
    aplicarTema,
    lerProgresso,
    salvarProgresso,
    obterMetaDiaria,
    salvarMetaDiaria,
    renderizarMath,
    obterParametrosEstudo,
    montarQueryEstudo,
    carregarCatalogo,
    buscarDisciplina,
    carregarTituloDisciplina,
    buscarArquivoUnidade,
    carregarCardsDisciplina,
    carregarQuizzesDisciplina,
    calcularProgressoQuizDisciplina,
    calcularProgressoLista,
    calcularProgressoDisciplina,
    calcularProgressoSemestre,
    calcularProgressoFSRSLista,
    calcularProgressoFSRSDisciplina,
    calcularProgressoFSRSSemestre,
    calcularPlanoDiario,
    calcularPlanoDisciplina,
    gerarSerieProjecaoPlano,
    criarBarraProgresso,
    criarBarraProgressoDupla,
    embaralhar,
    formatarUnidades,
    mostrarAviso,
    criarNavegacao,
    registrarServiceWorker
  };

  aplicarTema(lerTema());
  registrarServiceWorker();
})();
