(function () {
  const Tutoria = window.Tutoria;
  const Icones = window.TutoriaIcones;

  const CHAVE_IA = "tutoria_ia_v1";

  const PROVEDORES = [
    { id: "gemini", nome: "Gemini", suportaQuery: false },
    { id: "chatgpt", nome: "ChatGPT", suportaQuery: true },
    { id: "claude", nome: "Claude", suportaQuery: true },
    { id: "perplexity", nome: "Perplexity", suportaQuery: true }
  ];

  const ACOES_RAPIDAS = [
    { id: "passo-a-passo", rotulo: "Explicar passo a passo" },
    { id: "exemplo", rotulo: "Dar outro exemplo" },
    { id: "erros-comuns", rotulo: "Erros comuns" }
  ];

  let timerToast = null;

  function lerIaPadrao() {
    try {
      const salvo = localStorage.getItem(CHAVE_IA);
      return PROVEDORES.some((p) => p.id === salvo) ? salvo : "gemini";
    } catch {
      return "gemini";
    }
  }

  function salvarIaPadrao(iaId) {
    const valido = PROVEDORES.some((p) => p.id === iaId) ? iaId : "gemini";
    try {
      localStorage.setItem(CHAVE_IA, valido);
    } catch {
      // Ignora bloqueio de localStorage
    }
    return valido;
  }

  function obterProvedor(iaId) {
    return PROVEDORES.find((p) => p.id === iaId) || PROVEDORES[0];
  }

  function mostrarToast(mensagem) {
    const el = document.getElementById("toast-aviso");
    if (!el) return;
    el.textContent = mensagem;
    el.hidden = false;
    el.classList.add("visivel");
    if (timerToast) clearTimeout(timerToast);
    timerToast = setTimeout(() => {
      el.classList.remove("visivel");
      el.hidden = true;
    }, 3400);
  }

  async function copiarTexto(texto) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try {
        await navigator.clipboard.writeText(texto);
        return true;
      } catch {
        // Segue para fallback
      }
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = texto;
      ta.setAttribute("readonly", "true");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return Boolean(ok);
    } catch {
      return false;
    }
  }

  function instrucaoPorAcao(acao, duvidaLivre) {
    if (acao === "apenas-nota") {
      return "Responda considerando a minha anotação acima sobre este card.";
    }
    if (acao === "duvida" && String(duvidaLivre || "").trim()) {
      return `Minha dúvida: ${String(duvidaLivre).trim()}`;
    }
    if (acao === "exemplo") {
      return "Dê outro exemplo resolvido passo a passo com nível parecido para eu praticar.";
    }
    if (acao === "erros-comuns") {
      return "Quais são os erros mais comuns nesse assunto e como posso evitá-los na prova?";
    }
    return "Explique este conceito passo a passo de forma didática e intuitiva.";
  }

  function montarPrompt(contexto = {}, acao = "passo-a-passo", duvidaLivre = "", incluirNota = false) {
    const linhas = [];
    const disc = String(contexto.disciplina || "").replace(/\u00A0/g, " ").trim();
    const unid = contexto.unidade ? ` · Unidade ${contexto.unidade}` : "";
    const tipo = contexto.tipo || "tema";

    if (tipo === "card") {
      linhas.push(`Estou estudando${disc ? ` ${disc}${unid}` : ""} (graduação) e tenho uma dúvida neste flashcard:`);
      linhas.push("");
      linhas.push(`Pergunta: ${String(contexto.frente || "").trim()}`);
      if (contexto.graficoFrente && window.TutoriaGraficos) {
        const descG = window.TutoriaGraficos.descreverGraficoTexto(contexto.graficoFrente);
        if (descG) linhas.push(`Gráfico da pergunta: ${descG}`);
      }
      if (contexto.verso) {
        linhas.push(`Resposta de referência: ${String(contexto.verso).trim()}`);
      }
      if (contexto.graficoVerso && window.TutoriaGraficos) {
        const descGV = window.TutoriaGraficos.descreverGraficoTexto(contexto.graficoVerso);
        if (descGV) linhas.push(`Gráfico da resposta: ${descGV}`);
      }
    } else if (tipo === "quiz") {
      linhas.push(`Estou resolvendo uma questão de${disc ? ` ${disc}${unid}` : ""} (graduação):`);
      linhas.push("");
      linhas.push(`Enunciado: ${String(contexto.enunciado || "").trim()}`);
      if (contexto.grafico && window.TutoriaGraficos) {
        const descGQ = window.TutoriaGraficos.descreverGraficoTexto(contexto.grafico);
        if (descGQ) linhas.push(`Gráfico da questão: ${descGQ}`);
      }
      if (Array.isArray(contexto.alternativas) && contexto.alternativas.length > 0) {
        const letras = ["A", "B", "C", "D", "E"];
        linhas.push("Alternativas:");
        contexto.alternativas.forEach((alt, i) => {
          linhas.push(`${letras[i] || i + 1}) ${alt}`);
        });
      }
      if (contexto.explicacao) {
        linhas.push(`Gabarito / explicação: ${String(contexto.explicacao).trim()}`);
      }
    } else if (tipo === "disciplina") {
      linhas.push(`Estou estudando a disciplina ${disc || contexto.termo || ""} (graduação).`);
    } else {
      linhas.push(`Estou estudando o tema "${String(contexto.termo || disc || "").trim()}"${disc && contexto.termo ? ` em ${disc}` : ""} (graduação).`);
    }

    const notaTexto = incluirNota
      ? String(contexto.nota || (contexto.cardId && Tutoria.obterNotaCard ? Tutoria.obterNotaCard(contexto.cardId) : "") || "").trim()
      : "";
    if (notaTexto) {
      linhas.push("");
      linhas.push(`Minha anotação sobre este card: ${notaTexto}`);
    }

    linhas.push("");
    linhas.push(instrucaoPorAcao(acao, duvidaLivre));
    return linhas.join("\n").trim();
  }

  function gerarUrlProvedor(iaId, prompt) {
    const q = encodeURIComponent(prompt || "");
    if (iaId === "chatgpt") return `https://chatgpt.com/?q=${q}`;
    if (iaId === "claude") return `https://claude.ai/new?q=${q}`;
    if (iaId === "perplexity") return `https://www.perplexity.ai/search?q=${q}`;
    return "https://gemini.google.com/app";
  }

  async function enviarParaIA({ iaId, contexto, acao = "passo-a-passo", duvidaLivre = "", incluirNota = false }) {
    const prov = obterProvedor(iaId || lerIaPadrao());
    const prompt = montarPrompt(contexto, acao, duvidaLivre, incluirNota);
    const url = gerarUrlProvedor(prov.id, prompt);
    const copiado = await copiarTexto(prompt);

    if (prov.suportaQuery) {
      mostrarToast(copiado ? `Abrindo ${prov.nome} (prompt copiado)` : `Abrindo ${prov.nome}...`);
    } else {
      mostrarToast(copiado ? `Prompt copiado — cole no ${prov.nome}` : `Abrindo ${prov.nome}...`);
    }

    if (typeof window.TUTORIA_IA_ABRIR_HOOK === "function") {
      window.TUTORIA_IA_ABRIR_HOOK({ iaId: prov.id, url, prompt, copiado });
    } else {
      window.open(url, "_blank", "noopener,noreferrer");
    }

    return { iaId: prov.id, url, prompt, copiado };
  }

  async function compartilharOuCopiar({ contexto, acao = "passo-a-passo", duvidaLivre = "", incluirNota = false }) {
    const prompt = montarPrompt(contexto, acao, duvidaLivre, incluirNota);
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: contexto.disciplina || contexto.termo || "Dúvida — Tutoria",
          text: prompt
        });
        return { compartilhado: true, prompt };
      } catch {
        // Usuário cancelou ou erro: cai para cópia
      }
    }
    const copiado = await copiarTexto(prompt);
    mostrarToast(copiado ? "Prompt copiado para colar na sua IA" : "Não foi possível copiar o prompt");
    return { compartilhado: false, copiado, prompt };
  }

  function abrirPainelDuvida(contexto = {}) {
    const ov = document.getElementById("overlay-modal-ui");
    if (!ov) return;

    const iaEscolhida = lerIaPadrao();
    const prov = obterProvedor(iaEscolhida);
    const notaCard = contexto.cardId && Tutoria.obterNotaCard
      ? Tutoria.obterNotaCard(contexto.cardId)
      : String(contexto.nota || "").trim();
    const temNota = Boolean(notaCard);
    let anexarNota = temNota;

    const backdrop = document.createElement("div");
    backdrop.className = "sheet-backdrop";
    backdrop.addEventListener("click", () => Tutoria.fecharModalSimples("overlay-modal-ui"));

    const painel = document.createElement("div");
    painel.className = "sheet-painel modal-ia";
    painel.setAttribute("role", "dialog");
    painel.setAttribute("aria-modal", "true");
    painel.setAttribute("aria-label", `Tirar dúvida no ${prov.nome}`);

    const topo = document.createElement("div");
    topo.className = "sheet-topo";

    const titWrap = document.createElement("div");
    titWrap.className = "modal-ia-titulo-wrap";
    if (Icones) titWrap.appendChild(Icones.criar("sparkles", "icone-ui"));
    const h2 = document.createElement("h2");
    h2.textContent = `Tirar dúvida · ${prov.nome}`;
    titWrap.appendChild(h2);

    const btnX = document.createElement("button");
    btnX.type = "button";
    btnX.className = "btn-icone-compacto";
    btnX.setAttribute("aria-label", "Fechar painel de IA");
    if (Icones) btnX.appendChild(Icones.criar("x", "icone-ui"));
    btnX.addEventListener("click", () => Tutoria.fecharModalSimples("overlay-modal-ui"));
    topo.append(titWrap, btnX);

    // Caixa de anexar anotação sempre visível (marcável somente se houver anotação salva)
    const blocoNota = document.createElement("label");
    blocoNota.className = temNota ? "toggle-anexar-nota" : "toggle-anexar-nota desabilitada";

    const check = document.createElement("input");
    check.type = "checkbox";
    check.id = "check-ia-anexar-nota";
    check.checked = temNota;
    check.disabled = !temNota;

    const txtWrap = document.createElement("span");
    txtWrap.className = "toggle-anexar-nota-txt";
    const titNota = document.createElement("strong");
    titNota.textContent = "Anexar minha anotação";
    const prevNota = document.createElement("span");
    prevNota.className = "toggle-anexar-nota-previa";
    prevNota.textContent = temNota
      ? (notaCard.length > 72 ? `${notaCard.slice(0, 72)}…` : notaCard)
      : "Nenhuma anotação salva neste card";
    txtWrap.append(titNota, prevNota);

    blocoNota.append(check, txtWrap);

    check.addEventListener("change", () => {
      anexarNota = check.checked;
    });

    // Apenas as 3 ações rápidas (respeitando o checkbox de anexar anotação)
    const listaAcoes = document.createElement("div");
    listaAcoes.className = "modal-ia-acoes";

    ACOES_RAPIDAS.forEach((ac) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn-acao-secundaria modal-ia-acao-btn";
      b.dataset.iaAcao = ac.id;
      b.textContent = ac.rotulo;
      b.addEventListener("click", async () => {
        Tutoria.fecharModalSimples("overlay-modal-ui");
        await enviarParaIA({ iaId: iaEscolhida, contexto, acao: ac.id, incluirNota: anexarNota });
      });
      listaAcoes.appendChild(b);
    });

    painel.append(topo, blocoNota, listaAcoes);

    ov.replaceChildren(backdrop, painel);
    ov.hidden = false;
    document.body.classList.add("cards-tela-cheia-ativa");
  }

  function abrirPainelNota(card, { aoSalvar = null } = {}) {
    const ov = document.getElementById("overlay-modal-ui");
    if (!ov || !card || !card.id) return;

    const notaAtual = Tutoria.obterNotaCard ? Tutoria.obterNotaCard(card.id) : "";
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition || null;
    let reconhecimento = null;
    let gravando = false;
    let textoBaseVoz = "";

    function pararDitado(abortar = false) {
      if (reconhecimento) {
        const inst = reconhecimento;
        reconhecimento = null;
        try {
          if (abortar && typeof inst.abort === "function") inst.abort();
          else if (typeof inst.stop === "function") inst.stop();
        } catch {
          // Ignora erro ao encerrar reconhecimento
        }
      }
      gravando = false;
      atualizarBotaoMic();
    }

    function fecharNota() {
      pararDitado(true);
      Tutoria.fecharModalSimples("overlay-modal-ui");
    }

    const backdrop = document.createElement("div");
    backdrop.className = "sheet-backdrop";
    backdrop.addEventListener("click", fecharNota);

    const painel = document.createElement("div");
    painel.className = "sheet-painel modal-nota";
    painel.setAttribute("role", "dialog");
    painel.setAttribute("aria-modal", "true");
    painel.setAttribute("aria-label", "Anotação do card");

    const topo = document.createElement("div");
    topo.className = "sheet-topo";

    const titWrap = document.createElement("div");
    titWrap.className = "modal-ia-titulo-wrap";
    if (Icones) titWrap.appendChild(Icones.criar("notebook-pen", "icone-ui"));
    const h2 = document.createElement("h2");
    h2.textContent = "Anotação";
    titWrap.appendChild(h2);

    const btnX = document.createElement("button");
    btnX.type = "button";
    btnX.className = "btn-icone-compacto";
    btnX.setAttribute("aria-label", "Fechar anotação");
    if (Icones) btnX.appendChild(Icones.criar("x", "icone-ui"));
    btnX.addEventListener("click", fecharNota);
    topo.append(titWrap, btnX);

    const textarea = document.createElement("textarea");
    textarea.id = "input-nota-card";
    textarea.className = "campo-nota-card";
    textarea.rows = 5;
    textarea.value = notaAtual;
    textarea.placeholder = "Escreva sua dificuldade neste card, uma forma intuitiva que você usou para entender, um macete ou exemplo próprio...";
    textarea.setAttribute("aria-label", "Texto da anotação do card");

    const statusVoz = document.createElement("p");
    statusVoz.id = "status-voz-nota";
    statusVoz.className = "est-nota-rodape modal-nota-status";
    statusVoz.setAttribute("aria-live", "polite");
    statusVoz.hidden = true;

    const acoes = document.createElement("div");
    acoes.className = "modal-nota-acoes";

    const btnMic = document.createElement("button");
    btnMic.type = "button";
    btnMic.id = "btn-ditar-nota";
    btnMic.className = "btn-icone-card btn-mic-nota";
    btnMic.setAttribute("aria-label", "Ditar anotação por voz");
    btnMic.title = "Ditar por voz";

    function atualizarBotaoMic() {
      btnMic.classList.toggle("gravando", gravando);
      btnMic.setAttribute("aria-pressed", String(gravando));
      btnMic.setAttribute("aria-label", gravando ? "Parar transcrição por voz" : "Ditar anotação por voz");
      btnMic.title = gravando ? "Parar gravação" : "Ditar por voz";
      if (Icones) {
        btnMic.replaceChildren(Icones.criar(gravando ? "square" : "mic", "icone-ui"));
      }
    }
    atualizarBotaoMic();

    btnMic.addEventListener("click", () => {
      if (gravando) {
        pararDitado(false);
        statusVoz.hidden = true;
        return;
      }

      if (!SpeechRec) {
        statusVoz.textContent = "Transcrição por voz indisponível neste navegador (você pode usar o microfone do teclado).";
        statusVoz.hidden = false;
        return;
      }

      try {
        const rec = new SpeechRec();
        rec.lang = "pt-BR";
        rec.interimResults = true;
        rec.continuous = false;
        reconhecimento = rec;
        gravando = true;
        textoBaseVoz = textarea.value.trim();
        atualizarBotaoMic();
        statusVoz.textContent = "Ouvindo... fale sua anotação.";
        statusVoz.hidden = false;

        rec.onresult = (ev) => {
          let transcrito = "";
          for (let i = 0; i < ev.results.length; i += 1) {
            const res = ev.results[i];
            if (res && res[0] && res[0].transcript) {
              transcrito += res[0].transcript;
            }
          }
          const limpo = transcrito.trim();
          if (limpo) {
            textarea.value = textoBaseVoz ? `${textoBaseVoz} ${limpo}` : limpo;
          }
        };

        rec.onerror = (ev) => {
          const cod = ev?.error || "";
          if (cod === "not-allowed" || cod === "service-not-allowed") {
            statusVoz.textContent = "Permissão de microfone negada no navegador.";
          } else if (cod === "no-speech") {
            statusVoz.textContent = "Nenhuma fala detectada. Toque no microfone para tentar novamente.";
          } else if (cod === "network") {
            statusVoz.textContent = "A transcrição por voz precisa de conexão com a internet.";
          } else if (cod !== "aborted") {
            statusVoz.textContent = "Não foi possível transcrever agora.";
          }
          if (cod !== "aborted") statusVoz.hidden = false;
          reconhecimento = null;
          gravando = false;
          atualizarBotaoMic();
        };

        rec.onend = () => {
          reconhecimento = null;
          gravando = false;
          atualizarBotaoMic();
          if (statusVoz.textContent === "Ouvindo... fale sua anotação.") {
            statusVoz.hidden = true;
          }
        };

        rec.start();
      } catch {
        reconhecimento = null;
        gravando = false;
        atualizarBotaoMic();
        statusVoz.textContent = "Não foi possível iniciar o microfone.";
        statusVoz.hidden = false;
      }
    });

    const btnSalvar = document.createElement("button");
    btnSalvar.type = "button";
    btnSalvar.id = "btn-salvar-nota-card";
    btnSalvar.className = "btn-acao-primaria";
    btnSalvar.textContent = "Salvar anotação";
    btnSalvar.addEventListener("click", () => {
      pararDitado(true);
      const salva = Tutoria.salvarNotaCard ? Tutoria.salvarNotaCard(card.id, textarea.value) : "";
      Tutoria.fecharModalSimples("overlay-modal-ui");
      mostrarToast(salva ? "Anotação salva" : "Anotação removida");
      if (typeof aoSalvar === "function") aoSalvar(salva);
    });
    acoes.append(btnMic, btnSalvar);

    if (notaAtual) {
      const btnApagar = document.createElement("button");
      btnApagar.type = "button";
      btnApagar.id = "btn-apagar-nota-card";
      btnApagar.className = "btn-acao-secundaria";
      btnApagar.textContent = "Apagar";
      btnApagar.addEventListener("click", () => {
        pararDitado(true);
        if (Tutoria.salvarNotaCard) Tutoria.salvarNotaCard(card.id, "");
        Tutoria.fecharModalSimples("overlay-modal-ui");
        mostrarToast("Anotação removida");
        if (typeof aoSalvar === "function") aoSalvar("");
      });
      acoes.appendChild(btnApagar);
    }

    painel.append(topo, textarea, statusVoz, acoes);
    ov.replaceChildren(backdrop, painel);
    ov.hidden = false;
    document.body.classList.add("cards-tela-cheia-ativa");
    textarea.focus();
  }

  function criarBotaoIconeIA(contexto) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn-icone-card";
    btn.dataset.abrirIa = contexto?.tipo || "card";
    btn.setAttribute("aria-label", "Tirar dúvida na IA");
    btn.title = "Tirar dúvida na IA";
    if (Icones) btn.appendChild(Icones.criar("sparkles", "icone-ui"));
    btn.addEventListener("click", () => abrirPainelDuvida(contexto));
    return btn;
  }

  function criarBotaoIconeNota(card, { aoSalvar = null } = {}) {
    const btn = document.createElement("button");
    btn.type = "button";
    const temNota = Boolean(card && card.id && Tutoria.obterNotaCard && Tutoria.obterNotaCard(card.id));
    btn.className = temNota ? "btn-icone-card tem-nota" : "btn-icone-card";
    btn.dataset.abrirNota = card?.id || "";
    btn.setAttribute("aria-label", temNota ? "Editar anotação do card" : "Adicionar anotação ao card");
    btn.title = temNota ? "Editar anotação" : "Adicionar anotação";
    if (Icones) btn.appendChild(Icones.criar("notebook-pen", "icone-ui"));
    btn.addEventListener("click", () => {
      abrirPainelNota(card, {
        aoSalvar: (salva) => {
          btn.classList.toggle("tem-nota", Boolean(salva));
          btn.setAttribute("aria-label", salva ? "Editar anotação do card" : "Adicionar anotação ao card");
          btn.title = salva ? "Editar anotação" : "Adicionar anotação";
          if (typeof aoSalvar === "function") aoSalvar(salva);
        }
      });
    });
    return btn;
  }

  function criarBotaoDuvida(contexto, rotulo = "Tirar dúvida na IA") {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn-acao-secundaria btn-com-icone btn-ia-discreto";
    btn.dataset.abrirIa = contexto?.tipo || "tema";
    if (Icones) btn.appendChild(Icones.criar("sparkles", "icone-ui-sm"));
    const sp = document.createElement("span");
    sp.textContent = rotulo;
    btn.appendChild(sp);
    btn.addEventListener("click", () => abrirPainelDuvida(contexto));
    return btn;
  }

  window.TutoriaIA = {
    CHAVE_IA,
    PROVEDORES,
    lerIaPadrao,
    salvarIaPadrao,
    obterProvedor,
    montarPrompt,
    gerarUrlProvedor,
    enviarParaIA,
    compartilharOuCopiar,
    abrirPainelDuvida,
    abrirPainelNota,
    criarBotaoIconeIA,
    criarBotaoIconeNota,
    criarBotaoDuvida,
    mostrarToast
  };
})();
