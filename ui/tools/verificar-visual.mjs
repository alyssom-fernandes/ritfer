// Ritfer: confere o desenho das telas do app, uma por uma, nos dois temas e em oito larguras: 320, 375 (o iPhone
// menor em uso), 390, 800, 1280, 1536 (a tela de 1920 a 125%), 1920 e 2560.
// Em cada tela: alvo de toque menor que 44 px e botão com texto selecionável (só nas larguras de celular), rolagem lateral da
// página, texto que vaza do botão ou do título, elemento fora da tela, contraste abaixo de AA
// (também dentro do cartão, que é um quadro separado) e erro de script.
// Uso: node tools/verificar-visual.mjs [URL] [parte do nome da tela | exercicios]
//   "exercicios" abre cada exercício do Praticar; RITFER_FOTOS=PASTA guarda uma captura de cada um.
//   Em partes, para não pesar: RITFER_LARGURAS=390,1280 e RITFER_PARTE=0-8 (posição do exercício).
// Precisa do Vite e do servidor_dev com uma CÓPIA da coleção de demonstração. Não responde cartão.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { agirNosCartoes, editarCartao, escolherCartoes, folhaDoBaralho, irPara, irParaMaterias, LINHA, naMesa, palavrasDoCartao, sairDaBusca } from "./ir.mjs";
import { motor } from "./motor.mjs";
import { join } from "node:path";

const URL0 = (process.argv[2] ?? "http://127.0.0.1:5173").replace(/\/$/, "");
const SO = process.argv[3] ?? "";

/** roda na página: devolve a lista de problemas do que está à vista */
function examina(toque) {
  const o = [];
  // o balão fechado da dica fica no lugar, invisível, e contaria como texto que vaza do título
  const baloes = [...document.querySelectorAll(".balao:not(.aberta)")];
  for (const e of baloes) e.style.display = "none";
  const vis = (e) => { const q = e.getBoundingClientRect(); return q.width > 0 && q.height > 0 && getComputedStyle(e).visibility !== "hidden" && (!e.checkVisibility || e.checkVisibility()); };
  const modal = [...document.querySelectorAll("dialog:modal")].at(-1);
  const M = modal ?? document.querySelector(".app") ?? document.body;
  const nome = (e) => (e.getAttribute("aria-label") || e.textContent || e.id || "").trim().replace(/\s+/g, " ").slice(0, 28);
  if (toque) for (const e of M.querySelectorAll("button, input:not([type=checkbox], [type=radio], [type=range]), select, textarea, summary")) {
    if (!vis(e) || e.closest(".so-leitor") || (e.matches(".palavra, .frase, .tok") && /^inline/.test(getComputedStyle(e).display))) continue; // palavra dentro do texto corrido
    // no iPhone, segurar um botão selecionava o texto dele e abria a lupa
    const s = getComputedStyle(e);
    if (e.matches("button, summary") && (s.webkitUserSelect || s.userSelect) !== "none") o.push(`segurar seleciona o texto de "${nome(e)}"`);
    const q = e.getBoundingClientRect();
    // o alvo pode crescer com um ::after transparente
    const a = getComputedStyle(e, "::after"), extra = a.content !== "none" && a.position === "absolute" ? -2 * Math.min(0, parseFloat(a.top) || 0) : 0;
    if (q.width + extra < 43.5 || q.height + extra < 43.5) o.push(`alvo "${nome(e)}" ${Math.round(q.width)}x${Math.round(q.height)}`);
  }
  // a linha de marcar é um botão com outro nome: o toque vale na linha inteira, e segurar não seleciona
  if (toque) for (const e of M.querySelectorAll("label:has(input:is([type=checkbox], [type=radio]))")) {
    if (!vis(e) || e.closest(".so-leitor")) continue;
    const s = getComputedStyle(e), q = e.getBoundingClientRect();
    if ((s.webkitUserSelect || s.userSelect) !== "none") o.push(`segurar seleciona o texto de "${nome(e)}"`);
    if (q.width < 43.5 || q.height < 43.5) o.push(`alvo da linha "${nome(e)}" ${Math.round(q.width)}x${Math.round(q.height)}`);
  }
  // tela que ainda carrega passaria por boa: só as abas e o título não bastam
  if (!modal && (document.querySelector("main") ?? M).innerText.trim().length < 40) o.push("tela quase vazia: ainda carregando?");
  if (document.documentElement.scrollWidth > document.documentElement.clientWidth + 1) o.push(`página larga: ${document.documentElement.scrollWidth}`);
  for (const e of M.querySelectorAll("*")) {
    if (!vis(e)) continue;
    const q = e.getBoundingClientRect();
    if (e.matches("button, h1, h2, h3") && e.scrollWidth > e.clientWidth + 2 && !e.matches(".interroga, .com-dica, :has(> .dica)") && getComputedStyle(e).overflowX !== "hidden") o.push(`vaza "${nome(e)}"`);
    // um painel alto que rola de lado esconde o fim das linhas (a fita de assuntos, baixa, e a estante de cartões, que
    // encaixa um a um, rolam de propósito)
    if (e.clientHeight > 200 && e.scrollWidth > e.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(e).overflowX) && !/^x/.test(getComputedStyle(e).scrollSnapType) && !e.matches("textarea, pre, .tela-anki *")) o.push(`painel rola de lado <${e.tagName.toLowerCase()}> ${String(e.className).slice(0, 24)}: ${e.scrollWidth} em ${e.clientWidth}`);
    let rola = false;
    for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(a).overflowX)) { rola = true; break; }
    if (!rola && (q.right > document.documentElement.clientWidth + 1 || q.left < -1) && !e.closest("svg, .monte, .so-leitor, .heroi, .cena")) o.push(`fora da tela <${e.tagName.toLowerCase()}> ${String(e.className).slice(0, 24)}`);
  }
  // página larga sem ninguém à vista para culpar: some-se com um de cada vez, e quem a faz caber é o culpado
  if (/^página larga/.test(o[0] ?? "") && !o.some((x) => x.startsWith("fora da tela"))) {
    const D = document.documentElement; let quem = null;
    for (let e = M, n = 0; e && n < 20; n++) {
      const f = [...e.children].find((x) => { const d = x.style.display; x.style.display = "none"; const cabe = D.scrollWidth <= D.clientWidth + 1; x.style.display = d; return cabe; });
      if (f) quem = f; e = f;
    }
    if (quem) o.push(`quem alarga: <${quem.tagName.toLowerCase()}> ${String(quem.className.baseVal ?? quem.className).slice(0, 24)} "${(quem.textContent ?? "").trim().slice(0, 24)}"`);
  }
  for (const e of document.querySelectorAll("a[href]")) if (vis(e) && /^rgb\((0, 0, 238|158, 158, 255)\)$/.test(getComputedStyle(e).color)) o.push(`link no azul do navegador: "${e.textContent.trim().slice(0, 30)}"`);
  // palavra que caberia numa linha e saiu partida ao meio, no menu ou no título: a caixa não acompanhou a letra
  for (const e of document.querySelectorAll("nav button, nav a, .menu button, h1")) {
    if (!vis(e)) continue;
    const cabe = document.documentElement.clientWidth - 44;
    const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), f = document.createRange();
    for (let n; (n = w.nextNode()); ) for (const m of n.textContent.matchAll(/[\p{L}]+/gu)) {
      f.setStart(n, m.index); f.setEnd(n, m.index + m[0].length); const q = [...f.getClientRects()].filter((r) => r.width > 1);
      if (q.length > 1 && q.at(-1).top > q[0].top + q[0].height / 2 && q.reduce((s, r) => s + r.width, 0) < cabe) o.push(`palavra partida: "${m[0]}"`);
    }
  }
  // texto por cima de texto: linhas de dois blocos diferentes que se cruzam (o que é preso à tela passa por cima de propósito)
  {
    const bloco = (e) => { while (e && /^(inline|contents)$/.test(getComputedStyle(e).display)) e = e.parentElement; return e; };
    const preso = (e) => { for (let a = e; a && a !== M; a = a.parentElement) if (/fixed|sticky/.test(getComputedStyle(a).position)) return a; return null; };
    const linhas = [], w = document.createTreeWalker(M, NodeFilter.SHOW_TEXT), faixa = document.createRange();
    for (let n; (n = w.nextNode()); ) {
      const e = n.parentElement;
      if (!n.textContent.trim() || !vis(e) || +getComputedStyle(e).opacity < 0.1 || e.closest(".so-leitor, option, [aria-hidden=true], style, script, .medida, svg, .monte")) continue;
      let corte = [0, 0, document.documentElement.clientWidth, innerHeight * 6];
      for (let a = e; a && a !== document.body; a = a.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(a).overflowY)) { const q = a.getBoundingClientRect(); corte = [Math.max(corte[0], q.left), Math.max(corte[1], q.top), Math.min(corte[2], q.right), Math.min(corte[3], q.bottom)]; }
      faixa.selectNodeContents(n);
      // a caixa da letra é mais alta que a letra: fica só o miolo, para título de entrelinha apertada não contar
      for (const q of faixa.getClientRects()) { const x = [Math.max(q.left, corte[0]), Math.max(q.top + q.height * 0.24, corte[1]), Math.min(q.right, corte[2]), Math.min(q.bottom - q.height * 0.24, corte[3])]; if (x[2] - x[0] > 3 && x[3] - x[1] > 2) linhas.push({ e, x, b: bloco(e), p: preso(e), t: n.textContent.trim().slice(0, 24) }); }
    }
    linhas.sort((a, b) => a.x[1] - b.x[1]);
    for (let i = 0; i < linhas.length; i++) for (let j = i + 1; j < linhas.length && linhas[j].x[1] < linhas[i].x[3] - 2; j++) {
      const a = linhas[i], c = linhas[j];
      if (a.b === c.b || a.p !== c.p || a.b.contains(c.e) || c.b.contains(a.e)) continue;
      if (Math.min(a.x[2], c.x[2]) - Math.max(a.x[0], c.x[0]) > 3) o.push(`texto por cima: "${a.t}" e "${c.t}"`);
    }
  }
  // contraste do texto sobre o fundo opaco mais próximo, atravessando o quadro do cartão
  const tela = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const guarda = new Map();
  const cor = (s) => {
    if (!guarda.has(s)) { tela.clearRect(0, 0, 1, 1); tela.fillStyle = s; tela.fillRect(0, 0, 1, 1); const d = tela.getImageData(0, 0, 1, 1).data; guarda.set(s, [d[0], d[1], d[2], d[3] / 255]); }
    return guarda.get(s);
  };
  const L = ([r, g, b]) => { const f = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const pai = (e) => e.parentElement ?? e.ownerDocument.defaultView?.frameElement ?? null;
  const textos = (raiz) => {
    const w = raiz.ownerDocument.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
    const ja = new Set();
    let n;
    while ((n = w.nextNode())) {
      const e = n.parentElement;
      if (!n.textContent.trim() || ja.has(e) || !vis(e) || e.closest(".so-leitor, option, [aria-hidden=true], :disabled, style, script, .medida, svg")) continue;
      ja.add(e);
      const c = getComputedStyle(e);
      let op = 1, b = null;
      const camadas = [];
      for (let a = e; a; a = pai(a)) {
        const x = getComputedStyle(a);
        op *= +x.opacity;
        if (!b) { const k = cor(x.backgroundColor); if (k[3] > 0.98) b = k; else if (k[3] > 0) camadas.push(k); }
      }
      if (op < 0.1) continue;
      b ??= cor(getComputedStyle(document.body).backgroundColor);
      for (const k of camadas.reverse()) b = b.map((v, i) => (i < 3 ? k[i] * k[3] + v * (1 - k[3]) : 1));
      let t = cor(c.color);
      t = t.map((v, i) => (i < 3 ? v * t[3] * op + b[i] * (1 - t[3] * op) : 1));
      const x = L(t), d = L(b), r = (Math.max(x, d) + 0.05) / (Math.min(x, d) + 0.05);
      const g = parseFloat(c.fontSize), min = g >= 24 || (g >= 18.6 && +c.fontWeight >= 700) ? 3 : 4.5;
      if (r < min - 0.01) o.push(`contraste ${r.toFixed(2)} "${n.textContent.trim().slice(0, 28)}"`);
    }
  };
  textos(M);
  for (const f of M.querySelectorAll(".palco iframe")) if (vis(f) && !f.closest("[inert]") && f.contentDocument?.body) textos(f.contentDocument.body);
  for (const e of baloes) e.style.display = "";
  return [...new Set(o)];
}

/** daqui a n dias, como o campo de data quer */
const daqui = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const area = (id) => async (p) => { await p.keyboard.press("Escape"); await irPara(p, id); };
const aba = (nome) => async (p) => { await irPara(p, "ler"); await p.getByRole("tab", { name: nome }).click(); };
const TELAS = [
  ["hoje", async (p) => { await p.click("[data-tela=inicio]:visible"); await p.waitForSelector(".comecar"); await p.waitForTimeout(500); }],
  // o mesmo Hoje com um recado a mais e muitas matérias: a coluna cresce, e nada pode passar por cima de nada
  ["hoje, apertado", async (p) => p.evaluate(() => {
    const sub = document.querySelector(".hoje .sub"), l = [...document.querySelectorAll(".hoje .montes > li")]; if (!sub || !l.length) return false;
    const r = sub.cloneNode(true); r.dataset.extra = ""; r.textContent = "Você fez 128 dias seguidos. A contagem recomeça hoje. Se hoje estiver corrido, 20 cartões já valem a pena."; sub.after(r);
    for (let i = l.length; i < 9; i++) { const c = l[i % l.length].cloneNode(true); c.dataset.extra = ""; l.at(-1).after(c); }
  })],
  ["ritmo", async (p) => { await p.evaluate(() => document.querySelectorAll(".hoje [data-extra]").forEach((e) => e.remove())); const b = p.locator(".hoje button:has-text('Fazer aos poucos'):visible"); if (!(await b.count())) return false; await b.click(); await p.waitForSelector("[role=dialog]:visible, dialog[open]"); await p.waitForTimeout(450); }],
  ["novo cartão", async (p) => { await p.keyboard.press("Escape"); await p.click("[data-acao=novo]:visible"); await p.waitForTimeout(700); }],
  ["frente", async (p) => { await p.keyboard.press("Escape"); await p.waitForTimeout(200); await p.click("[data-tela=inicio]:visible"); await p.click(".comecar"); await p.waitForSelector(".palco .aparece"); await p.waitForTimeout(400); }],
  ["verso", async (p) => { await p.click(".mostrar"); await p.waitForSelector(".palco.virado"); await p.waitForTimeout(500); }],
  ["este cartão", async (p) => { await p.click("[aria-label^='Mais ações']"); await p.waitForTimeout(350); }],
  ["frase nova", async (p) => { const b = p.locator("dialog button:has-text('Frase nova')"); if (!(await b.count())) { await p.keyboard.press("Escape"); return false; } await b.click(); await p.waitForTimeout(1500); }],
  ["progresso", async (p) => { await p.keyboard.press("Escape"); await p.click("[data-tela=relatorios]:visible"); await p.waitForSelector(".mais-numeros"); await p.waitForTimeout(500); }],
  ["progresso, mais números", async (p) => { await p.click(".mais-numeros button"); await p.waitForSelector(".secoes"); await p.waitForTimeout(400); }],
  // no computador só um assunto fica aberto, ao lado da lista: mede-se o mais cheio deles
  ["progresso, tudo aberto", async (p) => { if (p.viewportSize().width >= 1100) { await p.locator(".secoes summary", { hasText: "Próximos 30 dias" }).click(); await p.waitForTimeout(500); return; } await p.evaluate(() => document.querySelectorAll(".secoes > details:not(.larga)").forEach((d) => (d.open = true))); await p.waitForTimeout(1500); }],
  ["baralhos", async (p) => { await irParaMaterias(p); await p.waitForSelector(".baralho"); }],
  ["nova matéria", async (p) => { await p.click(".baralhos button:has-text('Nova matéria')"); await p.waitForSelector("dialog .linguas"); }],
  // (a coleção de teste pode só ter línguas: aí não há esta tela)
  ["matéria", async (p) => { await p.keyboard.press("Escape"); await p.waitForTimeout(300); const m = p.locator(".baralhos.raiz .baralho:not([data-tela])"); if (!(await m.count())) return false; await m.first().click(); await p.waitForSelector(LINHA); await p.waitForTimeout(500); }],
  // a aba Prova da mesma matéria: a pergunta, o dia escolhido ainda sem marcar, a data marcada e a véspera
  ["prova, a pergunta", async (p) => { const t = p.locator("#aba-materia-prova"); if (!(await t.count())) return false; await p.waitForTimeout(400); await t.click(); await p.waitForSelector("#dia-da-prova"); }],
  ["prova, a prévia", async (p) => { const c = p.locator("#dia-da-prova"); if (!(await c.count())) return false; await c.fill(daqui(18)); await p.waitForSelector(".previa .dia"); }],
  ["prova, marcada", async (p) => { const b = p.locator("button:has-text('Marcar a data')"); if (!(await b.count())) return false; await b.click(); await p.waitForSelector(".prova .fatos"); await p.waitForSelector(".prova .assuntos li"); }],
  ["prova, a véspera", async (p) => { if (!(await p.locator(".prova").count())) return false; await p.waitForTimeout(400); await p.click(".prova .v-elo:has-text('Mudar')"); await p.fill("#dia-da-prova", daqui(1)); await p.waitForTimeout(400); await p.click("button:has-text('Mudar a data')"); await p.waitForSelector(".prova h2:has-text('Amanhã')"); }],
  ["prova, sem data de novo", async (p) => { if (!(await p.locator(".prova").count())) return false; await p.waitForTimeout(400); await p.click(".prova .v-elo:has-text('Tirar')"); await p.waitForSelector("#dia-da-prova"); return false; }],
  ["ações do baralho", async (p) => { await p.keyboard.press("Escape"); await p.waitForTimeout(300); await folhaDoBaralho(p, "Frases"); }],
  // a página dos cartões com os assuntos em fita (celular) ou na lateral (computador)
  ["cartões da língua", async (p) => { await p.keyboard.press("Escape"); await p.waitForSelector(LINHA); await p.waitForTimeout(400); }],
  ["opções do baralho", async (p) => { await folhaDoBaralho(p, "Frases"); await p.click("dialog button:has-text('Opções')"); await p.waitForSelector(".v-numero"); }],
  ["novo baralho", async (p) => { await p.click(".v-voltar"); await folhaDoBaralho(p, "Frases"); await p.click("dialog button:has-text('Novo baralho')"); }],
  ["busca vazia", async (p) => { await p.keyboard.press("Escape"); await p.waitForTimeout(200); await irParaMaterias(p); await p.click(".falsa"); }],
  ["busca", async (p) => { await p.fill(".v-busca", "river"); await p.waitForSelector(LINHA); }],
  ["busca com detalhes", async (p) => { if (naMesa(p)) return false; await p.click(".v-elo:has-text('Detalhes')"); }],
  ["menu do botão direito", async (p) => { if (!naMesa(p)) return false; await p.locator(".fila").nth(1).click({ button: "right" }); await p.waitForSelector("[role=menu]"); }],
  ["seleção", async (p) => { if (naMesa(p)) await p.keyboard.press("Escape"); else await p.click(".v-elo:has-text('Menos')"); await escolherCartoes(p, 0, 1, 2); }],
  ["mover para", async (p) => { await agirNosCartoes(p, "Mover"); await p.waitForSelector("dialog .v-linhas button"); }],
  ["etiquetar", async (p) => { await p.keyboard.press("Escape"); await p.waitForTimeout(200); await agirNosCartoes(p, "Etiquetar"); }],
  ["excluir", async (p) => { await p.keyboard.press("Escape"); await p.waitForTimeout(200); await agirNosCartoes(p, "Excluir"); await p.waitForSelector("dialog .v-perigo"); }],
  ["editar cartão", async (p) => { await p.keyboard.press("Escape"); await p.waitForTimeout(200); if (!naMesa(p)) await p.click(".v-elo:has-text('Pronto')"); await editarCartao(p, p.locator(LINHA).first()); await p.waitForSelector(".v-escreve .rico"); }],
  ["busca sem resultado", async (p) => { await p.keyboard.press("Escape"); await p.waitForTimeout(200); await p.fill(".v-busca", "xyzabc"); await p.waitForSelector(".vazio"); }],
  ["consultar", async (p) => { await sairDaBusca(p); await folhaDoBaralho(p, "Frases"); await p.click("dialog button:has-text('Consultar')"); await p.waitForSelector(".palco .aparece"); }],
  ["ler", async (p) => { await p.locator(".v-voltar:visible").first().click({ timeout: 600 }).catch(() => {}); await aba("Ler")(p); }],
  ["leitor", async (p) => { await p.locator(".texto").first().click(); await p.waitForSelector(".corpo .palavra"); await p.waitForTimeout(600); }],
  ["palavra tocada", async (p) => { await p.locator(".corpo .palavra").nth(4).click(); await p.waitForSelector(".palavra-painel"); await p.click(".mais-palavra"); }],
  ["ajustar a letra", async (p) => { await p.click(".palavra-painel .fechar"); await p.click(".aa"); }],
  ["colar", async (p) => { await p.keyboard.press("Escape"); await p.waitForTimeout(200); await p.click(".mesa-leitura .cab button"); await p.click(".v-linhas button:has-text('Colar e ler')"); await p.waitForSelector(".ler textarea"); }],
  ["fábrica, palavras do dia", async (p) => { await aba("Ler")(p); await p.click(".v-linhas button:has-text('Palavras do dia')"); await p.waitForSelector(".mesa .palavra"); }],
  ["fábrica, frases", async (p) => { await p.click(".mesa .pe button:has-text('Outra frase')"); await p.waitForSelector(".fabrica .frases button"); }],
  ["fábrica, cartão", async (p) => { await p.locator(".fabrica .frases button").first().click(); await p.waitForSelector(".fabrica .v-escreve"); }],
  ["fábrica, definição", async (p) => { await p.click(".fabrica .formato button >> nth=1"); await p.click(".fabrica summary"); }],
  ["treinar verbos", async (p) => { await p.click(".v-voltar"); await p.click(".v-voltar"); await p.click(".v-ex .volta"); await p.click(".v-linhas button:has-text('Treinar verbos')"); await p.fill(".producao form input", "go"); await p.waitForTimeout(450); /* a 375 o botão fica onde estava a linha tocada: antes disso é toque duplo */ await p.click(".producao form button"); await p.waitForSelector(".producao .frases li", { timeout: 25000 }); }], // lê o banco inteiro de frases
  ["treinar verbos, minha frase", async (p) => { await p.click(".producao .origem button >> nth=1"); await p.fill(".producao .v-campo input >> nth=0", "I have built two systems."); await p.locator(".producao .v-palavra").nth(1).click(); }],
  ["ordenar os novos", async (p) => { await p.click(".v-voltar"); await p.click(".v-linhas button:has-text('Ordenar os cart')"); await p.waitForSelector(".ordenar .previa li"); }],
  ["teste de vocabulário", async (p) => { await p.click(".v-voltar"); await p.click(".v-linhas button:has-text('este de palavras')"); await p.waitForSelector(".semente .v-fichas button"); await p.locator(".semente .v-fichas button").nth(2).click(); }],
  ["teste de vocabulário, resultado", async (p) => { await p.click(".semente .v-grande"); }],
  ["praticar", async (p) => { await aba("Praticar")(p); await p.waitForSelector(".praticar .ex", { state: "attached" }); }],
  ["trilha", async (p) => { await aba("Trilha")(p); await p.waitForSelector(".trilha .licao"); }],
  ["lição", async (p) => { await aba("Trilha")(p); await p.locator(".trilha .licao .v-ir").click(); await p.waitForSelector(".v-ex .cartao"); await p.waitForTimeout(500); }],
  ["lição: a conversa inteira", async (p) => { await p.click(".v-ex .volta"); await p.waitForSelector(".trilha .licao"); await p.waitForTimeout(400); await p.locator(".trilha .licao .v-ir").click(); await p.waitForSelector(".v-ex .pe .v-grande"); await p.waitForTimeout(700); await p.locator(".v-ex .pe .v-grande").first().click(); await p.waitForSelector(".cartao.virado"); await p.getByRole("button", { name: "Mostrar tudo" }).click().catch(() => {}); await p.waitForTimeout(500); }],
  // a tela de antes é uma lição, que esconde as barras: os Ajustes começam de uma página nova
  ["ajustes", async (p) => { await p.reload(); await p.waitForSelector("[data-tela=dados]:visible", { timeout: 20000 }); await area("dados")(p); }],
  ["ajustes, aparência", async (p) => { await p.click(".menu button:has-text('Aparência')"); }],
  ["ajustes, estudo", async (p) => { await p.locator(".v-voltar.so-celular:visible").click({ timeout: 800 }).catch(() => {}); await p.click(".menu button:has-text('Estudo')"); }],
  ["ajustes, voz", async (p) => { await p.locator(".v-voltar.so-celular:visible").click({ timeout: 800 }).catch(() => {}); await p.click(".menu button:has-text('Voz e áudio')"); }],
  ["ajustes, línguas", async (p) => { await p.locator(".v-voltar.so-celular:visible").click({ timeout: 800 }).catch(() => {}); await p.click(".menu [data-secao=linguas]"); }],
  ["ajustes, objetivo", async (p) => { await p.locator(".v-voltar.so-celular:visible").click({ timeout: 800 }).catch(() => {}); await p.click(".menu button:has-text('Objetivo')"); }],
  ["ajustes, metas e sequência", async (p) => { await p.locator(".v-voltar.so-celular:visible").click({ timeout: 800 }).catch(() => {}); await p.click(".menu button:has-text('Metas e sequência')"); }],
  ["ajustes, lembretes", async (p) => { await p.locator(".v-voltar.so-celular:visible").click({ timeout: 800 }).catch(() => {}); await p.click(".menu button:has-text('Lembretes')"); }],
  ["ajustes, conta", async (p) => { await p.locator(".v-voltar.so-celular:visible").click({ timeout: 800 }).catch(() => {}); await p.click(".menu button:has-text('Conta')"); }],
  ["ajustes, dados", async (p) => { await p.locator(".v-voltar.so-celular:visible").click({ timeout: 800 }).catch(() => {}); await p.click(".menu button:has-text('Dados')"); }],
  ["ajustes, privacidade", async (p) => { await p.locator(".v-voltar.so-celular:visible").click({ timeout: 800 }).catch(() => {}); await p.click(".menu button:has-text('Privacidade')"); }],
  ["ajustes, ia", async (p) => { await p.locator(".v-voltar.so-celular:visible").click({ timeout: 800 }).catch(() => {}); await p.click(".menu button:has-text('Inteligência')"); }],
  ["ajustes, tipos de cartão", async (p) => { await p.locator(".v-voltar.so-celular:visible").click({ timeout: 800 }).catch(() => {}); await p.click(".menu [data-secao=tipos]"); await p.waitForSelector(".v-ajustes .v-linhas button, .v-ajustes .bloco li button"); }],
  ["ajustes, um tipo aberto", async (p) => { await p.locator(".v-ajustes button").filter({ hasText: /^\s*Bas|^\s*Bás/ }).first().click(); await p.waitForTimeout(1200); }],
  ["ajustes, fontes", async (p) => { await p.reload(); await p.waitForSelector("[data-tela=dados]:visible", { timeout: 20000 }); await area("dados")(p); await p.click(".menu [data-secao=fontes]"); await p.waitForTimeout(900); }],
  ["ajuda", area("ajuda")],
  ["ouvir as revisões", async (p) => { await p.click("[data-tela=inicio]:visible"); await p.locator("button:has-text('Ouvir')").first().click(); await p.waitForSelector(".escuta"); await p.waitForTimeout(500); }],
  ["cartão com imagem", async (p) => { await p.locator(".escuta .v-voltar").first().click(); await irParaMaterias(p); await p.locator("button:has-text('Cartão com imagem')").first().click(); await p.waitForSelector(".oclusao"); }],
];

// cada grupo começa pelo Hoje, numa página nova: dá para rodar um só (RITFER_GRUPO=1-2)
const INICIOS = ["hoje", "progresso", "baralhos", "ler", "fábrica, palavras do dia", "praticar", "ajuda"].map((n) => TELAS.findIndex((t) => t[0] === n));
const GRUPOS = INICIOS.map((i, k) => TELAS.slice(i, INICIOS[k + 1] ?? TELAS.length));
const [G0, G1] = (process.env.RITFER_GRUPO ?? `0-${GRUPOS.length - 1}`).split("-").map(Number);
// a coleção de demonstração só tem línguas: a tela de uma matéria qualquer precisa de uma, que sai no fim
const pedir = async (q) => (await fetch(`${URL0}/ritfer`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(q) })).json();
let daProva = null;
if (!SO || "matéria".includes(SO)) {
  const nome = "Direito Constitucional (prova)";
  daProva = (await pedir({ m: "baralho_criar", nome })).id;
  for (const [parte, frente, verso] of [["Direitos fundamentais", "O que é o habeas corpus?", "A ação que protege a liberdade de ir e vir."], ["Direitos fundamentais", "Quem pode propor ação popular?", "Qualquer cidadão, com o título de eleitor em dia."],
    ["Poderes", "Quem julga o presidente nos crimes comuns?", "O Supremo Tribunal Federal, depois da autorização da Câmara."], ["Poderes", "Quantos senadores cada estado elege?", "Três, com dois suplentes cada um."]]) await pedir({ m: "nota_criar", baralho: `${nome}::${parte}`, frente, verso, etiquetas: [] });
}
/** Troca o tema e só volta quando a tela inteira trocou: numa máquina cheia, o fundo já era o escuro e o texto ainda
 *  o do claro, e a conta de contraste acusava a tela no meio do caminho. */
async function trocarTema(p, tema, ms) {
  await p.emulateMedia({ colorScheme: tema });
  await p.waitForFunction((t) => document.documentElement.dataset.tema === t, tema === "dark" ? "escuro" : "claro", { timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(ms);
  await p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
  await p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]));
}

const b = await motor.launch();
let ruins = 0, vistas = 0;
const erros = new Set();

// Tela travada: enquanto um pedaço de código roda, nada responde ao toque. As palavras do dia passavam 10 s
// assim e o teste só via "abriu". O limite é folgado de propósito: a medida varia com a máquina.
const TRAVA = 1500;
const travas = [];
const vigiar = (p) => p.addInitScript(() => {
  window.__travas = [];
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__travas.push(e.duration); }).observe({ type: "longtask" }); } catch { /* o WebKit não mede */ }
});
async function verTravas(p, onde) {
  // o que travou desde a tela anterior conta aqui: uma conta que só começa depois de a tela aparecer também vale
  const ms = Math.round(await p.evaluate(() => Math.max(0, ...(window.__travas ?? []).splice(0))));
  travas.push([ms, onde]);
  if (ms > TRAVA) { ruins++; console.log(onde, `TRAVOU por ${ms} ms ao abrir`); }
}
// o que a página pediu e ainda não recebeu: quando uma tela não abre, é quase sempre um pedido preso que explica
const noAr = new WeakMap();
const seguir = (p) => {
  const m = new Map(); noAr.set(p, m);
  p.on("request", (r) => m.set(r, Date.now()));
  for (const fim of ["requestfinished", "requestfailed"]) p.on(fim, (r) => m.delete(r));
};
const pedidosNoAr = (p) => [...(noAr.get(p) ?? [])].map(([r, t]) => `${((Date.now() - t) / 1000).toFixed(1)} s ${new URL(r.url()).pathname.slice(-60)} ${(r.postData() ?? "").slice(0, 90)}`).slice(0, 12).join(" | ") || "nenhum";
const maisLentas = () => travas.sort((a, b) => b[0] - a[0]).slice(0, 5).map(([ms, onde]) => `${onde} ${ms} ms`).join("; ");

async function largura(tam) { for (const g of GRUPOS.slice(G0, (G1 ?? G0) + 1)) await grupo(tam, g); }
async function grupo([w, h], telas) {
  const p = await b.newPage({ viewport: { width: w, height: h }, reducedMotion: "reduce", hasTouch: w < 720, isMobile: w < 720, colorScheme: "dark" });
  p.setDefaultTimeout(8000);
  let onde = "";
  p.on("pageerror", (e) => erros.add(`${onde}: ${e.message}`));
  seguir(p);
  await vigiar(p);
  await p.goto(`${URL0}/#sem-guia`, { timeout: 40000 });
  await p.waitForSelector("[data-tela=inicio]:visible", { timeout: 40000 });
  for (const [nome, ir] of telas) {
    onde = `${w} ${nome}`;
    try {
      if ((await ir(p)) === false) continue;
      await p.waitForTimeout(450);
      await verTravas(p, onde);
      for (const tema of ["dark", "light"]) {
        await trocarTema(p, tema, nome === "frente" || nome === "verso" ? 450 : 120);
        vistas++;
        if (process.env.RITFER_FOTOS && (!SO || nome.includes(SO))) await p.screenshot({ path: join(process.env.RITFER_FOTOS, `${w}-${tema}-${nome.normalize("NFD").replace(/[^\w]+/g, "-")}.png`) });
        if (SO && !nome.includes(SO)) continue;
        const r = [...(await p.evaluate(examina, w < 720)), ...(await palavrasDoCartao(p))];
        if (r.length) { ruins += r.length; console.log(w, tema, nome, r.slice(0, 8)); }
      }
    } catch (e) {
      ruins++; console.log(w, nome, "NÃO ABRIU:", String(e).split("\n")[0].slice(0, 160));
      // onde a página estava: sem isto, uma falha rara no GitHub não deixa pista
      console.log("   no ar:", pedidosNoAr(p), "| na tela:", await p.evaluate(() => document.querySelector("main h1, .v-ex h1, h1")?.innerText ?? "nada").catch(() => "página fechada"));
      console.log("   estava em:", p.url(), "|", await p.evaluate(() => (document.querySelector("dialog[open]") ?? document.body).innerText.replace(/\s+/g, " ").slice(0, 220)).catch((x) => String(x).slice(0, 120)));
      if (process.env.RITFER_FOTOS) await p.screenshot({ path: join(process.env.RITFER_FOTOS, `ERRO-${w}-${nome.normalize("NFD").replace(/[^\w]+/g, "-")}.png`) }).catch(() => {});
    }
  }
  await p.close();
}
// cada exercício do Praticar, no estado em que abre e depois do primeiro botão dele
async function exercicios([w, h]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, reducedMotion: "reduce", hasTouch: w < 720, isMobile: w < 720, colorScheme: "dark" });
  p.setDefaultTimeout(12000);
  let onde = "";
  p.on("pageerror", (e) => erros.add(`${onde}: ${e.message}`));
  seguir(p);
  await vigiar(p);
  await p.goto(`${URL0}/#sem-guia`, { timeout: 40000 });
  await p.waitForSelector("[data-tela=inicio]:visible", { timeout: 40000 });
  await aba("Praticar")(p);
  await p.waitForSelector(".praticar .ex", { state: "attached" });
  // uma gaveta por vez, como o dedo: a tela guarda cada uma quando ela abre, e as cinco juntas se fechavam umas às outras
  const abrirGrupos = () => p.evaluate(async () => { for (const d of document.querySelectorAll(".praticar details:not([open])")) { const abriu = new Promise((r) => d.addEventListener("toggle", r, { once: true })); d.open = true; await abriu; await new Promise(requestAnimationFrame); } });
  await abrirGrupos();
  const nomes = await p.locator(".praticar .ex > span").evaluateAll((l) => l.map((e) => e.firstChild.textContent.trim()));
  const ver = async (nome) => {
    for (const tema of ["dark", "light"]) {
      await trocarTema(p, tema, 200);
      vistas++;
      const r = [...(await p.evaluate(examina, w < 720)), ...(await palavrasDoCartao(p))];
      if (r.length) { ruins += r.length; console.log(w, tema, nome, r.slice(0, 8)); }
    }
    await p.emulateMedia({ colorScheme: "dark" });
    if (process.env.RITFER_FOTOS) await p.screenshot({ path: join(process.env.RITFER_FOTOS, `${w}-${nome.normalize("NFD").replace(/[^\w]+/g, "-")}.png`) });
  };
  const [de, ate] = (process.env.RITFER_PARTE ?? `0-${nomes.length - 1}`).split("-").map(Number);
  for (let i = de; i <= Math.min(ate, nomes.length - 1); i++) {
    onde = `${w} ${nomes[i]}`;
    try {
      await abrirGrupos();
      await p.locator(".praticar .ex").nth(i).click();
      await p.waitForSelector(".v-ex");
      await p.waitForTimeout(400);
      await verTravas(p, onde);
      await ver(nomes[i]);
      const dentro = p.locator(".v-ex .corpo-ex").locator("button:visible:enabled").first();
      if (await dentro.count()) { await dentro.click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(500); if (await p.locator(".v-ex").count()) await ver(`${nomes[i]}, passo 2`); }
    } catch (e) { ruins++; console.log(w, nomes[i], "NÃO ABRIU:", String(e).split("\n")[0].slice(0, 160)); }
    // volta para a lista (um exercício pode ter mais de um nível de "voltar")
    for (let k = 0; k < 4 && !(await p.locator(".praticar").count()); k++) { if (await p.locator("dialog[open]").count()) await p.keyboard.press("Escape"); await p.locator(".v-ex .volta, .v-voltar").first().click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(250); }
  }
  await p.close();
}
const quer = ([w]) => !process.env.RITFER_LARGURAS || process.env.RITFER_LARGURAS.split(",").includes(String(w));
if (SO === "exercicios") {
  await Promise.all([[390, 844], [1280, 800]].filter(quer).map(exercicios));
  // o iPhone menor em uso (SE): largura de 375 e pouca altura
  await Promise.all([[375, 667]].filter(quer).map(exercicios));
  console.log(`as que mais travam: ${maisLentas()}`);
  console.log(`${vistas} telas medidas, problemas: ${ruins}, erros de script:`, [...erros]);
  await b.close();
  process.exit(ruins || erros.size ? 1 : 0);
}
// duas larguras por vez: com quatro, a máquina de 5,9 GB troca memória com o disco
await Promise.all([[390, 844], [1280, 800]].filter(quer).map(largura));
await Promise.all([[320, 568], [800, 1000]].filter(quer).map(largura));
await Promise.all([[375, 667], [1536, 864]].filter(quer).map(largura));
await Promise.all([[1920, 1080]].filter(quer).map(largura));
await Promise.all([[2560, 1440]].filter(quer).map(largura));
if (daProva) await pedir({ m: "baralho_excluir", deck_ids: [daProva] });
console.log(`as que mais travam: ${maisLentas()}`);
console.log(`${vistas} telas medidas, problemas: ${ruins}, erros de script:`, [...erros]);
await b.close();
process.exit(ruins || erros.size ? 1 : 0);
