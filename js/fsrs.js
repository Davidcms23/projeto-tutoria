(function () {
  // Pesos padrão oficiais do FSRS-5 (w0..w18)
  const PESOS_PADRAO = [
    0.40255, 1.18385, 3.173, 15.69105,
    7.1949, 0.5345, 1.4604, 0.0046,
    1.54575, 0.1192, 1.01925,
    1.9395, 0.11, 0.29605, 2.2698,
    0.2315, 2.9898,
    0.51655, 0.6621
  ];

  const FATOR = 19 / 81;
  const DECAIMENTO = -0.5;
  const RETENCAO_DESEJADA = 0.9;
  const LIMIAR_CONSOLIDADO_DIAS = 21;
  const MS_POR_MINUTO = 60 * 1000;
  const MS_POR_DIA = 24 * 60 * 60 * 1000;
  const PASSO_CURTO_MS = 10 * MS_POR_MINUTO;

  const ROTULOS_NOTA = {
    1: "Errei",
    2: "Difícil",
    3: "Bom",
    4: "Fácil"
  };

  function limitar(valor, min, max) {
    return Math.min(max, Math.max(min, valor));
  }

  function arredondar(valor, casas = 4) {
    const mult = Math.pow(10, casas);
    return Math.round(valor * mult) / mult;
  }

  function criarEstadoInicial(cardId, disciplinaId = "", unidade = 1) {
    return {
      cardId,
      disciplinaId,
      unidade,
      state: "new",
      stability: 0,
      difficulty: 0,
      reps: 0,
      lapses: 0,
      lastReview: null,
      due: null,
      scheduledDays: 0
    };
  }

  function estabilidadeInicial(nota, w = PESOS_PADRAO) {
    const idx = limitar(Number(nota) - 1, 0, 3);
    return Math.max(0.1, w[idx]);
  }

  function dificuldadeInicial(nota, w = PESOS_PADRAO) {
    const g = limitar(Number(nota), 1, 4);
    const d0 = w[4] - Math.exp(w[5] * (g - 1)) + 1;
    return limitar(d0, 1, 10);
  }

  function atualizarDificuldade(dAtual, nota, w = PESOS_PADRAO) {
    const g = limitar(Number(nota), 1, 4);
    const dAlvo = dificuldadeInicial(4, w);
    const proximoD = dAtual - w[6] * (g - 3);
    const revertido = w[7] * dAlvo + (1 - w[7]) * proximoD;
    return limitar(revertido, 1, 10);
  }

  function estabilidadeCurtoPrazo(sAtual, nota, w = PESOS_PADRAO) {
    const g = limitar(Number(nota), 1, 4);
    return Math.max(0.1, sAtual * Math.exp(w[17] * (g - 3 + w[18])));
  }

  function estabilidadeAcerto(d, s, r, nota, w = PESOS_PADRAO) {
    const penalidadeDificil = nota === 2 ? w[15] : 1;
    const bonusFacil = nota === 4 ? w[16] : 1;
    const ganho =
      Math.exp(w[8]) *
      (11 - d) *
      Math.pow(s, -w[9]) *
      (Math.exp(w[10] * (1 - r)) - 1) *
      penalidadeDificil *
      bonusFacil;
    return Math.max(0.1, s * (1 + ganho));
  }

  function estabilidadeLapso(d, s, r, w = PESOS_PADRAO) {
    const sPosLapso =
      w[11] *
      Math.pow(d, -w[12]) *
      (Math.pow(s + 1, w[13]) - 1) *
      Math.exp(w[14] * (1 - r));
    return Math.max(0.1, Math.min(s, sPosLapso));
  }

  function calcularRetentividade(estado, agoraMs = Date.now()) {
    if (!estado || estado.state === "new" || !estado.stability || !estado.lastReview) {
      return null;
    }
    const diasDecorridos = Math.max(0, (agoraMs - estado.lastReview) / MS_POR_DIA);
    return Math.pow(1 + (FATOR * diasDecorridos) / estado.stability, DECAIMENTO);
  }

  function calcularIntervaloDias(estabilidade, retencaoDesejada = RETENCAO_DESEJADA) {
    if (!estabilidade || estabilidade <= 0) return 1;
    const dias = (estabilidade / FATOR) * (Math.pow(retencaoDesejada, 1 / DECAIMENTO) - 1);
    return Math.max(1, Math.round(dias));
  }

  function agendar(estadoAnterior, nota, agoraMs = Date.now(), w = PESOS_PADRAO) {
    const g = limitar(Number(nota), 1, 4);
    const base = estadoAnterior
      ? { ...estadoAnterior }
      : criarEstadoInicial("", "", 1);

    let novaEstabilidade;
    let novaDificuldade;
    let novoEstado;
    let novosLapsos = base.lapses || 0;
    let diasAgendados = 0;
    let proximoDue;

    if (base.state === "new" || !base.stability || !base.lastReview) {
      novaEstabilidade = estabilidadeInicial(g, w);
      novaDificuldade = dificuldadeInicial(g, w);

      if (g === 1) {
        novoEstado = "learning";
        diasAgendados = 0;
        proximoDue = agoraMs + PASSO_CURTO_MS;
      } else {
        novoEstado = "review";
        diasAgendados = calcularIntervaloDias(novaEstabilidade);
        proximoDue = agoraMs + diasAgendados * MS_POR_DIA;
      }
    } else {
      const diasDecorridos = Math.max(0, (agoraMs - base.lastReview) / MS_POR_DIA);
      const rAtual = Math.pow(1 + (FATOR * diasDecorridos) / base.stability, DECAIMENTO);
      novaDificuldade = atualizarDificuldade(base.difficulty || 5, g, w);

      if (diasDecorridos < 1) {
        novaEstabilidade = estabilidadeCurtoPrazo(base.stability, g, w);
      } else if (g === 1) {
        novaEstabilidade = estabilidadeLapso(novaDificuldade, base.stability, rAtual, w);
      } else {
        novaEstabilidade = estabilidadeAcerto(novaDificuldade, base.stability, rAtual, g, w);
      }

      if (g === 1) {
        novoEstado = "relearning";
        if (base.state === "review") {
          novosLapsos += 1;
        }
        diasAgendados = 0;
        proximoDue = agoraMs + PASSO_CURTO_MS;
      } else {
        novoEstado = "review";
        diasAgendados = calcularIntervaloDias(novaEstabilidade);
        proximoDue = agoraMs + diasAgendados * MS_POR_DIA;
      }
    }

    return {
      cardId: base.cardId,
      disciplinaId: base.disciplinaId || "",
      unidade: base.unidade || 1,
      state: novoEstado,
      stability: arredondar(novaEstabilidade, 4),
      difficulty: arredondar(novaDificuldade, 4),
      reps: (base.reps || 0) + 1,
      lapses: novosLapsos,
      lastReview: agoraMs,
      due: proximoDue,
      scheduledDays: diasAgendados
    };
  }

  function formatarIntervalo(estadoNovo, agoraMs = Date.now()) {
    if (!estadoNovo || typeof estadoNovo.due !== "number") return "10m";
    const diffMs = Math.max(0, estadoNovo.due - agoraMs);
    if (diffMs < 60 * MS_POR_MINUTO) {
      const mins = Math.max(1, Math.round(diffMs / MS_POR_MINUTO));
      return `${mins}m`;
    }
    if (diffMs < MS_POR_DIA) {
      const horas = Math.max(1, Math.round(diffMs / (60 * MS_POR_MINUTO)));
      return `${horas}h`;
    }
    const dias = Math.max(1, estadoNovo.scheduledDays || Math.round(diffMs / MS_POR_DIA));
    if (dias < 30) return `${dias}d`;
    if (dias < 365) {
      const meses = Math.round(dias / 30);
      return `${meses}mês`.replace("1mês", "1 mês").replace(/(\d+)mês/, "$1 meses");
    }
    const anos = Math.round((dias / 365) * 10) / 10;
    return `${anos}a`;
  }

  function simularOpcoes(estadoAnterior, agoraMs = Date.now()) {
    const opcoes = {};
    [1, 2, 3, 4].forEach((nota) => {
      const proximo = agendar(estadoAnterior, nota, agoraMs);
      opcoes[nota] = {
        nota,
        rotulo: ROTULOS_NOTA[nota],
        estado: proximo,
        rotuloIntervalo: formatarIntervalo(proximo, agoraMs)
      };
    });

    // Garante monotonicidade visual entre Difícil <= Bom < Fácil em cards de revisão
    if (opcoes[2].estado.scheduledDays > opcoes[3].estado.scheduledDays) {
      opcoes[3].estado.scheduledDays = opcoes[2].estado.scheduledDays;
      opcoes[3].estado.due = agoraMs + opcoes[3].estado.scheduledDays * MS_POR_DIA;
      opcoes[3].rotuloIntervalo = formatarIntervalo(opcoes[3].estado, agoraMs);
    }
    if (opcoes[4].estado.scheduledDays <= opcoes[3].estado.scheduledDays) {
      opcoes[4].estado.scheduledDays = opcoes[3].estado.scheduledDays + 1;
      opcoes[4].estado.due = agoraMs + opcoes[4].estado.scheduledDays * MS_POR_DIA;
      opcoes[4].rotuloIntervalo = formatarIntervalo(opcoes[4].estado, agoraMs);
    }

    return opcoes;
  }

  function classificarDominio(estado) {
    if (!estado || estado.state === "new" || !estado.reps) return "novo";
    if (estado.state === "review" && estado.stability >= LIMIAR_CONSOLIDADO_DIAS) {
      return "consolidado";
    }
    return "aprendendo";
  }

  function estaPendente(estado, agoraMs = Date.now()) {
    if (!estado || estado.state === "new" || typeof estado.due !== "number") {
      return false;
    }
    return estado.due <= agoraMs;
  }

  function gerarCurvaEsquecimento(estabilidade, diasMax = 30, pontos = 31) {
    const s = Math.max(0.1, Number(estabilidade) || 1);
    const totalPontos = Math.max(2, pontos);
    const serie = [];
    for (let i = 0; i < totalPontos; i += 1) {
      const dia = (diasMax * i) / (totalPontos - 1);
      const retentividade = Math.pow(1 + (FATOR * dia) / s, DECAIMENTO);
      serie.push({
        dia: arredondar(dia, 2),
        retentividade: arredondar(retentividade, 4)
      });
    }
    return serie;
  }

  window.TutoriaFSRS = {
    PESOS_PADRAO,
    FATOR,
    DECAIMENTO,
    RETENCAO_DESEJADA,
    LIMIAR_CONSOLIDADO_DIAS,
    MS_POR_DIA,
    ROTULOS_NOTA,
    criarEstadoInicial,
    calcularRetentividade,
    calcularIntervaloDias,
    agendar,
    formatarIntervalo,
    simularOpcoes,
    classificarDominio,
    estaPendente,
    gerarCurvaEsquecimento
  };
})();
