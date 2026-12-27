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

/* ——— assinatura-r-digital 1.4.0: vem de ~/Websites/_ferramentas/assinatura-r-digital; atualiza-se com o instalar.mjs de lá ——— */
/* No iPhone, por trás da barra do Safari vê-se a página até ao fundo do ecrã; por baixo do fim dela, só a cor de fundo da página: a faixa parecia cortada.
   Ao chegar devagar, o fundo da página passa a ser o da faixa, e a cor de sempre fica por cima dele, numa imagem lisa: à vista não muda nada, e por baixo
   da faixa a cor segue. Mas o Safari mostra o fundo em tudo o que ainda não pintou, e mudá-lo obriga-o a pintar tudo: num impulso, o ecrã ficava escuro 0,1 s.
   Por isso, num impulso até ao fim, e com a página parada nele, a cor vem de uma tira fixa de 12 px, que o Safari estica até ao fundo do ecrã.
   Nos outros programas do iPhone, e com ele deitado, em que os lados também mostram o fundo, há só a tira, que entra quando a faixa a tapa. Por baixo da
   faixa vai mais um bocado da mesma cor, que só se vê no ressalto. Num rodapé em cartão não faz nada.
   Em todos os aparelhos, o <html> tem a classe assinatura-rd-rodape enquanto o rodapé está no ecrã, e assinatura-rd-vista enquanto está a faixa: com a
   primeira sai a barra de compra, com a segunda desviam-se os botões. O ponto e vírgula do princípio separa-o do que o site tiver antes. */
;(function () {
  var html = document.documentElement, body = document.body, faixa = document.querySelector('.assinatura-rd'), rodape, safari, tira, cauda, cimo, pagina = '', escrito, fechada = false, posta = false, dentro = false,
    suja = false, olhou = -1e3, prazo = 0, vez, desce = false, calmo = true, pressa = 0, sobe = 0, toques, andou, dedo, passos = [[0, 0]], seguidas = 0, impulso = 0, partida = 0, tocou = 0, entrada = 0, vem, calma;
  if (!faixa || !window.IntersectionObserver) return;
  rodape = faixa.closest('footer') || faixa;
  function diz(quem, classe) { new IntersectionObserver(function (es) { html.classList.toggle(classe, es[es.length - 1].isIntersecting); }).observe(quem); }
  diz(faixa, 'assinatura-rd-vista');
  if (!window.CSS || !CSS.supports('-webkit-touch-callout', 'none')) return diz(rodape, 'assinatura-rd-rodape'); // no iPhone é o ver() que a põe
  safari = /iPhone.+Version\/(2[6-9]|[3-9]\d)\./.test(navigator.userAgent); // o Safari com a barra por cima da página: desde o iOS 26
  // a cor de um elemento tal como se vê: o véu dele por cima do que tiver atrás
  function cor(e) {
    var soma = [0, 0, 0], falta = 1, c, n, k, i;
    for (; falta > .001; e = e && e.parentElement) {
      c = e === body && pagina || (e ? getComputedStyle(e).backgroundColor : 'rgb(255, 255, 255)');
      n = (c.match(/[\d.]+(?:e-?\d+)?/g) || []).map(Number); k = /^rgb/.test(c) ? 1 : /^color\(srgb /.test(c) ? 255 : 0;
      if (!k || n.length < 3) return '';
      if (n.length < 4) n[3] = 1;
      for (i = 0; i < 3; i++) soma[i] += n[i] * k * n[3] * falta;
      falta *= 1 - n[3];
    }
    return 'rgb(' + soma.map(Math.round).join(', ') + ')';
  }
  // o que está preso a uma altura do ecrã, de lado a lado: é a meio dela que o Safari lê
  function largo(e) { return e.offsetWidth >= innerWidth * .9; }
  function preso(e) { return largo(e) && /fixed|sticky/.test(getComputedStyle(e).position); }
  function presoEm(y) { for (var e = document.elementFromPoint(innerWidth / 2, y); e; e = e.parentElement) if (e !== tira && preso(e)) return e; }
  // A faixa da hora é ele que a pinta, com a cor do que estiver preso no cimo. Mas se essa cor for meio transparente, ou se houver desfoque, entra nela a do
  // fundo da página: enquanto essa for a da faixa, uma peça que não se vê, por cima do cabeçalho, dá-lhe a cor que lá estava. Por baixo de um menu aberto, não.
  // Num cabeçalho sem cor nenhuma ele não a pinta (vê-se a página a passar), e a peça não entra
  function doCimo() {
    var e = document.elementFromPoint(innerWidth / 2, 4), z = 'auto', turva, c, s;
    if (!presoEm(4)) e = [].find.call(document.querySelectorAll('header'), function (h) { var r = h.getBoundingClientRect(); return preso(h) && r.top < 4 && r.bottom > 4; }); // não se deixa tocar
    for (;; e = e.parentElement) {
      if (!e || e === body) return;
      s = getComputedStyle(e);
      if ((s.backdropFilter || s.webkitBackdropFilter || 'none') !== 'none') turva = true;
      else if (!c && largo(e) && !/, 0\)$/.test(s.backgroundColor)) c = e;
      if ((turva || c) && preso(e)) break;
    }
    if (!turva && /^rgb\(/.test(getComputedStyle(c).backgroundColor)) return;
    cimo.style.backgroundColor = cor(turva ? body : c);
    for (; e; e = e.parentElement) if ((s = getComputedStyle(e).zIndex) !== 'auto') z = s;
    cimo.style.zIndex = z; cimo.style.display = 'block';
  }
  // Por baixo do fim da página o Safari mostra a cor do <body> por cima da do <html>, e às imagens não liga: por isso a cor de sempre passa a imagem, no
  // <html>, que fica atrás de tudo
  function fundo(c) {
    var i = getComputedStyle(html).backgroundImage, d = c && cor(body), h = html.style, b = body.style;
    if (!c === !pagina || c && !d) return;
    cimo.style.display = 'none';
    if (c) { doCimo(); escrito = [h.backgroundColor, h.backgroundImage, b.backgroundColor]; }
    pagina = d;
    h.backgroundColor = c || escrito[0]; b.backgroundColor = c ? 'transparent' : escrito[2];
    h.backgroundImage = c ? (i === 'none' ? '' : i + ', ') + 'linear-gradient(' + d + ', ' + d + ')' : escrito[1];
  }
  // A tira entra na página e sai dela (display), e não só da vista: o Safari só torna a ler o que está fixo na borda de baixo quando uma peça fixa entra ou sai
  function por(c) {
    tira.style.display = 'none';
    if (!c) return;
    tira.getBoundingClientRect(); tira.style.backgroundColor = c; tira.style.display = 'block';
  }
  function presa() { return !!presoEm(innerHeight - 4); }
  // Uma barra de compra ou um aviso que saem a deslizar continuam a existir, e o Safari guardava a cor deles por trás da barra dele. Com o sítio livre, e fora
  // do ressalto (onde não lê), a tira entra um instante com a cor do que lá está a passar e sai: ele larga a cor, e torna a ver-se a página. Se ela for a
  // caminho do fim num impulso, espera: a tira vai entrar para ficar, e faz o mesmo
  function larga() {
    cancelAnimationFrame(vez); if (!posta) por(''); prazo = performance.now() + 2000;
    vez = requestAnimationFrame(function tenta() {
      if (!dentro || posta) return;
      if (presa() || pressa > 4 && entrada < 1 / 0 || scrollY > html.scrollHeight - innerHeight + .5) { if (performance.now() < prazo) vez = requestAnimationFrame(tenta); return; }
      por(cor([faixa, rodape].filter(function (e) { return e.getBoundingClientRect().top < innerHeight + 30; })[0] || body));
      vez = requestAnimationFrame(function () { if (posta) return; por(''); suja = presa(); if (suja) vez = requestAnimationFrame(tenta); });
    });
  }
  // De pé, no Safari, de onde vem a cor: 1 do fundo da página, 2 da tira, 0 de lado nenhum. Até 4 px por ms é o fundo, que só muda com o rodapé a entrar (ou
  // um pouco antes, se ele for baixo): o que aparece por pintar enquanto o Safari pinta tudo outra vez já é o rodapé, e não a página clara
  function sitio(falta, vista, ressalta) {
    var ja = posta ? 2 : pagina ? 1 : 0, livre = scrollY > 0 || !scrollY && (calmo || desce); // em cima, ao puxar a página para baixo, também se vê o fundo
    if (ressalta) return ja || 1; // aqui o Safari não lê a tira: não se troca nada
    if (calmo) return falta > 160 ? 0 : falta > 1 && livre ? 1 : 2;
    if (desce) return ja || (pressa > 4 ? performance.now() > entrada ? 2 : 0 : vista || falta < pressa * 150 + 130 ? 1 : 0);
    // a subir devagar, já é o fundo; num impulso, é a tira até o fim da página sair de trás da barra
    return !ja || falta > 160 ? 0 : livre && sobe < (posta ? .5 : 2) ? 1 : falta < 120 ? 2 : 0;
  }
  function ver() {
    var f = faixa.getBoundingClientRect(), topo = rodape.getBoundingClientRect().top, alto = html.scrollHeight, dePe = safari && innerHeight > innerWidth, t = performance.now(), tapada = f.top <= innerHeight - 11.5, c,
      fecha = f.bottom + scrollY >= alto - 1 && f.width >= html.clientWidth - 1, // a faixa tem de fechar a página, de lado a lado
      lugar = !fecha ? 0 : dePe ? sitio(f.bottom - innerHeight, topo - pressa * 40 < innerHeight, scrollY > alto - innerHeight + .5) : tapada ? 2 : 0, quer = lugar > 1,
      entra = dePe && quer || topo - pressa * 120 < innerHeight && (dentro || !dePe || pressa <= 4 || entrada === 1 / 0); // com a tira a caminho, é quando ela entrar
    if (safari && !suja && (entra !== dentro || t - olhou > 250)) { olhou = t; suja = presa(); }
    if (entra !== dentro) { // já, e não quando o observador avisar: a barra de compra tem de largar o sítio antes de o Safari ler
      html.classList.toggle('assinatura-rd-rodape', dentro = entra);
      if (suja && entra) larga();
    }
    c = fecha ? cor(faixa) : '';
    fundo(lugar === 1 ? c : '');
    if (fecha !== fechada || quer !== posta) { cauda.style.color = c; cauda.style.display = c ? 'block' : 'none'; } // a cauda está sempre posta: a meio de um impulso, o Safari já não a mostrava a tempo
    fechada = fecha;
    if (quer === posta) return;
    posta = quer; por(quer ? c : '');
    if (safari && !quer) { suja = presa(); if (suja && dentro) larga(); }
  }
  function peca(nome, onde) { var e = document.createElement('i'); e.className = 'assinatura-rd__' + nome; e.setAttribute('aria-hidden', 'true'); e.style.display = 'none'; return onde.appendChild(e); }
  tira = peca('tira', faixa); cauda = peca('cauda', faixa); cimo = peca('cimo', body);
  new IntersectionObserver(ver, { threshold: [0, .1, .2, .3, .4, .5, .6, .7, .8, .9, 1] }).observe(rodape);
  addEventListener('resize', ver);
  // Num impulso forte, o Safari só diz por onde vai a página de 100 em 100 ms, ou menos vezes ainda: a primeira notícia já vinha do fim. Por isso conta-se com a
  // pressa e faz-se a conta às horas: um impulso a tantos px por ms ainda anda 499 vezes isso, sempre a abrandar. A tira entra com o rodapé, mas nunca mais de
  // 0,2 s nem menos de 0,11 s antes de a página chegar ao fim. Se afinal ela parar antes, volta tudo atrás; acabado de largar o dedo espera-se mais, que com o
  // telemóvel ocupado ela pode demorar a mexer-se
  function corre(v, largou) {
    var t = performance.now(), x, fim;
    function hora(d) { return d <= 0 ? t : d < x ? t + Math.log(x / (x - d)) * 499 : 1 / 0; } // a que horas já terá andado d px
    calmo = false; pressa = Math.max(0, Math.min(v, 12)); sobe = Math.max(0, -v); x = pressa * 499; fim = hora(faixa.getBoundingClientRect().bottom - innerHeight);
    entrada = Math.max(fim - 200, Math.min(fim - 110, hora(rodape.getBoundingClientRect().top - innerHeight)));
    ver(); clearTimeout(vem); clearTimeout(calma);
    if (entrada > t && entrada < t + 300) vem = setTimeout(ver, entrada - t + 5); // mais do que isto sem notícias é a página que ainda não arrancou
    calma = setTimeout(function () { clearTimeout(vem); calmo = true; pressa = sobe = 0; ver(); }, Math.abs(v) > 1 ? largou ? 1000 : 400 : 200);
  }
  // Sem dedo há pouco tempo, é a própria página que anda: ao deslizar, com um link do menu, avisa a cada desenho; um salto de uma vez só não tem pressa.
  // A pressa mede-se em 60 ms, ou na última notícia se vier de mais longe: entre duas seguidas, um atraso do telemóvel fazia-a parecer metade, ou o dobro.
  // Depois de um impulso do dedo há uma conta mais segura, que não depende das horas: por cada 499 px andados perdeu 1 px por ms. Vale a maior das duas
  addEventListener('scroll', function () {
    var t = performance.now(), u = passos[passos.length - 1], d = scrollY - u[1], w = impulso - (scrollY - partida) / 499, a, v;
    passos = passos.filter(function (x) { return x === u || t - x[0] < 60 && (u[1] - x[1]) * d > 0; }).concat([[t, scrollY]]);
    a = passos[0]; v = (scrollY - a[1]) / Math.max(16, Math.min(t - a[0], calmo ? 100 : 400)); // parada, não se sabe quando arrancou
    if (d && !toques && u[1] >= 0 && u[1] <= html.scrollHeight - innerHeight) desce = d > 0; // o regresso de um ressalto não conta
    if (!toques && t - Math.max(u[0], tocou) > 1500) dedo = false;
    seguidas = t - u[0] < 40 ? seguidas + 1 : 0;
    if (d && (dedo || seguidas > 1)) corre(w * impulso > 0 && w / v > 1 ? w : v); else ver();
  }, { passive: true });
  if (safari) ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(function (nome, i) {
    addEventListener(nome, function (e) {
      var y = i < 2 ? e.touches[0].clientY : 0, d, a; // o clientY, que é a posição do dedo no ecrã: o pageY e o screenY andam com a página
      if (i < 1) { toques = []; andou = false; dedo = true; impulso = 0; }
      if (i < 2) {
        toques = (toques || []).concat([[e.timeStamp, y]]).slice(-6); d = toques[0][1] - y;
        if (Math.abs(d) <= 10) return; // um dedo a tremer
        andou = true; desce = d > 0;
      }
      a = (toques || []).filter(function (x) { return e.timeStamp - x[0] < 100; }); if (i > 1) toques = null; tocou = performance.now(); partida = scrollY;
      dedo = i < 2 || i < 3 && andou; // um toque num link não é impulso: o salto que se segue é da própria página
      impulso = dedo && a[1] ? (a[0][1] - a[a.length - 1][1]) / Math.max(16, e.timeStamp - a[0][0]) : 0;
      if (andou) corre(impulso, i > 1);
    }, { passive: true });
  });
  // acabou de sair o que estava fixo por cima: o Safari tem de tornar a ler
  addEventListener('transitionend', function (e) {
    var q = e.target;
    if (q.nodeType !== 1 || getComputedStyle(q).position !== 'fixed') return;
    if (posta) por(cor(faixa));
    else if (safari && q.offsetWidth >= innerWidth * .9 && q.getBoundingClientRect().top > innerHeight / 2) { suja = true; larga(); }
  });
})();
/* ——— fim da assinatura-r-digital ——— */
