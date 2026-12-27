(function () {
  const Tutoria = window.Tutoria;
  const Sessao = window.TutoriaSessao;
  const Views = window.TutoriaViews || {};

  const estado = {
    semestreId: Tutoria.lerSemestreAtivo(),
    catalogo: null,
    ultimaDisciplinaId: "",
    cacheCardsSemestre: new Map(), // semId -> Map(discId -> {1,2,3})
    cacheQuizzes: new Map(), // `${semId}:${discId}` -> {1,2,3}
    eventoInstalacao: null,
    graficoFsAberto: false,
    buscaAberta: false,
    renderSeq: 0
  };

  const elConteudo = document.getElementById("app-conteudo");
  const elBadgeSemestre = document.getElementById("badge-semestre-atual");
  const elBtnMenuSemestre = document.getElementById("btn-menu-semestre");
  const elMenuSemestre = document.getElementById("menu-semestre");
  const elMenuBackdrop = document.getElementById("menu-semestre-backdrop");
  const btnsSemestre = document.querySelectorAll("[data-semestre-opcao]");
  const btnsTema = document.querySelectorAll(".btn-tema");
  const elSecaoInstalar = document.getElementById("menu-secao-instalar");
  const elBtnInstalar = document.getElementById("btn-instalar-app");

  const elBtnAbrirBusca = document.getElementById("btn-abrir-busca");
  const elOverlayBusca = document.getElementById("overlay-busca");
  const elBtnFecharBusca = document.getElementById("btn-fechar-busca");
  const elInputBusca = document.getElementById("input-busca");
  const elBuscaResultados = document.getElementById("busca-resultados");

  const elOverlayGraficoFs = document.getElementById("overlay-grafico-fs");
  const elGraficoFsTag = document.getElementById("grafico-fs-tag");
  const elGraficoFsTitulo = document.getElementById("grafico-fs-titulo");
  const elGraficoFsDesc = document.getElementById("grafico-fs-desc");
  const elGraficoFsSlot = document.getElementById("grafico-fs-slot");
  const elBtnFecharGraficoFs = document.getElementById("btn-fechar-grafico-fs");

  const abasInferiores = document.querySelectorAll(".aba-inferior");

  function appEstaInstalado() {
    return (
      window.matchMedia("(display-mode: standalone)").matches ||
      window.matchMedia("(display-mode: fullscreen)").matches ||
      window.navigator.standalone === true
    );
  }

  async function obterCardsDisciplina(semId, discId) {
    if (!estado.cacheCardsSemestre.has(semId)) {
      estado.cacheCardsSemestre.set(semId, new Map());
    }
    const mapa = estado.cacheCardsSemestre.get(semId);
    if (mapa.has(discId)) return mapa.get(discId);
    const porUnid = await Tutoria.carregarCardsDisciplina(semId, discId);
    mapa.set(discId, porUnid);
    return porUnid;
  }

  async function obterCardsSemestre(semId) {
    if (!estado.cacheCardsSemestre.has(semId)) {
      estado.cacheCardsSemestre.set(semId, new Map());
    }
    const mapa = estado.cacheCardsSemestre.get(semId);
    const sem = estado.catalogo?.[semId];
    if (sem && Array.isArray(sem.disciplinas)) {
      const faltando = sem.disciplinas.filter((d) => !mapa.has(d.id));
      if (faltando.length > 0) {
        await Promise.all(
          faltando.map(async (disc) => {
            const porUnid = await Tutoria.carregarCardsDisciplina(semId, disc.id);
            mapa.set(disc.id, porUnid);
          })
        );
      }
    }
    return mapa;
  }

  async function obterQuizzesDisciplina(semId, discId) {
    const chave = `${semId}:${discId}`;
    if (estado.cacheQuizzes.has(chave)) return estado.cacheQuizzes.get(chave);
    const dados = await Tutoria.carregarQuizzesDisciplina(semId, discId);
    estado.cacheQuizzes.set(chave, dados);
    return dados;
  }

  function atualizarBadgeSemestre() {
    if (elBadgeSemestre) elBadgeSemestre.textContent = `S${estado.semestreId}`;
    btnsSemestre.forEach((btn) => {
      const ativo = btn.dataset.semestreOpcao === estado.semestreId;
      btn.classList.toggle("ativo", ativo);
      btn.setAttribute("aria-checked", String(ativo));
    });
  }

  function atualizarAbaInferior(abaAtiva) {
    abasInferiores.forEach((link) => {
      const ativo = link.dataset.aba === abaAtiva;
      link.classList.toggle("ativo", ativo);
      if (ativo) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
  }

  function parsearHash() {
    const bruto = (window.location.hash || "").replace(/^#\/?/, "").trim();
    if (!bruto) return { rota: "disciplinas", param: "" };
    const [rota, ...resto] = bruto.split("/");
    return {
      rota: rota || "disciplinas",
      param: resto.length > 0 ? decodeURIComponent(resto.join("/")) : ""
    };
  }

  function abrirGraficoFullscreen({ tag = "GRÁFICO", titulo = "", desc = "", svg }) {
    if (!svg || !elOverlayGraficoFs) return;
    estado.graficoFsAberto = true;
    elGraficoFsTag.textContent = tag;
    elGraficoFsTitulo.textContent = titulo;
    elGraficoFsDesc.textContent = desc;
    const clone = svg.cloneNode(true);
    clone.classList.add("est-svg-ampliado");
    elGraficoFsSlot.replaceChildren(clone);
    elOverlayGraficoFs.hidden = false;
    document.body.classList.add("cards-tela-cheia-ativa");
  }

  function fecharGraficoFullscreen() {
    if (!estado.graficoFsAberto) return;
    estado.graficoFsAberto = false;
    elOverlayGraficoFs.hidden = true;
    elGraficoFsSlot.replaceChildren();
    document.body.classList.remove("cards-tela-cheia-ativa");
  }

  async function renderizarRotaAtual() {
    if (!estado.catalogo) return;
    const seq = ++estado.renderSeq;
    const { rota, param } = parsearHash();

    const ctx = {
      semestreId: estado.semestreId,
      catalogo: estado.catalogo,
      ultimaDisciplinaId: estado.ultimaDisciplinaId,
      registrarUltimaDisciplina: (id) => { estado.ultimaDisciplinaId = id; },
      obterCardsSemestre,
      obterCardsDisciplina,
      obterQuizzesDisciplina,
      abrirGraficoFullscreen
    };

    window.scrollTo(0, 0);

    if (rota === "disciplina" && param && Views.disciplina) {
      atualizarAbaInferior("disciplinas");
      await Views.disciplina.renderizar(elConteudo, ctx, param);
    } else if (rota === "quiz" && param && Views.quiz) {
      atualizarAbaInferior("disciplinas");
      await Views.quiz.renderizar(elConteudo, ctx, param);
    } else if (rota === "plano" && Views.plano) {
      atualizarAbaInferior("plano");
      await Views.plano.renderizar(elConteudo, ctx, param);
    } else if (rota === "estatisticas" && Views.estatisticas) {
      atualizarAbaInferior("estatisticas");
      await Views.estatisticas.renderizar(elConteudo, ctx, param);
    } else if (Views.disciplinas) {
      atualizarAbaInferior("disciplinas");
      await Views.disciplinas.renderizar(elConteudo, ctx);
    }

    if (seq !== estado.renderSeq) return;
  }

  /* ===== Menu do Semestre + Temas + PWA ===== */
  function abrirMenuSemestre() {
    if (!elMenuSemestre) return;
    elMenuSemestre.hidden = false;
    elBtnMenuSemestre.setAttribute("aria-expanded", "true");
  }

  function fecharMenuSemestre() {
    if (!elMenuSemestre || elMenuSemestre.hidden) return;
    elMenuSemestre.hidden = true;
    elBtnMenuSemestre.setAttribute("aria-expanded", "false");
  }

  function configurarMenuSemestre() {
    atualizarBadgeSemestre();

    elBtnMenuSemestre.addEventListener("click", () => {
      if (elMenuSemestre.hidden) abrirMenuSemestre();
      else fecharMenuSemestre();
    });

    elMenuBackdrop.addEventListener("click", fecharMenuSemestre);

    btnsSemestre.forEach((btn) => {
      btn.addEventListener("click", () => {
        const novoSem = Tutoria.salvarSemestreAtivo(btn.dataset.semestreOpcao);
        fecharMenuSemestre();
        if (novoSem === estado.semestreId) return;
        estado.semestreId = novoSem;
        estado.ultimaDisciplinaId = "";
        atualizarBadgeSemestre();

        const { rota } = parsearHash();
        if (rota === "plano") {
          window.location.hash = "#plano";
          renderizarRotaAtual();
        } else if (rota === "estatisticas") {
          window.location.hash = "#estatisticas";
          renderizarRotaAtual();
        } else {
          if (window.location.hash !== "#disciplinas") {
            window.location.hash = "#disciplinas";
          } else {
            renderizarRotaAtual();
          }
        }
      });
    });

    // Temas
    const atualizarTemaAtivo = (temaAtual) => {
      btnsTema.forEach((b) => {
        const ativo = b.dataset.temaOpcao === temaAtual;
        b.classList.toggle("ativo", ativo);
        b.setAttribute("aria-pressed", String(ativo));
      });
    };
    atualizarTemaAtivo(Tutoria.lerTema());
    btnsTema.forEach((btn) => {
      btn.addEventListener("click", () => {
        const escolhido = Tutoria.aplicarTema(btn.dataset.temaOpcao);
        atualizarTemaAtivo(escolhido);
      });
    });

    // Instalação PWA discreta dentro do menu
    const atualizarBotaoInstalar = () => {
      const mostrar = !appEstaInstalado() && Boolean(estado.eventoInstalacao);
      if (elBtnInstalar) elBtnInstalar.hidden = !mostrar;
      if (elSecaoInstalar) elSecaoInstalar.hidden = !mostrar;
    };
    atualizarBotaoInstalar();

    window.addEventListener("beforeinstallprompt", (ev) => {
      ev.preventDefault();
      if (appEstaInstalado()) return;
      estado.eventoInstalacao = ev;
      atualizarBotaoInstalar();
    });

    window.addEventListener("appinstalled", () => {
      estado.eventoInstalacao = null;
      atualizarBotaoInstalar();
    });

    if (elBtnInstalar) {
      elBtnInstalar.addEventListener("click", async () => {
        if (!estado.eventoInstalacao) return;
        const prompt = estado.eventoInstalacao;
        estado.eventoInstalacao = null;
        atualizarBotaoInstalar();
        try {
          await prompt.prompt();
          await prompt.userChoice;
        } catch {
          // Ignora cancelamento
        }
      });
    }
  }

  /* ===== Busca Rápida (disciplinas + cards do semestre ativo) ===== */
  async function executarBusca(termoBruto) {
    const termo = Tutoria.normalizarBusca(termoBruto);
    const sem = estado.catalogo?.[estado.semestreId];
    const disciplinas = sem?.disciplinas || [];

    if (!termo) {
      const p = document.createElement("p");
      p.className = "est-nota-rodape";
      p.textContent = `Digite para buscar em ${sem ? sem.titulo : "este semestre"} (disciplinas e cards).`;
      elBuscaResultados.replaceChildren(p);
      return;
    }

    const mapaCards = await obterCardsSemestre(estado.semestreId);
    const discEncontradas = disciplinas.filter((d) =>
      Tutoria.normalizarBusca(d.nome).includes(termo)
    );

    const cardsEncontrados = [];
    for (const d of disciplinas) {
      const porUnid = mapaCards.get(d.id) || { 1: [], 2: [], 3: [] };
      for (const u of Tutoria.UNIDADES_PADRAO) {
        const lista = porUnid[u] || [];
        for (const c of lista) {
          if (cardsEncontrados.length >= 25) break;
          const texto = Tutoria.normalizarBusca(`${c.id} ${c.frente} ${c.verso}`);
          if (texto.includes(termo)) {
            cardsEncontrados.push({ card: c, disc: d });
          }
        }
        if (cardsEncontrados.length >= 25) break;
      }
      if (cardsEncontrados.length >= 25) break;
    }

    if (discEncontradas.length === 0 && cardsEncontrados.length === 0) {
      const p = document.createElement("p");
      p.className = "est-nota-rodape";
      p.textContent = "Nenhum resultado encontrado neste semestre.";
      elBuscaResultados.replaceChildren(p);
      return;
    }

    const frag = document.createDocumentFragment();

    if (discEncontradas.length > 0) {
      const rot = document.createElement("p");
      rot.className = "rotulo-secao busca-secao-rotulo";
      rot.textContent = "DISCIPLINAS";
      frag.appendChild(rot);

      discEncontradas.forEach((d) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "est-linha-aberta busca-item";
        const nome = document.createElement("span");
        nome.className = "busca-item-titulo";
        nome.textContent = d.nome;
        btn.appendChild(nome);
        btn.addEventListener("click", () => {
          fecharBusca();
          window.location.hash = `#disciplina/${encodeURIComponent(d.id)}`;
        });
        frag.appendChild(btn);
      });
    }

    if (cardsEncontrados.length > 0) {
      const rot = document.createElement("p");
      rot.className = "rotulo-secao busca-secao-rotulo";
      rot.textContent = "CARDS";
      frag.appendChild(rot);

      cardsEncontrados.forEach(({ card, disc }) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "est-linha-aberta busca-item";

        const meta = document.createElement("span");
        meta.className = "est-linha-metricas";
        meta.textContent = `${disc.nome} · Unid. ${card.unidade}`;

        const frente = document.createElement("p");
        frente.className = "busca-item-frente";
        frente.textContent = card.frente;

        btn.append(meta, frente);
        btn.addEventListener("click", () => {
          fecharBusca();
          Sessao.abrirPreviewCard({
            card,
            disciplinaId: disc.id,
            nomeDisciplina: disc.nome
          });
        });
        frag.appendChild(btn);
      });
    }

    elBuscaResultados.replaceChildren(frag);
    Tutoria.renderizarMath(elBuscaResultados);
  }

  function abrirBusca() {
    fecharMenuSemestre();
    estado.buscaAberta = true;
    elOverlayBusca.hidden = false;
    document.body.classList.add("cards-tela-cheia-ativa");
    elInputBusca.value = "";
    executarBusca("");
    elInputBusca.focus();
    obterCardsSemestre(estado.semestreId).catch(() => {});
  }

  function fecharBusca() {
    if (!estado.buscaAberta) return;
    estado.buscaAberta = false;
    elOverlayBusca.hidden = true;
    document.body.classList.remove("cards-tela-cheia-ativa");
  }

  function configurarBuscaEOverlays() {
    elBtnAbrirBusca.addEventListener("click", abrirBusca);
    elBtnFecharBusca.addEventListener("click", fecharBusca);
    elInputBusca.addEventListener("input", () => executarBusca(elInputBusca.value));
    elBtnFecharGraficoFs.addEventListener("click", fecharGraficoFullscreen);

    window.addEventListener("keydown", (evento) => {
      if (evento.key !== "Escape") return;
      if (estado.graficoFsAberto) {
        evento.preventDefault();
        fecharGraficoFullscreen();
      } else if (estado.buscaAberta) {
        evento.preventDefault();
        fecharBusca();
      } else if (!elMenuSemestre.hidden) {
        evento.preventDefault();
        fecharMenuSemestre();
      }
    });
  }

  async function iniciar() {
    configurarMenuSemestre();
    configurarBuscaEOverlays();

    try {
      estado.catalogo = await Tutoria.carregarCatalogo();
    } catch (erro) {
      Tutoria.mostrarAviso(elConteudo, `Erro ao carregar catálogo: ${erro.message}`);
      console.error(erro);
      return;
    }

    window.addEventListener("hashchange", renderizarRotaAtual);

    if (!window.location.hash) {
      window.location.hash = "#disciplinas";
    } else {
      await renderizarRotaAtual();
    }
  }

  iniciar();
})();
