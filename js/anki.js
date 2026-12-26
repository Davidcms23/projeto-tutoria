(function () {
  const ENDERECO_PADRAO = "http://127.0.0.1:8765";
  const VERSAO_API = 6;
  const MSG_INDISPONIVEL =
    "Não foi possível conectar ao AnkiConnect (127.0.0.1:8765). Verifique se o Anki está aberto com a extensão ativa e se este site está liberado em webCorsOriginList.";

  const cacheModelos = new Map();

  function escaparHtml(texto) {
    return String(texto)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function sanitizarMathAnki(htmlAnki) {
    return String(htmlAnki).replace(/\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)/g, (trecho) =>
      trecho.replace(/</g, "&lt;").replace(/>/g, "&gt;")
    );
  }

  function converterTextoParaAnki(texto) {
    const marcadorDolar = "__TUTORIA_DOLAR_ESCAPADO__";
    let resultado = String(texto || "").replace(/\\\$/g, marcadorDolar);
    resultado = escaparHtml(resultado);
    resultado = resultado.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr) => `\\[${expr}\\]`);
    resultado = resultado.replace(/\$([^\n$]+?)\$/g, (_, expr) => `\\(${expr}\\)`);
    resultado = resultado.replace(new RegExp(marcadorDolar, "g"), "$");
    resultado = resultado.replace(/\r?\n/g, "<br>");
    return resultado;
  }

  function montarConteudoCardAnki(card) {
    const anki = card && typeof card.anki === "object" ? card.anki : null;
    const temFrenteCustom = Boolean(anki && typeof anki.frente === "string" && anki.frente.trim());
    const temVersoCustom = Boolean(anki && typeof anki.verso === "string" && anki.verso.trim());

    const frente = temFrenteCustom
      ? sanitizarMathAnki(anki.frente)
      : converterTextoParaAnki(card?.frente || "");
    const verso = temVersoCustom
      ? sanitizarMathAnki(anki.verso)
      : converterTextoParaAnki(card?.verso || "");

    const extraTags = Array.isArray(anki?.tags)
      ? anki.tags
          .filter((t) => typeof t === "string")
          .map((t) => t.trim())
          .filter((t) => t.length > 0 && !/\s/.test(t))
      : [];

    return { frente, verso, extraTags };
  }

  function montarTagsCard(disciplinaId, unidade, extraTags) {
    const base = ["tutoria", disciplinaId, `unidade-${unidade}`, ...(extraTags || [])];
    const vistas = new Set();
    const tags = [];

    base.forEach((raw) => {
      if (typeof raw !== "string") return;
      const limpa = raw.trim();
      if (!limpa || /\s/.test(limpa) || vistas.has(limpa)) return;
      vistas.add(limpa);
      tags.push(limpa);
    });

    return tags;
  }

  function resolverEndpoint(opcoes) {
    return (opcoes && opcoes.endpoint) || window.TUTORIA_ANKI_URL || ENDERECO_PADRAO;
  }

  async function invocarAnkiConnect(action, params = {}, opcoes = {}) {
    const endpoint = resolverEndpoint(opcoes);
    const fetchImpl = (opcoes && opcoes.fetchImpl) || window.fetch.bind(window);

    let resposta;
    try {
      resposta = await fetchImpl(endpoint, {
        method: "POST",
        body: JSON.stringify({ action, version: VERSAO_API, params })
      });
    } catch {
      const erro = new Error(MSG_INDISPONIVEL);
      erro.codigo = "ANKI_INDISPONIVEL";
      throw erro;
    }

    if (!resposta || !resposta.ok) {
      const erro = new Error(MSG_INDISPONIVEL);
      erro.codigo = "ANKI_INDISPONIVEL";
      throw erro;
    }

    let dados;
    try {
      dados = await resposta.json();
    } catch {
      const erro = new Error("Resposta inválida recebida do AnkiConnect.");
      erro.codigo = "ANKI_ERRO";
      throw erro;
    }

    if (dados.error) {
      const erro = new Error(String(dados.error));
      erro.codigo = /duplicate/i.test(String(dados.error)) ? "DUPLICADO" : "ANKI_ERRO";
      throw erro;
    }

    return dados.result;
  }

  async function detectarModeloBasico(opcoes = {}) {
    const endpoint = resolverEndpoint(opcoes);
    if (cacheModelos.has(endpoint)) {
      return cacheModelos.get(endpoint);
    }

    const modelos = await invocarAnkiConnect("modelNames", {}, opcoes);
    if (!Array.isArray(modelos) || modelos.length === 0) {
      const erro = new Error("Nenhum tipo de nota disponível no Anki.");
      erro.codigo = "ANKI_ERRO";
      throw erro;
    }

    const preferidos = ["Básico", "Basic"];
    const candidatos = [
      ...preferidos.filter((nome) => modelos.includes(nome)),
      ...modelos.filter((nome) => !preferidos.includes(nome))
    ];

    for (const modelName of candidatos) {
      const campos = await invocarAnkiConnect("modelFieldNames", { modelName }, opcoes);
      if (Array.isArray(campos) && campos.length >= 2) {
        const info = { modelName, campoFrente: campos[0], campoVerso: campos[1] };
        cacheModelos.set(endpoint, info);
        return info;
      }
    }

    const erro = new Error("Nenhum tipo de nota com ao menos dois campos foi encontrado no Anki.");
    erro.codigo = "ANKI_ERRO";
    throw erro;
  }

  function limparCacheModelo() {
    cacheModelos.clear();
  }

  async function exportarCard({ deckName, card, disciplinaId, unidade, opcoes = {} }) {
    const deck = String(deckName || "").trim();
    if (!deck) {
      const erro = new Error("Informe o nome do baralho antes de exportar.");
      erro.codigo = "BARALHO_VAZIO";
      throw erro;
    }

    await invocarAnkiConnect("createDeck", { deck }, opcoes);
    const { modelName, campoFrente, campoVerso } = await detectarModeloBasico(opcoes);
    const { frente, verso, extraTags } = montarConteudoCardAnki(card);
    const tags = montarTagsCard(disciplinaId, unidade, extraTags);

    try {
      const noteId = await invocarAnkiConnect(
        "addNote",
        {
          note: {
            deckName: deck,
            modelName,
            fields: {
              [campoFrente]: frente,
              [campoVerso]: verso
            },
            options: {
              allowDuplicate: false,
              duplicateScope: "deck"
            },
            tags
          }
        },
        opcoes
      );

      return { status: "criado", noteId, deckName: deck };
    } catch (erro) {
      if (erro && erro.codigo === "DUPLICADO") {
        return { status: "duplicado", noteId: null, deckName: deck };
      }
      throw erro;
    }
  }

  window.TutoriaAnki = {
    ENDERECO_PADRAO,
    VERSAO_API,
    escaparHtml,
    sanitizarMathAnki,
    converterTextoParaAnki,
    montarConteudoCardAnki,
    montarTagsCard,
    invocarAnkiConnect,
    detectarModeloBasico,
    limparCacheModelo,
    exportarCard
  };
})();
