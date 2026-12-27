(function () {
  const Tutoria = window.Tutoria;
  const Banco = window.TutoriaBanco;
  const Sessao = window.TutoriaSessao;
  const Wiki = window.TutoriaWiki;
  const IA = window.TutoriaIA;
  const Icones = window.TutoriaIcones;
  const Views = window.TutoriaViews || {};

  const estado = {
    semestreId: Tutoria.lerSemestreAtivo(),
    catalogo: null,
    ultimaDisciplinaId: "",
    cacheCardsSemestre: new Map(),
    cacheQuizzes: new Map(),
    eventoInstalacao: null,
    graficoFsAberto: false,
    buscaAberta: false,
    buscaLimite: 5,
    buscaModoDetalhe: false,
    renderSeq: 0
  };

  const elConteudo = document.getElementById("app-conteudo");
  const elBadgeSemestre = document.getElementById("badge-semestre-atual");
  const elBtnMenuSemestre = document.getElementById("btn-menu-semestre");
  const elMenuSemestre = document.getElementById("menu-semestre");
  const elMenuBackdrop = document.getElementById("menu-semestre-backdrop");
  const btnsSemestre = document.querySelectorAll("[data-semestre-opcao]");
  const btnsTema = document.querySelectorAll(".btn-tema");
  const btnsIaPadrao = document.querySelectorAll("[data-ia-padrao]");
  const elSecaoInstalar = document.getElementById("menu-secao-instalar");
  const elBtnInstalar = document.getElementById("btn-instalar-app");

  // Streak topo + popover
  const elBtnStreak = document.getElementById("btn-menu-streak");
  const elValorStreakTopo = document.getElementById("valor-streak-topo");
  const elMenuStreak = document.getElementById("menu-streak");
  const elStreakBackdrop = document.getElementById("menu-streak-backdrop");
  const elStreakDias = document.getElementById("streak-popover-dias");
  const elStreakHoje = document.getElementById("streak-popover-hoje");
  const elStreakMetas = document.getElementById("streak-popover-metas");
  const elLinkStreakPlano = document.getElementById("link-streak-plano");

  // Busca
  const elBtnAbrirBusca = document.getElementById("btn-abrir-busca");
  const elOverlayBusca = document.getElementById("overlay-busca");
  const elBtnFecharBusca = document.getElementById("btn-fechar-busca");
  const elInputBusca = document.getElementById("input-busca");
  const elBuscaResultados = document.getElementById("busca-resultados");

  // Gráfico fullscreen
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
    if (!bruto) return { rota: "inicio", param: "" };
    const [rota, ...resto] = bruto.split("/");
    return {
      rota: rota || "inicio",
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

  /* ===== Streak no Topo + Popover de Metas Diárias ===== */
  function aplicarVisualStreak(dias, ativoHoje = false) {
    const num = Math.max(0, Math.floor(Number(dias) || 0));
    let nivel = "1";
    if (num >= 100) nivel = "azul";
    else if (num >= 10) nivel = "2";

    if (elValorStreakTopo) {
      elValorStreakTopo.textContent = String(num);
    }
    if (elBtnStreak) {
      elBtnStreak.dataset.kiNivel = nivel;
      elBtnStreak.classList.toggle("ativo", Boolean(ativoHoje));
    }
    return nivel;
  }

  async function atualizarStreakTopo() {
    const revlogTodos = Banco ? await Banco.listarRevlog() : [];
    const seq = Tutoria.calcularSequenciaDias(revlogTodos);
    aplicarVisualStreak(seq.diasSeguidos, seq.ativoHoje);
    return { seq, revlogTodos };
  }

  async function abrirMenuStreak() {
    fecharMenuSemestre();
    if (!elMenuStreak) return;
    elMenuStreak.hidden = false;
    elBtnStreak.setAttribute("aria-expanded", "true");

    const [{ seq, revlogTodos }, mapaCards, mapaFsrs] = await Promise.all([
      atualizarStreakTopo(),
      obterCardsSemestre(estado.semestreId),
      Banco ? Banco.obterMapaCards() : Promise.resolve({})
    ]);

    elStreakDias.textContent = seq.diasSeguidos === 1
      ? "1 dia seguido"
      : `${seq.diasSeguidos} dias seguidos`;
    elStreakHoje.textContent = seq.revisoesHoje === 1
      ? "1 revisão feita hoje"
      : `${seq.revisoesHoje} revisões feitas hoje`;

    const sem = estado.catalogo?.[estado.semestreId];
    const linhas = [];

    (sem?.disciplinas || []).forEach((disc) => {
      const cardsPorUnid = mapaCards.get(disc.id) || { 1: [], 2: [], 3: [] };
      const meta = Tutoria.obterMetaDisciplina(disc.id, disc.nome);
      const revDisc = revlogTodos.filter((l) => l.disciplinaId === disc.id);
      const info = Tutoria.montarFilaSessaoDiaria({
        metaNovos: Tutoria.obterMetaNovos(disc.id),
        cardsPorUnidade: cardsPorUnid,
        mapaFsrs,
        revlog: revDisc
      });

      if (info.totalCardsDisciplina === 0) return;

      const row = document.createElement("div");
      row.className = "streak-meta-item";

      const nome = document.createElement("span");
      nome.className = "streak-meta-nome";
      nome.textContent = meta.nomeCurto;

      const st = document.createElement("span");
      if (info.fila.length === 0) {
        st.className = "streak-meta-status concluida";
        st.textContent = "Concluída";
      } else {
        st.className = "streak-meta-status";
        st.textContent = `Faltam ${info.fila.length}`;
      }

      row.append(nome, st);
      linhas.push(row);
    });

    if (linhas.length === 0) {
      const p = document.createElement("p");
      p.className = "est-linha-metricas";
      p.textContent = "Nenhuma disciplina com cards neste semestre.";
      elStreakMetas.replaceChildren(p);
    } else {
      elStreakMetas.replaceChildren(...linhas);
    }
  }

  function fecharMenuStreak() {
    if (!elMenuStreak || elMenuStreak.hidden) return;
    elMenuStreak.hidden = true;
    elBtnStreak.setAttribute("aria-expanded", "false");
  }

  function configurarMenuStreak() {
    elBtnStreak.addEventListener("click", () => {
      if (elMenuStreak.hidden) abrirMenuStreak();
      else fecharMenuStreak();
    });
    elStreakBackdrop.addEventListener("click", fecharMenuStreak);
    if (elLinkStreakPlano) {
      elLinkStreakPlano.addEventListener("click", fecharMenuStreak);
    }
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
      abrirGraficoFullscreen,
      atualizarStreakTopo
    };

    window.scrollTo(0, 0);

    if (rota === "disciplinas" && Views.disciplinas) {
      atualizarAbaInferior("disciplinas");
      await Views.disciplinas.renderizar(elConteudo, ctx);
    } else if (rota === "disciplina" && param && Views.disciplina) {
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
    } else if (Views.inicio) {
      atualizarAbaInferior("inicio");
      await Views.inicio.renderizar(elConteudo, ctx);
    }

    if (seq !== estado.renderSeq) return;
    atualizarStreakTopo().catch(() => {});
  }

  /* ===== Menu do Semestre + Temas + PWA ===== */
  function abrirMenuSemestre() {
    fecharMenuStreak();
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
        } else if (rota === "disciplinas") {
          renderizarRotaAtual();
        } else {
          if (window.location.hash !== "#inicio") {
            window.location.hash = "#inicio";
          } else {
            renderizarRotaAtual();
          }
        }
      });
    });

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

    if (IA && btnsIaPadrao.length > 0) {
      const atualizarIaAtiva = (iaAtual) => {
        btnsIaPadrao.forEach((b) => {
          const ativo = b.dataset.iaPadrao === iaAtual;
          b.classList.toggle("ativo", ativo);
          b.setAttribute("aria-checked", String(ativo));
        });
      };
      atualizarIaAtiva(IA.lerIaPadrao());
      btnsIaPadrao.forEach((btn) => {
        btn.addEventListener("click", () => {
          const salva = IA.salvarIaPadrao(btn.dataset.iaPadrao);
          atualizarIaAtiva(salva);
        });
      });
    }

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

  /* ===== Busca Inteligente (aliases, fuzzy, combinações de cards, limite 5->10, Wikipédia sempre acessível) ===== */
  function abrirDetalheNaBusca(renderFn) {
    estado.buscaModoDetalhe = true;
    const corpo = elOverlayBusca?.querySelector(".busca-corpo");
    if (corpo) corpo.scrollTop = 0;
    renderFn();
  }

  function irParaDisciplinaDaBusca(disciplinaId) {
    fecharBusca();
    if (disciplinaId) {
      window.location.hash = `#disciplina/${encodeURIComponent(disciplinaId)}`;
    }
  }

  function criarItemDisciplinaBloqueada(match) {
    const box = document.createElement("div");
    box.className = "est-linha-aberta busca-item busca-item-bloqueado";
    box.dataset.buscaBloqueada = match.disc.id;
    box.setAttribute("aria-disabled", "true");

    const linha = document.createElement("div");
    linha.className = "busca-linha-topo";
    const nome = document.createElement("span");
    nome.className = "busca-item-titulo";
    nome.textContent = match.nomeCurto;

    const lockBadge = document.createElement("span");
    lockBadge.className = "pill-bloqueado";
    lockBadge.append(Icones.criar("lock", "icone-lock-xs"));
    const spLock = document.createElement("span");
    spLock.textContent = `S${match.semestreId}`;
    lockBadge.appendChild(spLock);

    linha.append(nome, lockBadge);
    const dica = document.createElement("span");
    dica.className = "est-linha-metricas";
    dica.textContent = `Troque o perfil para S${match.semestreId} para acessar`;
    box.append(linha, dica);
    return box;
  }

  function criarItemDisciplinaAtiva(match) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "est-linha-aberta busca-item";
    btn.dataset.buscaDisciplina = match.disc.id;

    const linha = document.createElement("div");
    linha.className = "busca-linha-topo";
    const nome = document.createElement("span");
    nome.className = "busca-item-titulo";
    nome.textContent = match.nomeCurto;

    const sigla = document.createElement("span");
    sigla.className = "pill-contagem-cards";
    sigla.textContent = match.sigla;

    linha.append(nome, sigla);
    btn.appendChild(linha);
    btn.addEventListener("click", () => {
      if (Wiki && typeof Wiki.renderizarPaginaDisciplinaNoContainer === "function") {
        abrirDetalheNaBusca(() => {
          Wiki.renderizarPaginaDisciplinaNoContainer(elBuscaResultados, {
            disciplinaId: match.disc.id,
            nomeDisciplina: match.disc.nome,
            nomeCurto: match.nomeCurto,
            aoIrDisciplina: irParaDisciplinaDaBusca
          });
        });
      } else {
        irParaDisciplinaDaBusca(match.disc.id);
      }
    });
    return btn;
  }

  function criarBotaoExpandirBusca(totalDisponivel, termoBruto) {
    const btnMais = document.createElement("button");
    btnMais.type = "button";
    btnMais.id = "btn-busca-mais";
    btnMais.className = "btn-acao-secundaria busca-btn-mais";
    btnMais.dataset.buscaExpandir = "10";
    const prox = Math.min(10, totalDisponivel);
    btnMais.textContent = `Ver mais sugestões (${prox})`;
    btnMais.addEventListener("click", () => {
      estado.buscaLimite = 10;
      executarBusca(termoBruto);
    });
    return btnMais;
  }

  async function executarBusca(termoBruto) {
    estado.buscaModoDetalhe = false;
    const semAtual = estado.catalogo?.[estado.semestreId];
    const queryLimpa = Tutoria.normalizarBusca(termoBruto);
    const limiteAtual = Math.min(10, Math.max(5, estado.buscaLimite || 5));

    if (!queryLimpa) {
      const p = document.createElement("p");
      p.className = "est-nota-rodape";
      p.textContent = "Tente: cal card, cal 1, c1 card 2, cal u1 crd 3 ou um conceito (ex.: limite).";
      elBuscaResultados.replaceChildren(p);
      return;
    }

    const parsed = Tutoria.interpretarConsultaBusca(termoBruto, estado.catalogo, estado.semestreId);
    const mapaCardsAtivo = await obterCardsSemestre(estado.semestreId);

    const frag = document.createDocumentFragment();
    let totalSugestoes = 0;

    // 1. Modo cards/combinações ("cal card", "cal u1", "cal 1 card 2", "cal u1 crd 3", "card")
    if (parsed.pedeCards) {
      const matchesDisc = parsed.disciplinas.slice();
      const bloqueadas = matchesDisc.filter((m) => m.bloqueada);
      let ativas = matchesDisc.filter((m) => !m.bloqueada);

      // Se o usuário digitou apenas "card" ou "u1" sem nome de disciplina, busca nas disciplinas do semestre ativo
      if (matchesDisc.length === 0 && !parsed.textoLivre) {
        ativas = (semAtual?.disciplinas || []).map((disc) => {
          const meta = Tutoria.obterMetaDisciplina(disc.id, disc.nome);
          return {
            disc,
            semestreId: estado.semestreId,
            nomeCurto: meta.nomeCurto,
            sigla: meta.sigla,
            bloqueada: false,
            score: 50
          };
        });
      }

      // Disciplinas correspondentes em ordem natural (ex.: Cálculo I, Cálculo II [bloqueada em S1])
      if (matchesDisc.length > 0) {
        const ordenadas = matchesDisc
          .slice()
          .sort((a, b) => a.semestreId.localeCompare(b.semestreId) || a.nomeCurto.localeCompare(b.nomeCurto, "pt-BR"));
        const rotDisc = document.createElement("h3");
        rotDisc.className = "titulo-popover busca-secao-rotulo";
        rotDisc.textContent = "Disciplinas";
        frag.appendChild(rotDisc);

        ordenadas.forEach((m) => {
          totalSugestoes += 1;
          frag.appendChild(m.bloqueada ? criarItemDisciplinaBloqueada(m) : criarItemDisciplinaAtiva(m));
        });
      }

      // Gera combinações possíveis de cards APENAS para as disciplinas do semestre ativo
      const sugestoesExatas = [];
      const sugestoesPrefixo = [];
      const prefixoStr = parsed.cardNum ? String(parsed.cardNum) : "";

      ativas.forEach((m) => {
        const porUnid = mapaCardsAtivo.get(m.disc.id) || { 1: [], 2: [], 3: [] };
        const unidadesBusca = parsed.unidade ? [parsed.unidade] : Tutoria.UNIDADES_PADRAO;
        unidadesBusca.forEach((u) => {
          const lista = porUnid[u] || [];
          for (let i = 0; i < lista.length; i += 1) {
            const num = i + 1;
            const c = lista[i];
            if (!parsed.cardNum) {
              sugestoesExatas.push({ match: m, unidade: u, cardNum: num, card: c });
            } else if (num === parsed.cardNum) {
              sugestoesExatas.push({ match: m, unidade: u, cardNum: num, card: c });
            } else if (String(num).startsWith(prefixoStr)) {
              sugestoesPrefixo.push({ match: m, unidade: u, cardNum: num, card: c });
            }
          }
        });
      });

      const todosCardsCombinados = [...sugestoesExatas, ...sugestoesPrefixo];

      if (todosCardsCombinados.length > 0) {
        const rot = document.createElement("h3");
        rot.className = "titulo-popover busca-secao-rotulo";
        rot.textContent = "Cards";
        frag.appendChild(rot);

        const visiveis = todosCardsCombinados.slice(0, limiteAtual);
        visiveis.forEach((item) => {
          totalSugestoes += 1;
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "est-linha-aberta busca-item";
          btn.dataset.buscaCardSugestao = item.card.id;

          const titulo = document.createElement("span");
          titulo.className = "busca-item-titulo";
          titulo.textContent = `${item.match.nomeCurto} · Unid. ${item.unidade} · Card ${item.cardNum}`;

          const frente = document.createElement("p");
          frente.className = "busca-item-frente";
          frente.textContent = item.card.frente;

          btn.append(titulo, frente);
          btn.addEventListener("click", () => {
            if (Wiki && typeof Wiki.renderizarPaginaCardNoContainer === "function") {
              abrirDetalheNaBusca(() => {
                Wiki.renderizarPaginaCardNoContainer(elBuscaResultados, {
                  card: item.card,
                  disciplinaId: item.match.disc.id,
                  nomeDisciplina: item.match.nomeCurto,
                  unidade: item.unidade,
                  numeroCard: item.cardNum,
                  aoIrDisciplina: irParaDisciplinaDaBusca
                });
              });
            } else {
              fecharBusca();
              Sessao.abrirPreviewCard({
                card: item.card,
                disciplinaId: item.match.disc.id,
                nomeDisciplina: item.match.nomeCurto
              });
            }
          });
          frag.appendChild(btn);
        });

        if (todosCardsCombinados.length > limiteAtual && limiteAtual < 10) {
          frag.appendChild(criarBotaoExpandirBusca(todosCardsCombinados.length, termoBruto));
        }
      } else if (bloqueadas.length > 0 && ativas.length === 0) {
        // Disciplina somente de outro semestre: já foi exibida bloqueada acima, sem listar cards
      }
    }

    // 2. Sugestões de disciplina quando NÃO está no modo cards
    if (parsed.disciplinas.length > 0 && !parsed.pedeCards) {
      const ordenadas = parsed.disciplinas
        .slice()
        .sort((a, b) => a.semestreId.localeCompare(b.semestreId) || a.nomeCurto.localeCompare(b.nomeCurto, "pt-BR"));
      const rot = document.createElement("h3");
      rot.className = "titulo-popover busca-secao-rotulo";
      rot.textContent = "Disciplinas";
      frag.appendChild(rot);

      ordenadas.slice(0, limiteAtual).forEach((m) => {
        totalSugestoes += 1;
        frag.appendChild(m.bloqueada ? criarItemDisciplinaBloqueada(m) : criarItemDisciplinaAtiva(m));
      });
    }

    // 3. Busca textual livre em cards do semestre ativo (ex.: "limite", "derivada")
    if (!parsed.pedeCards && queryLimpa.length >= 2) {
      const disciplinasAtivas = semAtual?.disciplinas || [];
      const cardsEncontrados = [];

      for (const d of disciplinasAtivas) {
        const meta = Tutoria.obterMetaDisciplina(d.id, d.nome);
        const porUnid = mapaCardsAtivo.get(d.id) || { 1: [], 2: [], 3: [] };
        for (const u of Tutoria.UNIDADES_PADRAO) {
          const lista = porUnid[u] || [];
          for (let i = 0; i < lista.length; i += 1) {
            if (cardsEncontrados.length >= 12) break;
            const c = lista[i];
            const texto = Tutoria.normalizarBusca(`${c.id} ${c.frente} ${c.verso}`);
            if (texto.includes(queryLimpa)) {
              cardsEncontrados.push({ card: c, disc: d, nomeCurto: meta.nomeCurto, num: i + 1 });
            }
          }
          if (cardsEncontrados.length >= 12) break;
        }
        if (cardsEncontrados.length >= 12) break;
      }

      if (cardsEncontrados.length > 0) {
        const rot = document.createElement("h3");
        rot.className = "titulo-popover busca-secao-rotulo";
        rot.textContent = "Cards";
        frag.appendChild(rot);

        cardsEncontrados.slice(0, limiteAtual).forEach(({ card, disc, nomeCurto, num }) => {
          totalSugestoes += 1;
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "est-linha-aberta busca-item";
          btn.dataset.buscaCardSugestao = card.id;

          const metaTxt = document.createElement("span");
          metaTxt.className = "est-linha-metricas";
          metaTxt.textContent = `${nomeCurto} · Unid. ${card.unidade} · Card ${num}`;

          const frente = document.createElement("p");
          frente.className = "busca-item-frente";
          frente.textContent = card.frente;

          btn.append(metaTxt, frente);
          btn.addEventListener("click", () => {
            if (Wiki && typeof Wiki.renderizarPaginaCardNoContainer === "function") {
              abrirDetalheNaBusca(() => {
                Wiki.renderizarPaginaCardNoContainer(elBuscaResultados, {
                  card,
                  disciplinaId: disc.id,
                  nomeDisciplina: nomeCurto,
                  unidade: card.unidade,
                  numeroCard: num,
                  aoIrDisciplina: irParaDisciplinaDaBusca
                });
              });
            } else {
              fecharBusca();
              Sessao.abrirPreviewCard({
                card,
                disciplinaId: disc.id,
                nomeDisciplina: nomeCurto
              });
            }
          });
          frag.appendChild(btn);
        });

        if (cardsEncontrados.length > limiteAtual && limiteAtual < 10) {
          frag.appendChild(criarBotaoExpandirBusca(cardsEncontrados.length, termoBruto));
        }
      }
    }

    // 4. Busca direta na Wikipédia (pt) dentro da própria aba de busca
    const temApenasBloqueada = parsed.disciplinas.length > 0 && parsed.disciplinas.every((m) => m.bloqueada);
    if (Wiki && !parsed.pedeCards && !temApenasBloqueada && queryLimpa.length >= 2) {
      const rotW = document.createElement("h3");
      rotW.className = "titulo-popover busca-secao-rotulo";
      rotW.textContent = "Wikipédia";
      frag.appendChild(rotW);

      const btnWiki = document.createElement("button");
      btnWiki.type = "button";
      btnWiki.className = "est-linha-aberta busca-item busca-item-wiki";
      btnWiki.dataset.buscaWiki = termoBruto.trim();

      const linhaW = document.createElement("div");
      linhaW.className = "busca-linha-topo";

      const esqW = document.createElement("span");
      esqW.className = "busca-wiki-esq";
      esqW.append(Icones.criar("book-open", "icone-ui-sm"));
      const txtW = document.createElement("span");
      txtW.className = "busca-item-titulo";
      txtW.textContent = `Pesquisar "${termoBruto.trim()}" na Wikipédia`;
      esqW.appendChild(txtW);

      linhaW.appendChild(esqW);
      btnWiki.appendChild(linhaW);
      btnWiki.addEventListener("click", () => {
        abrirDetalheNaBusca(() => {
          Wiki.renderizarArtigoNoContainer(elBuscaResultados, termoBruto.trim());
        });
      });
      frag.appendChild(btnWiki);
      totalSugestoes += 1;

      if (IA) {
        const btnIa = document.createElement("button");
        btnIa.type = "button";
        btnIa.className = "est-linha-aberta busca-item busca-item-ia";
        btnIa.dataset.buscaIa = termoBruto.trim();

        const linhaIa = document.createElement("div");
        linhaIa.className = "busca-linha-topo";

        const esqIa = document.createElement("span");
        esqIa.className = "busca-wiki-esq";
        esqIa.append(Icones.criar("sparkles", "icone-ui-sm"));
        const txtIa = document.createElement("span");
        txtIa.className = "busca-item-titulo";
        txtIa.textContent = `Perguntar "${termoBruto.trim()}" na IA`;
        esqIa.appendChild(txtIa);

        linhaIa.appendChild(esqIa);
        btnIa.appendChild(linhaIa);
        btnIa.addEventListener("click", () => {
          IA.abrirPainelDuvida({ tipo: "tema", termo: termoBruto.trim() });
        });
        frag.appendChild(btnIa);
        totalSugestoes += 1;
      }
    }

    if (totalSugestoes === 0) {
      const p = document.createElement("p");
      p.className = "est-nota-rodape";
      p.textContent = "Nenhuma sugestão encontrada.";
      elBuscaResultados.replaceChildren(p);
      return;
    }

    elBuscaResultados.replaceChildren(frag);
    Tutoria.renderizarMath(elBuscaResultados);
  }

  function abrirBusca() {
    fecharMenuSemestre();
    fecharMenuStreak();
    estado.buscaAberta = true;
    estado.buscaLimite = 5;
    estado.buscaModoDetalhe = false;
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
    estado.buscaModoDetalhe = false;
    estado.buscaLimite = 5;
    elOverlayBusca.hidden = true;
    document.body.classList.remove("cards-tela-cheia-ativa");
  }

  function voltarOuFecharBusca() {
    if (estado.buscaModoDetalhe) {
      estado.buscaModoDetalhe = false;
      executarBusca(elInputBusca.value);
      return;
    }
    fecharBusca();
  }

  function configurarBuscaEOverlays() {
    elBtnAbrirBusca.addEventListener("click", abrirBusca);
    elBtnFecharBusca.addEventListener("click", voltarOuFecharBusca);
    elInputBusca.addEventListener("input", () => {
      estado.buscaLimite = 5;
      executarBusca(elInputBusca.value);
    });
    elBtnFecharGraficoFs.addEventListener("click", fecharGraficoFullscreen);

    window.addEventListener("keydown", (evento) => {
      if (evento.key !== "Escape") return;
      const ovModal = document.getElementById("overlay-modal-ui");
      if (ovModal && !ovModal.hidden) {
        evento.preventDefault();
        Tutoria.fecharModalSimples("overlay-modal-ui");
      } else if (estado.graficoFsAberto) {
        evento.preventDefault();
        fecharGraficoFullscreen();
      } else if (estado.buscaAberta) {
        evento.preventDefault();
        voltarOuFecharBusca();
      } else if (!elMenuStreak.hidden) {
        evento.preventDefault();
        fecharMenuStreak();
      } else if (!elMenuSemestre.hidden) {
        evento.preventDefault();
        fecharMenuSemestre();
      }
    });
  }

  async function iniciar() {
    configurarMenuSemestre();
    configurarMenuStreak();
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
      window.location.hash = "#inicio";
    } else {
      await renderizarRotaAtual();
    }
  }

  window.TutoriaApp = {
    aplicarVisualStreak
  };

  iniciar();
})();
