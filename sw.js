const CACHE_VERSAO = "tutoria-v14";
const SHELL_APP = [
  "./",
  "./index.html",
  "./disciplinas.html",
  "./estudo.html",
  "./cards.html",
  "./quiz.html",
  "./plano.html",
  "./estatisticas.html",
  "./css/style.css?v=17",
  "./js/comum.js?v=17",
  "./js/icones.js?v=17",
  "./js/fsrs.js?v=17",
  "./js/banco.js?v=17",
  "./js/graficos.js?v=17",
  "./js/ia.js?v=17",
  "./js/wikipedia.js?v=17",
  "./js/sessao.js?v=17",
  "./js/view-inicio.js?v=17",
  "./js/view-disciplinas.js?v=17",
  "./js/view-disciplina.js?v=17",
  "./js/view-quiz.js?v=17",
  "./js/view-plano.js?v=17",
  "./js/view-estatisticas.js?v=17",
  "./js/app.js?v=17",
  "./manifest.webmanifest",
  "./icons/icon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSAO)
      .then((cache) => cache.addAll(SHELL_APP))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((nomes) =>
        Promise.all(
          nomes
            .filter((nome) => nome !== CACHE_VERSAO)
            .map((nome) => caches.delete(nome))
        )
      )
      .then(() => self.clients.claim())
  );
});

async function redePrimeiro(request, ignorarQueryNoFallback) {
  const cache = await caches.open(CACHE_VERSAO);
  try {
    const resposta = await fetch(request);
    if (resposta && resposta.ok) {
      cache.put(request, resposta.clone()).catch(() => {});
    }
    return resposta;
  } catch {
    const exato = await cache.match(request);
    if (exato) return exato;
    if (ignorarQueryNoFallback) {
      const semQuery = await cache.match(request, { ignoreSearch: true });
      if (semQuery) return semQuery;
      const inicio = await cache.match("./index.html");
      if (inicio) return inicio;
    }
    throw new Error("Recurso indisponível offline.");
  }
}

async function cachePrimeiro(request) {
  const cache = await caches.open(CACHE_VERSAO);
  const salvo = await cache.match(request);
  if (salvo) return salvo;

  const resposta = await fetch(request);
  if (resposta && (resposta.ok || resposta.type === "opaque")) {
    cache.put(request, resposta.clone()).catch(() => {});
  }
  return resposta;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.protocol !== "http:" && url.protocol !== "https:") return;

  if (url.origin === self.location.origin) {
    const ehNavegacaoHtml =
      request.mode === "navigate" ||
      url.pathname.endsWith(".html") ||
      url.pathname.endsWith("/");
    const ehDadosJson = url.pathname.includes("/data/");

    if (ehNavegacaoHtml || ehDadosJson) {
      event.respondWith(redePrimeiro(request, ehNavegacaoHtml));
      return;
    }

    event.respondWith(cachePrimeiro(request));
    return;
  }

  if (url.origin === "https://cdn.jsdelivr.net") {
    event.respondWith(cachePrimeiro(request));
  }
});
