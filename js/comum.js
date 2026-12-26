(function () {
  const CHAVE_STORAGE = "tutoria_progresso_v1";

  /* ===== Persistência local (localStorage) ===== */
  function lerProgresso() {
    try {
      const bruto = localStorage.getItem(CHAVE_STORAGE);
      if (!bruto) return { quiz: {}, cards: {} };
      const parsed = JSON.parse(bruto);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return { quiz: {}, cards: {} };
      }
      return {
        ...parsed,
        quiz: parsed.quiz && typeof parsed.quiz === "object" && !Array.isArray(parsed.quiz) ? parsed.quiz : {},
        cards: parsed.cards && typeof parsed.cards === "object" && !Array.isArray(parsed.cards) ? parsed.cards : {}
      };
    } catch {
      return { quiz: {}, cards: {} };
    }
  }

  function salvarProgresso(tipo, id, valor) {
    try {
      const progresso = lerProgresso();
      if (!progresso[tipo] || typeof progresso[tipo] !== "object") {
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
    } catch {
      elTitulo.textContent = disciplinaId;
      document.title = sufixoTitulo ? `${disciplinaId} · ${sufixoTitulo} — Tutoria` : `${disciplinaId} — Tutoria`;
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

  window.Tutoria = {
    CHAVE_STORAGE,
    lerProgresso,
    salvarProgresso,
    renderizarMath,
    obterParametrosEstudo,
    montarQueryEstudo,
    buscarDisciplina,
    carregarTituloDisciplina,
    buscarArquivoUnidade,
    embaralhar,
    formatarUnidades,
    mostrarAviso,
    criarNavegacao
  };
})();
