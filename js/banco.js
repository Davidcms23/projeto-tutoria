(function () {
  const DB_NOME = "tutoria_db_v1";
  const DB_VERSAO = 1;
  const STORE_CARDS = "cards_fsrs";
  const STORE_REVLOG = "revlog";
  const STORE_META = "meta";

  const PREFIXO_DISCIPLINA = {
    alg: "algoritmos",
    est: "estatistica-descritiva",
    ops: "orientacao-profissional",
    cal1: "calculo-1",
    gav: "geometria-analitica",
    lp: "linguagens-programacao",
    prob1: "probabilidade-1",
    alglin: "algebra-linear",
    cal2: "calculo-2"
  };

  let promessaDb = null;
  let dbAberto = null;
  let memoriaFallback = null;

  function inferirMetadadosPorId(cardId) {
    const m = /^([a-z0-9]+)-u([123])-c\d+$/i.exec(String(cardId || ""));
    if (!m) return { disciplinaId: "", unidade: 1 };
    return {
      disciplinaId: PREFIXO_DISCIPLINA[m[1].toLowerCase()] || "",
      unidade: Number(m[2]) || 1
    };
  }

  function usarMemoriaFallback() {
    if (!memoriaFallback) {
      memoriaFallback = {
        cards: new Map(),
        revlog: [],
        meta: new Map(),
        nextId: 1
      };
    }
    return memoriaFallback;
  }

  function abrirIndexedDB() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === "undefined") {
        resolve(null);
        return;
      }

      const req = indexedDB.open(DB_NOME, DB_VERSAO);

      req.onupgradeneeded = (event) => {
        const db = event.target.result;

        if (!db.objectStoreNames.contains(STORE_CARDS)) {
          const storeCards = db.createObjectStore(STORE_CARDS, { keyPath: "cardId" });
          storeCards.createIndex("por_disciplina", "disciplinaId", { unique: false });
          storeCards.createIndex("por_due", "due", { unique: false });
        }

        if (!db.objectStoreNames.contains(STORE_REVLOG)) {
          const storeLog = db.createObjectStore(STORE_REVLOG, { keyPath: "id", autoIncrement: true });
          storeLog.createIndex("por_card", "cardId", { unique: false });
          storeLog.createIndex("por_disciplina", "disciplinaId", { unique: false });
          storeLog.createIndex("por_data", "timestamp", { unique: false });
        }

        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: "chave" });
        }
      };

      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error("Erro ao abrir IndexedDB."));
    });
  }

  function executarReq(req) {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function aguardarTx(tx) {
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error("Transação abortada."));
    });
  }

  function solicitarPersistenciaSilenciosa() {
    try {
      if (navigator.storage && typeof navigator.storage.persist === "function") {
        navigator.storage.persist().catch(() => {});
      }
    } catch {
      // Ignora caso o navegador não permita persistência automática
    }
  }

  async function obterMetaInterno(db, chave) {
    if (!db) {
      return usarMemoriaFallback().meta.get(chave) ?? null;
    }
    const tx = db.transaction(STORE_META, "readonly");
    const item = await executarReq(tx.objectStore(STORE_META).get(chave));
    return item ? item.valor : null;
  }

  async function salvarMetaInterno(db, chave, valor) {
    if (!db) {
      usarMemoriaFallback().meta.set(chave, valor);
      return;
    }
    const tx = db.transaction(STORE_META, "readwrite");
    tx.objectStore(STORE_META).put({ chave, valor });
    await aguardarTx(tx);
  }

  async function migrarProgressoLegado(db) {
    const jaMigrou = await obterMetaInterno(db, "migracao_v1_concluida");
    if (jaMigrou) return;

    const Tutoria = window.Tutoria;
    const FSRS = window.TutoriaFSRS;
    if (!Tutoria || !FSRS) return;

    const progressoLegado = Tutoria.lerProgresso();
    const mapaCards = progressoLegado.cards || {};
    const idsMarcados = Object.keys(mapaCards).filter((id) => mapaCards[id] === true);

    if (idsMarcados.length > 0) {
      const agora = Date.now();
      const existentes = await listarTodosCardsInterno(db);
      const mapaExistentes = new Set(existentes.map((c) => c.cardId));

      const novosRegistros = [];
      idsMarcados.forEach((cardId) => {
        if (mapaExistentes.has(cardId)) return;
        const { disciplinaId, unidade } = inferirMetadadosPorId(cardId);
        const inicial = FSRS.criarEstadoInicial(cardId, disciplinaId, unidade);
        const agendado = FSRS.agendar(inicial, 3, agora);
        novosRegistros.push(agendado);
      });

      if (novosRegistros.length > 0) {
        if (!db) {
          const mem = usarMemoriaFallback();
          novosRegistros.forEach((reg) => mem.cards.set(reg.cardId, reg));
        } else {
          const tx = db.transaction(STORE_CARDS, "readwrite");
          const store = tx.objectStore(STORE_CARDS);
          novosRegistros.forEach((reg) => store.put(reg));
          await aguardarTx(tx);
        }
      }
    }

    await salvarMetaInterno(db, "migracao_v1_concluida", true);
  }

  async function listarTodosCardsInterno(db) {
    if (!db) {
      return Array.from(usarMemoriaFallback().cards.values());
    }
    const tx = db.transaction(STORE_CARDS, "readonly");
    const lista = await executarReq(tx.objectStore(STORE_CARDS).getAll());
    return Array.isArray(lista) ? lista : [];
  }

  async function iniciar() {
    if (!promessaDb) {
      promessaDb = (async () => {
        try {
          dbAberto = await abrirIndexedDB();
        } catch (erro) {
          console.error("IndexedDB indisponível, usando memória:", erro);
          dbAberto = null;
        }
        solicitarPersistenciaSilenciosa();
        await migrarProgressoLegado(dbAberto);
        return dbAberto;
      })();
    }
    return promessaDb;
  }

  async function obterCard(cardId) {
    const db = await iniciar();
    if (!db) {
      return usarMemoriaFallback().cards.get(cardId) || null;
    }
    const tx = db.transaction(STORE_CARDS, "readonly");
    const item = await executarReq(tx.objectStore(STORE_CARDS).get(cardId));
    return item || null;
  }

  async function listarTodosCards() {
    const db = await iniciar();
    return listarTodosCardsInterno(db);
  }

  async function listarCardsDisciplina(disciplinaId) {
    const todos = await listarTodosCards();
    return todos.filter((c) => c.disciplinaId === disciplinaId);
  }

  async function obterMapaCards() {
    const todos = await listarTodosCards();
    const mapa = {};
    todos.forEach((item) => {
      if (item && item.cardId) {
        mapa[item.cardId] = item;
      }
    });
    return mapa;
  }

  async function registrarRevisao(card, disciplinaId, unidade, nota, agoraMs = Date.now()) {
    const db = await iniciar();
    const FSRS = window.TutoriaFSRS;
    const Tutoria = window.Tutoria;

    const cardId = card.id || card.cardId;
    const unid = Number(unidade || card.unidade || 1);
    const anterior = (await obterCard(cardId)) || FSRS.criarEstadoInicial(cardId, disciplinaId, unid);
    anterior.disciplinaId = disciplinaId || anterior.disciplinaId;
    anterior.unidade = unid;

    const rAntes = FSRS.calcularRetentividade(anterior, agoraMs);
    const novoEstado = FSRS.agendar(anterior, nota, agoraMs);

    const entradaLog = {
      cardId,
      disciplinaId: novoEstado.disciplinaId,
      unidade: novoEstado.unidade,
      rating: Number(nota),
      timestamp: agoraMs,
      stability: novoEstado.stability,
      difficulty: novoEstado.difficulty,
      retrievability: rAntes === null ? 1 : Math.round(rAntes * 10000) / 10000,
      state: novoEstado.state,
      scheduledDays: novoEstado.scheduledDays
    };

    if (!db) {
      const mem = usarMemoriaFallback();
      mem.cards.set(cardId, novoEstado);
      mem.revlog.push({ id: mem.nextId++, ...entradaLog });
    } else {
      const tx = db.transaction([STORE_CARDS, STORE_REVLOG], "readwrite");
      tx.objectStore(STORE_CARDS).put(novoEstado);
      tx.objectStore(STORE_REVLOG).add(entradaLog);
      await aguardarTx(tx);
    }

    if (Tutoria) {
      Tutoria.salvarProgresso("cards", cardId, true);
    }

    return { estado: novoEstado, log: entradaLog };
  }

  async function listarRevlog(disciplinaId) {
    const db = await iniciar();
    let logs;
    if (!db) {
      logs = usarMemoriaFallback().revlog.slice();
    } else {
      const tx = db.transaction(STORE_REVLOG, "readonly");
      logs = (await executarReq(tx.objectStore(STORE_REVLOG).getAll())) || [];
    }
    if (disciplinaId) {
      return logs.filter((l) => l.disciplinaId === disciplinaId);
    }
    return logs;
  }

  async function obterMeta(chave) {
    const db = await iniciar();
    return obterMetaInterno(db, chave);
  }

  async function salvarMeta(chave, valor) {
    const db = await iniciar();
    return salvarMetaInterno(db, chave, valor);
  }

  async function obterStatusPersistencia() {
    const suportado = Boolean(navigator.storage && typeof navigator.storage.persisted === "function");
    if (!suportado) return { suportado: false, persistente: false };
    try {
      const persistente = await navigator.storage.persisted();
      return { suportado: true, persistente: Boolean(persistente) };
    } catch {
      return { suportado: true, persistente: false };
    }
  }

  async function exportarBackup() {
    const db = await iniciar();
    const cardsFsrs = await listarTodosCardsInterno(db);
    const revlog = await listarRevlog();
    const localData = window.Tutoria ? window.Tutoria.lerProgresso() : {};
    const exportadoEm = new Date().toISOString();

    await salvarMetaInterno(db, "ultimo_backup", exportadoEm);

    return {
      app: "tutoria",
      versao: 1,
      exportadoEm,
      localStorage: localData,
      cardsFsrs,
      revlog
    };
  }

  async function importarBackup(dados) {
    if (
      !dados ||
      typeof dados !== "object" ||
      dados.versao !== 1 ||
      !Array.isArray(dados.cardsFsrs) ||
      !Array.isArray(dados.revlog)
    ) {
      throw new Error("Arquivo de backup inválido ou incompatível.");
    }

    const cardsValidos = dados.cardsFsrs.filter(
      (c) => c && typeof c === "object" && typeof c.cardId === "string" && c.cardId.trim()
    );
    const logsValidos = dados.revlog.filter(
      (l) => l && typeof l === "object" && typeof l.cardId === "string" && typeof l.timestamp === "number"
    );

    const db = await iniciar();

    if (!db) {
      const mem = usarMemoriaFallback();
      mem.cards.clear();
      mem.revlog = [];
      mem.nextId = 1;
      cardsValidos.forEach((c) => mem.cards.set(c.cardId, { ...c }));
      logsValidos.forEach((l) => {
        const copia = { ...l };
        delete copia.id;
        mem.revlog.push({ id: mem.nextId++, ...copia });
      });
    } else {
      const tx = db.transaction([STORE_CARDS, STORE_REVLOG], "readwrite");
      const storeCards = tx.objectStore(STORE_CARDS);
      const storeLog = tx.objectStore(STORE_REVLOG);
      storeCards.clear();
      storeLog.clear();
      cardsValidos.forEach((c) => storeCards.put(c));
      logsValidos.forEach((l) => {
        const copia = { ...l };
        delete copia.id;
        storeLog.add(copia);
      });
      await aguardarTx(tx);
    }

    if (dados.localStorage && typeof dados.localStorage === "object" && window.Tutoria) {
      try {
        localStorage.setItem(window.Tutoria.CHAVE_STORAGE, JSON.stringify(dados.localStorage));
      } catch {
        // Ignora bloqueio de localStorage
      }
    }

    await salvarMetaInterno(db, "migracao_v1_concluida", true);

    return {
      cardsImportados: cardsValidos.length,
      revisoesImportadas: logsValidos.length
    };
  }

  async function resetarDadosFsrs(disciplinaId = null, idsCardsDisciplina = null) {
    const db = await iniciar();
    const escopoGeral = !disciplinaId;
    const conjuntoIds = Array.isArray(idsCardsDisciplina) ? new Set(idsCardsDisciplina) : null;

    const todosCards = await listarTodosCardsInterno(db);
    const todosLogs = await listarRevlog();

    const cardsRemover = escopoGeral
      ? todosCards
      : todosCards.filter(
          (c) => c.disciplinaId === disciplinaId || (conjuntoIds && conjuntoIds.has(c.cardId))
        );
    const idsRemovidos = new Set(cardsRemover.map((c) => c.cardId));

    const logsRemover = escopoGeral
      ? todosLogs
      : todosLogs.filter(
          (l) => l.disciplinaId === disciplinaId || idsRemovidos.has(l.cardId) || (conjuntoIds && conjuntoIds.has(l.cardId))
        );

    if (!db) {
      const mem = usarMemoriaFallback();
      if (escopoGeral) {
        mem.cards.clear();
        mem.revlog = [];
      } else {
        cardsRemover.forEach((c) => mem.cards.delete(c.cardId));
        const logIds = new Set(logsRemover.map((l) => l.id));
        mem.revlog = mem.revlog.filter((l) => !logIds.has(l.id));
      }
    } else {
      const tx = db.transaction([STORE_CARDS, STORE_REVLOG], "readwrite");
      const storeCards = tx.objectStore(STORE_CARDS);
      const storeLog = tx.objectStore(STORE_REVLOG);

      if (escopoGeral) {
        storeCards.clear();
        storeLog.clear();
      } else {
        cardsRemover.forEach((c) => storeCards.delete(c.cardId));
        logsRemover.forEach((l) => {
          if (l.id !== undefined) storeLog.delete(l.id);
        });
      }
      await aguardarTx(tx);
    }

    if (window.Tutoria) {
      try {
        const prog = window.Tutoria.lerProgresso();
        if (escopoGeral) {
          prog.cards = {};
        } else {
          idsRemovidos.forEach((id) => delete prog.cards[id]);
          if (conjuntoIds) {
            conjuntoIds.forEach((id) => delete prog.cards[id]);
          }
        }
        localStorage.setItem(window.Tutoria.CHAVE_STORAGE, JSON.stringify(prog));
      } catch {
        // Ignora bloqueio de localStorage
      }
    }

    await salvarMetaInterno(db, "migracao_v1_concluida", true);

    return {
      cardsRemovidos: cardsRemover.length,
      revisoesRemovidas: logsRemover.length
    };
  }

  window.TutoriaBanco = {
    DB_NOME,
    DB_VERSAO,
    iniciar,
    obterCard,
    listarTodosCards,
    listarCardsDisciplina,
    obterMapaCards,
    registrarRevisao,
    listarRevlog,
    obterMeta,
    salvarMeta,
    obterStatusPersistencia,
    exportarBackup,
    importarBackup,
    resetarDadosFsrs
  };
})();
