/* =========================================================================
   PERFECT FINISH STUDIO — comportamento
   Sem bibliotecas. Cada bloco é independente: se um falhar, os outros
   continuam, e a página continua a funcionar sem nenhum deles.
   ========================================================================= */
/* As visitas do site: a página e de onde se veio, sem cookies nem nada guardado no browser. Recarregar ou voltar atrás não é outra visita. */
try { if (!navigator.webdriver) navigator.sendBeacon('/visita', JSON.stringify({ c: location.pathname, o: /^(reload|back_forward)$/.test((performance.getEntriesByType('navigation')[0] || {}).type) ? location.hostname : document.referrer ? new URL(document.referrer).hostname : '' })); } catch (e) { /* contar nunca estraga a página */ }

(() => {
  "use strict";

  const $  = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* O cabeçalho deste ficheiro sempre disse que «cada bloco é independente: se
     um falhar, os outros continuam». Não era verdade: isto é um IIFE único e
     uma excepção em qualquer bloco parava todos os seguintes. Foi apontado como
     o gatilho MAIS PROVÁVEL do comparador ficar sem régua — mais provável do
     que o site.js não carregar. Agora é verdade. */
  const falhou = (bloco, erro) => {
    console.error(`Perfect Finish — o bloco «${bloco}» falhou e foi ignorado:`, erro);
  };

  try {
    /* ---------------------------------------------- cabeçalho que encolhe */
    /* Pedido explícito: logótipo grande no topo, mais pequeno ao descer, e
       grande outra vez ao voltar ao topo.
       Feito com uma classe e uma transição de CSS, e não com uma animação
       ligada ao scroll: isto é uma mudança de estado (grande/pequeno), não uma
       interpolação contínua, e assim funciona em todos os motores — as
       animações ligadas ao scroll ainda não existem no Firefox.
       As duas fasquias diferentes (desce aos 60, sobe aos 30) evitam que o
       cabeçalho fique a saltar entre os dois estados quando alguém pára a
       rolar mesmo em cima do limite. */
    const cabecalho = $(".cabecalho");
    if (cabecalho) {
      const DESCER = 60, SUBIR = 30;
      let encolhido = false, agendado = false;

      /* O botão flutuante do WhatsApp só aparece depois de se começar a descer,
         a pedido. Aproveita ESTE vigia em vez de criar outro: mesmas fasquias,
         mesmo travão de requestAnimationFrame, e assim o botão aparece no mesmo
         instante em que o cabeçalho encolhe — lê-se como uma coisa só.
         O `data-rolagem` diz «este JavaScript está a tratar do botão». Sem ele
         o CSS deixa o botão visível, que é o estado certo sem JS: um botão de
         contacto invisível para sempre seria pior do que um sempre visível.
         Por isso também NÃO se põe isto num script no <head>: se o site.js
         falhasse depois de esconder o botão, ficava escondido para sempre — é
         exactamente o erro que o comparador tinha. */
      document.documentElement.dataset.rolagem = "sim";

      const avaliar = () => {
        agendado = false;
        const y = window.scrollY;
        if (!encolhido && y > DESCER) { encolhido = true; cabecalho.dataset.encolhido = "sim"; }
        else if (encolhido && y < SUBIR) { encolhido = false; cabecalho.dataset.encolhido = "nao"; }
        document.documentElement.dataset.rolou = encolhido ? "sim" : "nao";
      };
      const aoRolar = () => {
        if (agendado) return;
        agendado = true;
        requestAnimationFrame(avaliar);
      };
      addEventListener("scroll", aoRolar, { passive: true });
      avaliar(); // já pode vir a meio da página, num recarregamento
    }

  } catch (erro) { falhou("cabeçalho", erro); }

  try {
    /* --------------------------------------------------------- menu móvel */
    /* Ocupa o ecrã todo, como foi pedido. Fecha com Esc, ao tocar numa
       ligação, e ao passar para desktop. */
    const botaoMenu = $(".menu-botao");
    const menu = $(".menu");
    if (botaoMenu && menu) {
      const abrir = (sim) => {
        botaoMenu.setAttribute("aria-expanded", String(sim));
        menu.dataset.aberto = sim ? "sim" : "nao";
        document.body.dataset.menu = sim ? "aberto" : "fechado";
        botaoMenu.setAttribute("aria-label", sim ? "Fechar menu" : "Abrir menu");
        if (sim) $(".menu__lista a", menu)?.focus({ preventScroll: true });
      };

      botaoMenu.addEventListener("click", () =>
        abrir(botaoMenu.getAttribute("aria-expanded") !== "true"));

      menu.addEventListener("click", (e) => { if (e.target.closest("a")) abrir(false); });

      addEventListener("keydown", (e) => {
        if (e.key === "Escape" && menu.dataset.aberto === "sim") { abrir(false); botaoMenu.focus(); }
      });

      // Se a janela crescer com o menu aberto, o menu desaparece por CSS mas o
      // body ficava travado sem rolar. Isto desfaz o estado.
      matchMedia("(min-width: 60.0625rem)").addEventListener("change", (e) => {
        if (e.matches) abrir(false);
      });
    }

  } catch (erro) { falhou("menu", erro); }

  try {
    /* ------------------------------------------------ comparador antes/depois */
    /* O <input type="range"> faz o trabalho todo: setas, Home/End, PageUp, o
       toque, a caneta, o clique no carril, e o nome e o valor para leitores de
       ecrã. Aqui só se copia o valor para duas variáveis de CSS. */
    const comparadores = $$(".comparador");
    /* Qual o comparador com o ponteiro em baixo. Um só, sempre — e assim bastam
       dois escutadores na página em vez de dois por comparador. */
    let activo = null;

    comparadores.forEach((cmp) => {
      const regua = $(".comparador__regua", cmp);
      if (!regua) return;

      /* Nasce `disabled` no HTML: sem este ficheiro não teria como funcionar, e
         um controlo que apanha foco e não faz nada é pior do que não existir. */
      regua.disabled = false;
      /* E só AGORA se abre o estado interactivo no CSS, comparador a comparador.
         O atributo é o portão de `.comparador[data-vivo]`, e é posto depois de a
         régua estar ligada — nunca antes. Se este ficheiro não correr, ou se
         falhar antes de chegar aqui, o comparador fica no díptico, que é a forma
         que funciona sem JavaScript. Antes o portão era um `data-js` escrito no
         <head>, e uma falha do site.js deixava meia fotografia cortada ao meio
         sem controlo nenhum — pior do que não ter JavaScript. */
      cmp.dataset.vivo = "sim";

      const pintar = () => {
        const v = Number(regua.value);
        cmp.style.setProperty("--p", v + "%");
        cmp.style.setProperty("--n", String(v / 100));
      };

      /* O ARRASTAR É CALCULADO AQUI, e não deixado ao comportamento nativo do
         range. O cliente relatou que no telemóvel não mexia com o dedo, e não
         consigo reproduzir toque no ambiente onde trabalho — portanto em vez de
         adivinhar qual das peculiaridades do range em toque era a culpada,
         deixa de se depender dela: lê-se o x do ponteiro e escreve-se o valor.
         O <input> fica, e continua a fazer o trabalho todo de acessibilidade —
         setas, Home/End, PageUp, nome e valor para leitores de ecrã. */
      const valorDoX = (x) => {
        const r = regua.getBoundingClientRect();
        if (r.width <= 0) return null;
        return Math.round(Math.min(100, Math.max(0, ((x - r.left) / r.width) * 100)));
      };
      const mover = (x, arrastando) => {
        const v = valorDoX(x);
        if (v === null) return;
        regua.value = String(v);
        if (arrastando) cmp.dataset.arrastar = "sim";
        pintar();
      };

      regua.addEventListener("pointerdown", (e) => {
        activo = cmp;
        /* Captura o ponteiro: o dedo pode sair da fotografia a arrastar e os
           eventos continuam a chegar aqui. */
        try { regua.setPointerCapture(e.pointerId); } catch { /* sem suporte */ }
        mover(e.clientX, false);   /* um toque simples salta para o ponto */
        /* `passive` porque nunca se chama preventDefault: o `touch-action: pan-y`
           do CSS é que decide o que o navegador faz com o gesto, e um escutador
           não-passivo aqui só custava desempenho ao rolar. */
      }, { capture: true, passive: true });

      /* A transição só sai da frente quando o ponteiro MEXE, e não já no
         pointerdown: assim um toque simples desliza até ao ponto (fica bem) e um
         arrastar cola ao dedo (fica certo), com o mesmo controlo. */
      regua.addEventListener("pointermove", (e) => {
        if (activo !== cmp) return;
        mover(e.clientX, true);
      }, { passive: true });

      /* Teclado e qualquer outra via que mude o valor. */
      regua.addEventListener("input", pintar, { passive: true });
      pintar();
    });

    /* Na página toda, e não em cada comparador: o pointerup pode cair fora da
       fotografia se o dedo sair dela a arrastar. */
    if (comparadores.length) {
      const largar = () => {
        if (!activo) return;
        delete activo.dataset.arrastar;
        activo = null;
      };
      addEventListener("pointerup", largar, { passive: true });
      addEventListener("pointercancel", largar, { passive: true });
    }

  } catch (erro) { falhou("comparador", erro); }

  try {
    /* ---------------------------------------------------------------- lupa */
    /* O `popover` trata da camada de topo, do Esc e do fecho ao tocar fora.
       Há um só <dialog> para a galeria toda — enche-se antes de abrir.

       Cada trabalho tem até quatro fotografias, e por isso a lupa anda para a
       frente e para trás: por botão, pelas setas do teclado e por arrastar o
       dedo. Sem isto, 34 das 52 fotografias do portefólio não apareciam em
       sítio nenhum. */
    const lupa = $("#lupa");
    if (lupa) {
      const imagem = $("img", lupa);
      const nota = $(".lupa__nota", lupa);
      const setas = $$("[data-passo]", lupa);
      let fotos = [];
      let indice = 0;
      let titulo = "";

      const pintar = () => {
        const f = fotos[indice];
        if (!f) return;
        imagem.src = f.src;
        imagem.alt = f.alt || "";
        const conta = fotos.length > 1 ? ` — ${indice + 1} de ${fotos.length}` : "";
        if (nota) nota.textContent = titulo + conta;
        // Com uma só fotografia as setas não fazem nada: escondem-se em vez de
        // ficarem lá a não responder.
        setas.forEach((s) => { s.hidden = fotos.length < 2; });
      };

      const andar = (passo) => {
        if (fotos.length < 2) return;
        indice = (indice + passo + fotos.length) % fotos.length;
        pintar();
      };

      setas.forEach((s) =>
        s.addEventListener("click", (e) => { e.stopPropagation(); andar(Number(s.dataset.passo)); }));

      $$("[data-galeria]").forEach((botao) => {
        botao.addEventListener("click", () => {
          try { fotos = JSON.parse(botao.dataset.galeria); }
          catch { fotos = []; }
          if (!fotos.length) return;
          indice = 0;
          titulo = botao.dataset.titulo || "";
          pintar();
          lupa.showPopover();
        });
      });

      addEventListener("keydown", (e) => {
        if (!lupa.matches(":popover-open")) return;
        if (e.key === "ArrowRight") { e.preventDefault(); andar(1); }
        if (e.key === "ArrowLeft")  { e.preventDefault(); andar(-1); }
      });

      // Arrastar o dedo. Só conta se for claramente horizontal, senão rouba o
      // gesto de fechar arrastando para baixo que as pessoas tentam por hábito.
      let x0 = null, y0 = null;
      lupa.addEventListener("touchstart", (e) => {
        x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
      }, { passive: true });
      lupa.addEventListener("touchend", (e) => {
        if (x0 === null) return;
        const dx = e.changedTouches[0].clientX - x0;
        const dy = e.changedTouches[0].clientY - y0;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) andar(dx < 0 ? 1 : -1);
        x0 = y0 = null;
      }, { passive: true });
    }

  } catch (erro) { falhou("lupa", erro); }

  try {
    /* ------------------------------------------------- horário: marcar hoje */
    /* Feito no cliente, de propósito: o site é estático e uma página gerada às
       3 da manhã não sabe em que dia é lida. */
    const horario = $(".horario");
    if (horario) {
      const hoje = new Date().getDay(); // 0 = domingo
      $$("li", horario).forEach((linha) => {
        /* Só os algarismos de 0 a 6. Uma linha sem os dias em números
           (data-dias="") dava `"".split(",")` → `[""]` → `[0]`, e ficava
           marcada como «hoje» aos domingos. */
        const dias = (linha.dataset.dias || "").split(",").map((x) => x.trim()).filter((x) => /^[0-6]$/.test(x)).map(Number);
        if (dias.includes(hoje)) linha.dataset.hoje = "sim";
      });
    }

  } catch (erro) { falhou("horário", erro); }

  try {
    /* ------------------------------------- consentimento e mapa da Google */
    /* O site não põe cookies. A autorização serve para uma coisa só: carregar
       o mapa da Google, que é um pedido a um servidor de terceiros. Guarda-se
       em localStorage (não é cookie, não viaja em pedidos nenhuns). */
    const CHAVE = "pf-mapa";
    const guardado = () => { try { return localStorage.getItem(CHAVE); } catch { return null; } };
    const guardar = (v) => { try { localStorage.setItem(CHAVE, v); } catch { /* modo privado */ } };

    const carregarMapa = () => {
      const alvo = $(".mapa[data-incorporar]");
      if (!alvo || $("iframe", alvo)) return;
      const marco = document.createElement("iframe");
      marco.src = alvo.dataset.incorporar;
      marco.loading = "lazy";
      marco.title = "Mapa com a localização do Perfect Finish Studio, em Leiria";
      marco.referrerPolicy = "no-referrer-when-downgrade";
      marco.allowFullscreen = true;
      alvo.textContent = "";
      alvo.append(marco);
      /* Diz à caixa que o mapa está carregado: é isto que mostra o nosso botão
         de abrir no Maps. Um atributo e não `:has(iframe)` no CSS, para não
         depender de suporte de `:has()` numa coisa que já sabemos quando
         acontece. */
      alvo.closest(".mapa__caixa")?.setAttribute("data-mapa", "carregado");
    };

    /* Descarregar o mapa outra vez. Guarda-se o conteúdo original do sítio do
       mapa (o convite com o botão) ANTES de o substituir pelo iframe, porque
       retirar a autorização tem de ter efeito real: sem isto o iframe da Google
       ficava lá, e «retirei» era mentira. */
    const sitioMapa = $(".mapa[data-incorporar]");
    const convite = sitioMapa ? sitioMapa.innerHTML : null;
    const descarregarMapa = () => {
      if (!sitioMapa || convite === null) return;
      sitioMapa.innerHTML = convite;
      /* E esconder outra vez o nosso botão de abrir no Maps. Sem isto ficava à
         vista sobre o convite de autorização, ou seja o site pedia autorização
         para o mapa e ao lado já oferecia o mapa — medido e corrigido. */
      sitioMapa.closest(".mapa__caixa")?.removeAttribute("data-mapa");
      ligarBotaoMapa();
    };

    function ligarBotaoMapa() {
      $("[data-carregar-mapa]")?.addEventListener("click", () => { guardar("sim"); carregarMapa(); });
    }

    /* SEM AVISO DE COOKIES (22 out 2026). Nada se grava antes de uma escolha:
       ao arrancar só se LÊ a chave, para honrar uma escolha anterior; o «sim»
       só se escreve no clique em «Carregar o mapa». Uma recusa não se grava
       (não há nada a lembrar: sem «sim», o mapa não carrega). */
    if (guardado() === "sim") carregarMapa();
    ligarBotaoMapa();

    /* RETIRAR A AUTORIZAÇÃO, tão fácil como dá-la (RGPD, art. 7.º, n.º 3): o
       «Deixar de carregar o mapa», junto do mapa (só com ele carregado), e o
       «Preferências» do rodapé, em todas as páginas. Os dois apagam a chave e
       tiram o iframe na hora; o do rodapé diz o que fez, ao lado. */
    const retirar = () => {
      try { localStorage.removeItem(CHAVE); } catch { /* modo privado */ }
      descarregarMapa();
    };
    $("[data-retirar-mapa]")?.addEventListener("click", () => {
      retirar();
      $("[data-carregar-mapa]")?.focus();
    });
    const estado = $("#preferencias-estado");
    $$("[data-preferencias]").forEach((b) => b.addEventListener("click", () => {
      retirar();
      if (estado) {
        estado.hidden = false;
        estado.textContent = "Este site não usa cookies. O mapa do Google não está autorizado: só volta a carregar se carregar em «Carregar o mapa», nos Contactos.";
      }
    }));

  } catch (erro) { falhou("consentimento", erro); }

  try {
    /* ----------------------------------------------- avaliações em directo */
    /* Se houver um endereço configurado (o Cloudflare Worker), vai buscar a
       nota e as avaliações à Places API através dele. Se não houver, ou se
       falhar, fica o que já está escrito no HTML — que é a nota real à data da
       última publicação, com ligação ao perfil. Nunca fica um espaço vazio.

       Os textos das avaliações NÃO são guardados no repositório: os termos da
       Google proíbem expressamente copiar e guardar avaliações. Só passam pelo
       ecrã de quem está a ver. */
    const bloco = $("[data-avaliacoes]");
    const fonte = bloco?.dataset.avaliacoes;
    if (bloco && fonte) {
      const ir = () => fetch(fonte, { headers: { accept: "application/json" } })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))))
        .then((dados) => {
          if (typeof dados.rating === "number") {
            const valor = $(".nota__valor", bloco);
            if (valor) valor.textContent = dados.rating.toFixed(1).replace(".", ",");
          }
          if (typeof dados.userRatingCount === "number") {
            const conta = $(".nota__conta", bloco);
            if (conta) conta.textContent = dados.userRatingCount + " avaliações no Google";
          }
        })
        .catch(() => { /* fica o que estava. É por isso que estava lá. */ });

      // Só se pede quando o bloco entra no ecrã: mantém o uso dentro do
      // patamar gratuito da API e não atrasa o primeiro desenho da página.
      if ("IntersectionObserver" in window) {
        const olho = new IntersectionObserver((entradas) => {
          if (entradas.some((e) => e.isIntersecting)) { olho.disconnect(); ir(); }
        }, { rootMargin: "200px" });
        olho.observe(bloco);
      } else { ir(); }
    }
  } catch (erro) { falhou("avaliações", erro); }

})();

/* ——— assinatura-r-digital 1.3.1: vem de ~/Websites/_ferramentas/assinatura-r-digital; atualiza-se com o instalar.mjs de lá ——— */
/* No iPhone, por trás da barra do Safari via-se a cor da página, e a faixa parecia cortada. O Safari pinta essa zona com a cor do que estiver fixo no
   fundo do ecrã, mas não a lê enquanto a página ressalta no fim: por isso a cor entra mal o rodapé lá chega, numa tira de 12 px, e já está certa quando
   a faixa aparece. Por baixo da faixa vai mais um bocado da mesma cor, que só se vê no ressalto. Noutros programas do iPhone, sem essa zona, a tira só
   entra quando a faixa a tapa. O fundo da página não se muda, porque o Safari usa-o também na faixa da hora. Num rodapé em cartão não faz nada.
   Em todos os aparelhos, o <html> tem a classe assinatura-rd-rodape enquanto o rodapé está no ecrã, e assinatura-rd-vista enquanto está a faixa: com a
   primeira sai a barra de compra, com a segunda desviam-se os botões. O ponto e vírgula do princípio separa-o do que o site tiver antes. */
;(function () {
  var html = document.documentElement, faixa = document.querySelector('.assinatura-rd'), rodape, cedo, tira, cauda, fechada = false, posta = false, pressa = 0, toques, dedo, onde = 0, quando = 0, impulso = 0, largou = 0, calma;
  if (!faixa || !window.IntersectionObserver) return;
  rodape = faixa.closest('footer') || faixa;
  function diz(quem, classe) { new IntersectionObserver(function (es) { html.classList.toggle(classe, es[es.length - 1].isIntersecting); }).observe(quem); }
  diz(rodape, 'assinatura-rd-rodape'); diz(faixa, 'assinatura-rd-vista');
  if (!window.CSS || !CSS.supports('-webkit-touch-callout', 'none')) return;
  cedo = /iPhone.+Version\/(2[6-9]|[3-9]\d)\./.test(navigator.userAgent); // o Safari com a barra por cima da página: desde o iOS 26
  // a cor da faixa tal como se vê: o véu dela por cima do que tiver atrás
  function cor() {
    var soma = [0, 0, 0], falta = 1, e, c, n, k, i;
    for (e = faixa; falta > .001; e = e && e.parentElement) {
      c = e ? getComputedStyle(e).backgroundColor : 'rgb(255, 255, 255)';
      n = (c.match(/[\d.]+(?:e-?\d+)?/g) || []).map(Number); k = /^rgb/.test(c) ? 1 : /^color\(srgb /.test(c) ? 255 : 0;
      if (!k || n.length < 3) return '';
      if (n.length < 4) n[3] = 1;
      for (i = 0; i < 3; i++) soma[i] += n[i] * k * n[3] * falta;
      falta *= 1 - n[3];
    }
    return 'rgb(' + soma.map(Math.round).join(', ') + ')';
  }
  // entra na página e sai dela (display), e não só da vista: o Safari só torna a ler quando uma peça fixa entra ou sai
  function por(c) { tira.style.backgroundColor = c; tira.style.display = c ? 'block' : 'none'; }
  function ver() {
    // a faixa tem de fechar a página, de lado a lado. No Safari a tira entra já com 48 px de rodapé: com menos, via-se por baixo dos cantos redondos
    var f = faixa.getBoundingClientRect(), chao = rodape.getBoundingClientRect().top, c,
      fecha = f.bottom + scrollY >= html.scrollHeight - 1 && f.width >= html.clientWidth - 1,
      quer = fecha && (posta && pressa > 0 || (cedo ? chao - pressa * 120 : f.top) <= innerHeight - (cedo ? 48 : 12) + .5); // depois de entrar, fica enquanto a página descer: há notícias mal medidas, e a cor piscava
    if (fecha === fechada && quer === posta) return;
    c = fecha ? cor() : '';
    cauda.style.color = c; cauda.style.display = c ? 'block' : 'none'; // a cauda está sempre posta: a meio de um impulso, o Safari já não a mostrava a tempo
    if (quer !== posta) {
      html.classList.toggle('assinatura-rd-rodape', quer || chao < innerHeight); // já, e não quando o observador avisar: a barra de compra tem de largar o sítio antes de o Safari ler
      por(quer ? c : '');
    }
    fechada = fecha; posta = quer;
  }
  function peca(nome) { var e = document.createElement('i'); e.className = 'assinatura-rd__' + nome; e.setAttribute('aria-hidden', 'true'); return faixa.appendChild(e); }
  tira = peca('tira'); cauda = peca('cauda'); por(''); cauda.style.display = 'none';
  new IntersectionObserver(ver, { threshold: [0, .1, .2, .3, .4, .5, .6, .7, .8, .9, 1] }).observe(rodape);
  addEventListener('resize', ver);
  // Enquanto encolhe a barra dele, o Safari só diz por onde vai a página de 100 em 100 ms. Num rodapé curto, com um impulso forte, a primeira notícia já
  // vinha do ressalto, tarde demais para ele ler. Por isso conta-se com a pressa do dedo, em px por ms: se o rodapé lá chega antes da notícia seguinte,
  // a cor entra já. Se afinal a página parar antes, sai. Logo depois de levantar o dedo vale a pressa dele: as primeiras notícias ainda vêm atrasadas
  function corre(v) { pressa = Math.max(0, Math.min(v, 12)); ver(); clearTimeout(calma); calma = setTimeout(function () { pressa = 0; if (!toques) dedo = false; ver(); }, 200); }
  addEventListener('scroll', function () {
    var t = performance.now(), v = (scrollY - onde) / Math.max(16, Math.min(t - quando, 100));
    onde = scrollY; quando = t;
    if (dedo && v) corre(t - largou < 200 ? Math.max(v, impulso) : v); else ver();
  }, { passive: true });
  if (cedo) ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(function (nome, i) {
    addEventListener(nome, function (e) {
      var a;
      if (i < 1) { toques = []; dedo = true; impulso = 0; }
      if (i < 2) { toques = (toques || []).concat([[e.timeStamp, e.touches[0].screenY]]).slice(-4); return; }
      a = toques; toques = null; largou = performance.now();
      if (i < 3 && a && a[1]) impulso = (a[0][1] - a[a.length - 1][1]) / Math.max(16, e.timeStamp - a[0][0]);
      dedo = impulso > .3; // um toque num link não é impulso: o salto que se segue é da própria página
      if (dedo) corre(impulso);
    }, { passive: true });
  });
  // acabou de sair o que estava fixo por cima (a barra de compra, o aviso dos cookies): a tira torna a entrar, para o Safari a ler
  addEventListener('transitionend', function (e) {
    if (posta && e.target.nodeType === 1 && getComputedStyle(e.target).position === 'fixed') { por(''); tira.getBoundingClientRect(); por(cor()); }
  });
})();
/* ——— fim da assinatura-r-digital ——— */
