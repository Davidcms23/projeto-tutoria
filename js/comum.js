(function () {
  const CHAVE_STORAGE = "tutoria_progresso_v1";
  const CHAVE_TEMA = "tutoria_tema_v1";
  const CHAVE_SEMESTRE = "tutoria_semestre_v1";
  const UNIDADES_PADRAO = [1, 2, 3];
  const META_NOVOS_PADRAO = 10;
  const META_DIARIA_PADRAO = META_NOVOS_PADRAO;
  const TEMAS_DISPONIVEIS = ["grafite", "azul", "musgo", "claro", "celeste", "rosa"];
  const COR_BARRA_TEMA = {
    grafite: "#0a0a0b",
    azul: "#090e18",
    musgo: "#08100d",
    claro: "#e7e5dd",
    celeste: "#2563eb",
    rosa: "#db2777"
  };
  const SEMESTRES_DISPONIVEIS = ["1", "2"];
  const PRIOR_NOTAS = [0.8, 1.2, 4.8, 1.2]; // Dirichlet prior (10% Errei, 15% Difícil, 60% Bom, 15% Fácil)

  const DISCIPLINAS_META = {
    algoritmos: {
      nomeCurto: "Algoritmos",
      sigla: "ALG",
      aliases: ["alg", "apc", "algoritmo", "algoritmos", "programacao", "prog"]
    },
    "estatistica-descritiva": {
      nomeCurto: "Estatística",
      sigla: "EST",
      aliases: ["est", "estat", "estatistica", "descritiva", "ed"]
    },
    "orientacao-profissional": {
      nomeCurto: "OPS",
      sigla: "OPS",
      aliases: ["ops", "orientacao", "profissional", "social"]
    },
    "calculo-1": {
      nomeCurto: "Cálculo I",
      sigla: "C1",
      aliases: ["cal 1", "cal1", "c1", "calc 1", "calc1", "calculo 1", "calculo1", "cauculo 1", "cauculo1", "calculo i", "cal i", "cal"]
    },
    "geometria-analitica": {
      nomeCurto: "GAV",
      sigla: "GAV",
      aliases: ["gav", "ga", "geo", "geometria", "analitica", "vetorial"]
    },
    "linguagens-programacao": {
      nomeCurto: "Linguagens",
      sigla: "LP",
      aliases: ["lp", "ling", "linguagem", "linguagens"]
    },
    "probabilidade-1": {
      nomeCurto: "Probabilidade I",
      sigla: "P1",
      aliases: ["prob 1", "prob1", "p1", "prob", "probabilidade", "probabilidade 1", "probabilidade i"]
    },
    "algebra-linear": {
      nomeCurto: "Álgebra Linear",
      sigla: "AL",
      aliases: ["alglin", "al", "alg lin", "algebra", "linear", "algebra linear"]
    },
    "calculo-2": {
      nomeCurto: "Cálculo II",
      sigla: "C2",
      aliases: ["cal 2", "cal2", "c2", "calc 2", "calc2", "calculo 2", "calculo2", "cauculo 2", "cauculo2", "calculo ii", "cal ii"]
    }
  };

  function obterMetaDisciplina(disciplinaId, nomeFallback = "") {
    const meta = DISCIPLINAS_META[disciplinaId];
    if (meta) return meta;
    const limpo = String(nomeFallback || disciplinaId || "").replace(/\u00A0/g, " ").trim();
    return {
      nomeCurto: limpo || disciplinaId,
      sigla: (limpo || disciplinaId).slice(0, 3).toUpperCase(),
      aliases: [normalizarBusca(limpo), normalizarBusca(disciplinaId)].filter(Boolean)
    };
  }

  function distanciaEdicao(a, b) {
    const m = a.length;
    const n = b.length;
    if (m === 0) return n;
    if (n === 0) return m;
    const prev = new Array(n + 1);
    const curr = new Array(n + 1);
    for (let j = 0; j <= n; j += 1) prev[j] = j;
    for (let i = 1; i <= m; i += 1) {
      curr[0] = i;
      for (let j = 1; j <= n; j += 1) {
        const custo = a[i - 1] === b[j - 1] ? 0 : 1;
        curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + custo);
      }
      for (let j = 0; j <= n; j += 1) prev[j] = curr[j];
    }
    return prev[n];
  }

  function interpretarConsultaBusca(termoBruto, catalogo, semestreAtivo) {
    const limpo = normalizarBusca(termoBruto)
      .replace(/[-_./]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    if (!limpo) {
      return { disciplinas: [], unidade: null, cardNum: null, pedeCards: false, textoLivre: "" };
    }

    let trabalho = limpo;
    let unidade = null;
    let cardNum = null;
    let pedeCards = false;

    // 1. Extrai unidade (u1, u2, u3, unid 2, unidade 3)
    const mUnid = trabalho.match(/(?:^|\s)(?:unidade|unid|und|u)\s*([123])(?=\s|$)/);
    if (mUnid) {
      unidade = Number(mUnid[1]);
      pedeCards = true;
      trabalho = trabalho.replace(mUnid[0], " ").replace(/\s+/g, " ").trim();
    }

    // 2. Extrai número do card (card 2, crd 3, cd 4, cartao 5, #2) ou intenção genérica de cards ("cal card", "cal crd")
    const mCardExplicit = trabalho.match(/(?:^|\s)(?:cards?|crd|cd|cartao|#)\s*(\d+)(?=\s|$)/);
    if (mCardExplicit) {
      cardNum = Number(mCardExplicit[1]);
      pedeCards = true;
      trabalho = trabalho.replace(mCardExplicit[0], " ").replace(/\s+/g, " ").trim();
    } else {
      const mCardCurto = trabalho.match(/\s+c\s*(\d+)$/);
      if (mCardCurto) {
        cardNum = Number(mCardCurto[1]);
        pedeCards = true;
        trabalho = trabalho.slice(0, mCardCurto.index).trim();
      } else {
        const mCardPalavra = trabalho.match(/(?:^|\s)(?:cards?|crd|cd|cartao)(?=\s|$)/);
        if (mCardPalavra) {
          pedeCards = true;
          trabalho = trabalho.replace(mCardPalavra[0], " ").replace(/\s+/g, " ").trim();
        }
      }
    }

    // Extrai possível número de disciplina na consulta (1 ou 2)
    const mNumDisc = trabalho.match(/(?:^|\s|(?<=[a-z]))([12])(?=\s|$)/);
    const numDiscConsulta = mNumDisc ? mNumDisc[1] : null;
    const baseSemNum = trabalho.replace(/(?:^|\s)[12](?=\s|$)/g, " ").replace(/\s+/g, " ").trim();

    const resultados = [];
    Object.keys(catalogo || {}).forEach((semId) => {
      const sem = catalogo[semId];
      (sem?.disciplinas || []).forEach((disc) => {
        const meta = obterMetaDisciplina(disc.id, disc.nome);
        const nomeNorm = normalizarBusca(disc.nome.replace(/\u00A0/g, " "));
        const curtoNorm = normalizarBusca(meta.nomeCurto);
        const aliases = [curtoNorm, nomeNorm, ...meta.aliases.map((a) => normalizarBusca(a))];

        // Se a disciplina tem 1 ou 2 no ID e o usuário digitou explicitamente o número oposto, ignora
        const numId = disc.id.endsWith("-1") ? "1" : (disc.id.endsWith("-2") ? "2" : null);
        if (numDiscConsulta && numId && numId !== numDiscConsulta) return;

        let melhor = 0;

        for (const alias of aliases) {
          if (!alias || !trabalho) continue;
          if (alias === trabalho) {
            melhor = Math.max(melhor, 100);
          } else if (alias.startsWith(trabalho) || trabalho.startsWith(alias)) {
            melhor = Math.max(melhor, 86);
          } else if (alias.includes(trabalho)) {
            melhor = Math.max(melhor, 76);
          } else {
            // Fuzzy por distância de edição (ex.: "cauculo 1" -> "calculo 1", "algeba" -> "algebra")
            const aliasSemNum = alias.replace(/(?:^|\s)[12](?=\s|$)/g, " ").trim();
            const alvo = baseSemNum || trabalho;
            if (alvo.length >= 3 && aliasSemNum.length >= 3) {
              const dist = distanciaEdicao(alvo, aliasSemNum);
              const limiar = alvo.length <= 4 ? 1 : 2;
              if (dist <= limiar) {
                melhor = Math.max(melhor, 74 - dist * 4);
              } else {
                // Compara contra a primeira palavra do alias (ex.: "cauculo" vs "calculo")
                const primAlias = aliasSemNum.split(" ")[0];
                const primAlvo = alvo.split(" ")[0];
                if (primAlvo.length >= 4 && primAlias.length >= 4) {
                  const dPrim = distanciaEdicao(primAlvo, primAlias);
                  if (dPrim <= 2) {
                    melhor = Math.max(melhor, 68 - dPrim * 4);
                  }
                }
              }
            }
          }
        }

        if (melhor > 0) {
          const bloqueada = String(semId) !== String(semestreAtivo);
          resultados.push({
            disc,
            semestreId: String(semId),
            nomeCurto: meta.nomeCurto,
            sigla: meta.sigla,
            bloqueada,
            score: melhor + (bloqueada ? 0 : 3)
          });
        }
      });
    });

    // Ordena por relevância e, no empate, em ordem natural (S1 antes de S2 / nome curto)
    resultados.sort((a, b) => (b.score - a.score) || a.semestreId.localeCompare(b.semestreId) || a.nomeCurto.localeCompare(b.nomeCurto, "pt-BR"));

    return {
      disciplinas: resultados,
      unidade,
      cardNum,
      pedeCards,
      textoLivre: trabalho
    };
  }

  function lerSemestreAtivo() {
    try {
      const salvo = localStorage.getItem(CHAVE_SEMESTRE);
      return SEMESTRES_DISPONIVEIS.includes(salvo) ? salvo : "1";
    } catch {
      return "1";
    }
  }

  function salvarSemestreAtivo(semId) {
    const valido = SEMESTRES_DISPONIVEIS.includes(String(semId)) ? String(semId) : "1";
    try {
      localStorage.setItem(CHAVE_SEMESTRE, valido);
    } catch {
      // Ignora bloqueio de localStorage
    }
    return valido;
  }

  function normalizarBusca(texto) {
    return String(texto || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();
  }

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
    const metaCor = document.querySelector('meta[name="theme-color"]');
    if (metaCor && COR_BARRA_TEMA[valido]) {
      metaCor.setAttribute("content", COR_BARRA_TEMA[valido]);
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
        return { quiz: {}, cards: {}, ankiExportados: {}, ankiDecks: {}, metasDiarias: {}, metasNovos: {}, notas: {} };
      }
      const parsed = JSON.parse(bruto);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return { quiz: {}, cards: {}, ankiExportados: {}, ankiDecks: {}, metasDiarias: {}, metasNovos: {}, notas: {} };
      }
      return {
        ...parsed,
        quiz: objetoSeguro(parsed.quiz),
        cards: objetoSeguro(parsed.cards),
        ankiExportados: objetoSeguro(parsed.ankiExportados),
        ankiDecks: objetoSeguro(parsed.ankiDecks),
        metasDiarias: objetoSeguro(parsed.metasDiarias),
        metasNovos: objetoSeguro(parsed.metasNovos),
        notas: objetoSeguro(parsed.notas)
      };
    } catch {
      return { quiz: {}, cards: {}, ankiExportados: {}, ankiDecks: {}, metasDiarias: {}, metasNovos: {}, notas: {} };
    }
  }

  function obterNotaCard(cardId) {
    if (!cardId) return "";
    const notas = lerProgresso().notas;
    return typeof notas[cardId] === "string" ? notas[cardId] : "";
  }

  function salvarNotaCard(cardId, texto) {
    if (!cardId) return "";
    const limpo = String(texto || "").trim();
    const dados = lerProgresso();
    if (limpo) {
      dados.notas[cardId] = limpo;
    } else {
      delete dados.notas[cardId];
    }
    try {
      localStorage.setItem(CHAVE_STORAGE, JSON.stringify(dados));
    } catch {
      // Ignora bloqueio de localStorage
    }
    return limpo;
  }

  function obterMetaNovos(disciplinaId) {
    const metas = lerProgresso().metasNovos;
    const salvo = Number(metas[disciplinaId]);
    if (Number.isFinite(salvo) && salvo >= 1 && salvo <= 100) {
      return Math.round(salvo);
    }
    return META_NOVOS_PADRAO;
  }

  function salvarMetaNovos(disciplinaId, valor) {
    const num = Math.round(Number(valor));
    const limpo = Number.isFinite(num) ? Math.min(100, Math.max(1, num)) : META_NOVOS_PADRAO;
    if (disciplinaId) {
      salvarProgresso("metasNovos", disciplinaId, limpo);
    }
    return limpo;
  }

  function obterMetaDiaria(disciplinaId) {
    return obterMetaNovos(disciplinaId);
  }

  function salvarMetaDiaria(disciplinaId, valor) {
    return salvarMetaNovos(disciplinaId, valor);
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

  /* ===== Popover de detalhes das porcentagens da barra HUD ===== */
  function fecharModalSimples(idOverlay) {
    const ov = document.getElementById(idOverlay);
    if (!ov || ov.hidden) return;
    ov.hidden = true;
    ov.replaceChildren();
    const outroAberto = ["overlay-sessao", "overlay-busca", "overlay-wiki", "overlay-grafico-fs", "overlay-personalizado"]
      .some((id) => {
        if (id === idOverlay) return false;
        const el = document.getElementById(id);
        return Boolean(el && !el.hidden);
      });
    if (!outroAberto) {
      document.body.classList.remove("cards-tela-cheia-ativa");
    }
  }

  function abrirDetalheHud({ titulo, consolidados, aprendendo, total, pctConsolidado, pctIniciado }) {
    const ov = document.getElementById("overlay-modal-ui");
    if (!ov) return;
    const Icones = window.TutoriaIcones;

    const novos = Math.max(0, total - consolidados - aprendendo);
    const pctApr = total > 0 ? Math.max(0, pctIniciado - pctConsolidado) : 0;
    const pctNovos = total > 0 ? Math.max(0, 100 - pctIniciado) : 100;

    const backdrop = document.createElement("div");
    backdrop.className = "sheet-backdrop";
    backdrop.addEventListener("click", () => fecharModalSimples("overlay-modal-ui"));

    const painel = document.createElement("div");
    painel.className = "sheet-painel modal-detalhe-hud";
    painel.setAttribute("role", "dialog");
    painel.setAttribute("aria-modal", "true");
    painel.setAttribute("aria-label", `Detalhes de ${titulo || "Domínio"}`);

    const topo = document.createElement("div");
    topo.className = "sheet-topo";
    const h2 = document.createElement("h2");
    h2.textContent = titulo || "Domínio";
    const btnX = document.createElement("button");
    btnX.type = "button";
    btnX.className = "btn-icone-compacto";
    btnX.setAttribute("aria-label", "Fechar detalhes");
    if (Icones) btnX.appendChild(Icones.criar("x", "icone-ui"));
    btnX.addEventListener("click", () => fecharModalSimples("overlay-modal-ui"));
    topo.append(h2, btnX);

    const lista = document.createElement("div");
    lista.className = "hud-detalhe-lista";

    [
      { rotulo: "Consolidados (S ≥ 21d)", valor: `${consolidados} (${pctConsolidado}%)`, classe: "amostra-hud-cons" },
      { rotulo: "Aprendendo", valor: `${aprendendo} (${pctApr}%)`, classe: "amostra-hud-apr" },
      { rotulo: "Novos", valor: `${novos} (${pctNovos}%)`, classe: "amostra-hud-novos" },
      { rotulo: "Total de cards", valor: String(total), classe: "" }
    ].forEach((item) => {
      const row = document.createElement("div");
      row.className = "hud-detalhe-linha";

      const esq = document.createElement("span");
      esq.className = "hud-detalhe-rotulo";
      if (item.classe) {
        const dot = document.createElement("span");
        dot.className = `hud-detalhe-amostra ${item.classe}`;
        esq.appendChild(dot);
      }
      const txt = document.createElement("span");
      txt.textContent = item.rotulo;
      esq.appendChild(txt);

      const dir = document.createElement("strong");
      dir.className = "hud-detalhe-valor";
      dir.textContent = item.valor;

      row.append(esq, dir);
      lista.appendChild(row);
    });

    painel.append(topo, lista);
    ov.replaceChildren(backdrop, painel);
    ov.hidden = false;
    document.body.classList.add("cards-tela-cheia-ativa");
  }

  /* ===== Barra estilo HUD de jogo (números internos + clique para porcentagens) ===== */
  function criarBarraHud({
    titulo = "",
    nomeDetalhe = "",
    consolidados = 0,
    aprendendo = 0,
    total = 0,
    pctConsolidado = 0,
    pctIniciado = 0,
    destaqueGeral = false
  }) {
    const wrap = document.createElement("div");
    wrap.className = destaqueGeral ? "hud-barra hud-barra-geral" : "hud-barra hud-barra-disciplina";

    if (destaqueGeral && titulo) {
      const elTitulo = document.createElement("h2");
      elTitulo.className = "titulo-secao";
      elTitulo.textContent = titulo;
      wrap.appendChild(elTitulo);
    }

    const trilha = document.createElement("button");
    trilha.type = "button";
    trilha.className = destaqueGeral
      ? "hud-trilha hud-trilha-geral hud-trilha-interativa"
      : "hud-trilha hud-trilha-disciplina hud-trilha-interativa";
    trilha.setAttribute(
      "aria-label",
      `${nomeDetalhe || titulo || "Domínio"}: ${consolidados} consolidados (${pctConsolidado}%), ${aprendendo} aprendendo, de ${total} cards. Toque para detalhes.`
    );

    const camApr = document.createElement("span");
    camApr.className = "hud-camada-aprendendo";
    camApr.style.width = `${pctIniciado}%`;
    if (aprendendo > 0 && (pctIniciado - pctConsolidado) >= 9 && pctIniciado <= 85) {
      const numApr = document.createElement("span");
      numApr.className = "hud-num-interno hud-num-aprendendo";
      numApr.textContent = String(aprendendo);
      camApr.appendChild(numApr);
    }

    const camCons = document.createElement("span");
    camCons.className = "hud-camada-consolidado";
    camCons.style.width = `${pctConsolidado}%`;
    if (consolidados > 0 && pctConsolidado >= 9 && pctConsolidado <= 85) {
      const numCons = document.createElement("span");
      numCons.className = "hud-num-interno hud-num-consolidado";
      numCons.textContent = String(consolidados);
      camCons.appendChild(numCons);
    }

    const marcas = document.createElement("span");
    marcas.className = "hud-marcas";
    marcas.setAttribute("aria-hidden", "true");

    const numTotal = document.createElement("span");
    numTotal.className = pctConsolidado >= 88
      ? "hud-num-total hud-num-total-sobre-acento"
      : "hud-num-total";
    numTotal.textContent = String(total);

    trilha.append(camApr, camCons, marcas, numTotal);

    trilha.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      abrirDetalheHud({
        titulo: nomeDetalhe || titulo || "Domínio",
        consolidados,
        aprendendo,
        total,
        pctConsolidado,
        pctIniciado
      });
    });

    wrap.appendChild(trilha);
    return wrap;
  }

  /* ===== Seletor suave customizado (substitui <select> quadrado do navegador) ===== */
  function criarSeletorSuave({ id = "", ariaLabel = "Selecionar opção", tituloModal = "Selecionar", aoMudar = null }) {
    const Icones = window.TutoriaIcones;
    let opcoesAtuais = [];
    let valorAtual = "";

    const btn = document.createElement("button");
    btn.type = "button";
    if (id) btn.id = id;
    btn.className = "seletor-suave-btn";
    btn.setAttribute("aria-label", ariaLabel);
    btn.setAttribute("aria-haspopup", "listbox");

    const spanTxt = document.createElement("span");
    spanTxt.className = "seletor-suave-texto";
    spanTxt.textContent = "...";

    btn.append(spanTxt);
    if (Icones) btn.appendChild(Icones.criar("chevron-down", "icone-ui-sm seletor-suave-seta"));

    function atualizarTexto() {
      const enc = opcoesAtuais.find((o) => String(o.value) === String(valorAtual));
      spanTxt.textContent = enc ? enc.label : (opcoesAtuais[0]?.label || "—");
      btn.dataset.valor = String(valorAtual);
    }

    function abrirLista() {
      const ov = document.getElementById("overlay-modal-ui");
      if (!ov || opcoesAtuais.length === 0) return;

      const backdrop = document.createElement("div");
      backdrop.className = "sheet-backdrop";
      backdrop.addEventListener("click", () => fecharModalSimples("overlay-modal-ui"));

      const painel = document.createElement("div");
      painel.className = "sheet-painel modal-seletor-suave";
      painel.setAttribute("role", "dialog");
      painel.setAttribute("aria-modal", "true");
      painel.setAttribute("aria-label", tituloModal);

      const topo = document.createElement("div");
      topo.className = "sheet-topo";
      const h2 = document.createElement("h2");
      h2.textContent = tituloModal;
      const btnX = document.createElement("button");
      btnX.type = "button";
      btnX.className = "btn-icone-compacto";
      btnX.setAttribute("aria-label", "Fechar seletor");
      if (Icones) btnX.appendChild(Icones.criar("x", "icone-ui"));
      btnX.addEventListener("click", () => fecharModalSimples("overlay-modal-ui"));
      topo.append(h2, btnX);

      const lista = document.createElement("div");
      lista.className = "seletor-suave-lista";
      lista.setAttribute("role", "listbox");

      opcoesAtuais.forEach((op) => {
        const ativo = String(op.value) === String(valorAtual);
        const item = document.createElement("button");
        item.type = "button";
        item.className = ativo ? "seletor-suave-opcao ativo" : "seletor-suave-opcao";
        item.dataset.opcaoValor = String(op.value);
        item.setAttribute("role", "option");
        item.setAttribute("aria-selected", String(ativo));

        const lbl = document.createElement("span");
        lbl.textContent = op.label;
        item.appendChild(lbl);

        if (ativo && Icones) {
          item.appendChild(Icones.criar("check", "icone-ui-sm"));
        }

        item.addEventListener("click", () => {
          const mudou = String(valorAtual) !== String(op.value);
          valorAtual = String(op.value);
          atualizarTexto();
          fecharModalSimples("overlay-modal-ui");
          if (mudou && typeof aoMudar === "function") {
            aoMudar(valorAtual, op);
          }
        });

        lista.appendChild(item);
      });

      painel.append(topo, lista);
      ov.replaceChildren(backdrop, painel);
      ov.hidden = false;
      document.body.classList.add("cards-tela-cheia-ativa");
    }

    btn.addEventListener("click", abrirLista);

    return {
      el: btn,
      definirOpcoes(novasOpcoes, novoValor) {
        opcoesAtuais = Array.isArray(novasOpcoes) ? novasOpcoes : [];
        if (novoValor !== undefined) {
          valorAtual = String(novoValor);
        } else if (!opcoesAtuais.some((o) => String(o.value) === String(valorAtual))) {
          valorAtual = opcoesAtuais[0] ? String(opcoesAtuais[0].value) : "";
        }
        atualizarTexto();
      },
      obterValor() {
        return valorAtual;
      },
      obterRotuloAtual() {
        const enc = opcoesAtuais.find((o) => String(o.value) === String(valorAtual));
        return enc ? enc.label : "";
      },
      definirValor(val) {
        valorAtual = String(val);
        atualizarTexto();
      }
    };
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

  function criarBarraProgresso({ rotulo, revisados, total, porcentagem, compacta = false, ocultarCabecalho = false }) {
    const bloco = document.createElement("div");
    bloco.className = compacta ? "progresso-bloco progresso-bloco-compacto" : "progresso-bloco";

    if (!ocultarCabecalho) {
      const cabecalho = document.createElement("div");
      cabecalho.className = "progresso-cabecalho";

      const elRotulo = document.createElement("span");
      elRotulo.className = "progresso-rotulo";
      elRotulo.textContent = rotulo;

      const elValor = document.createElement("span");
      elValor.className = "progresso-valor";
      elValor.textContent = `${porcentagem}% · ${revisados}/${total}`;

      cabecalho.append(elRotulo, elValor);
      bloco.appendChild(cabecalho);
    }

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
    bloco.appendChild(trilha);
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

  function obterConcluidosHoje(cards, revlog, agoraMs = Date.now()) {
    const inicioHoje = new Date(agoraMs);
    inicioHoje.setHours(0, 0, 0, 0);
    const hojeMs = inicioHoje.getTime();

    const idsNoEscopo = new Set((cards || []).map((c) => c.id));
    const primeiraRevisao = new Map();
    const ultimaNotaHoje = new Map();

    (revlog || []).forEach((log) => {
      if (!log || typeof log.timestamp !== "number") return;
      if (idsNoEscopo.size > 0 && !idsNoEscopo.has(log.cardId)) return;

      const prevMin = primeiraRevisao.get(log.cardId);
      if (prevMin === undefined || log.timestamp < prevMin) {
        primeiraRevisao.set(log.cardId, log.timestamp);
      }

      if (log.timestamp >= hojeMs) {
        const prevHoje = ultimaNotaHoje.get(log.cardId);
        if (!prevHoje || log.timestamp >= prevHoje.timestamp) {
          ultimaNotaHoje.set(log.cardId, log);
        }
      }
    });

    const concluidos = new Set();
    const novosConcluidos = new Set();
    ultimaNotaHoje.forEach((log, cardId) => {
      if (log.rating >= 2) {
        concluidos.add(cardId);
        if ((primeiraRevisao.get(cardId) || 0) >= hojeMs) {
          novosConcluidos.add(cardId);
        }
      }
    });
    return { concluidos, novosConcluidos };
  }

  function calcularSequenciaDias(revlog, agoraMs = Date.now()) {
    const MS_DIA = 24 * 60 * 60 * 1000;
    const inicioDia = (ms) => {
      const d = new Date(ms);
      d.setHours(0, 0, 0, 0);
      return d.getTime();
    };

    const diasComEstudo = new Set();
    let revisoesHoje = 0;
    const hojeMs = inicioDia(agoraMs);

    (revlog || []).forEach((log) => {
      if (!log || typeof log.timestamp !== "number") return;
      const dMs = inicioDia(log.timestamp);
      diasComEstudo.add(dMs);
      if (dMs === hojeMs) revisoesHoje += 1;
    });

    const ativoHoje = diasComEstudo.has(hojeMs);
    let cursor = ativoHoje ? hojeMs : hojeMs - MS_DIA;
    let diasSeguidos = 0;

    while (diasComEstudo.has(cursor)) {
      diasSeguidos += 1;
      cursor -= MS_DIA;
    }

    return { diasSeguidos, ativoHoje, revisoesHoje };
  }

  function obterTemasCard(card) {
    if (!card) return [];
    const lista = Array.isArray(card.tags)
      ? card.tags
      : (Array.isArray(card.anki?.tags) ? card.anki.tags : []);
    return lista.map((t) => String(t).trim()).filter(Boolean);
  }

  function formatarNomeTema(tag) {
    const limpo = String(tag || "").replace(/[-_]+/g, " ").trim();
    if (!limpo) return "Geral";
    return limpo.charAt(0).toUpperCase() + limpo.slice(1);
  }

  function estimarProbabilidadesNotas(revlog, prior = PRIOR_NOTAS) {
    const contagens = { 1: 0, 2: 0, 3: 0, 4: 0 };
    (revlog || []).forEach((log) => {
      const r = Number(log && log.rating);
      if (r >= 1 && r <= 4) contagens[r] += 1;
    });

    const totalReal = contagens[1] + contagens[2] + contagens[3] + contagens[4];
    const somaPost =
      (prior[0] + contagens[1]) +
      (prior[1] + contagens[2]) +
      (prior[2] + contagens[3]) +
      (prior[3] + contagens[4]);

    const probs = {
      1: (prior[0] + contagens[1]) / somaPost,
      2: (prior[1] + contagens[2]) / somaPost,
      3: (prior[2] + contagens[3]) / somaPost,
      4: (prior[3] + contagens[4]) / somaPost
    };

    return {
      probs,
      contagens,
      totalReal,
      usaPrior: totalReal === 0,
      pct: {
        1: Math.round(probs[1] * 100),
        2: Math.round(probs[2] * 100),
        3: Math.round(probs[3] * 100),
        4: Math.round(probs[4] * 100)
      },
      indiceDificuldade: probs[1] * 1.0 + probs[2] * 0.6
    };
  }

  function calcularPerfilDificuldadePorTema(cards, revlog) {
    const grupos = new Map(); // tema -> { tema, cardIds: Set, totalCards }

    (cards || []).forEach((card) => {
      if (!card) return;
      const temas = obterTemasCard(card);
      const chaves = temas.length > 0 ? temas : [`unidade-${card.unidade || 1}`];
      chaves.forEach((tema) => {
        if (!grupos.has(tema)) {
          grupos.set(tema, { tema, rotulo: formatarNomeTema(tema), cardIds: new Set(), totalCards: 0 });
        }
        const g = grupos.get(tema);
        if (!g.cardIds.has(card.id)) {
          g.cardIds.add(card.id);
          g.totalCards += 1;
        }
      });
    });

    const logsPorCard = new Map();
    (revlog || []).forEach((log) => {
      if (!log || !log.cardId) return;
      if (!logsPorCard.has(log.cardId)) logsPorCard.set(log.cardId, []);
      logsPorCard.get(log.cardId).push(log);
    });

    const resultado = [];
    grupos.forEach((g) => {
      const logsTema = [];
      g.cardIds.forEach((cid) => {
        const arr = logsPorCard.get(cid);
        if (arr) logsTema.push(...arr);
      });
      const est = estimarProbabilidadesNotas(logsTema);
      resultado.push({
        tema: g.tema,
        rotulo: g.rotulo,
        totalCards: g.totalCards,
        totalRevisoes: est.totalReal,
        usaPrior: est.usaPrior,
        probs: est.probs,
        pct: est.pct,
        contagens: est.contagens,
        indiceDificuldade: est.indiceDificuldade
      });
    });

    resultado.sort((a, b) =>
      (b.totalRevisoes > 0 ? 1 : 0) - (a.totalRevisoes > 0 ? 1 : 0) ||
      (b.indiceDificuldade - a.indiceDificuldade) ||
      (b.totalCards - a.totalCards)
    );

    return resultado;
  }

  function criarPrngDeterministico(semente) {
    let a = semente >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function sortearNota(probs, rand) {
    const u = rand();
    if (u < probs[1]) return 1;
    if (u < probs[1] + probs[2]) return 2;
    if (u < probs[1] + probs[2] + probs[3]) return 3;
    return 4;
  }

  function simularProjecaoFSRS({
    metaNovos,
    cardsPorUnidade,
    mapaFsrs,
    revlog,
    agoraMs = Date.now()
  }) {
    const FSRS = window.TutoriaFSRS;
    const MS_DIA = 24 * 60 * 60 * 1000;
    const meta = Math.min(100, Math.max(1, Math.round(Number(metaNovos) || META_NOVOS_PADRAO)));
    const mapa = objetoSeguro(mapaFsrs);

    const todosCards = [];
    UNIDADES_PADRAO.forEach((u) => {
      (cardsPorUnidade?.[u] || []).forEach((c) => todosCards.push({ ...c, unidade: u }));
    });

    const progGeral = calcularProgressoFSRSLista(todosCards, mapa, agoraMs);
    const { concluidos, novosConcluidos } = obterConcluidosHoje(todosCards, revlog, agoraMs);
    const estimativaGeral = estimarProbabilidadesNotas(revlog);
    const perfilTemas = calcularPerfilDificuldadePorTema(todosCards, revlog);

    // Mapeia probabilidades por tema quando houver >= 3 revisões reais no tema
    const probsPorTema = new Map();
    perfilTemas.forEach((t) => {
      if (t.totalRevisoes >= 3) probsPorTema.set(t.tema, t.probs);
    });

    const probsPorCard = new Map();
    todosCards.forEach((c) => {
      const temas = obterTemasCard(c);
      const match = temas.find((t) => probsPorTema.has(t));
      probsPorCard.set(c.id, match ? probsPorTema.get(match) : estimativaGeral.probs);
    });

    const unidadesBase = {};
    UNIDADES_PADRAO.forEach((u) => {
      const listaU = cardsPorUnidade?.[u] || [];
      unidadesBase[u] = {
        unidade: u,
        ...calcularProgressoFSRSLista(listaU, mapa, agoraMs)
      };
    });

    if (todosCards.length === 0 || !FSRS) {
      return {
        metaNovos: meta,
        feitosHoje: concluidos.size,
        novosFeitosHoje: novosConcluidos.size,
        pendentesHoje: progGeral.pendentes,
        novosRestantesHoje: Math.min(progGeral.novos, Math.max(0, meta - novosConcluidos.size)),
        estimativaNotas: estimativaGeral,
        perfilTemas,
        cargaMediaDia: 0,
        picoRevisoesDia: 0,
        horizonteDias: 14,
        geral: {
          ...progGeral,
          diasVerTodos: 0,
          dataVerTodos: null,
          diasConsolidar: 0,
          dataConsolidar: null,
          concluido: false,
          serie: []
        },
        unidades: Object.fromEntries(
          UNIDADES_PADRAO.map((u) => [
            u,
            { ...unidadesBase[u], diasVerTodos: 0, dataVerTodos: null, diasConsolidar: 0, dataConsolidar: null, concluida: false, serie: [] }
          ])
        )
      };
    }

    const total = todosCards.length;
    const diasTodosNovosTeorico = progGeral.novos > 0 ? Math.ceil(progGeral.novos / meta) : 0;
    const maxDiasSim = Math.min(180, Math.max(60, diasTodosNovosTeorico + 100));
    const K = 16;

    const accGeralVistos = new Float64Array(maxDiasSim + 1);
    const accGeralCons = new Float64Array(maxDiasSim + 1);
    const accRevisoesDia = new Float64Array(maxDiasSim + 1);
    const accUnidVistos = {
      1: new Float64Array(maxDiasSim + 1),
      2: new Float64Array(maxDiasSim + 1),
      3: new Float64Array(maxDiasSim + 1)
    };
    const accUnidCons = {
      1: new Float64Array(maxDiasSim + 1),
      2: new Float64Array(maxDiasSim + 1),
      3: new Float64Array(maxDiasSim + 1)
    };

    const novosRestHoje = Math.max(0, meta - novosConcluidos.size);

    for (let run = 0; run < K; run += 1) {
      const rand = criarPrngDeterministico(1337 + run * 7919);
      const estados = new Map();
      const filaNovos = [];

      todosCards.forEach((c) => {
        const st = mapa[c.id];
        if (st && st.state !== "new" && st.reps > 0) {
          estados.set(c.id, { ...st });
        } else {
          estados.set(c.id, FSRS.criarEstadoInicial(c.id, c.disciplinaId || "", c.unidade));
          filaNovos.push(c);
        }
      });

      let idxNovo = 0;

      for (let d = 0; d <= maxDiasSim; d += 1) {
        const diaMs = agoraMs + d * MS_DIA;
        let revHoje = 0;

        if (d > 0) {
          // 1. Revisões pendentes do dia
          todosCards.forEach((c) => {
            let st = estados.get(c.id);
            if (st.state !== "new" && typeof st.due === "number" && st.due <= diaMs) {
              const g = sortearNota(probsPorCard.get(c.id), rand);
              st = FSRS.agendar(st, g, diaMs);
              revHoje += 1;
              if (g === 1) {
                // Recuperação dentro da mesma sessão (Errei volta minutos depois e passa)
                st = FSRS.agendar(st, 3, diaMs + 10 * 60 * 1000);
                revHoje += 1;
              }
              estados.set(c.id, st);
            }
          });

          // 2. Novos cards do dia conforme metaNovos (no dia 1 respeita o restante de hoje se já iniciou)
          const cotaNovos = d === 1 ? Math.max(novosRestHoje, meta) : meta;
          let adicionados = 0;
          while (adicionados < cotaNovos && idxNovo < filaNovos.length) {
            const c = filaNovos[idxNovo++];
            let st = estados.get(c.id);
            const g = sortearNota(probsPorCard.get(c.id), rand);
            st = FSRS.agendar(st, g, diaMs);
            revHoje += 1;
            if (g === 1) {
              st = FSRS.agendar(st, 3, diaMs + 10 * 60 * 1000);
              revHoje += 1;
            }
            estados.set(c.id, st);
            adicionados += 1;
          }
        }

        accRevisoesDia[d] += revHoje;

        let gV = 0, gC = 0;
        const uV = { 1: 0, 2: 0, 3: 0 };
        const uC = { 1: 0, 2: 0, 3: 0 };

        todosCards.forEach((c) => {
          const st = estados.get(c.id);
          const nivel = FSRS.classificarDominio(st);
          if (nivel !== "novo") {
            gV += 1;
            uV[c.unidade] += 1;
          }
          if (nivel === "consolidado") {
            gC += 1;
            uC[c.unidade] += 1;
          }
        });

        accGeralVistos[d] += gV;
        accGeralCons[d] += gC;
        UNIDADES_PADRAO.forEach((u) => {
          accUnidVistos[u][d] += uV[u];
          accUnidCons[u][d] += uC[u];
        });
      }
    }

    function extrairResumoEscopo(totEscopo, accV, accC, baseProg) {
      if (totEscopo === 0) {
        return {
          ...baseProg,
          diasVerTodos: 0,
          dataVerTodos: null,
          diasConsolidar: 0,
          dataConsolidar: null,
          concluido: false,
          concluida: false,
          serie: []
        };
      }
      let diasV = null;
      let diasC = null;
      const serieBruta = [];

      for (let d = 0; d <= maxDiasSim; d += 1) {
        const pctV = Math.min(100, (accV[d] / (K * totEscopo)) * 100);
        const pctC = Math.min(100, (accC[d] / (K * totEscopo)) * 100);
        if (diasV === null && pctV >= 99.5) diasV = d;
        if (diasC === null && pctC >= 95.0) diasC = d;
        serieBruta.push({ dia: d, pctVistos: pctV, pctConsolidados: pctC });
      }

      const jaConcluido = baseProg.consolidados === totEscopo;
      const horizonte = jaConcluido
        ? 14
        : Math.min(maxDiasSim, Math.max(14, (diasC !== null ? diasC + 2 : maxDiasSim)));

      return {
        ...baseProg,
        diasVerTodos: baseProg.novos > 0 ? (diasV !== null ? diasV : maxDiasSim) : 0,
        dataVerTodos: baseProg.novos > 0 ? agoraMs + (diasV !== null ? diasV : maxDiasSim) * MS_DIA : null,
        diasConsolidar: jaConcluido ? 0 : (diasC !== null ? diasC : maxDiasSim),
        dataConsolidar: jaConcluido ? null : agoraMs + (diasC !== null ? diasC : maxDiasSim) * MS_DIA,
        estimativaAlemHorizonte: !jaConcluido && diasC === null,
        concluido: jaConcluido,
        concluida: jaConcluido,
        serie: serieBruta.slice(0, horizonte + 1)
      };
    }

    const geralResumo = extrairResumoEscopo(total, accGeralVistos, accGeralCons, progGeral);
    const unidadesResumo = {};
    UNIDADES_PADRAO.forEach((u) => {
      unidadesResumo[u] = extrairResumoEscopo(
        unidadesBase[u].total,
        accUnidVistos[u],
        accUnidCons[u],
        unidadesBase[u]
      );
    });

    const janelaCarga = Math.min(maxDiasSim, Math.max(14, geralResumo.diasConsolidar || 30));
    let somaRev = 0;
    let picoRev = 0;
    for (let d = 1; d <= janelaCarga; d += 1) {
      const mediaDia = accRevisoesDia[d] / K;
      somaRev += mediaDia;
      if (mediaDia > picoRev) picoRev = mediaDia;
    }

    return {
      metaNovos: meta,
      feitosHoje: concluidos.size,
      novosFeitosHoje: novosConcluidos.size,
      pendentesHoje: progGeral.pendentes,
      novosRestantesHoje: Math.min(progGeral.novos, novosRestHoje),
      estimativaNotas: estimativaGeral,
      perfilTemas,
      cargaMediaDia: janelaCarga > 0 ? Math.round(somaRev / janelaCarga) : 0,
      picoRevisoesDia: Math.round(picoRev),
      horizonteDias: geralResumo.serie.length - 1,
      geral: geralResumo,
      unidades: unidadesResumo
    };
  }

  function calcularPlanoDiario({ metaDiaria, cards, mapaFsrs, revlog, agoraMs = Date.now() }) {
    const metaNovos = Math.min(100, Math.max(1, Math.round(Number(metaDiaria) || META_NOVOS_PADRAO)));
    const prog = calcularProgressoFSRSLista(cards, mapaFsrs, agoraMs);
    const { concluidos, novosConcluidos } = obterConcluidosHoje(cards, revlog, agoraMs);
    const novosHoje = Math.min(prog.novos, Math.max(0, metaNovos - novosConcluidos.size));
    const totalHojeAlvo = concluidos.size + prog.pendentes + novosHoje;
    const pctMetaHoje = totalHojeAlvo > 0
      ? Math.min(100, Math.round((concluidos.size / totalHojeAlvo) * 100))
      : 100;

    return {
      metaDiaria: metaNovos,
      metaNovos,
      feitosHoje: concluidos.size,
      novosFeitosHoje: novosConcluidos.size,
      pendentesHoje: prog.pendentes,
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
      concluido: prog.total > 0 && prog.consolidados === prog.total
    };
  }

  function montarFilaSessaoDiaria({
    metaDiaria,
    metaNovos,
    cardsPorUnidade,
    mapaFsrs,
    revlog,
    agoraMs = Date.now()
  }) {
    const FSRS = window.TutoriaFSRS;
    const mapa = objetoSeguro(mapaFsrs);
    const meta = Math.min(100, Math.max(1, Math.round(Number(metaNovos ?? metaDiaria) || META_NOVOS_PADRAO)));

    const todosLineares = [];
    UNIDADES_PADRAO.forEach((u) => {
      (cardsPorUnidade?.[u] || []).forEach((c) => todosLineares.push(c));
    });

    const { concluidos, novosConcluidos } = obterConcluidosHoje(todosLineares, revlog, agoraMs);
    const feitosHoje = concluidos.size;
    const novosFeitosHoje = novosConcluidos.size;
    const restanteNovos = Math.max(0, meta - novosFeitosHoje);

    const pendentes = [];
    const novos = [];

    todosLineares.forEach((card) => {
      if (concluidos.has(card.id)) return;
      const st = mapa[card.id];
      const emReaprendizado = Boolean(st && (st.state === "learning" || st.state === "relearning"));
      const venceu = Boolean(FSRS && FSRS.estaPendente(st, agoraMs));

      if (emReaprendizado || venceu) {
        pendentes.push({
          card,
          prioridade: emReaprendizado ? 0 : 1,
          due: (st && typeof st.due === "number") ? st.due : 0
        });
      } else if (!st || (FSRS && FSRS.classificarDominio(st) === "novo")) {
        novos.push(card);
      }
    });

    pendentes.sort((a, b) => (a.prioridade - b.prioridade) || (a.due - b.due));

    const selecionadosPendentes = pendentes.map((p) => p.card);
    const selecionadosNovos = novos.slice(0, restanteNovos);
    const fila = [...selecionadosPendentes, ...selecionadosNovos];
    const cardsFeitosHoje = todosLineares.filter((c) => concluidos.has(c.id));

    return {
      metaNovos: meta,
      metaDiaria: meta,
      feitosHoje,
      novosFeitosHoje,
      restanteNovos,
      fila,
      cardsFeitosHoje,
      totalPendentesNaFila: selecionadosPendentes.length,
      totalNovosNaFila: selecionadosNovos.length,
      totalCardsDisciplina: todosLineares.length,
      metaConcluida: fila.length === 0 && feitosHoje > 0,
      semCardsDisponiveis: fila.length === 0
    };
  }

  function montarFilaPersonalizada({
    cardsPorUnidade,
    mapaFsrs,
    unidades = [1, 2, 3],
    filtro = "todos",
    limite = 20,
    ordem = "linear",
    agoraMs = Date.now()
  }) {
    const FSRS = window.TutoriaFSRS;
    const mapa = objetoSeguro(mapaFsrs);
    const unids = (Array.isArray(unidades) && unidades.length > 0 ? unidades : UNIDADES_PADRAO)
      .map(Number)
      .filter((u) => UNIDADES_PADRAO.includes(u))
      .sort((a, b) => a - b);

    const candidatos = [];
    unids.forEach((u) => {
      (cardsPorUnidade?.[u] || []).forEach((card) => {
        const st = mapa[card.id];
        const nivel = FSRS ? FSRS.classificarDominio(st) : (st ? "aprendendo" : "novo");
        const pendente = Boolean(
          (FSRS && FSRS.estaPendente(st, agoraMs)) ||
          (st && (st.state === "learning" || st.state === "relearning"))
        );

        if (filtro === "novos" && nivel !== "novo") return;
        if (filtro === "pendentes" && !pendente) return;
        if (filtro === "aprendendo" && nivel !== "aprendendo") return;
        candidatos.push(card);
      });
    });

    const ordenados = ordem === "aleatoria" ? embaralhar(candidatos) : candidatos;
    const lim = Number(limite);
    if (Number.isFinite(lim) && lim > 0) {
      return ordenados.slice(0, Math.round(lim));
    }
    return ordenados;
  }

  function reinserirCardErrei(filaRestante, card, aleatorioFn = Math.random) {
    const copia = Array.isArray(filaRestante) ? filaRestante.slice() : [];
    if (!card) return copia;
    if (copia.length === 0) {
      copia.push(card);
      return copia;
    }
    // Reinsere 3 a 5 posições à frente (ou no fim se houver menos de 3 cards restantes)
    const deslocamento = 3 + Math.floor(aleatorioFn() * 3);
    const pos = Math.min(copia.length, deslocamento);
    copia.splice(pos, 0, card);
    return copia;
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
    CHAVE_SEMESTRE,
    UNIDADES_PADRAO,
    META_NOVOS_PADRAO,
    META_DIARIA_PADRAO,
    TEMAS_DISPONIVEIS,
    SEMESTRES_DISPONIVEIS,
    lerSemestreAtivo,
    salvarSemestreAtivo,
    normalizarBusca,
    obterMetaDisciplina,
    distanciaEdicao,
    interpretarConsultaBusca,
    lerTema,
    aplicarTema,
    lerProgresso,
    salvarProgresso,
    obterNotaCard,
    salvarNotaCard,
    obterMetaNovos,
    salvarMetaNovos,
    obterMetaDiaria,
    salvarMetaDiaria,
    calcularSequenciaDias,
    obterTemasCard,
    formatarNomeTema,
    estimarProbabilidadesNotas,
    calcularPerfilDificuldadePorTema,
    simularProjecaoFSRS,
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
    montarFilaSessaoDiaria,
    montarFilaPersonalizada,
    reinserirCardErrei,
    criarBarraProgresso,
    criarBarraProgressoDupla,
    criarBarraHud,
    abrirDetalheHud,
    criarSeletorSuave,
    fecharModalSimples,
    embaralhar,
    formatarUnidades,
    mostrarAviso,
    criarNavegacao,
    registrarServiceWorker
  };

  aplicarTema(lerTema());
  registrarServiceWorker();
})();
