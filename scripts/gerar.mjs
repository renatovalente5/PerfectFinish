#!/usr/bin/env node
/**
 * Gerador do site do Perfect Finish Studio.
 *
 * Node puro, sem dependências. Não há `package.json` e não há `npm ci` no
 * GitHub Actions — não é falta de vontade, é o que faz este site continuar a
 * publicar daqui a dois anos sem ninguém lhe tocar.
 *
 * Entra:  data/*.json  +  assets/
 * Sai:    _site/
 *
 * Correr:  node scripts/gerar.mjs
 */

import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
/* As peças legais comuns aos sites do Renato (biblioteca legal-comum, cópia em
   legal-comum/, instalada por _ferramentas/legal-comum/instalar.mjs; não se
   edita aqui): o botão do Livro de Reclamações, os destinatários e os direitos
   da política de privacidade, a frase de quem não grava nada antes de uma
   escolha, as frases da garantia e a guarda das fichas da Loja. */
import {
  VERSAO as VERSAO_LEGAL, livroReclamacoes, livroCss, destinatariosHtml, direitosHtml, frasesPrivacidade,
  textoSemCookies, textoDefinicoesCookies, prazos, GARANTIA_BENS, GARANTIA_SERVICOS, GARANTIA_COMERCIAL_NOTA,
  verificarProduto, notaChamada,
} from "../legal-comum/index.mjs";
import { assinatura } from "./assinatura-r-digital.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const SAIDA = join(RAIZ, "_site");

/* ------------------------------------------------------------------ dados */
const ler = (p) => JSON.parse(readFileSync(join(RAIZ, p), "utf8"));
const lerPasta = (p) =>
  readdirSync(join(RAIZ, p))
    .filter((f) => f.endsWith(".json"))
    .map((f) => ler(join(p, f)))
    .sort((a, b) => (a.ordem ?? 99) - (b.ordem ?? 99));

const D = ler("data/definicoes.json");
const TRABALHOS = lerPasta("data/trabalhos").filter((t) => t.publicado !== false);
const PRODUTOS = lerPasta("data/loja").filter((p) => p.publicado !== false);
const AVALIACOES = ler("data/avaliacoes.json");
const LISTA_SERVICOS = ler("data/lista-servicos.json").servicos;

/* Selo do site.js, derivado do próprio conteúdo. Sem isto o endereço do script
   nunca muda e quem já visitou o site pode ficar com a versão antiga depois de
   uma publicação — o GitHub Pages serve os ficheiros com cache. Isso passou a
   importar mais do que antes: o estado interactivo do comparador depende de o
   site.js correr e pôr `data-vivo`, portanto um script velho deixa os
   comparadores em díptico. Degrada bem, mas degrada sem razão.
   Apanhei isto a testar: o navegador estava a servir-me um site.js em cache e
   eu andava a procurar o erro no código. */
const SELO_JS = createHash("sha256")
  .update(readFileSync(new URL("../assets/js/site.js", import.meta.url)))
  .digest("hex").slice(0, 8);
/* O ficheiro vem do backoffice como objecto (`{ pares: [...] }`); aceita-se
   também o array solto, que é como estava antes de existir o backoffice. */
const _pares = ler("data/pares.json");
/* Páginas próprias por serviço (/servicos/ e as cinco filhas). DESLIGADAS a
   pedido do cliente, que quer tudo numa página e o portefólio no Instagram.
   O código e os cinco JSON ficam: se o Search Console mostrar impressões sem
   cliques para «ppf leiria» ou «tira mossas leiria», põe-se isto a `true` e as
   páginas voltam — com o sitemap e as migalhas atrás, sem escrever uma
   palavra nova. */
const PAGINAS_DE_SERVICO = false;

/* As cinco páginas de serviço estão DESLIGADAS (ver PAGINAS_DE_SERVICO acima)
   e os seus ficheiros saíram de data/ para _fonte/servicos-desligados/, para
   não aparecerem no backoffice: eram 12 campos por serviço, dos quais o site
   usava dois, e o cliente podia escrever uma FAQ inteira sem nada aparecer.
   Lê-se só se o interruptor for ligado, e daí o `existsSync`. */
const SERVICOS = PAGINAS_DE_SERVICO && existsSync(join(RAIZ, "_fonte/servicos-desligados"))
  ? lerPasta("_fonte/servicos-desligados") : [];

const PARES = (Array.isArray(_pares) ? _pares : _pares.pares || [])
  .slice().sort((a, b) => (a.ordem ?? 99) - (b.ordem ?? 99));

/* O endereço base. Com CNAME o site vive na raiz de um domínio; sem CNAME
   vive numa subpasta do github.io e TODOS os caminhos têm de a incluir —
   esquecer isto é a forma mais rápida de publicar um site sem CSS. */
const CNAME = existsSync(join(RAIZ, "CNAME"))
  ? readFileSync(join(RAIZ, "CNAME"), "utf8").trim()
  : "";
const BASE = CNAME ? "" : "/PerfectFinish";
const SITE = CNAME ? `https://${CNAME}` : "https://renatovalente5.github.io/PerfectFinish";

const u = (caminho) => `${BASE}${caminho}`;          // endereço interno
const abs = (caminho) => `${SITE}${caminho}`;        // endereço absoluto

/* --------------------------------------------------------------- auxiliares */
const esc = (s = "") =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Negrito com **asteriscos**, para o cliente poder destacar no backoffice. */
const forte = (s = "") => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");

const TEL = D.contactos.telefone;
const TEL_TXT = D.contactos.telefone_texto;
/* Por lei, junto de cada número de telemóvel visível. Está numa constante para
   não haver hipótese de ficar um bloco sem ele. */
const CUSTO = "(Chamada para a rede móvel nacional)";
/* O telefone do CNIACC, a entidade de litígios de consumo que a Informação legal nomeia: não é do estúdio, mas é um
   número que se vê, e o custo da chamada vem junto de cada um (DL 59/2021, art. 3.º). É um fixo (253…): a nota sai da
   legal-comum, na mesma forma do resto do site, e a auditoria confere-a. */
const CNIACC_TEL = "253 619 607";
const NOTA_CNIACC = notaChamada(CNIACC_TEL, { frase: "com-a" });
if (!NOTA_CNIACC) throw new Error(`O telefone do CNIACC (${CNIACC_TEL}) não é um número português reconhecido: sem ele não há nota do custo da chamada.`);
const CUSTO_CNIACC = `(${NOTA_CNIACC})`;

const zap = (texto) =>
  `https://wa.me/${D.contactos.whatsapp}?text=${encodeURIComponent(texto)}`;

/* O HORÁRIO, PARA O GOOGLE E PARA AS DESCRIÇÕES, sai do horário dos dados — o
   que o painel grava: cada linha com os dias, as horas e os dias em números
   (`indices`, 0 = domingo). Estava escrito à mão aqui (o JSON-LD e a descrição
   da página de contactos), e mudar o horário no painel não o mudava.
   Uma linha «Encerrado», sem os dias em números, ou com horas que não se
   percebem fica de fora do JSON-LD: mais vale não dizer nada ao Google do que
   dizer-lhe mal. Percebe «09:00 – 18:30», «9h00 - 13h00» e duas partes no
   mesmo dia («09:00 – 13:00 e 14:30 – 18:30»). */
const DIAS_SCHEMA = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const LINHAS_DO_HORARIO = Array.isArray(D.horario) ? D.horario.filter((h) => h && typeof h === "object") : [];
function intervalosDe(horas) {
  const hora = (h, m) => `${String(Number(h)).padStart(2, "0")}:${m}`;
  const out = [];
  for (const m of String(horas ?? "").matchAll(/(\d{1,2})\s*[:hH]\s*(\d{2})\s*(?:–|—|-|às|até|a)\s*(\d{1,2})\s*[:hH]\s*(\d{2})/g)) {
    if (Number(m[1]) > 24 || Number(m[3]) > 24 || Number(m[2]) > 59 || Number(m[4]) > 59) continue;
    out.push({ opens: hora(m[1], m[2]), closes: hora(m[3], m[4]) });
  }
  return out;
}
/* Os dias em números de uma linha, de segunda a domingo; null se não servem. */
const diasDe = (linha) => (typeof linha.indices === "string" && /^[0-6](,[0-6])*$/.test(linha.indices)
  ? [...new Set(linha.indices.split(",").map(Number))].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
  : null);
const horarioEstruturado = () => LINHAS_DO_HORARIO.flatMap((linha) => {
  const dias = diasDe(linha);
  if (!dias) return [];
  const nomes = dias.map((i) => DIAS_SCHEMA[i]);
  return intervalosDe(linha.horas).map(({ opens, closes }) => ({
    "@type": "OpeningHoursSpecification", dayOfWeek: nomes.length === 1 ? nomes[0] : nomes, opens, closes,
  }));
});
/* O horário numa frase («Segunda a sexta 09:00 – 18:30, Sábado 09:00 –
   13:00»), sem as linhas em que está fechado. */
const horarioEmFrase = () => LINHAS_DO_HORARIO
  .filter((h) => typeof h.dias === "string" && h.dias.trim() && intervalosDe(h.horas).length)
  .map((h) => `${h.dias.trim()} ${String(h.horas).trim()}`).join(", ");

/**
 * <picture> para uma fotografia.
 *
 * Há duas origens possíveis e é preciso aceitar as duas:
 *
 *  a) as fotografias tratadas por `scripts/imagens.py`, guardadas como
 *     `<nome>-414.webp`, `-828.webp` e os AVIF correspondentes. Aqui o valor
 *     guardado nos dados é só o nome, sem medida nem extensão.
 *  b) uma fotografia carregada pelo cliente no backoffice, que fica no
 *     repositório tal e qual, com extensão e sem variantes. O Pages CMS grava
 *     o caminho completo, tipo `assets/img/obras/foto.jpg`.
 *
 * Distinguem-se pela extensão. Sem isto, a primeira fotografia que o cliente
 * carregasse aparecia partida — e ele não teria como perceber porquê.
 */
/** Recupera o RADICAL de uma fotografia a partir do que vier nos dados.
 *
 *  Existe porque os campos de imagem do backoffice mostravam a pré-visualização
 *  partida em TODOS os casos: os dados guardavam só o radical
 *  («par-amg-cla-antes») e em disco existem apenas as variantes
 *  «par-amg-cla-antes-414.avif», «-828.avif», «-414.webp» e «-828.webp». Não
 *  havia ficheiro nenhum no caminho guardado, portanto o Pages CMS não tinha o
 *  que mostrar — e um campo de imagem sem imagem é um campo em que o cliente
 *  não confia.
 *  Agora os dados guardam um ficheiro REAL e é aqui que se volta ao radical,
 *  para o site continuar a servir o conjunto responsivo.
 *
 *  Aceita as três formas que podem aparecer:
 *    «assets/img/obras/x-828.webp» → radical «x», com variantes
 *    «x»                          → radical «x», com variantes (forma antiga)
 *    «assets/img/obras/foto.jpg»   → ficheiro solto, sem variantes
 *                                    (é o que sai de um carregamento à mão) */
function radicalFoto(pasta, nome) {
  const limpo = String(nome).replace(/^\/+/, "")
    .replace(new RegExp(`^assets/img/${pasta}/`), "");
  const temVariantes = (r) => existsSync(join(RAIZ, `assets/img/${pasta}/${r}-828.webp`));

  const semVariante = limpo.replace(/-(?:414|828)\.(?:avif|webp)$/i, "");
  if (semVariante !== limpo && temVariantes(semVariante)) return { raiz: semVariante, responsivo: true };
  if (!/\.[a-z0-9]+$/i.test(limpo) && temVariantes(limpo)) return { raiz: limpo, responsivo: true };
  return { raiz: limpo, responsivo: false };
}

function figura(pasta, nome, alt, { classe = "", prioridade = false, carga = "tarde", medidas = "100vw" } = {}) {
  /* Três modos, e não dois:
       "alta"  → fetchpriority="high". Só UMA por página; três anulam-se.
       "cedo"  → acima da dobra mas não é o LCP. `lazy` aqui era uma
                 regressão, e `fetchpriority` roubava prioridade ao LCP.
       "tarde" → o resto. (por omissão) */
  const modo = prioridade ? "alta" : carga;
  const carregamento = modo === "alta" ? 'fetchpriority="high"'
    : modo === "cedo" ? 'loading="eager" decoding="async"'
    : 'loading="lazy" decoding="async"';
  const atributos = `alt="${esc(alt)}" width="828" height="828"${classe ? ` class="${classe}"` : ""} ${carregamento}`;

  const { raiz, responsivo } = radicalFoto(pasta, nome);
  if (!responsivo) {
    return `<img src="${u("/assets/img")}/${pasta}/${raiz}" ${atributos}>`;
  }

  const c = `${u("/assets/img")}/${pasta}/${raiz}`;
  return `<picture>
<source type="image/avif" srcset="${c}-414.avif 414w, ${c}-828.avif 828w" sizes="${medidas}">
<source type="image/webp" srcset="${c}-414.webp 414w, ${c}-828.webp 828w" sizes="${medidas}">
<img src="${c}-828.webp" ${atributos}></picture>`;
}

/** Endereço da versão grande de uma fotografia (para a lupa). */
function foto(pasta, nome) {
  const { raiz, responsivo } = radicalFoto(pasta, nome);
  return `${u("/assets/img")}/${pasta}/${raiz}${responsivo ? "-828.webp" : ""}`;
}

/* ------------------------------------------------------------------ ícones */
const ICONE = {
  telefone: '<path d="M4 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L14 13l5 2v4a1 1 0 0 1-1 1A15 15 0 0 1 3 5a1 1 0 0 1 1-1z"/>',
  local: '<path d="M12 21s7-6.3 7-11a7 7 0 1 0-14 0c0 4.7 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/>',
  relogio: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 1.8"/>',
  email: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 6 8.5-6"/>',
  zap: '<path d="M20.5 11.6A8.4 8.4 0 0 1 7.8 19l-4.3 1.2 1.2-4.2A8.4 8.4 0 1 1 20.5 11.6z"/><path d="M9 9.3c.2-.5.4-.5.7-.5h.5c.2 0 .4 0 .6.5l.7 1.6c.1.3 0 .5-.1.7l-.4.4c-.1.2-.2.3 0 .6a6 6 0 0 0 2.4 2c.3.1.4 0 .6-.1l.5-.5c.2-.2.4-.2.6-.1l1.6.8c.3.1.4.3.4.5 0 .8-.6 1.5-1.4 1.6-.4 0-.8 0-3.2-1.2a8.2 8.2 0 0 1-3.4-3.5c-1-2-.8-2.5-.7-2.8z"/>',
  instagram: '<rect x="3.2" y="3.2" width="17.6" height="17.6" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.1" cy="6.9" r="1.1" fill="currentColor" stroke="none"/>',
  facebook: '<path d="M13.6 21v-8h2.7l.4-3.1h-3.1V7.9c0-.9.25-1.5 1.55-1.5H17V3.6A22 22 0 0 0 14.6 3.5c-2.4 0-4 1.45-4 4.1v2.3H8v3.1h2.6v8z"/>',
  saco: '<path d="M6 8h12l1 11.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5z"/><path d="M9.2 8V6.4a2.8 2.8 0 0 1 5.6 0V8"/>',
  estrela: '<path d="m12 3.6 2.6 5.3 5.9.85-4.25 4.15 1 5.85L12 17l-5.25 2.75 1-5.85L3.5 9.75l5.9-.85z"/>',
};
const svg = (nome, preenchido = false) =>
  `<svg viewBox="0 0 24 24" fill="${preenchido ? "currentColor" : "none"}" stroke="${preenchido ? "none" : "currentColor"}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONE[nome]}</svg>`;

/* -------------------------------------------------------------- navegação */
/* Serviços, Trabalhos e Contactos são SECÇÕES da página inicial — clicar não
   sai da página. A Loja é a única que muda de página, por ser outra coisa:
   produtos, não serviços.
   As páginas /servicos/<slug>/ continuam a existir e continuam a estar no
   sitemap: são elas que apanham as pesquisas por serviço no Google. Só não
   estão no menu. */
const NAV = [
  { url: "/#servicos", nome: "Serviços" },
  { url: "/#trabalhos", nome: "Trabalhos" },
  { url: "/#contactos", nome: "Contactos" },
  { url: "/loja/", nome: "Loja", pagina: true, destaque: true },
];

/* -------------------------------------------------------------- estrutura */
/* -------------------------------------------------------- PEÇAS LEGAIS */
/* Cada peça sai entre marcadores (<!-- legal-comum:<peça> v<versão> -->), como
   nos sites escritos à mão: é por eles que o verificar-versoes.mjs da
   biblioteca e a verificação depois de publicar (curl) as encontram. */
const marcar = (peca, html) => `<!-- legal-comum:${peca} v${VERSAO_LEGAL} -->${html}<!-- /legal-comum:${peca} -->`;

/* O Livro de Reclamações (DL 156/2005, art. 5.º-B), só no rodapé de todas as
   páginas, ao lado das outras ligações legais (o Renato, 27 out 2026: nem nos
   Contactos nem na Informação legal; a lei pede-o na página de entrada, e o
   rodapé da página inicial cumpre isso). A variante DISCRETA da biblioteca
   (por omissão desde a v1.1.0, a pedido do Renato): ícone de livro e texto,
   com a letra, o tamanho e a cor das ligações vizinhas, sem caixa nem
   fundo — o ícone é o destaque. O livroCss() traz as regras dela
   (.lr-discreto); as do botão com caixa (.lr-botao) vêm também e não se
   usam: o par de cores é o do .botao--cheio (8,17:1). */
const LIVRO = marcar("livro", livroReclamacoes());
const LIVRO_CSS = livroCss("lr-botao", { cor: "#1A1717", fundo: "#CBAD4F" });

/* O fornecedor do email, pelo domínio do endereço dos dados (a tabela dos
   destinatários da privacidade). Um domínio que não se conhece sai «por
   indicar», em vez de se adivinhar. */
function fornecedorDoEmail(email = "") {
  const dominio = String(email).split("@")[1]?.toLowerCase() ?? "";
  if (/^(gmail|googlemail)\.com$/.test(dominio)) return "google";
  if (/^(outlook|hotmail|live|msn)\.(com|pt)$/.test(dominio)) return "microsoft";
  if (/^sapo\.pt$/.test(dominio)) return "sapo";
  return dominio ? "outro" : undefined;
}
/* Quem recebe dados a propósito deste site: a Cloudflare aloja-o (desde 14 dez
   2026) e tem o DNS do domínio; o mapa é
   da Google e só carrega depois do clique; o WhatsApp, o Instagram e o
   Facebook são da Meta; o email é o da caixa do estúdio. Sem analytics, sem
   formulários, sem pagamentos. */
const DESTINATARIOS = {
  alojamento: "cloudflare",
  dns: "cloudflare",
  mapas: "google",
  whatsapp: true,
  instagram: Boolean(D.contactos.instagram),
  facebookPage: Boolean(D.contactos.facebook),
  email: fornecedorDoEmail(D.contactos.email),
  emailNome: D.contactos.email ? `fornecedor do email ${String(D.contactos.email).split("@")[1]}` : undefined,
  manutencao: { nome: "R-Digital" },
};

/* A guarda das fichas da Loja, em modo AVISAR: nunca esconde um produto nem
   pára a publicação — só diz. Hoje os produtos estão sem preço (sem
   preço), e o preço é do cliente. No GitHub Actions sai como ::warning. */
function avisarProdutos(produtos) {
  const avisos = [];
  let semFicha = 0;
  for (const p of produtos) {
    const { problemas } = verificarProduto({ nome: p.nome, aVenda: true, preco: p.preco }, { categoria: "geral", modo: "avisar" });
    for (const q of problemas.filter((x) => x.campo === "preco")) avisos.push(`Loja › ${p.nome}: ${q.mensagem}`);
    if (problemas.some((x) => x.campo !== "preco")) semFicha++;
  }
  if (semFicha) avisos.push(`Loja: ${semFicha} produto(s) sem fabricante (nome, morada, email) nem referência — só obrigatório se houver venda à distância (Regulamento (UE) 2023/988, art. 19.º).`);
  for (const a of avisos) {
    console.log(`  AVISO: ${a}`);
    if (process.env.GITHUB_ACTIONS === "true") console.log(`::warning title=Fichas da Loja (legal-comum)::${a.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A")}`);
  }
}

/* A folha vai embutida em cada página, portanto os comentários iam com ela —
   e esta folha é muito comentada de propósito. Os comentários servem quem lê o
   ficheiro; não servem ninguém no HTML. Ficam na fonte e saem no embutido.
   (O grão é um data URI e não contém `/*`, portanto isto não lhe toca.) */
const CSS = (readFileSync(join(RAIZ, "assets/css/site.css"), "utf8")
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/\n{3,}/g, "\n\n")
  .trim()) + "\n" + LIVRO_CSS;

function cabecalho(atual) {
  // Só a Loja recebe a marca de «página actual». As âncoras não: estando
  // todas na mesma página, marcar as três ao mesmo tempo não diz nada a
  // ninguém — e para um leitor de ecrã é ruído, porque `aria-current="page"`
  // afirma que aquele é o destino em que estamos.
  const eAtual = (n) => Boolean(n.pagina) && atual === n.url;
  const liga = (n) => n.destaque
    ? `<span class="navegacao__risco" aria-hidden="true"></span>` +
      `<a class="nav-loja" href="${u(n.url)}"${eAtual(n) ? ' aria-current="page"' : ""}>${svg("saco")}${n.nome}</a>`
    : `<a href="${u(n.url)}"${eAtual(n) ? ' aria-current="page"' : ""}>${n.nome}</a>`;
  return `<div class="progresso" aria-hidden="true"></div>
<header class="cabecalho" data-encolhido="nao">
 <div class="cabecalho__interior">
  <a class="marca" href="${u("/")}" aria-label="Perfect Finish Studio — página inicial">
   <img class="marca__escudo" src="${u("/assets/img/marca/simbolo.svg")}" alt="" width="288" height="299">
   <img class="marca__nome" src="${u("/assets/img/marca/assinatura.svg")}" alt="Perfect Finish Studio" width="520" height="69">
  </a>
  <nav class="navegacao" aria-label="Principal">${NAV.map(liga).join("")}</nav>
  <a class="botao botao--cheio" href="${zap("Olá! Gostava de pedir um orçamento.")}" rel="noopener" target="_blank">Pedir orçamento</a>
  <a class="loja-movel" href="${u("/loja/")}" aria-label="Loja">${svg("saco")}</a>
  <button class="menu-botao" type="button" aria-expanded="false" aria-controls="menu" aria-label="Abrir menu"><span></span></button>
 </div>
</header>
<div class="menu" id="menu" data-aberto="nao">
 <div></div>
 <nav aria-label="Menu"><ul class="menu__lista">${NAV.map(
    (n, i) =>
      `<li><a href="${u(n.url)}"${eAtual(n) ? ' aria-current="page"' : ""}><span class="numero">0${i + 1}</span>${n.nome}</a></li>`
  ).join("")}</ul></nav>
 <div class="menu__pe">
  <a class="botao botao--cheio" href="${zap("Olá! Gostava de pedir um orçamento.")}" rel="noopener" target="_blank">Pedir orçamento por WhatsApp</a>
  <p class="menu__contacto"><strong>${TEL_TXT}</strong><br>${CUSTO}</p>
 </div>
</div>`;
}

/* O ícone de uma rede, no rodapé: sem o endereço dela nos dados, não aparece (um ícone que não leva a lado nenhum). */
const rede = (icone, nome, endereco) => (String(endereco ?? "").trim()
  ? `<a href="${esc(endereco)}" target="_blank" rel="noopener" aria-label="${nome} do Perfect Finish Studio">${svg(icone)}</a>` : "");

function rodape() {
  const contacto = (icone, conteudo) =>
    `<li>${svg(icone)}<div>${conteudo}</div></li>`;
  return `<footer class="rodape">
 <div class="caixa">
  <div class="rodape__topo">
   <div class="rodape__marca">
    <img src="${u("/assets/img/marca/logotipo.svg")}" alt="Perfect Finish Studio" width="520" height="382" loading="lazy">
    <p>${esc(D.marca.descricao)}</p>
    <div class="redes">
     ${rede("instagram", "Instagram", D.contactos.instagram)}
     ${rede("facebook", "Facebook", D.contactos.facebook)}
     <a href="${zap("Olá!")}" target="_blank" rel="noopener" aria-label="WhatsApp do Perfect Finish Studio">${svg("zap")}</a>
    </div>
   </div>

   <div>
    <h4>Navegação</h4>
    <!-- A MESMA lista do cabeçalho, e não uma cópia escrita à mão: o rodapé é o
         segundo sítio onde as pessoas procuram por onde ir, e duas listas de
         navegação que divergem são pior do que uma. Vinha aqui a lista dos
         serviços com fotografia, a pedido do cliente.
         Sem aria-current: o rodapé não sabe em que página está (a função não
         recebe o endereço actual) e o cabeçalho já marca a página. Um leitor de
         ecrã que ouvisse «página actual» nos dois sítios não ganhava nada. -->
    <ul>${NAV.map((n) =>
      `<li><a href="${u(n.url)}">${esc(n.nome)}</a></li>`).join("")}</ul>
   </div>

   <div>
    <h4>Contactos</h4>
    <ul class="rodape__contactos">
     ${contacto("telefone", `<a href="tel:+351${TEL}">${TEL_TXT}</a><br><span class="custo-chamada">${CUSTO}</span>`)}
     ${contacto("local", `${esc(D.morada.rua)}<br>${esc(D.morada.codigo_postal)} ${esc(D.morada.localidade)}`)}
     ${contacto("relogio", D.horario.map((h) => `${esc(h.dias)}: ${esc(h.horas)}`).join("<br>"))}
    </ul>
   </div>

  </div>

  <div class="rodape__fundo">
   <p class="rodape__copyright">© ${new Date().getFullYear()} ${esc(D.marca.nome)}</p>
   <ul class="rodape__legais" role="list">
    <li>${LIVRO}</li>
    <li><a href="${u("/politica-de-privacidade/")}">Política de Privacidade</a></li>
    <li><a href="${u("/politica-de-cookies/")}">Cookies</a></li>
    <li><a href="${u("/informacao-legal/")}">Informação legal</a></li>
    <li><button type="button" class="rodape__botao" data-preferencias aria-describedby="preferencias-estado">Preferências</button></li>
    <li><a class="rodape__gestao" href="https://backoffice.perfectfinishstudio.pt" target="_blank" rel="noopener">Gestão</a></li>
   </ul>
   <!-- O que o «Preferências» fez (site.js): retira a autorização do mapa. Sem
        aviso de cookies para reabrir, a resposta fica escrita aqui. -->
   <p class="rodape__estado" id="preferencias-estado" role="status" hidden></p>
  </div>
 </div>
 ${assinatura({ tom: "escuro" })}
</footer>`;
}


/* SEM AVISO DE COOKIES (22 out 2026, grupo 1 da auditoria legal). O site não
   grava nem lê nada no aparelho antes de uma escolha (Lei 41/2004, art. 5.º):
   o único terceiro é o mapa, e o mapa tem a sua própria autorização — o botão
   «Carregar o mapa», nos Contactos. Retira-se em «Deixar de carregar o mapa»,
   junto dele, ou no «Preferências» do rodapé, em todas as páginas. O aviso
   tapava o rodapé (o Livro de Reclamações) na primeira visita. */

/* --------------------------------------------------------------- JSON-LD */
function dadosEstruturados(pagina) {
  const negocio = {
    "@type": ["AutoBodyShop", "AutoWash"],
    "@id": `${SITE}/#estudio`,
    name: D.marca.nome,
    alternateName: D.marca.nome_completo,
    description: D.marca.descricao,
    url: `${SITE}/`,
    logo: {
      "@type": "ImageObject",
      "@id": `${SITE}/#logotipo`,
      url: abs("/assets/img/marca/favicon-512.png"),
      width: 512, height: 512,
    },
    image: abs("/assets/img/obras/audi-q4-etron-1-828.webp"),
    telephone: `+351${TEL}`,
    ...(D.contactos.email ? { email: D.contactos.email } : {}),
    priceRange: "€€",
    currenciesAccepted: "EUR",
    address: {
      "@type": "PostalAddress",
      streetAddress: D.morada.rua,
      postalCode: D.morada.codigo_postal,
      addressLocality: D.morada.localidade,
      addressRegion: D.morada.distrito,
      addressCountry: "PT",
    },
    geo: { "@type": "GeoCoordinates", latitude: D.morada.latitude, longitude: D.morada.longitude },
    hasMap: D.morada.mapa,
    openingHoursSpecification: horarioEstruturado(),
    areaServed: ["Leiria", "Marinha Grande", "Batalha", "Pombal", "Porto de Mós", "Ourém", "Fátima", "Alcobaça", "Nazaré", "Caldas da Rainha"]
      .map((n) => ({ "@type": "City", name: n })),
    knowsLanguage: ["pt-PT"],
    sameAs: [D.contactos.instagram, D.contactos.facebook, D.google.perfil].filter(Boolean),
    hasOfferCatalog: {
      "@type": "OfferCatalog",
      name: `Serviços ${D.marca.nome}`,
      /* Os TREZE, e não os cinco de antes. É aqui que o Google fica a saber
         que a casa faz «higienização de interiores» e «sensor de
         estacionamento», que não têm fotografia e portanto não têm azulejo —
         mas têm nome na tira e âncora própria. */
      itemListElement: LISTA_SERVICOS.map((sv) => ({
        "@type": "Offer",
        itemOffered: {
          "@type": "Service",
          name: sv.nome,
          url: abs(`/#s-${sv.slug}`),
          provider: { "@id": `${SITE}/#estudio` },
        },
      })),
    },
  };

  const grafo = [
    negocio,
    { "@type": "WebSite", "@id": `${SITE}/#site`, url: `${SITE}/`, name: D.marca.nome,
      inLanguage: "pt-PT", publisher: { "@id": `${SITE}/#estudio` } },
    { "@type": "WebPage", "@id": `${abs(pagina.url)}#pagina`, url: abs(pagina.url),
      name: pagina.titulo, description: pagina.descricao, inLanguage: "pt-PT",
      isPartOf: { "@id": `${SITE}/#site` }, about: { "@id": `${SITE}/#estudio` } },
  ];

  if (pagina.migalhas?.length) {
    grafo.push({
      "@type": "BreadcrumbList",
      itemListElement: [{ nome: "Início", url: "/" }, ...pagina.migalhas].map((m, i) => ({
        "@type": "ListItem", position: i + 1, name: m.nome, item: abs(m.url),
      })),
    });
  }
  if (pagina.servico) {
    grafo.push({
      "@type": "Service", name: pagina.servico.nome_longo, serviceType: pagina.servico.nome,
      url: abs(pagina.url), provider: { "@id": `${SITE}/#estudio` },
      areaServed: { "@type": "City", name: "Leiria" },
      description: pagina.servico.resumo,
    });
  }
  /* O «<» sai como \u003c: um texto dos dados com «</script» fechava o bloco a meio. */
  return JSON.stringify({ "@context": "https://schema.org", "@graph": grafo }).replace(/</g, "\\u003c");
}

/* ------------------------------------------------------------- estrutura */
function pagina({ url, titulo, descricao, corpo, migalhas = [], servico = null, classe = "", indexar = true }) {
  const canonico = abs(url);
  return `<!doctype html>
<html lang="pt-PT">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${esc(titulo)}</title>
<meta name="description" content="${esc(descricao)}">
${indexar ? `<link rel="canonical" href="${canonico}">` : ""}
<meta name="theme-color" content="#1A1717">
<meta name="robots" content="${indexar ? "index, follow, max-image-preview:large" : "noindex, follow"}">

<meta property="og:type" content="website">
<meta property="og:locale" content="pt_PT">
<meta property="og:site_name" content="${esc(D.marca.nome)}">
<meta property="og:title" content="${esc(titulo)}">
<meta property="og:description" content="${esc(descricao)}">
<meta property="og:url" content="${canonico}">
<meta property="og:image" content="${abs("/assets/img/marca/og.png")}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">

<link rel="icon" href="${u("/assets/img/marca/favicon.ico")}" sizes="any">
<link rel="icon" type="image/png" href="${u("/assets/img/marca/favicon-192.png")}" sizes="192x192">
<link rel="apple-touch-icon" href="${u("/assets/img/marca/favicon-180.png")}">
<link rel="manifest" href="${u("/site.webmanifest")}">

<link rel="preload" as="font" type="font/woff2" crossorigin href="${u("/assets/fonts/archivo-latin.woff2")}">
<link rel="preload" as="font" type="font/woff2" crossorigin href="${u("/assets/fonts/inter-tight-latin.woff2")}">
<style>
@font-face{font-family:"Archivo";src:url("${u("/assets/fonts/archivo-latin.woff2")}") format("woff2");font-weight:100 900;font-display:swap;unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
@font-face{font-family:"Inter Tight";src:url("${u("/assets/fonts/inter-tight-latin.woff2")}") format("woff2");font-weight:100 900;font-display:swap;unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
${CSS}
</style>
<script type="application/ld+json">${dadosEstruturados({ url, titulo, descricao, migalhas, servico })}</script>
</head>
<body${classe ? ` class="${classe}"` : ""}>
<a class="saltar" href="#conteudo">Saltar para o conteúdo</a>
<div class="grao" aria-hidden="true"></div>
${cabecalho(url)}
<main id="conteudo">
${migalhas.length ? `<nav class="migalhas caixa" aria-label="Migalhas" style="padding-top:calc(var(--cabecalho-alto) + 1.5rem)"><ol><li><a href="${u("/")}">Início</a></li>${migalhas
      .map((m, i) =>
        i === migalhas.length - 1
          ? `<li aria-current="page">${esc(m.nome)}</li>`
          : `<li><a href="${u(m.url)}">${esc(m.nome)}</a></li>`
      ).join("")}</ol></nav>` : ""}
${corpo}
</main>
${rodape()}
<a class="zap-flutuante" href="${zap("Olá! Gostava de pedir um orçamento.")}"
   target="_blank" rel="noopener" aria-label="Falar por WhatsApp">${svg("zap", true)}</a>
<dialog class="lupa" id="lupa" popover aria-label="Fotografias do trabalho">
 <button class="lupa__fecho" type="button" popovertarget="lupa" popovertargetaction="hide" aria-label="Fechar">✕</button>
 <div class="lupa__palco">
  <button class="lupa__seta lupa__seta--tras" type="button" data-passo="-1" aria-label="Fotografia anterior">‹</button>
  <img alt="" width="828" height="828">
  <button class="lupa__seta lupa__seta--frente" type="button" data-passo="1" aria-label="Fotografia seguinte">›</button>
 </div>
 <p class="lupa__nota"></p>
</dialog>
<script src="${u("/assets/js/site.js")}?v=${SELO_JS}" defer></script>
</body>
</html>`;
}

/* ============================================================== SECÇÕES == */

function blocoAvaliacoes({ claro = false } = {}) {
  const estrela = (cheia) =>
    `<svg viewBox="0 0 24 24" fill="${cheia ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.5" aria-hidden="true">${ICONE.estrela}</svg>`;
  const estrelas = (n) => `<span class="estrelas" role="img" aria-label="${n} de 5 estrelas">${
    Array.from({ length: 5 }, (_, i) => estrela(i < n)).join("")}</span>`;

  /* OS TESTEMUNHOS DE CLIENTES (data/avaliacoes.json): só os que o cliente
     autorizou (`autorizado: true`), com o nome próprio e a inicial do apelido,
     o texto, e as estrelas (de 1 a 5) e a nota de tradução se as tiverem. Sem
     data: um «há um mês» escrito à mão envelhecia sozinho. Sem nenhum
     autorizado, a secção fica só com o cartão da nota — sem lista vazia, e sem
     a nota por baixo, que fala dos testemunhos. Nada disto vai para o JSON-LD
     (nem Review nem AggregateRating). */
  const testemunhos = AVALIACOES.criticas.filter((c) => c?.autorizado === true);
  const comEstrelas = (n) => Number.isInteger(n) && n >= 1 && n <= 5;
  const critica = (c) => `<figure class="critica">
   ${comEstrelas(c.estrelas) ? estrelas(c.estrelas) : ""}
   <blockquote>${esc(c.texto)}</blockquote>
   <figcaption>
    <span class="critica__autor">${esc(c.autor)}</span>
    ${c.nota_traducao ? `<span class="critica__nota">${esc(c.nota_traducao)}</span>` : ""}
   </figcaption>
  </figure>`;
  const nota = String(D.google.nota).replace(".", ",");
  /* As estrelas são as da nota, arredondada (4,9 → 5; 4,2 → 4): eram sempre cinco, dissesse a nota o que dissesse. */
  const ESTRELAS_DA_NOTA = Math.min(5, Math.max(0, Math.round(Number(D.google.nota) || 0)));
  const media = D.google.total === 1 ? "da avaliação" : `das ${D.google.total} avaliações`;

  return `<section class="seccao${claro ? " claro" : ""}" id="avaliacoes">
 <div class="caixa">
  <div class="avaliacoes${testemunhos.length ? "" : " avaliacoes--so-nota"}" data-avaliacoes="${esc(D.google.endpoint || "")}">
   <div class="nota">
    <p class="sobrescrito">Avaliações no Google</p>
    <div class="nota__linha">
     <span class="nota__valor">${nota}</span>
     <div>
      ${estrelas(ESTRELAS_DA_NOTA)}
      <span class="nota__conta">${D.google.total} avaliações</span>
     </div>
    </div>
    <a class="botao ${claro ? "botao--claro" : "botao--linha"}" href="${esc(D.google.perfil)}" target="_blank" rel="noopener">Ver todas no Google <span class="seta">→</span></a>
   </div>
   ${testemunhos.length ? `<div class="criticas">${testemunhos.map(critica).join("")}</div>` : ""}
  </div>
  ${testemunhos.length ? `<p class="avaliacoes__nota-legal">
   Testemunhos de clientes do Perfect Finish, publicados com a autorização de
   cada um. A nota de ${nota} é a média ${media} do nosso perfil no Google.
  </p>` : ""}
 </div>
</section>`;
}

/** A tira com os treze nomes.
 *  Faz o trabalho que faziam DUAS coisas: o parágrafo de abertura e a caixa
 *  «Todos os serviços». Medido: 46 px de altura no computador e 212 px no
 *  telemóvel, contra 271 e 605 da caixa que substitui.
 *
 *  NÃO são ligações, e é deliberado: treze âncoras que rolam duzentos pixeis
 *  não pagam treze alvos de toque num telemóvel. O `id` fica no <li> dos que
 *  não têm azulejo — é o que mantém `/#s-<slug>` a existir para os treze, que
 *  é o que o 404 e os dados estruturados precisam.
 *  `role="list"` é obrigatório: o `list-style: none` remove a semântica de
 *  lista no Safari com VoiceOver, e isso é intencional da Apple, não defeito. */
/** O título da capa, uma <span> por linha.
 *  O gradiente dourado é `background-clip: text` e tem de ser aplicado LINHA A
 *  LINHA: num bloco de várias linhas o degradé ladrilha e parte os diacríticos
 *  portugueses ao meio — foi verificado. Daí uma <span> por linha.
 *  Antes eram dois campos fixos (heroi_linha1/2). Passou a UM campo com
 *  quebras de linha: «Studio de Customização Premium» não cabe em duas linhas
 *  (medido: «Customização Premium» dá 864 px numa coluna de 608), e assim o
 *  título muda de duas para três linhas sem se acrescentar campos ao
 *  backoffice de cada vez. */

/** Cola o espaço que vem ANTES de um separador à palavra anterior, para o
 *  separador nunca abrir uma linha.
 *  Com «Perfect Finish Studio - Leiria · desde 2009» a 320 px o sobrescrito
 *  quebrava em duas linhas e a segunda começava por «- LEIRIA», que se lê como
 *  erro. Feito aqui e não nos dados de propósito: assim o cliente escreve
 *  normalmente no backoffice, sem espaços especiais invisíveis que ele não tem
 *  como ver nem manter. Vale para qualquer texto que venha a pôr. */
const semSeparadorOrfao = (t) => t.replace(/ ([-–—·|/])/g, "\u00A0$1");

function tituloCapa() {
  return String(D.textos.heroi_titulo || "")
    .split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
    .map((l) => `<span>${esc(l)}</span>`).join("");
}

function tiraServicos() {
  return `<ul class="rol-servicos" role="list">${LISTA_SERVICOS.map((sv) =>
    `<li${sv.imagem ? "" : ` id="s-${esc(sv.slug)}"`}><span class="risco" aria-hidden="true"></span>${esc(sv.nome)}</li>`
  ).join("")}</ul>`;
}

/** Um azulejo da montra: fotografia e nome, mais nada — foi o pedido («quero
 *  só imagens, nada de especificações»). Carregar abre a galeria daquele
 *  serviço sem sair da página; o `[data-galeria]` já é tratado pelo site.js e
 *  não há uma linha de JS nova.
 *
 *  ACESSIBILIDADE E SEO, e é aqui que se decide:
 *    · o nome é texto a sério e VISÍVEL. Nada dentro do ficheiro de imagem
 *      (falharia o WCAG 1.4.5) e nada escondido — o Google não indexa a
 *      partir de `aria-label`;
 *    · o `aria-labelledby` aponta para o próprio nome visível, portanto o
 *      nome acessível do botão é letra por letra o que se lê no ecrã. Sem
 *      `aria-label` a duplicar texto, que é como se rompe o WCAG 2.5.3 no dia
 *      em que os dois deixam de concordar;
 *    · e assim o `alt` da fotografia fica livre para descrever o CARRO, que é
 *      o que o Google Imagens lê. */
function azulejoServico(sv) {
  /* A galeria: as obras indicadas nos dados; em falta, a obra a que a própria
     fotografia de capa pertence. Nunca fotografias de outro serviço — seria
     dizer que aquilo é tira mossas quando não é. */
  const obras = TRABALHOS.filter((t) => (sv.obras?.length
    ? sv.obras.includes(t.slug)
    : t.fotos.includes(sv.imagem)));
  const fotos = obras.flatMap((t) => t.fotos);
  const galeria = JSON.stringify(fotos.map((f) => ({
    src: foto("obras", f), alt: alturaFoto(f),
  })));

  return `<li class="montra__peca" id="s-${esc(sv.slug)}">
  <button type="button" aria-labelledby="n-${esc(sv.slug)}"
    data-galeria="${esc(galeria)}" data-titulo="${esc(sv.nome)}">
   ${figura("obras", sv.imagem, alturaFoto(sv.imagem), {
     medidas: "(min-width: 76rem) 18rem, (min-width: 44rem) 33vw, 46vw" })}
   <span class="montra__nome" id="n-${esc(sv.slug)}">${esc(sv.curto || sv.nome)}</span>
  </button>
 </li>`;
}

/** O azulejo do Instagram. Não é enfeite: substitui a linha de fecho da
 *  secção, e é a peça que enche o que a grelha deixar por preencher (ver o
 *  `:nth-child` no CSS). Fica em último porque a saída para fora só se oferece
 *  depois de a prova estar vista. */
const azulejoInstagram = () => `<li class="montra__peca montra__ig">
  <a href="${esc(IG)}" target="_blank" rel="noopener">
   ${svg("instagram")}
   <span class="montra__convite">Mais no Instagram <span class="seta">→</span></span>
   <span class="montra__conta-ig">${esc(CONTA_IG)}</span>
  </a>
 </li>`;

const CTA = (titulo, texto) => `<section class="seccao alto">
 <div class="caixa" style="text-align:center;display:grid;justify-items:center;gap:var(--e-5)">
  <h2 class="ouro"><span>${esc(titulo)}</span></h2>
  <p class="medida" style="color:var(--osso-meio)">${esc(texto)}</p>
  <div class="accoes" style="justify-content:center;margin-top:var(--e-3)">
   <a class="botao botao--cheio" href="${zap("Olá! Gostava de pedir um orçamento.")}" target="_blank" rel="noopener">Falar por WhatsApp</a>
   <a class="botao botao--linha" href="tel:+351${TEL}">Ligar ${TEL_TXT}</a>
  </div>
  <p style="font-size:var(--t--2);color:var(--osso-fraco)">${CUSTO}</p>
 </div>
</section>`;

/* Setas da pega. Duas peças em vez do glifo `◀▶`: o glifo herdava a
   tipografia, mudava de forma entre sistemas e era o detalhe que mais
   envelhecia o comparador. */
const SETA_ESQ = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.2 4.4 7.6 12l7.6 7.6 2.1-2.1L11.8 12l5.5-5.5z"/></svg>';
const SETA_DIR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.8 4.4 6.7 6.5 12.2 12l-5.5 5.5 2.1 2.1L18.4 12z"/></svg>';

function comparador(par, i) {
  /* Aqui não se usa <picture>: as duas fotografias têm de ficar exactamente no
     mesmo sítio e o <picture> mete um elemento pelo meio que desfaz tanto a
     sobreposição como a grelha do díptico. Daí o AVIF em `srcset` com o WebP
     no `onerror`, como já era.
     O que é novo é o `srcset` com descritores 1x/2x. A caixa NUNCA passa de
     414 px CSS, portanto os únicos candidatos possíveis são o ficheiro de 414
     e o de 828 — e servia-se sempre o de 828. Num ecrã 1x isto passa os cinco
     pares de 304 kB para 158 kB.
     A guarda do `raiz === bruto` é para o backoffice: o campo é do tipo
     `image` e um ficheiro carregado à mão pelo cliente não tem as variantes
     -414/-828. Sem ela o gerador inventava caminhos que não existem e a
     auditoria travava a publicação a seguir a uma gravação do cliente. */
  const imagem = (nome, alt, classe) => {
    const bruto = foto("obras", nome);
    const raiz = bruto.replace(/-828\.webp$/, "");
    if (raiz === bruto) {
      return `<img class="${classe}" src="${bruto}" alt="${esc(alt)}" width="414" height="414" loading="lazy" decoding="async">`;
    }
    return `<img class="${classe}" alt="${esc(alt)}" width="414" height="414" loading="lazy" decoding="async"
 src="${raiz}-414.avif" srcset="${raiz}-414.avif 1x, ${raiz}-828.avif 2x"
 onerror="this.onerror=null;this.srcset='${raiz}-414.webp 1x, ${raiz}-828.webp 2x';this.src='${raiz}-414.webp'">`;
  };

  /* As fotografias primeiro no DOM e os selos depois: no estado sem JS a
     grelha pinta por ordem de documento, e um selo declarado antes da sua
     imagem ficava por baixo dela. */
  return `<figure class="par">
 <div class="comparador">
  ${imagem(par.antes, par.alt_antes, "antes")}
  ${imagem(par.depois, par.alt_depois, "depois")}
  <span class="comparador__etiqueta antes">Antes</span>
  <span class="comparador__etiqueta depois">Depois</span>
  <!-- A régua vem ANTES do filete e da pega, de propósito: o anel de foco da
       pega é feito com um selector de irmão, que precisa da régua antes dela.
       Antes usava :has(), e num navegador sem suporte o anel desaparecia — e a
       régua tem opacidade zero, portanto não sobrava foco visível nenhum.
       O empilhamento não muda: é dado por z-index explícito. -->
  <input class="comparador__regua" type="range" min="0" max="100" value="50" step="1" disabled
   aria-label="Comparar antes e depois — ${esc(par.veiculo)}, ${esc(par.servico)}">
  <span class="comparador__linha" aria-hidden="true"></span>
  <span class="comparador__pega" aria-hidden="true">${SETA_ESQ}${SETA_DIR}</span>
 </div>
 <figcaption>
  <span class="par__indice" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span>
  <span class="servico">${esc(par.servico)}</span>
  <span class="veiculo">${esc(par.veiculo)}</span>
  <p class="legenda">${esc(par.legenda)}</p>
 </figcaption>
</figure>`;
}

function cartaoObra(t) {
  const primeira = t.fotos[0];
  /* Todas as fotografias do trabalho vão no botão, e não só a primeira: a
     lupa passa a ser uma galeria por onde se anda. Antes ficavam 34 das 52
     fotografias curadas sem aparecer em sítio nenhum do site. */
  const galeria = JSON.stringify(t.fotos.map((f, i) => ({
    src: foto("obras", f),
    alt: `${t.veiculo} — ${t.servico}, fotografia ${i + 1} de ${t.fotos.length}`,
  })));
  return `<figure class="obra revelar">
 <button class="obra__foto" type="button"
   data-galeria="${esc(galeria)}"
   data-titulo="${esc(t.veiculo)} · ${esc(t.servico)}"
   aria-label="Ver ${esc(t.veiculo)}${t.fotos.length > 1 ? ` — ${t.fotos.length} fotografias` : ""}">
  ${figura("obras", primeira, `${t.veiculo} — ${t.servico} feito no Perfect Finish Studio, em Leiria`, {
    medidas: "(min-width: 64rem) 21rem, (min-width: 40rem) 32vw, 46vw",
  })}
  ${t.fotos.length > 1 ? `<span class="obra__conta" aria-hidden="true">${t.fotos.length}</span>` : ""}
 </button>
 <figcaption>
  <span class="servico">${esc(t.servico)}</span>
  <span class="veiculo">${esc(t.veiculo)}</span>
 </figcaption>
</figure>`;
}

/* ================================================================ PÁGINAS = */

/* As três fotografias da capa vêm dos dados (editáveis no backoffice). Se
   faltarem, cai nos destaques — o site nunca fica sem capa por causa de um
   campo vazio. */
const CAPA = (D.capa?.fotos || []).filter(Boolean);
const FOTOS_CAPA = CAPA.length === 3
  ? CAPA
  : TRABALHOS.filter((t) => t.destaque).slice(0, 3).map((t) => t.fotos[0]);

/** Texto alternativo de uma fotografia, tirado do trabalho a que ela pertence.
 *  Derivado e não escrito à mão: assim não fica a mentir quando o cliente
 *  trocar uma fotografia no backoffice. */
function alturaFoto(nome) {
  const dono = TRABALHOS.find((t) => t.fotos?.includes(nome));
  return dono
    ? `${dono.veiculo} — ${dono.servico} no Perfect Finish Studio, em Leiria`
    : "Trabalho do Perfect Finish Studio, em Leiria";
}

const IG = D.contactos.instagram;
/* A conta («@perfectfinish.pt») sai do endereço: estava escrita à mão em três sítios, e mudá-lo no painel não a mudava.
   Um endereço que não é o de uma conta diz-se como está, sem o https://. */
const CONTA_IG = (() => {
  const conta = /^https?:\/\/(?:www\.)?instagram\.com\/([A-Za-z0-9._]+)\/?(?:[?#].*)?$/i.exec(String(IG ?? "").trim())?.[1];
  return conta ? `@${conta}` : String(IG ?? "").trim().replace(/^https?:\/\/(?:www\.)?/i, "").replace(/\/+$/, "");
})();
const ig = (texto, classe = "botao botao--linha") =>
  `<a class="${classe}" href="${esc(IG)}" target="_blank" rel="noopener">${svg("instagram")}${texto}</a>`;

/**
 * Um serviço: uma imagem e o nome. Mais nada.
 *
 * Houve aqui blocos com introdução, três argumentos, avisos e perguntas
 * frequentes. O cliente foi claro — «não quero que me detalhes os serviços,
 * quero só imagens, nada de especificações» — e é a decisão dele.
 *
 * O texto não foi apagado dos dados: continua em `data/servicos/*.json` e
 * continua editável no backoffice. Se um dia voltar a ser preciso, está lá.
 * O aviso legal das películas (limites de transmissão luminosa) NÃO se perde
 * por isto — vive em /informacao-legal/, que é onde a lei o quer.
 *
 * Carregar na imagem abre a galeria daquele serviço, com as fotografias dos
 * trabalhos correspondentes: fica-se na mesma página e vêem-se mais imagens,
 * que é exactamente o que foi pedido.
 */

function inicio() {

  const corpo = `
<section class="heroi">
 <div class="heroi__fundo" aria-hidden="true">
  <picture>
   <source media="(min-width: 64rem)" type="image/avif" srcset="${u("/assets/img/capa/capa-larga.avif")}">
   <source media="(min-width: 64rem)" type="image/webp" srcset="${u("/assets/img/capa/capa-larga.webp")}">
   <source type="image/avif" srcset="${u("/assets/img/capa/capa-alta.avif")}">
   <img src="${u("/assets/img/capa/capa-alta.webp")}" alt="" width="900" height="900" fetchpriority="high">
  </picture>
 </div>
 <div class="caixa heroi__interior">
  <div class="heroi__texto">
   <p class="sobrescrito">${semSeparadorOrfao(esc(D.marca.reclamo))}</p>
   <h1 class="ouro">${tituloCapa()}</h1>
   <p class="heroi__sub">${esc(D.textos.heroi_sub)}</p>
   <div class="accoes">
    <!-- Só «Ver trabalhos», a pedido. O «Pedir orçamento» não desaparece do
         site: continua na navbar, no menu de telemóvel, no botão flutuante do
         WhatsApp e no fecho dos Contactos. -->
    <a class="botao botao--linha" href="${u("/#trabalhos")}">Ver trabalhos <span class="seta">→</span></a>
   </div>
  </div>

 </div>
</section>

<section class="seccao alto" id="servicos">
 <div class="caixa">
  <p class="sobrescrito">Serviços</p>
  <h2>O que fazemos</h2>
  ${tiraServicos()}
  <ul class="montra" role="list">${LISTA_SERVICOS.filter((sv) => sv.imagem).map(azulejoServico).join("")}${azulejoInstagram()}</ul>
 </div>
</section>

<section class="seccao" id="trabalhos">
 <div class="caixa">
  <div class="cabeca-seccao">
   <p class="sobrescrito">Antes e depois</p>
   <h2>Arraste para ver a diferença</h2>
   <p>O mesmo carro. Só muda o que fizemos.</p>
  </div>
  <div class="pares">${PARES.slice(0, 2).map(comparador).join("")}</div>
  <!-- Os restantes atrás de um <details>, e NÃO atrás de um botão em
       JavaScript: o comparador foi feito para degradar sem JS, e um botão só em
       JS esconderia estes três para sempre a quem não o tenha. O <summary> é um
       controlo nativo e traz o estado de expansão para leitores de ecrã sem
       uma linha de código.
       O QUE ISTO POUPA, medido: a secção passa de 3376 para 1863 px e a página
       de 7276 para 5763 (-1513 px, -21%). NÃO afirmo que poupe bytes: tentei
       medir e não consegui em frio, porque as imagens já estavam em cache dos
       testes anteriores (encodedBodySize a zero em todas). Se o carregamento
       diferido das seis fotografias escondidas funciona ou não com
       content-visibility: hidden fica por verificar.
       O índice continua de 03: o comparador numera pelo argumento, portanto
       soma-se o desvio dos dois que ficaram de fora. -->
  ${PARES.length > 2 ? `<details class="mais">
   <summary class="mais__botao">Ver mais<span class="seta" aria-hidden="true">↓</span></summary>
   <div class="pares">${PARES.slice(2).map((p, i) => comparador(p, i + 2)).join("")}</div>
  </details>` : ""}
 </div>
 <div class="caixa">
  <div class="painel-ig">
   <p>O portefólio completo vive no Instagram, com trabalho novo quase todos os dias.</p>
   ${ig("Ver tudo no Instagram <span class=\"seta\">→</span>")}
   <p class="painel-ig__conta">${esc(CONTA_IG)}</p>
  </div>
 </div>
</section>

${blocoAvaliacoes({ claro: true })}

<section class="seccao alto" id="contactos">
 <div class="caixa">
  <div class="cabeca-seccao">
   <p class="sobrescrito">Contactos</p>
   <h2>Onde estamos</h2>
   <!-- Este texto vivia na abertura dos Serviços. Saiu de lá porque o cliente
        pediu essa secção «mais simples» e «sem textos», e veio para aqui em vez
        de ser apagado: continua editável no backoffice e aqui não estorva. -->
   <p>${esc(D.textos.sobre)}</p>
  </div>
  ${blocoContactos()}
 </div>
</section>`;

  return pagina({
    url: "/",
    titulo: "Estúdio de Customização Premium em Leiria | Perfect Finish",
    /* Sem a nota nem o número de avaliações, a pedido: aparecem no cartão de
       partilha e o cliente não os quer ali. E eram números escritos à mão que
       envelheciam sozinhos — a nota real está na secção de avaliações, que vem
       dos dados. */
    descricao: "Estúdio de customização automóvel em Leiria, com carros desde 2009: tira mossas sem pintura, películas solares, PPF, envelopamento e car detail.",
    corpo,
  });
}

function indiceServicos() {
  const corpo = `<section class="seccao" style="padding-top:var(--e-7)">
 <div class="caixa">
  <div class="cabeca-seccao">
   <p class="sobrescrito">Serviços</p>
   <h1 class="titulo-pagina">O que fazemos,<br>e como</h1>
   <p>Cinco áreas. Em todas, o princípio é o mesmo: mexer o menos possível na pintura de origem.</p>
  </div>
  <ul class="indice">
   ${SERVICOS.map((s) => `<li><a href="${u(`/servicos/${s.slug}/`)}">
    <span class="numero"></span>
    <div><h3>${esc(s.nome_longo)}</h3><p>${esc(s.resumo)}</p></div>
    ${s.imagem ? `<figure>${figura("obras", s.imagem, `${s.nome} — Perfect Finish Studio`, { medidas: "8rem" })}</figure>` : "<figure></figure>"}
    <span class="seta" aria-hidden="true">→</span>
   </a></li>`).join("")}
  </ul>

  <h3 style="margin-top:var(--e-8)">Tudo o que fazemos</h3>
  ${tiraServicos()}
 </div>
</section>
${CTA("Não sabe qual precisa?", "Descreva o problema e nós dizemos o que se aplica ao seu caso — mesmo que a resposta seja que não vale a pena.")}`;

  return pagina({
    url: "/servicos/",
    titulo: "Serviços — Tira Mossas, Películas e PPF | Perfect Finish",
    descricao: "Tira mossas sem pintura, películas solares, PPF, envelopamento e car detail em Leiria. Veja o que envolve cada serviço.",
    corpo,
    migalhas: [{ nome: "Serviços", url: "/servicos/" }],
  });
}

function paginaServico(s) {
  const obras = TRABALHOS.filter((t) => s.obras?.includes(t.slug));
  const paresDoServico = PARES.filter((p) =>
    obras.some((o) => o.slug === p.slug) || p.slug === s.slug);

  const corpo = `<section class="seccao" style="padding-top:var(--e-7)">
 <div class="caixa">
  <div style="display:grid;gap:var(--e-7);align-items:start"${s.imagem ? ' class="com-foto"' : ""}>
   <div>
    <p class="sobrescrito">${esc(s.alt)}</p>
    <h1 class="ouro" style="font-size:var(--t-4)"><span>${esc(s.nome_longo)}</span></h1>
    <p class="medida" style="font-size:var(--t-1);color:var(--osso-meio);margin-top:var(--e-5)">${esc(s.intro)}</p>
    <div class="accoes" style="margin-top:var(--e-6)">
     <a class="botao botao--cheio" href="${zap(`Olá! Queria saber mais sobre ${s.nome}.`)}" target="_blank" rel="noopener">Pedir orçamento</a>
    </div>
   </div>
  </div>
 </div>
</section>

<section class="seccao claro">
 <div class="caixa">
  <p class="sobrescrito">Porquê</p>
  <ul class="garantias" style="margin-top:var(--e-6)">
   ${s.porque.map((x) => `<li><h3>${esc(x.titulo)}</h3><p>${esc(x.texto)}</p></li>`).join("")}
  </ul>
  ${s.lista ? `<div style="margin-top:var(--e-8)"><p class="sobrescrito">Inclui</p><ul style="columns:2;column-gap:var(--e-7);list-style:none;font-size:var(--t--1);line-height:2">${s.lista.map((x) => `<li>— ${esc(x)}</li>`).join("")}</ul></div>` : ""}
  ${s.quando_nao ? `<div class="aviso" style="margin-top:var(--e-7);max-width:60ch">${esc(s.quando_nao)}</div>` : ""}
  ${s.legal ? `<div class="aviso" style="margin-top:var(--e-7);max-width:60ch">${forte(s.legal)}</div>` : ""}
 </div>
</section>

${paresDoServico.length ? `<section class="seccao">
 <div class="caixa"><div class="cabeca-seccao"><p class="sobrescrito">Antes e depois</p><h2>Feito por nós</h2></div></div>
 <div class="pares">${paresDoServico.map(comparador).join("")}</div>
</section>` : ""}

${obras.length ? `<section class="seccao">
 <div class="caixa">
  <div class="cabeca-seccao"><p class="sobrescrito">Trabalhos</p><h2>${esc(s.nome)} no estúdio</h2></div>
  <div class="grelha">${obras.map(cartaoObra).join("")}</div>
 </div>
</section>` : ""}

<section class="seccao">
 <div class="caixa">
  <div class="cabeca-seccao"><p class="sobrescrito">Perguntas</p><h2>O que nos perguntam</h2></div>
  <div class="faq">
   ${s.faq.map((x) => `<details><summary>${esc(x.pergunta)}</summary><div>${esc(x.resposta)}</div></details>`).join("")}
  </div>
 </div>
</section>

<section class="seccao claro">
 <div class="caixa">
  <p class="sobrescrito">Outros serviços</p>
  <ul class="indice" style="margin-top:var(--e-5)">
   ${SERVICOS.filter((o) => o.slug !== s.slug).slice(0, 3).map((o) => `<li><a href="${u(`/servicos/${o.slug}/`)}">
     <span class="numero"></span><div><h3>${esc(o.nome)}</h3><p>${esc(o.resumo)}</p></div>
     <figure></figure><span class="seta" aria-hidden="true">→</span></a></li>`).join("")}
  </ul>
 </div>
</section>

${CTA(`Precisa de ${s.nome.toLowerCase()}?`, "Mande-nos uma mensagem com uma fotografia e dizemos-lhe já o que dá para fazer.")}`;

  return pagina({
    url: `/servicos/${s.slug}/`,
    titulo: s.titulo_seo,
    descricao: s.descricao_seo,
    corpo,
    migalhas: [{ nome: "Serviços", url: "/servicos/" }, { nome: s.nome, url: `/servicos/${s.slug}/` }],
    servico: s,
  });
}


/* O PREÇO COM DUAS CASAS: «12,50 €», «18,00 €» (era o número tal e qual:
   «12,5 €»). O que não é número (um commit à mão) sai como está, escapado —
   a guarda já o assinala. */
const precoEmEuros = (v) => (typeof v === "number" && Number.isFinite(v) ? v.toFixed(2).replace(".", ",") : esc(String(v).replace(".", ",")));

function loja() {
  const cartao = (p) => `<article class="produto revelar">
 <div class="produto__imagem">${figura("loja", p.foto || p.slug, `${p.nome} — ${p.familia}`, {
    medidas: "(min-width: 64rem) 16rem, (min-width: 40rem) 45vw, 92vw",
  })}${p.foto ? "" : `<span class="produto__ilustrativa">Imagem ilustrativa</span>`}</div>
 <div class="produto__corpo">
  <span class="produto__familia">${esc(p.familia)}</span>
  <h3>${esc(p.nome)}</h3>
  <p>${esc(p.descricao)}</p>
  <span class="produto__preco">${p.preco ? `${precoEmEuros(p.preco)} €<small>IVA incluído · ${esc(p.formato)}</small>` : `<small>${esc(p.formato)}</small>`}</span>
 </div>
 <a class="botao botao--linha" href="${zap(`Olá! Vi no site o produto: ${p.nome} (${p.formato}). Têm?`)}" target="_blank" rel="noopener">Perguntar por WhatsApp <span class="seta">→</span></a>
</article>`;

  const corpo = `<section class="seccao" style="padding-top:var(--e-7)">
 <div class="caixa">
  <div class="cabeca-seccao">
   <p class="sobrescrito">Loja</p>
   <h1 class="titulo-pagina">Produtos que<br>usamos no estúdio</h1>
   <p>Pergunte-nos pelo produto que procura: dizemos-lhe se o temos, a marca e como se usa.</p>
  </div>
  <div class="aviso" style="margin-bottom:var(--e-7)">
   <strong>Como funciona:</strong> não há compra nem pagamento no site.
   «Perguntar por WhatsApp» abre uma conversa connosco, com o produto já indicado.
   Se o quiser comprar, compra-o no estúdio.
  </div>
  <div class="produtos">${PRODUTOS.map(cartao).join("")}</div>
 </div>
</section>
${CTA("Não encontra o que procura?", "Pergunte-nos.")}`;

  return pagina({
    url: "/loja/",
    titulo: "Loja — Produtos de Detailing | Perfect Finish Studio Leiria",
    descricao: "Shampoo, selantes, descontaminantes e acessórios de detailing no Perfect Finish Studio, em Leiria. Pergunte por WhatsApp.",
    corpo,
    migalhas: [{ nome: "Loja", url: "/loja/" }],
  });
}

/** Os contactos, o mapa e a zona de serviço. Usado na página inicial (como
 *  secção) e na página /contactos/ (que continua a existir para quem chega
 *  do Google a pesquisar «perfect finish contactos»). */
function blocoContactos() {
  return `<div class="contactos">
   <dl class="dados">
    <div class="dado">${svg("telefone")}<div>
     <dt>Telefone</dt>
     <dd><a href="tel:+351${TEL}">${TEL_TXT}</a><span class="custo-chamada">${CUSTO}</span></dd>
    </div></div>
    <div class="dado">${svg("zap")}<div>
     <dt>WhatsApp</dt>
     <dd><a href="${zap("Olá! Gostava de pedir um orçamento.")}" target="_blank" rel="noopener">Abrir conversa</a></dd>
    </div></div>
    <div class="dado">${svg("local")}<div>
     <dt>Morada</dt>
     <!-- A morada É a ligação, e a linha «Abrir no Google Maps» desapareceu.
          O «abrir no Google Maps» fica num span oculto DENTRO da ligação, e não
          num aria-label. Com aria-label o nome acessível deixava de conter
          exactamente o texto visível — o <br> não gera espaço no texto, e a
          vírgula que era preciso pôr para o label se ler bem quebrava o
          WCAG 2.5.3 (medido: a verificação de containment falhava). Assim o
          nome acessível é construído do próprio DOM e a regra fica satisfeita
          por construção, dizendo ainda assim a quem não vê o ícone que aquilo
          abre um mapa.
          Não precisa de consentimento: é uma ligação que o utilizador escolhe
          seguir, não um pedido a um servidor da Google feito pela página. -->
     <dd><a class="dado__morada" href="${esc(D.morada.mapa)}" target="_blank" rel="noopener"
      >${esc(D.morada.rua)}<br>${esc(D.morada.codigo_postal)} ${esc(D.morada.localidade)}<span class="so-leitor"> (abrir no Google Maps)</span></a></dd>
    </div></div>
    <div class="dado">${svg("relogio")}<div>
     <dt>Horário</dt>
     <dd><ul class="horario">${D.horario.map((h) => `<li data-dias="${esc(h.indices)}"><span class="dia">${esc(h.dias)}</span><span>${esc(h.horas)}</span></li>`).join("")}</ul></dd>
    </div></div>
    <div class="dado">${svg("instagram")}<div>
     <dt>Instagram</dt>
     <dd><a href="${esc(IG)}" target="_blank" rel="noopener">${esc(CONTA_IG)}</a></dd>
    </div></div>
   </dl>

   <div>
    <!-- O botão de abrir no Maps é NOSSO e vive FORA do .mapa, de propósito.
         O que o Google mostra por cima do mapa aparece só ao interagir, e está
         dentro do iframe: nada do lado de fora lhe pode tocar.
         Fora do .mapa porque o site.js limpa esse elemento para lá meter o
         iframe (e para o repor ao retirar a autorização) — um botão lá dentro
         era apagado nas duas passagens.
         Só se mostra com o mapa carregado: sem mapa, o convite ao lado já
         oferece a mesma ligação. -->
    <div class="mapa__caixa">
     <div class="mapa" data-incorporar="${esc(D.google.incorporar)}">
      <div class="mapa__fundo" aria-hidden="true"></div>
      <div class="mapa__convite">
       <p><strong>Mapa do Google</strong><br>Carregar o mapa envia o seu endereço IP para a Google. Só o fazemos com a sua autorização.</p>
       <button class="botao botao--linha" type="button" data-carregar-mapa>Carregar o mapa</button>
       <p style="font-size:var(--t--2)"><a href="${esc(D.morada.mapa)}" target="_blank" rel="noopener">…ou abrir diretamente no Google Maps →</a></p>
      </div>
     </div>
     <a class="mapa__abrir" href="${esc(D.morada.mapa)}" target="_blank" rel="noopener">
      ${svg("local")}Abrir no Maps<span class="seta" aria-hidden="true">↗</span></a>
    </div>
    <!-- Retirar a autorização tem de ser tão fácil como dá-la (RGPD, art. 7.º,
         n.º 3): ao lado do mapa, e só com ele carregado. -->
    <p class="mapa__retirar"><button class="rodape__botao" type="button" data-retirar-mapa>Deixar de carregar o mapa</button></p>
   </div>
  </div>`;
}

function contactos() {
  const corpo = `<section class="seccao" style="padding-top:var(--e-7)">
 <div class="caixa">
  <div class="cabeca-seccao"><p class="sobrescrito">Contactos</p><h1 class="titulo-pagina">Onde estamos</h1></div>
  ${blocoContactos()}
 </div>
</section>
${CTA("Marque connosco", "Diga-nos o que precisa e combinamos o dia. A maioria dos trabalhos fica pronta no próprio dia.")}`;

  return pagina({
    url: "/contactos/",
    titulo: "Contactos — Perfect Finish Studio, Leiria",
    descricao: `Perfect Finish Studio: ${D.morada.rua}, ${D.morada.codigo_postal} ${D.morada.localidade}. Telefone ${TEL_TXT}.${horarioEmFrase() ? ` ${horarioEmFrase()}.` : ""}`,
    corpo,
    migalhas: [{ nome: "Contactos", url: "/contactos/" }],
  });
}

/* ------------------------------------------------------------- páginas legais */
function paginaTexto(url, titulo, descricao, nome, html) {
  return pagina({
    url, titulo, descricao,
    corpo: `<section class="seccao" style="padding-top:var(--e-7)"><div class="caixa">
     <div class="cabeca-seccao"><p class="sobrescrito">Informação</p><h1 class="titulo-pagina">${esc(nome)}</h1></div>
     <div class="texto">${html}</div></div></section>`,
    migalhas: [{ nome, url }],
  });
}

const IDENT = `<p><strong>${esc(D.marca.nome_completo)}</strong><br>
${D.empresa.titular ? `${esc(D.empresa.titular)} — ${esc(D.empresa.forma)}<br>` : `<em>[Nome civil do titular — a preencher]</em><br>`}
NIF: ${esc(D.empresa.nif)}<br>
${esc(D.morada.rua)}, ${esc(D.morada.codigo_postal)} ${esc(D.morada.localidade)}, ${esc(D.morada.pais)}<br>
Telefone: <a href="tel:+351${TEL}">${TEL_TXT}</a> ${CUSTO}<br>
${D.contactos.email ? `E-mail: <a href="mailto:${esc(D.contactos.email)}">${esc(D.contactos.email)}</a>` : "<em>E-mail: a preencher</em>"}</p>`;

/* Para pedir a retirada de um testemunho: os contactos do início da página
   (os do IDENT, dos dados do estúdio, com o custo da chamada ao lado do
   número), e não escritos à mão. */
const CONTACTOS_DE_RETIRADA = `pelo telefone <a href="tel:+351${TEL}">${TEL_TXT}</a> ${CUSTO}${D.contactos.email
  ? ` ou pelo e-mail <a href="mailto:${esc(D.contactos.email)}">${esc(D.contactos.email)}</a>` : ""}`;

const informacaoLegal = () => paginaTexto(
  "/informacao-legal/",
  "Informação Legal | Perfect Finish Studio Leiria",
  "Identificação do prestador, resolução alternativa de litígios, garantias e livro de reclamações do Perfect Finish Studio, em Leiria.",
  "Informação legal",
  `<h2>Identificação do prestador</h2>
${IDENT}
<p>Informação prestada nos termos do artigo 10.º do Decreto-Lei n.º 7/2004, de 7 de janeiro.</p>

<h2>Livro de Reclamações</h2>
<p>Está à sua disposição o Livro de Reclamações Eletrónico, nos termos do Decreto-Lei n.º 156/2005,
de 15 de setembro, na sua redação atual.</p>

<h2>Resolução alternativa de litígios</h2>
<p>Em caso de litígio de consumo, o consumidor pode recorrer a uma entidade de resolução
alternativa de litígios, nos termos da Lei n.º 144/2015, de 8 de setembro.</p>
<p>A entidade competente é o <strong>CNIACC — Centro Nacional de Informação e Arbitragem de
Conflitos de Consumo</strong>:</p>
<p>Rua D. Afonso Henriques, n.º 1, 4700-030 Braga<br>
Telefone: ${CNIACC_TEL} ${CUSTO_CNIACC}<br>
<a href="https://www.cniacc.pt/" target="_blank" rel="noopener noreferrer">www.cniacc.pt</a></p>
<p>Mais informação em <a href="https://www.consumidor.gov.pt/" target="_blank" rel="noopener noreferrer">Portal do Consumidor</a>.</p>

<h2>Garantias</h2>
<!-- As frases da garantia vêm da biblioteca legal-comum (GARANTIA_BENS,
     GARANTIA_SERVICOS, GARANTIA_COMERCIAL_NOTA): as mesmas em todos os sites. -->
<p><strong>Bens.</strong> ${esc(GARANTIA_BENS)}</p>
<p><strong>Serviços.</strong> Aos serviços aplicam-se a Lei n.º 24/96 (Lei de Defesa do
Consumidor) e o regime da empreitada do Código Civil. ${esc(GARANTIA_SERVICOS)} Contam como
materiais aplicados, por exemplo, a película, o PPF, o vinil e os revestimentos.</p>
<p><strong>Garantias comerciais.</strong> ${esc(GARANTIA_COMERCIAL_NOTA)} A do fabricante ou a
nossa é entregue por escrito, no orçamento ou na fatura do trabalho, com a duração e o que
cobre.</p>

<h2>A nossa loja</h2>
<p>A página <a href="${u("/loja/")}">Loja</a> mostra produtos, mas não os vende: neste site não é possível comprar
nem pagar. «Perguntar por WhatsApp» inicia uma conversa connosco. A compra, se a quiser fazer, é
feita no estúdio, e por isso não é um contrato celebrado à distância.</p>

<h2>Preços</h2>
<p>Os preços que venham a ser indicados neste site são preços finais, com IVA incluído à taxa
legal em vigor, nos termos do Decreto-Lei n.º 138/90, de 26 de abril.</p>

<h2>Películas solares</h2>
<p>A aplicação de películas em vidros de veículos está sujeita aos limites de transmissão
luminosa fixados no Decreto-Lei n.º 40/2003, de 11 de março, e regulamentação conexa:
<strong>mínimo de 75% no para-brisas</strong> e <strong>70% nos vidros da frente</strong> (os que ficam
à frente do pilar B). Não aplicamos películas que façam o veículo descer abaixo destes valores nesses
vidros.</p>
<p>A película tem de ter marca de homologação. Depois de aplicada, o carro só pode circular se for
aprovado numa <strong>inspeção extraordinária</strong>, num centro de inspeção da categoria B, e a
película tem de ficar indicada no certificado de matrícula (artigos 21.º e 25.º do regulamento
anexo ao Decreto-Lei n.º 40/2003, na redação do Decreto-Lei n.º 392/2007).</p>

<h2>Propriedade intelectual</h2>
<p>As fotografias de trabalhos publicadas neste site são da autoria do Perfect Finish Studio. As
marcas e os modelos de veículos referidos pertencem aos respetivos titulares e são mencionados
apenas para identificar o trabalho realizado.</p>`
);

const politicaPrivacidade = () => paginaTexto(
  "/politica-de-privacidade/",
  "Política de Privacidade | Perfect Finish Studio",
  "Como o Perfect Finish Studio trata os seus dados pessoais. Este site não recolhe dados pessoais nem usa cookies.",
  "Política de Privacidade",
  /* A data é a da última mudança do TEXTO, escrita à mão — e não a do dia de
     cada publicação, que mudava a cada gravação no painel sem nada mudar. Quem
     mudar o texto desta política muda também esta data. */
  `<p>Última atualização: 26 de dezembro de 2026.</p>

<h2>Quem é o responsável</h2>
${IDENT}

<h2>O que este site recolhe</h2>
<p><strong>Nada sobre si.</strong> Este site não tem formulários, não tem conta de utilizador, não tem
newsletter, não usa cookies e não tem publicidade. Ao navegar aqui não nos deixa dados pessoais
nenhuns.</p>
<p>Para saber quantas visitas o site tem, contamos as páginas vistas no próprio site, sem guardar nada
no seu navegador nem o endereço IP: só a página, de onde veio a visita (por exemplo, do Google) e o
país. Fundamento: o nosso interesse legítimo (artigo 6.º, n.º 1, alínea f) do RGPD).</p>

<h2>Registos do servidor</h2>
<p>O site é alojado na Cloudflare (Cloudflare, Inc.). Como qualquer servidor web, o alojamento
regista tecnicamente os pedidos que recebe, incluindo o endereço IP, por motivos de segurança e
de funcionamento. Não temos acesso a esses registos nem os usamos.</p>

<h2>Mapa do Google</h2>
<p>No fim da página inicial, em <a href="${u("/#contactos")}">Contactos</a>, existe um mapa. <strong>Esse mapa não é
carregado automaticamente.</strong> Só é carregado se o autorizar expressamente, porque carregá-lo
implica um pedido a servidores da Google, que passa a conhecer o seu endereço IP e a receber
informação sobre o seu navegador. Enquanto não autorizar, vê apenas um cartão estático e uma
ligação para abrir o Google Maps por sua iniciativa.</p>
<p>Fundamento: o seu consentimento (artigo 6.º, n.º 1, alínea a) do RGPD, e artigo 5.º da Lei
n.º 41/2004). Pode retirá-lo a qualquer momento, tão facilmente como o deu: no botão
«Preferências», no rodapé de todas as páginas, ou em «Deixar de carregar o mapa», junto do mapa.
O mapa sai na hora e a sua escolha é apagada do navegador.</p>

<h2>Avaliações e testemunhos</h2>
<ul>
 <li><strong>A nota do Google.</strong> Mostramos a classificação média e o número de avaliações
 do nosso perfil do Google. Ao carregar em «Ver todas no Google» é encaminhado para o Google, onde
 se aplicam os termos e a política de privacidade da Google.</li>
 <li><strong>Os testemunhos de clientes.</strong> Só publicamos o testemunho de um cliente com a
 autorização dele. Fundamento: o seu consentimento (artigo 6.º, n.º 1, alínea a) do RGPD).
 Publicamos apenas o nome próprio, a inicial do apelido e o texto que autorizou. Pode pedir-nos que
 o retiremos a qualquer momento, ${CONTACTOS_DE_RETIRADA}.</li>
</ul>

<h2>WhatsApp e telefone</h2>
<p>Se nos contactar por WhatsApp ou por telefone, tratamos os dados que nos der (nome, contacto,
o que descrever sobre o carro) para lhe responder e para prestar o serviço. Fundamento: diligências
pré-contratuais e execução do contrato (artigo 6.º, n.º 1, alínea b) do RGPD). O WhatsApp é um
serviço da Meta Platforms Ireland Ltd. e o seu uso rege-se pelos termos da Meta.</p>

<h2>Com quem partilhamos os dados</h2>
<p>Os serviços que recebem dados a propósito deste site, com o país onde estão e, quando os dados
saem da União Europeia, a base dessa transferência:</p>
<div class="tabela-rolante" role="region" tabindex="0" aria-label="Destinatários dos dados — deslize para o lado para ver tudo">
${marcar("privacidade", destinatariosHtml(DESTINATARIOS))}
</div>
${marcar("privacidade-frases", frasesPrivacidade({ ...DESTINATARIOS, repositorioPublico: true }).map((f) => `<p>${esc(f)}</p>`).join("\n"))}
<p>Para a faturação, os dados vão também para a contabilidade e para a Autoridade Tributária, por
obrigação legal. Não vendemos nem cedemos dados pessoais a ninguém para fins comerciais.</p>

<h2>Durante quanto tempo</h2>
<ul>
 <li>${esc(prazos.pedidosDeContacto.texto)}</li>
 <li>Serviços prestados e faturas: 10 anos, por obrigação fiscal (CIVA, art. 52.º); os dados do
 serviço, também enquanto durar a garantia do trabalho.</li>
 <li>Testemunhos de clientes: enquanto estiverem publicados, até nos pedir que os retiremos.</li>
 <li>A autorização do mapa: só no seu navegador, até a retirar.</li>
 <li>Registos técnicos do alojamento: guardados pela Cloudflare, nos prazos da política de
 privacidade da Cloudflare; não temos acesso a eles.</li>
</ul>

<h2>Os seus direitos</h2>
${D.contactos.email ? marcar("direitos", direitosHtml({ email: D.contactos.email })) : `<p>Pode pedir-nos o acesso, a retificação, o apagamento, a limitação ou a portabilidade dos seus
dados, e opor-se ao tratamento, ${CONTACTOS_DE_RETIRADA}. Respondemos no prazo de um mês (RGPD,
art. 12.º, n.º 3). Se entender que não respeitámos os seus direitos, pode apresentar reclamação à
<a href="https://www.cnpd.pt/" target="_blank" rel="noopener noreferrer">CNPD — Comissão Nacional
de Proteção de Dados</a>.</p>`}`
);

/* Sem o «nem lê nada» da biblioteca: contam-se as visitas, e a privacidade di-lo. */
const SEM_COOKIES = textoSemCookies({ comMapa: true, textoBotao: "Carregar o mapa", textoRetirar: "Deixar de carregar o mapa" })
  .replace("cookies nem lê nada do seu aparelho", "nada no seu aparelho");

const politicaCookies = () => paginaTexto(
  "/politica-de-cookies/",
  "Cookies | Perfect Finish Studio",
  "Este site não utiliza cookies. Explicamos o que guardamos e porquê.",
  "Cookies",
  `<h2>Este site não usa cookies</h2>
<p>${esc(SEM_COOKIES)}</p>
<p>Não há cookies de publicidade, de estatísticas nem de redes sociais. Não usamos Google
Analytics: as visitas contam-se no próprio site, sem guardar nada no seu navegador (ver a
<a href="${u("/politica-de-privacidade/")}">Política de Privacidade</a>).</p>

<h2>O mapa do Google</h2>
<p>O <strong>mapa do Google</strong>, nos <a href="${u("/#contactos")}">Contactos</a>, é a única
coisa que precisa da sua autorização: carregá-lo é fazer um pedido a servidores da Google, que
passam a conhecer o seu endereço IP. Até carregar em «Carregar o mapa» fica apenas um cartão e uma
ligação que abre o Google Maps quando <em>você</em> quiser.</p>

<h2>O que fica guardado no seu equipamento</h2>
<dl>
 <dt>pf-mapa</dt>
 <dd>Guarda «sim» depois de carregar em «Carregar o mapa», para o mapa voltar a aparecer nas
 visitas seguintes. Antes disso não se guarda nada. É guardado no <em>armazenamento local</em> do
 navegador, não é um cookie e nunca é enviado para nenhum servidor.</dd>
</dl>

<h2>Como retirar</h2>
<p>${esc(textoDefinicoesCookies({ textoRetirar: "Deixar de carregar o mapa" }))}</p>
<p>Também o pode fazer no botão «Preferências», no rodapé de todas as páginas.</p>`
);

function naoEncontrada() {
  return pagina({
    url: "/404.html",
    /* `noindex`: uma página de erro indexada aparece nos resultados a dizer
       «Página não encontrada» e gasta rastreio em troco de nada. O `follow`
       fica, para as ligações que ela oferece continuarem a ser seguidas.
       E sem canónico: canonizar um 404 é declará-lo como página legítima. */
    indexar: false,
    titulo: "Página não encontrada | Perfect Finish Studio",
    descricao: "A página que procura não existe.",
    corpo: `<section class="seccao" style="padding-top:calc(var(--cabecalho-alto) + 4rem);min-height:60svh;display:grid;place-items:center;text-align:center">
     <div class="caixa" style="display:grid;justify-items:center;gap:var(--e-5)">
      <p class="sobrescrito">Erro 404</p>
      <h1 class="ouro" style="font-size:var(--t-4)"><span>Página não</span><span>encontrada</span></h1>
      <p class="medida" style="color:var(--osso-meio)">A página que procura mudou de sítio ou nunca existiu.</p>
      <p class="medida" style="color:var(--osso-fraco);font-size:var(--t--1)">
       As páginas de cada serviço passaram a ser secções da página inicial.
       Talvez seja isto que procura:</p>
      <ul class="rol-servicos rol-servicos--404" role="list">
       ${LISTA_SERVICOS.map((sv) => `<li><a href="${u(`/#s-${sv.slug}`)}"><span class="risco" aria-hidden="true"></span>${esc(sv.nome)}</a></li>`).join("")}
      </ul>
      <div class="accoes" style="justify-content:center">
       <a class="botao botao--cheio" href="${zap("Olá! Gostava de pedir um orçamento.")}" target="_blank" rel="noopener">Falar por WhatsApp</a>
       <a class="botao botao--linha" href="${u("/#trabalhos")}">Ver trabalhos <span class="seta">→</span></a>
       <a class="botao botao--linha" href="${u("/loja/")}">Loja <span class="seta">→</span></a>
      </div>
     </div></section>`,
  });
}

/* ================================================================ escrever = */
function escrever(caminho, conteudo) {
  const destino = join(SAIDA, caminho);
  mkdirSync(dirname(destino), { recursive: true });
  writeFileSync(destino, conteudo);
  return conteudo.length;
}

rmSync(SAIDA, { recursive: true, force: true });
mkdirSync(SAIDA, { recursive: true });

const PAGINAS = [
  ["index.html", inicio(), "/"],

  /* As páginas próprias por serviço só entram com a bandeira ligada. O
     sitemap é derivado desta lista, portanto acompanha sozinho. */
  ...(PAGINAS_DE_SERVICO ? [
    ["servicos/index.html", indiceServicos(), "/servicos/"],
    ...SERVICOS.map((s) => [`servicos/${s.slug}/index.html`, paginaServico(s), `/servicos/${s.slug}/`]),
  ] : []),

  ["loja/index.html", loja(), "/loja/"],
  ["informacao-legal/index.html", informacaoLegal(), "/informacao-legal/"],
  ["politica-de-privacidade/index.html", politicaPrivacidade(), "/politica-de-privacidade/"],
  ["politica-de-cookies/index.html", politicaCookies(), "/politica-de-cookies/"],
  ["404.html", naoEncontrada(), null],
];

let total = 0;
for (const [caminho, html] of PAGINAS) total += escrever(caminho, html);
avisarProdutos(PRODUTOS);

/* Assets. O `.nojekyll` é obrigatório: sem ele o GitHub Pages passa tudo pelo
   Jekyll e ignora silenciosamente qualquer pasta começada por underscore. */
for (const pasta of ["assets"]) cpSync(join(RAIZ, pasta), join(SAIDA, pasta), { recursive: true });
escrever(".nojekyll", "");
if (CNAME) escrever("CNAME", CNAME + "\n");

/* O CNAME sai DENTRO do site publicado, e não só na raiz do repositório: esta
   publicação é por workflow e o artefacto substitui o site inteiro, portanto um
   CNAME que só exista no repositório desaparece e o domínio próprio cai com ele. */
if (CNAME) escrever("CNAME", CNAME + "\n");

escrever("robots.txt", `User-agent: *
Allow: /

Sitemap: ${SITE}/sitemap.xml
`);

const hoje = new Date().toISOString().slice(0, 10);
escrever("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${PAGINAS.filter(([, , url]) => url).map(([, , url]) =>
  `<url><loc>${abs(url)}</loc><lastmod>${hoje}</lastmod><changefreq>monthly</changefreq><priority>${url === "/" ? "1.0" : url.startsWith("/servicos/") ? "0.9" : "0.7"}</priority></url>`
).join("\n")}
</urlset>
`);

escrever("site.webmanifest", JSON.stringify({
  name: D.marca.nome, short_name: "Perfect Finish", lang: "pt-PT",
  start_url: u("/"), display: "standalone",
  background_color: "#1A1717", theme_color: "#1A1717",
  icons: [192, 512].map((n) => ({
    src: u(`/assets/img/marca/favicon-${n}.png`), sizes: `${n}x${n}`, type: "image/png", purpose: "any",
  })),
}, null, 1));

console.log(`${PAGINAS.length} páginas · ${(total / 1024).toFixed(0)} kB de HTML`);
console.log(`base: ${SITE}${BASE ? `  (subpasta ${BASE})` : "  (raiz do domínio)"}`);
