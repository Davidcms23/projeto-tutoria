(function () {
  const Tutoria = window.Tutoria;
  const Icones = window.TutoriaIcones;

  const MAPA_TEMAS_WIKI = {
    "base-algebra": "Álgebra elementar",
    "base-funcoes": "Função (matemática)",
    "limites-calculo": "Limite de uma função",
    "continuidade": "Função contínua",
    "base-derivadas": "Derivada",
    "derivadas": "Derivada",
    "regras-derivacao": "Regras de derivação",
    "aplicacoes-derivadas": "Derivada",
    "integrais": "Integral",
    "base-integrais": "Integral",
    "tecnicas-integracao": "Integração por partes",
    "estatistica": "Estatística descritiva",
    "probabilidade": "Teoria das probabilidades",
    "algebra-linear": "Álgebra linear",
    "geometria-analitica": "Geometria analítica",
    "algoritmos": "Algoritmo"
  };

  const cacheArtigos = new Map();
  let tecladoConfigurado = false;

  function obterBaseApi() {
    if (window.TUTORIA_WIKI_API) return window.TUTORIA_WIKI_API;
    return "https://pt.wikipedia.org";
  }

  function derivarTermoWikiDoCard(card, nomeDisciplina = "") {
    if (!card) return nomeDisciplina || "Matemática";

    const textoLimpo = String(card.frente || "")
      .replace(/\$\$[\s\S]*?\$\$/g, " ")
      .replace(/\$[^$]*\$/g, " ")
      .replace(/[?!.,;:()[\]{}]/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    // Palavras-chave matemáticas específicas presentes na frente têm alta relevância
    const padroesEspecificos = [
      { re: /l['’]?h[oô]pital/i, termo: "Regra de l'Hôpital" },
      { re: /teorema fundamental do c[aá]lculo/i, termo: "Teorema fundamental do cálculo" },
      { re: /teorema do valor m[eé]dio/i, termo: "Teorema do valor médio" },
      { re: /teorema do valor intermedi[aá]rio/i, termo: "Teorema do valor intermediário" },
      { re: /teorema do confronto|sandu[ií]che/i, termo: "Teorema do confronto" },
      { re: /regra da cadeia/i, termo: "Regra da cadeia" },
      { re: /integra[cç][aã]o por partes/i, termo: "Integração por partes" },
      { re: /substitui[cç][aã]o trigonom[eé]trica/i, termo: "Substituição trigonométrica" },
      { re: /ass[ií]ntota/i, termo: "Assíntota" },
      { re: /pot[eê]ncia|expoente|radical/i, termo: "Exponenciação" },
      { re: /logaritmo/i, termo: "Logaritmo" },
      { re: /trigonometr|seno|cosseno|tangente/i, termo: "Trigonometria" },
      { re: /limite/i, termo: "Limite de uma função" },
      { re: /cont[ií]nua|continuidade/i, termo: "Função contínua" },
      { re: /derivada|inclina[cç][aã]o|reta tangente/i, termo: "Derivada" },
      { re: /integral|primitiva|antiderivada|riemann/i, termo: "Integral" },
      { re: /vari[aâ]ncia|desvio padr[aã]o/i, termo: "Desvio padrão" },
      { re: /mediana|quartil|m[eé]dia/i, termo: "Medidas de tendência central" },
      { re: /vetor|produto escalar|produto vetorial/i, termo: "Vetor (matemática)" },
      { re: /matriz|determinante/i, termo: "Matriz (matemática)" }
    ];

    for (const p of padroesEspecificos) {
      if (p.re.test(textoLimpo)) return p.termo;
    }

    const tags = Tutoria.obterTemasCard(card);
    for (const tag of tags) {
      if (MAPA_TEMAS_WIKI[tag]) return MAPA_TEMAS_WIKI[tag];
    }

    if (tags.length > 0) return Tutoria.formatarNomeTema(tags[0]);
    return nomeDisciplina || "Matemática";
  }

  async function buscarArtigo(termoBruto) {
    const termo = String(termoBruto || "").trim();
    if (!termo) throw new Error("Termo de busca vazio.");

    const chave = Tutoria.normalizarBusca(termo);
    if (cacheArtigos.has(chave)) return cacheArtigos.get(chave);

    const base = obterBaseApi();
    const urlBusca = `${base}/w/api.php?action=query&list=search&origin=*&format=json&srlimit=4&srsearch=${encodeURIComponent(termo)}`;
    const respBusca = await fetch(urlBusca);
    if (!respBusca.ok) throw new Error(`HTTP ${respBusca.status}`);
    const dadosBusca = await respBusca.json();

    const resultados = dadosBusca?.query?.search || [];
    if (resultados.length === 0) {
      return null;
    }

    const tituloPrincipal = resultados[0].title;
    const urlResumo = `${base}/api/rest_v1/page/summary/${encodeURIComponent(tituloPrincipal)}`;
    const respResumo = await fetch(urlResumo);
    if (!respResumo.ok) throw new Error(`HTTP ${respResumo.status}`);
    const resumo = await respResumo.json();

    // Busca extrato um pouco mais completo (até 2 primeiros parágrafos) sem HTML bruto
    let paragrafos = [];
    try {
      const urlExt = `${base}/w/api.php?action=query&prop=extracts&explaintext=1&exchars=1400&origin=*&format=json&titles=${encodeURIComponent(tituloPrincipal)}`;
      const respExt = await fetch(urlExt);
      if (respExt.ok) {
        const dadosExt = await respExt.json();
        const pages = dadosExt?.query?.pages || {};
        const primeira = Object.values(pages)[0];
        if (primeira && primeira.extract) {
          paragrafos = primeira.extract
            .split(/\n+/)
            .map((p) => p.trim())
            .filter((p) => p && !p.startsWith("=="));
        }
      }
    } catch {
      // Usa apenas extract do summary
    }

    if (paragrafos.length === 0 && resumo.extract) {
      paragrafos = [resumo.extract];
    }

    const artigo = {
      titulo: resumo.title || tituloPrincipal,
      descricao: resumo.description || "",
      paragrafos: paragrafos.slice(0, 4),
      imagem: resumo.thumbnail?.source || "",
      url: resumo.content_urls?.mobile?.page || resumo.content_urls?.desktop?.page || `https://pt.wikipedia.org/wiki/${encodeURIComponent(tituloPrincipal)}`,
      relacionados: resultados.slice(1, 4).map((r) => r.title)
    };

    cacheArtigos.set(chave, artigo);
    return artigo;
  }

  function obterOverlay() {
    return document.getElementById("overlay-wiki");
  }

  function fechar() {
    const ov = obterOverlay();
    if (!ov || ov.hidden) return;
    ov.hidden = true;
    ov.replaceChildren();
    document.body.classList.remove("cards-tela-cheia-ativa");
  }

  function configurarTeclado() {
    if (tecladoConfigurado) return;
    tecladoConfigurado = true;
    window.addEventListener("keydown", (ev) => {
      const ov = obterOverlay();
      if (ev.key === "Escape" && ov && !ov.hidden) {
        ev.preventDefault();
        fechar();
      }
    });
  }

  function renderizarSecaoWiki(containerWiki, termoInicial) {
    async function carregar(termo) {
      const carregando = document.createElement("p");
      carregando.className = "est-nota-rodape";
      carregando.textContent = `Carregando "${termo}" na Wikipédia...`;
      containerWiki.replaceChildren(carregando);

      try {
        const artigo = await buscarArtigo(termo);
        if (!artigo) {
          const vazio = document.createElement("p");
          vazio.className = "est-nota-rodape";
          vazio.textContent = `Nenhum artigo encontrado para "${termo}".`;
          containerWiki.replaceChildren(vazio);
          return;
        }

        const bloco = document.createElement("article");
        bloco.className = "wiki-artigo";

        const cab = document.createElement("div");
        cab.className = "wiki-cabecalho";

        const h2 = document.createElement("h2");
        h2.className = "wiki-titulo";
        h2.textContent = artigo.titulo;
        cab.appendChild(h2);

        if (artigo.descricao) {
          const desc = document.createElement("p");
          desc.className = "wiki-subtitulo";
          desc.textContent = artigo.descricao;
          cab.appendChild(desc);
        }
        bloco.appendChild(cab);

        if (artigo.imagem) {
          const img = document.createElement("img");
          img.className = "wiki-imagem";
          img.src = artigo.imagem;
          img.alt = artigo.titulo;
          img.loading = "lazy";
          bloco.appendChild(img);
        }

        artigo.paragrafos.forEach((txt) => {
          const p = document.createElement("p");
          p.className = "wiki-paragrafo";
          p.textContent = txt;
          bloco.appendChild(p);
        });

        const linkExt = document.createElement("a");
        linkExt.className = "btn-acao-secundaria link-botao btn-com-icone wiki-link-externo";
        linkExt.href = artigo.url;
        linkExt.target = "_blank";
        linkExt.rel = "noopener noreferrer";
        linkExt.append(Icones.criar("external-link", "icone-ui-sm"));
        const spExt = document.createElement("span");
        spExt.textContent = "Ler artigo completo na Wikipédia";
        linkExt.appendChild(spExt);
        bloco.appendChild(linkExt);

        if (artigo.relacionados.length > 0) {
          const relWrap = document.createElement("div");
          relWrap.className = "wiki-relacionados";

          const rotRel = document.createElement("p");
          rotRel.className = "rotulo-secao";
          rotRel.textContent = "VER TAMBÉM";
          relWrap.appendChild(rotRel);

          const chips = document.createElement("div");
          chips.className = "wiki-chips";
          artigo.relacionados.forEach((tit) => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "btn-chip wiki-chip";
            b.textContent = tit;
            b.addEventListener("click", () => carregar(tit));
            chips.appendChild(b);
          });
          relWrap.appendChild(chips);
          bloco.appendChild(relWrap);
        }

        containerWiki.replaceChildren(bloco);
      } catch {
        const aviso = document.createElement("div");
        aviso.className = "wiki-fallback";
        const p = document.createElement("p");
        p.className = "est-nota-rodape";
        p.textContent = "Não foi possível carregar o resumo da Wikipédia agora (verifique sua conexão).";
        const link = document.createElement("a");
        link.className = "btn-acao-secundaria link-botao btn-com-icone wiki-link-externo";
        link.href = `https://pt.wikipedia.org/w/index.php?search=${encodeURIComponent(termo)}`;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.append(Icones.criar("external-link", "icone-ui-sm"));
        const sp = document.createElement("span");
        sp.textContent = `Abrir "${termo}" na Wikipédia`;
        link.appendChild(sp);
        aviso.append(p, link);
        containerWiki.replaceChildren(aviso);
      }
    }

    carregar(termoInicial);
  }

  function abrirPaginaCard({ card, disciplinaId, nomeDisciplina, unidade, numeroCard }) {
    configurarTeclado();
    const ov = obterOverlay();
    if (!ov) return;

    const topo = document.createElement("header");
    topo.className = "tela-cheia-topo";

    const tag = document.createElement("span");
    tag.className = "bloco-meta";
    tag.textContent = nomeDisciplina || "CARD";

    const centro = document.createElement("span");
    centro.className = "tela-cheia-unidade";
    centro.textContent = numeroCard
      ? `UNID. ${unidade || card.unidade} · CARD ${numeroCard}`
      : `UNIDADE ${unidade || card.unidade}`;

    const btnFechar = document.createElement("button");
    btnFechar.type = "button";
    btnFechar.className = "btn-tela-cheia btn-sair-tela-cheia";
    btnFechar.setAttribute("aria-label", "Fechar página do card");
    btnFechar.appendChild(Icones.criar("x", "icone-tela-cheia"));
    btnFechar.addEventListener("click", fechar);

    topo.append(tag, centro, btnFechar);

    const corpo = document.createElement("div");
    corpo.className = "tela-cheia-corpo wiki-corpo";

    const palco = document.createElement("div");
    palco.className = "largura-padrao wiki-palco";

    // Bloco do Card
    const secCard = document.createElement("section");
    secCard.className = "est-secao est-secao-primeira";

    const rotCard = document.createElement("p");
    rotCard.className = "rotulo-secao";
    rotCard.textContent = "CONCEITO DO CARD";

    const frente = document.createElement("p");
    frente.className = "texto-principal";
    frente.textContent = card.frente;

    const verso = document.createElement("div");
    verso.className = "bloco-explicacao";
    const rotResp = document.createElement("p");
    rotResp.className = "explicacao-titulo";
    rotResp.textContent = "RESPOSTA";
    const txtResp = document.createElement("p");
    txtResp.className = "explicacao-texto";
    txtResp.textContent = card.verso;
    verso.append(rotResp, txtResp);

    secCard.append(rotCard, frente, verso);

    if (disciplinaId) {
      const btnIrDisc = document.createElement("button");
      btnIrDisc.type = "button";
      btnIrDisc.className = "btn-acao-primaria";
      btnIrDisc.textContent = `Ir para ${nomeDisciplina}`;
      btnIrDisc.addEventListener("click", () => {
        fechar();
        window.location.hash = `#disciplina/${encodeURIComponent(disciplinaId)}`;
      });
      secCard.appendChild(btnIrDisc);
    }

    // Seção Wikipédia integrada
    const secWiki = document.createElement("section");
    secWiki.className = "est-secao";
    const rotWiki = document.createElement("p");
    rotWiki.className = "rotulo-secao";
    rotWiki.textContent = "WIKIPÉDIA (PT)";
    const slotWiki = document.createElement("div");
    slotWiki.id = "wiki-conteudo-slot";
    secWiki.append(rotWiki, slotWiki);

    palco.append(secCard, secWiki);
    corpo.appendChild(palco);

    ov.replaceChildren(topo, corpo);
    ov.hidden = false;
    document.body.classList.add("cards-tela-cheia-ativa");
    Tutoria.renderizarMath(secCard);

    const termoWiki = derivarTermoWikiDoCard(card, nomeDisciplina);
    renderizarSecaoWiki(slotWiki, termoWiki);
  }

  function abrirArtigoDireto(termo) {
    configurarTeclado();
    const ov = obterOverlay();
    if (!ov) return;

    const topo = document.createElement("header");
    topo.className = "tela-cheia-topo";

    const tag = document.createElement("span");
    tag.className = "bloco-meta";
    tag.textContent = "WIKIPÉDIA";

    const centro = document.createElement("span");
    centro.className = "tela-cheia-unidade";
    centro.textContent = String(termo || "").slice(0, 24).toUpperCase();

    const btnFechar = document.createElement("button");
    btnFechar.type = "button";
    btnFechar.className = "btn-tela-cheia btn-sair-tela-cheia";
    btnFechar.setAttribute("aria-label", "Fechar artigo da Wikipédia");
    btnFechar.appendChild(Icones.criar("x", "icone-tela-cheia"));
    btnFechar.addEventListener("click", fechar);

    topo.append(tag, centro, btnFechar);

    const corpo = document.createElement("div");
    corpo.className = "tela-cheia-corpo wiki-corpo";

    const palco = document.createElement("div");
    palco.className = "largura-padrao wiki-palco";

    const slotWiki = document.createElement("div");
    slotWiki.id = "wiki-conteudo-slot";
    palco.appendChild(slotWiki);
    corpo.appendChild(palco);

    ov.replaceChildren(topo, corpo);
    ov.hidden = false;
    document.body.classList.add("cards-tela-cheia-ativa");

    renderizarSecaoWiki(slotWiki, termo);
  }

  window.TutoriaWiki = {
    derivarTermoWikiDoCard,
    buscarArtigo,
    abrirPaginaCard,
    abrirArtigoDireto,
    fechar
  };
})();
