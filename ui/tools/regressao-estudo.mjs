// Ritfer: o estudo e os exercícios pela interface: toque duplo, contagem do que falta, avisos no lugar,
// rever os errados, resposta digitada, imagem com partes, fórmulas, falta de rede, microfone e fim.
// Uso: node tools/regressao-estudo.mjs [URL do app de desenvolvimento]
//   RITFER_LARGURAS=390 só o celular; RITFER_SO="toque duplo,fórmula" só os casos com esses textos no nome.
// Precisa do Vite e do servidor_dev com uma CÓPIA da coleção: o roteiro cria baralhos e responde cartões.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { folhaDoBaralho, irPara } from "./ir.mjs";
import { join } from "node:path";
import { motor, MOTOR } from "./motor.mjs";
import { pacote } from "./pacote-no-teste.mjs";

const FOTOS = process.env.RITFER_FOTOS;
const SO = (process.env.RITFER_SO ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const URL0 = (process.argv[2] ?? "http://127.0.0.1:5173").replace(/\/$/, "");
const pedir = async (corpo) => {
  const r = await (await fetch(`${URL0}/ritfer`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) })).json();
  if (r.erro) throw new Error(r.erro);
  return r;
};
const marca = `e${Date.now().toString(36)}`;
const FORMULAS = [
  ["\\(DC = FC \\times VS\\)"], ["\\(x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}\\)"], ["\\[\\int_0^\\infty e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2}\\]"], ["\\(\\sum_{n=1}^{\\infty} \\frac{1}{n^2} = \\frac{\\pi^2}{6}\\)"],
  ["\\[\\begin{pmatrix} a &amp; b \\\\ c &amp; d \\end{pmatrix}\\]"], ["\\(\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1\\)"], ["\\[f(x) = \\begin{cases} 1 &amp; x &gt; 0 \\\\ 0 &amp; x \\le 0 \\end{cases}\\]"], ["\\(E = mc^2\\)"],
  ["\\(\\vec{F} = m\\vec{a}\\)"], ["\\(\\Delta x \\, \\Delta p \\geq \\frac{\\hbar}{2}\\)"], ["\\[\\nabla \\cdot \\mathbf{E} = \\frac{\\rho}{\\varepsilon_0}\\]"], ["\\(v = \\sqrt{\\frac{2GM}{r}}\\)"], ["\\(\\ce{2H2 + O2 -> 2H2O}\\)"],
  ["\\(\\ce{H2SO4}\\)"], ["\\(\\ce{Fe^{3+} + 3OH- -> Fe(OH)3 v}\\)"], ["\\(\\ce{N2 + 3H2 <=> 2NH3}\\)"], ["<anki-mathjax>pH = -\\log[\\ce{H+}]</anki-mathjax>"], ["<anki-mathjax block=\"true\">PV = nRT</anki-mathjax>"],
  ["[$]a^2 + b^2 = c^2[/$]"], ["[latex]$$\\oint \\vec{B}\\cdot d\\vec{l} = \\mu_0 I$$[/latex]"],
];
const SVG_IMG = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="#cde"/><circle cx="250" cy="250" r="120" fill="#69c"/><rect x="480" y="320" width="200" height="140" fill="#c96"/></svg>`).toString("base64");

const b = await motor.launch({ args: ["--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
let falhas = 0, feitos = 0;
const nomesCriados = [];
// O WebKit do Playwright não toca MP3 nem tem microfone de mentira: nele estes casos não medem o app.
// No iPhone, eles estão no roteiro de prova do aparelho.
const SEM_NO_WEBKIT = [
  ["sem internet, o nivelamento", "não toca MP3"], ["sem internet, a história", "não toca MP3"],
  ["microfone solto ao sair", "sem microfone"], ["gravação que não coube", "sem microfone"],
];
/** A fala do sistema no WebKit do Playwright: no Windows não existe, e no Linux o objeto se refaz e perde
 *  o que o teste pôs nele. Entra uma nossa, sem vozes, com a mesma forma da do Safari. */
const falaDoSistema = (troca) => {
  if (!troca && "speechSynthesis" in window) return;
  Object.defineProperty(window, "speechSynthesis", { configurable: true, value: Object.assign(new EventTarget(), { getVoices: () => [], speak() {}, cancel() {}, pause() {}, resume() {}, speaking: false, pending: false, paused: false }) });
  window.SpeechSynthesisUtterance = class extends EventTarget { constructor(t) { super(); this.text = t; } };
};
const quer = ([w]) => !process.env.RITFER_LARGURAS || process.env.RITFER_LARGURAS.split(",").includes(String(w));
for (const [w, h] of [[390, 844], [1280, 800]].filter(quer)) {
  const cel = w < 720;
  const erros = [];
  let p;
  /** uma página nova, com o armazenamento limpo; `antes` roda nela antes do app */
  const abrir = async (antes, extra = {}, rede) => {
    await p?.context().close();
    const c = await b.newContext({ viewport: { width: w, height: h }, reducedMotion: "reduce", hasTouch: cel, isMobile: cel, permissions: ["microphone"], ...extra });
    p = await c.newPage();
    p.setDefaultTimeout(8000);
    p.on("pageerror", (e) => erros.push(e.message));
    await p.addInitScript(falaDoSistema, MOTOR === "webkit");
    if (antes) await p.addInitScript(antes);
    if (rede) await rede(p);
    await p.goto(`${URL0}/#sem-guia`, { timeout: 40000 });
    await p.waitForSelector(".hoje h1, .inteira h1", { timeout: 40000 });
  };
  const espera = (ms) => p.waitForTimeout(ms);
  /** atrasa leituras do núcleo: `quanto(pedido)` diz quantos ms cada uma espera. A página pode fechar no meio da espera. */
  const atrasar = (q, quanto) => q.route("**/ritfer", async (r) => {
    const ms = quanto(JSON.parse(r.request().postData() ?? "{}"));
    if (ms) await new Promise((ok) => setTimeout(ok, ms));
    await r.continue().catch(() => {});
  });
  const item = async (nome, fn) => {
    if (SO.length && !SO.some((s) => nome.includes(s))) return;
    const sem = MOTOR === "webkit" && SEM_NO_WEBKIT.find(([n]) => nome.includes(n));
    if (sem) { console.log(`pulado ${w} ${nome} (WebKit do Playwright: ${sem[1]})`); return; }
    feitos++;
    try {
      const antes = erros.length;
      const r = await fn();
      if (r) throw new Error(r);
      if (erros.length > antes) throw new Error(`erro de script: ${erros.at(-1)}`);
      console.log(`ok     ${w} ${nome}`);
    } catch (e) {
      falhas++; console.log(`FALHOU ${w} ${nome}: ${String(e.message ?? e).split("\n").slice(0, 3).join(" ").slice(0, 300)}`);
      if (FOTOS) await p?.screenshot({ path: join(FOTOS, `falha-${w}-${nome.replace(/[^\p{L}\d]+/gu, "-").slice(0, 60)}.png`) }).catch(() => {});
    }
  };
  /** o som das línguas vem em lotes dentro do pacote: `fazer(rota)` responde por eles */
  const LOTES = new Set(pacote("en").manifesto.partes.audio.map((x) => x[0]));
  const nosLotes = (fazer) => p.route("**/pacotes/en/**", (r) => (LOTES.has(new URL(r.request().url()).pathname.split("/").pop()) ? fazer(r) : r.continue()));
  let n = 0;
  /** um baralho só deste caso, com estes cartões, já aberto no estudo */
  const estudar = async (cartoes, tipo = "basico") => {
    const nome = `Estudo ${marca} ${w} ${String(++n).padStart(2, "0")}`; // dois dígitos: "1" com "3 novos" casava com "13"
    nomesCriados.push(nome);
    for (const [f, v] of cartoes) await pedir({ m: "nota_criar", baralho: nome, frente: f, verso: v, etiquetas: [], tipo });
    await entrar(nome);
    return nome;
  };
  const noBaralho = (nome) => folhaDoBaralho(p, nome);
  const entrar = async (nome) => { await noBaralho(nome); await p.click("dialog button:has-text('Estudar agora')"); await p.waitForSelector(".mostrar, .digitar"); await verso(); };
  /** o quadro com o texto da face à vista */
  const quadro = (lado) => p.frameLocator(`.cartao:last-of-type iframe[title="${lado === "verso" ? "Resposta" : "Pergunta"} do cartão"]`).last();
  const verso = () => espera(500);
  const revelar = async () => { await p.click(".mostrar"); await p.waitForSelector(".notas"); await espera(400); };
  const dois = async (sel, ms = 90) => {
    const c = await p.locator(sel).first().boundingBox(), x = c.x + c.width / 2, y = c.y + c.height / 2;
    const toque = () => (cel ? p.touchscreen.tap(x, y) : p.mouse.click(x, y));
    await toque(); await espera(ms); await toque();
  };
  const praticar = async (nome) => {
    await irPara(p, "ler");
    await p.locator("[role=radio], [role=tab], button", { hasText: /^Praticar$/ }).first().click();
    await p.waitForSelector("details .ex, .ex");
    const ex = p.locator(".ex", { hasText: nome }).first();
    if (!(await ex.isVisible())) { await p.locator("details", { has: ex }).locator("summary").click(); await espera(400); }
    await ex.click();
    await p.waitForSelector(".v-ex");
    await espera(400);
  };
  const eventos = () => p.evaluate(() => new Promise((ok) => {
    const r = indexedDB.open("ritfer-pratica");
    r.onerror = () => ok([]);
    r.onsuccess = () => { try { const q = r.result.transaction("eventos").objectStore("eventos").getAll(); q.onsuccess = () => ok(q.result); q.onerror = () => ok([]); } catch { ok([]); } };
  }));
  const caixa = (sel) => p.locator(sel).first().boundingBox();

  // troca de área pela navegação e diz em quanto tempo a tela veio e o que mudou nela depois de aparecer
  const ir = (tela, pronto) => p.evaluate(([tela, pronto]) => new Promise((ok) => {
    // o assunto no pé do cartão nasce com o desenho dele, um instante depois: pode entrar, mas não pode sumir
    const pe = () => document.querySelector("main .palco .pe")?.innerText ?? "", h1 = () => document.querySelector("main h1")?.innerText ?? "";
    const main = () => (document.querySelector("main")?.innerText ?? "").replace(pe(), "").replace(/\s+/g, " ").trim();
    const t = performance.now();
    [...document.querySelectorAll(`[data-tela=${tela}]`)].find((e) => e.offsetParent).click();
    const olha = () => {
      const e = [...document.querySelectorAll(pronto)].find((x) => x.offsetParent && x.getBoundingClientRect().height);
      if (!e) return performance.now() - t > 20000 ? ok({ em: -1 }) : requestAnimationFrame(olha);
      const em = Math.round(performance.now() - t), logo = main(), titulo = h1(), assunto = pe();
      setTimeout(() => {
        if (assunto && pe() !== assunto) return ok({ em, troca: `o assunto "${assunto}" sumiu do cartão` });
        const d = main(); let i = 0; while (i < logo.length && logo[i] === d[i]) i++;
        ok({ em, titulo, tituloDepois: h1(), troca: logo === d ? "" : `"${logo.slice(Math.max(0, i - 15), i + 40)}" virou "${d.slice(Math.max(0, i - 15), i + 40)}"` });
      }, 1800);
    };
    requestAnimationFrame(olha);
  }), [tela, pronto]);
  const HOJE = ".hoje h1", PROGRESSO = ".mais-numeros", MATERIAS = ".baralhos.raiz";
  // Quem sai do Hoje para as Matérias e volta sem ter estudado encontra a tela como deixou: inteira, no primeiro
  // quadro, e nada troca na frente dela. Depois de uma resposta vale o contrário: o número velho não pode aparecer.
  await item("voltar ao Hoje e ao Progresso com nada mudado: a tela volta inteira e na hora", async () => {
    await abrir();
    await espera(2500); await ir("relatorios", PROGRESSO); await ir("inicio", HOJE);
    const ruins = [];
    for (const [tela, sel] of [["relatorios", PROGRESSO], ["inicio", HOJE], ["baralhos", MATERIAS], ["inicio", HOJE], ["relatorios", PROGRESSO]]) {
      const r = await ir(tela, sel);
      if (tela === "baralhos") continue;
      if (r.em < 0 || r.em > 500) ruins.push(`${tela} levou ${r.em} ms`);
      if (r.troca) ruins.push(`${tela}: ${r.troca}`);
    }
    // uma resposta muda a conta: a tela guardada deixa de valer
    await ir("inicio", HOJE); await p.click(".comecar"); await p.waitForSelector(".mostrar"); await espera(600);
    await revelar(); await p.click(".nota[data-nota='4']"); await espera(700); await p.click(".estudo .cab .voltar"); await p.waitForSelector(".hoje h1");
    const r = await ir("relatorios", PROGRESSO).then(() => ir("inicio", HOJE));
    if (r.titulo !== r.tituloDepois) ruins.push(`depois de responder, "${r.titulo}" virou "${r.tituloDepois}"`);
    return ruins.join("; ");
  });
  // A semana, a lição e o aviso chegam depois do número. Quem saía antes disso encontrava, na volta, a tela
  // pela metade, e a semana entrava no meio dela. Aqui a primeira leitura da semana demora 3 s.
  await item("sair do Hoje antes de a semana chegar: na volta ela já está lá", async () => {
    let lentas = 0;
    await abrir(undefined, {}, (q) => atrasar(q, (x) => (x.m === "config_ler" && /dias/i.test(JSON.stringify(x)) && !lentas++ ? 3000 : 0)));
    await ir("relatorios", PROGRESSO); await espera(3000);
    const r = await ir("inicio", HOJE);
    if (!lentas) return "a leitura da semana não passou pelo atraso: o teste não mede nada";
    if (!(await p.$$(".semana li")).length) return "o Hoje voltou sem a semana";
    return r.troca && "o Hoje mudou depois de voltar: " + r.troca;
  });
  // O que entrava depois do número (a semana, um recado, a lição) empurrava a lista, e o toque caía noutra linha: no
  // GitHub, "Ouvir as revisões" não abria a 375 px. Aqui as leituras chegam uma depois da outra, como num celular lento.
  await item("o Hoje aparece inteiro: depois do título, nada entra nem sai do lugar", async () => {
    let n = 0;
    await abrir(() => {
      const PARTES = "main .hoje :is(h1, h2, .sub, .recado, .semana li, .montes li, .comecar, .atraso, .linhas li, .so-aqui)";
      window.__partes = () => [...document.querySelectorAll(PARTES)].filter((e) => e.offsetParent).map((e) => [Math.round(e.getBoundingClientRect().top + scrollY), e.innerText.replace(/\s+/g, " ").trim().slice(0, 48)]);
      const olha = () => { if (document.querySelector("main .hoje h1")?.offsetParent) window.__logo = window.__partes(); else requestAnimationFrame(olha); };
      requestAnimationFrame(olha);
    }, {}, (q) => atrasar(q, (x) => (/^(config_ler|buscar|prova_contas|historico_sync)$/.test(x.m) ? 40 * (1 + (n++ % 6)) : 0)));
    await espera(3000);
    const [logo, depois] = await p.evaluate(() => [window.__logo, window.__partes()]);
    if (!n) return "nenhuma leitura passou pelo atraso: o teste não mede nada";
    if (!logo.some(([, t]) => /Ouvir as revisões/.test(t))) return "a tela apareceu sem a lista de baixo";
    if (logo.length !== depois.length) return `a tela apareceu com ${logo.length} partes e ficou com ${depois.length}: ${depois.filter(([, t]) => !logo.some(([, x]) => x === t)).map(([, t]) => t).join(" / ")}`;
    // a lição pode demorar o que o pacote da língua demora: o lugar dela já está lá, vazio
    const i = logo.findIndex(([y, t], k) => Math.abs(y - depois[k][0]) > 1 || (t && t !== depois[k][1]));
    return i < 0 ? "" : `"${logo[i][1]}" em ${logo[i][0]} px virou "${depois[i][1]}" em ${depois[i][0]} px`;
  });
  await item("sair do Hoje antes de a conta chegar: na volta ele aparece inteiro", async () => {
    await abrir();
    await p.click(".comecar"); await p.waitForSelector(".mostrar"); await espera(600);
    await revelar(); await p.click(".nota[data-nota='4']"); await espera(700);
    let lentas = 0;
    await atrasar(p, () => (lentas++ < 12 ? 900 : 0));
    await p.click(".estudo .cab .voltar"); await espera(250);
    if (await p.$(".hoje h1")) return "a conta não passou pelo atraso: o teste não mede nada";
    await ir("relatorios", PROGRESSO); await espera(1500);
    const r = await ir("inicio", HOJE);
    if (!(await p.$$(".semana li")).length) return "o Hoje voltou sem a semana";
    return r.troca && "o Hoje mudou depois de voltar: " + r.troca;
  });
  await item("voltar ao Hoje: a pergunta do objetivo espera a conta, e não é empurrada", async () => {
    await abrir();
    await p.evaluate(() => { localStorage.setItem("ritfer:objetivo-dispensado", ""); localStorage.removeItem("ritfer:objetivo"); history.replaceState(null, "", "/"); });
    await p.reload(); await p.waitForSelector(".hoje h1"); await p.waitForSelector(".primeira h2", { timeout: 8000 });
    await p.click(".comecar"); await p.waitForSelector(".mostrar"); await espera(600);
    await revelar(); await p.click(".nota[data-nota='4']"); await espera(700);
    let lentas = 0;
    await atrasar(p, () => (lentas++ < 12 ? 500 : 0));
    await p.click(".estudo .cab .voltar"); await espera(200);
    if (await p.$(".hoje h1")) return "a conta não passou pelo atraso: o teste não mede nada";
    if (await p.$(".primeira")) return "a pergunta apareceu sozinha, antes do Hoje";
    await p.waitForSelector(".hoje h1"); await espera(400);
    return (await p.$(".primeira")) ? "" : "a pergunta não voltou";
  });
  await item("voltar ao Hoje com a conta demorando: o foco espera o título", async () => {
    await abrir();
    await p.click(".comecar"); await p.waitForSelector(".mostrar"); await espera(600);
    await revelar(); await p.click(".nota[data-nota='4']"); await espera(700);
    let lentas = 0;
    await atrasar(p, () => (lentas++ < 12 ? 400 : 0));
    await p.click(".estudo .cab .voltar"); await espera(150);
    if (await p.$(".hoje h1")) return "a conta não passou pelo atraso: o teste não mede nada";
    await p.waitForSelector(".hoje h1"); await espera(120);
    const foco = await p.evaluate(() => document.activeElement?.tagName);
    return foco === "H1" ? "" : `o foco ficou em ${foco}`;
  });
  await item("toque duplo em Mostrar resposta não responde", async () => {
    await abrir();
    const nome = await estudar([["Um", "1"], ["Dois", "2"], ["Três", "3"]]);
    await dois(".mostrar"); await espera(700);
    if (!(await p.locator(".notas").count())) return "o cartão não ficou na resposta";
    const r = await pedir({ m: "buscar", busca: `deck:"${nome}" -is:new`, limite: 1 });
    return r.total ? "o segundo toque respondeu" : "";
  });
  await item("as primeiras respostas explicam as notas", async () => {
    await abrir(() => { if (!sessionStorage.getItem("ja")) { sessionStorage.setItem("ja", "1"); localStorage.setItem("ritfer:notas-novas", "2"); } });
    await estudar([["Um", "1"], ["Dois", "2"], ["Três", "3"], ["Quatro", "4"]]);
    const dizem = async () => { await revelar(); return (await p.locator(".nota .intervalo").allInnerTexts()).join(", "); };
    const EXPLICA = "Não lembrei, Com esforço, Lembrei, Sem pensar";
    for (let k = 0; k < 2; k++) {
      const d = await dizem(); if (d !== EXPLICA) return `na ${k + 1}ª, as notas dizem "${d}"`;
      if (await p.evaluate(() => [...document.querySelectorAll(".nota")].some((n) => n.scrollWidth > n.clientWidth + 1))) return "o que a nota diz não cabe no botão";
      if (!k && process.env.RITFER_FOTOS) await p.screenshot({ path: `${process.env.RITFER_FOTOS}/notas-novas-${p.viewportSize().width}-claro.png` });
      await espera(400); await p.click(".nota[data-nota='3']"); await espera(700);
    }
    const d = await dizem(); return /esforço|lembrei/i.test(d) ? "na terceira, ainda explicam no lugar de quando volta" : "";
  });
  await item("toque duplo numa nota responde uma vez só", async () => {
    await abrir();
    const nome = await estudar([["Um", "1"], ["Dois", "2"], ["Três", "3"]]);
    await revelar(); await espera(400);
    await dois(".nota[data-nota='4']"); await espera(900);
    if (await p.locator(".notas").count()) return "o segundo toque revelou o cartão seguinte";
    return (await pedir({ m: "buscar", busca: `deck:"${nome}" -is:new`, limite: 1 })).total === 1 ? "" : "respondeu mais de um cartão";
  });
  await item("sair e voltar não apaga o desfazer", async () => {
    await abrir();
    const nome = await estudar([["Um", "1"], ["Dois", "2"]]);
    await revelar(); await p.click(".nota[data-nota='4']"); await espera(700);
    await p.click(".estudo .cab .voltar"); await p.waitForSelector(".hoje h1, .inteira h1"); await espera(500);
    await entrar(nome); await espera(500);
    const volta = p.locator(".acoes-cab button[aria-label^='Desfazer']").first();
    if (await volta.isDisabled()) return "o botão está apagado";
    await volta.click(); await espera(800);
    if (!(await p.locator(".notas").count())) return "a resposta desfeita não voltou à vista";
    return (await pedir({ m: "buscar", busca: `deck:"${nome}" -is:new`, limite: 1 })).total ? "a resposta continua gravada" : "";
  });
  await item("tecla segurada mostra a resposta e não responde", async () => {
    await abrir();
    const nome = await estudar([["Um", "1"], ["Dois", "2"]]);
    // com o foco no botão, cada repetição de Enter é um clique do próprio navegador
    await p.locator(".mostrar").focus();
    for (let k = 0; k < 3; k++) await p.keyboard.down("Enter");
    await espera(450);
    for (let k = 0; k < 5; k++) { await p.evaluate(() => document.activeElement === document.body && document.querySelector(".nota[data-nota='3']")?.focus()); await p.keyboard.down("Enter"); }
    await p.keyboard.up("Enter"); await espera(500);
    return (await pedir({ m: "buscar", busca: `deck:"${nome}" -is:new`, limite: 1 })).total ? "respondeu" : (await p.locator(".notas").count()) ? "" : "não mostrou a resposta";
  });
  await item("cronômetro e avanço sozinho seguem as opções do baralho, e uma janela por cima para a conta", async () => {
    await abrir();
    const nome = await estudar([["Um", "1"], ["Dois", "2"], ["Três", "3"]]);
    const tempo = { mostrar: true, parar_na_resposta: false, teto_s: 60, pergunta_s: 1, resposta_s: 1, na_pergunta: "resposta", na_resposta: "3", espera_audio: false };
    await p.route("**/ritfer", async (r) => {
      const m = JSON.parse(r.request().postData() ?? "{}").m;
      if (m !== "fila" && m !== "responder") return r.continue();
      const x = await r.fetch(), j = await x.json(); for (const f of [j, j.proximo]) if (f?.cartao) f.cartao.tempo = tempo;
      return r.fulfill({ json: j });
    });
    const feitos = async () => (await pedir({ m: "buscar", busca: `deck:"${nome}" -is:new`, limite: 1 })).total;
    try {
      // a primeira resposta é à mão: o cartão seguinte já chega com o tempo
      await revelar(); await p.click(".nota[data-nota='4']"); await p.waitForSelector(".mostrar"); await espera(1800);
      if (!/^0:0[1-9]$/.test(await p.locator(".relogio").innerText())) return "o cronômetro não conta";
      if (await p.locator(".notas").count()) return "avançou sem ninguém pedir";
      await p.click("[aria-label^='Mais ações']"); await p.click("button:has-text('Avançar sozinho')"); await espera(500);
      await p.click("[aria-label^='Mais ações']"); // vigia o tempo todo: em dois segundos ele responderia e já estaria na frente do cartão seguinte
      for (let k = 0; k < 18; k++) { if (await p.locator(".notas").count()) return "a conta seguiu com a janela aberta"; await espera(100); }
      await p.keyboard.press("Escape");
      await p.waitForSelector(".notas", { timeout: 4000 });
      for (let k = 0; k < 30 && (await feitos()) < 2; k++) await espera(150);
      if ((await feitos()) < 2) return "a resposta não veio sozinha";
      await p.waitForSelector(".mostrar"); await p.keyboard.press("Shift+A");
      for (let k = 0; k < 18; k++) { if (await p.locator(".notas").count()) return "Shift+A não parou o avanço"; await espera(100); }
      return "";
    } finally { await p.unroute("**/ritfer"); }
  });
  await item("toque duplo na folha não atravessa para o que está embaixo", async () => {
    await abrir();
    await p.evaluate(() => {
      window.__c = [];
      const a = document.createElement("button"), c = document.createElement("button");
      const s = "position:fixed;left:40px;top:300px;width:200px;height:60px;";
      a.style.cssText = s + "z-index:9999"; c.style.cssText = s + "z-index:9998";
      a.textContent = "Fechar"; c.textContent = "Embaixo"; a.id = "tt-a"; c.id = "tt-c";
      a.onclick = () => { window.__c.push("a"); a.remove(); }; c.onclick = () => window.__c.push("c");
      document.body.append(c, a);
    });
    await dois("#tt-a"); await espera(200);
    const r = (await p.evaluate(() => window.__c)).join("");
    await espera(500); await p.click("#tt-c");
    const depois = (await p.evaluate(() => window.__c)).join("");
    return r !== "a" ? `os toques deram ${r}` : depois !== "ac" ? "o toque seguinte, de propósito, não passou" : "";
  });
  await item("toque rápido em + e − continua valendo", async () => {
    await abrir();
    await p.evaluate(() => { const d = document.createElement("div"); d.className = "v-ex"; d.innerHTML = '<div class="v-numero" style="position:fixed;left:40px;top:300px;z-index:9999"><button id="mais">+</button></div>'; window.__n = 0; document.body.append(d); document.getElementById("mais").onclick = () => window.__n++; });
    await dois("#mais"); await espera(100);
    const v = await p.evaluate(() => window.__n);
    return v === 2 ? "" : `contou ${v}`;
  });

  // o trilho do alto virou o número da matéria e o monte embaixo do cartão (navegação de três áreas, 23/12/2026):
  // o que se mede é o mesmo, que o que falta nunca cresce e que os três números continuam ao alcance
  await item("o que falta: um número que não cresce, os três ao alcance e um traço por cartão no monte", async () => {
    await abrir();
    await estudar([["Um", "1"], ["Dois", "2"], ["Três", "3"]]);
    const ler = () => p.evaluate(() => ({ t: `${document.querySelector(".resta").textContent} ${document.querySelector(".oque").textContent}`, tres: document.querySelector(".resta").title, fala: document.querySelector(".onde .so-leitor").textContent, tracos: document.querySelectorAll(".embaixo .monte i").length }));
    let antes = await ler();
    if (antes.t !== "3 cartões" || antes.tres !== "3 novos, 0 aprendendo e 0 para rever") return `no começo diz "${antes.t}" (${antes.tres})`;
    if (antes.tracos !== 2) return `o monte tem ${antes.tracos} traços, com 2 cartões embaixo deste`;
    for (const nota of [1, 1, 3, 1, 3]) {
      await revelar(); await p.click(`.nota[data-nota="${nota}"]`); await espera(700);
      if (!(await p.locator(".resta").count())) break;
      const a = await ler(), n = parseInt(a.t), soma = (a.tres.match(/\d+/g) ?? []).reduce((s, x) => s + Number(x), 0);
      if (n > parseInt(antes.t)) return `cresceu de "${antes.t}" para "${a.t}"`;
      if (n !== soma) return `diz "${a.t}", e os três somam ${soma}`;
      if (a.tracos !== n - 1) return `${a.tracos} traços no monte para "${a.t}"`;
      if (!/Restam \d+ novos, \d+ aprendendo e \d+ para revisar/.test(a.fala)) return `o leitor de tela ouve "${a.fala}"`;
      antes = a;
    }
  });
  await item("aviso não tapa as notas", async () => {
    await abrir();
    await estudar([["Um", "1"], ["Dois", "2"]]);
    await revelar(); await p.keyboard.press("*"); await p.waitForSelector(".aviso"); await espera(300);
    const a = await caixa(".aviso"), notas = await caixa(".notas");
    return a.y + a.height <= notas.y + 0.5 ? "" : `o aviso (até ${Math.round(a.y + a.height)}) passa das notas (de ${Math.round(notas.y)})`;
  });
  await item("resposta gravada com o próximo cartão falhando: diz a verdade", async () => {
    await abrir();
    const nome = await estudar([["Um", "1"], ["Dois", "2"]]);
    let falhar = true;
    await p.route("**/ritfer", async (r) => {
      const m = JSON.parse(r.request().postData() ?? "{}").m;
      if (m === "responder") { const x = await r.fetch(), j = await x.json(); return r.fulfill({ json: { ...j, proximo: null } }); }
      if (m === "fila" && falhar) return r.fulfill({ json: { erro: "teste: a fila falhou" } });
      return r.continue();
    });
    await revelar(); await p.click(".nota[data-nota='4']"); await espera(700);
    const t = await p.locator(".estudo").innerText();
    if (/não foi gravada/.test(t)) return "diz que não foi gravada, e foi";
    if (!/foi gravada/.test(t)) return "não diz que a resposta foi gravada";
    falhar = false;
    await p.click("button:has-text('Tentar de novo')"); await p.waitForSelector(".mostrar");
    return (await pedir({ m: "buscar", busca: `deck:"${nome}" -is:new`, limite: 1 })).total === 1 ? "" : "a resposta não está no núcleo";
  });
  await item("frente e verso prontos juntos", async () => {
    await abrir();
    await estudar([["Um", "1"], ["Dois", "2"], ["Três", "3"]]);
    await revelar(); await espera(300);
    // medido dentro da página, a cada quadro, desde que o cartão novo entra (sem esperar a saída do outro)
    const d = await p.evaluate(() => new Promise((ok) => {
      const velho = document.querySelector(".cena .cartao"); let frente = 0; const fim = performance.now() + 5000;
      const olhar = () => {
        const novo = [...document.querySelectorAll(".cena .cartao")].find((c) => c !== velho), agora = performance.now();
        if (novo && !frente && novo.querySelector(".frente .quadro.aparece")) frente = agora;
        if (frente && novo?.querySelector(".folha-verso .quadro.aparece")) return ok(Math.round(agora - frente));
        if (agora > fim) return ok(5000);
        requestAnimationFrame(olhar);
      };
      document.querySelector(".nota[data-nota='4']").click(); olhar();
    }));
    return d < 250 ? "" : `o verso ficou pronto ${d} ms depois da frente`;
  });
  await item("o último cartão fica na mesa até o fim estar pronto, e sai como os outros", async () => {
    await abrir(); await p.emulateMedia({ reducedMotion: "no-preference" });
    await estudar([["Só um", "1"]]); await revelar(); await espera(500);
    // a conta do fim demora: no meio, a mesa não pode ficar vazia
    await atrasar(p, (q) => (q.m === "responder" ? 0 : 250));
    await p.evaluate(() => { window.__vazio = 0; window.__despediu = 0; const olha = () => {
      if (!document.querySelector(".estudo .cena > .cartao, .estudo .fim, .estudo .vazia")) window.__vazio++;
      if (document.documentElement.classList.contains("despedindo")) window.__despediu++; requestAnimationFrame(olha); }; requestAnimationFrame(olha); });
    await p.click(".nota[data-nota='4']"); await p.waitForSelector(".estudo .fim"); await espera(700);
    const r = await p.evaluate(() => ({ vazio: window.__vazio, despediu: window.__despediu, resta: document.documentElement.className }));
    if (r.vazio) return `${r.vazio} quadros com a mesa vazia`;
    if (/despedindo/.test(r.resta)) return "a passagem não terminou";
    return r.despediu || !(await p.evaluate(() => !!document.startViewTransition)) ? "" : "o cartão sumiu sem sair";
  });
  await item("fim: diz o que errei e deixa rever agora", async () => {
    await abrir();
    const nome = await estudar([["Capital da França", "Paris"], ["Capital da Itália", "Roma"]]);
    for (let k = 0; k < 14 && !(await p.locator(".fim").count()); k++) {
      await revelar(); await p.click(`.nota[data-nota="${k === 0 ? 1 : 4}"]`); await espera(700);
    }
    // na pausa entre matérias, o que se errou é um botão só, que abre os cartões (tela nova, 23/12/2026)
    const elo = (await p.locator(".fim button.rever").innerText().catch(() => "")).trim();
    if (elo !== "Rever o que errei") return `o fim oferece "${elo}"`;
    const rev = async () => (await pedir({ m: "historico", dias: 1 })).dias.reduce((s, d) => s + d.revisoes, 0);
    const antes = await rev();
    await p.click(".fim button.rever"); await p.waitForSelector(".rever iframe"); if (!/Capital da (França|Itália)/.test(await p.frameLocator(".rever iframe").first().locator("body").innerText())) return "não mostra o cartão que errei"; await p.click(".rever button:has-text('Mostrar resposta')"); await espera(500);
    await p.click(".rever button:has-text('Ainda não')"); await espera(500);
    await p.click(".rever button:has-text('Mostrar resposta')"); await espera(500);
    await p.click(".rever button:has-text('Lembrei')"); await espera(400);
    if (!(await p.locator(".fim h1").count())) return "não voltou ao fim";
    return (await rev()) === antes ? "" : `contou como revisão em ${nome}`;
  });
  await item("teclas I e Ctrl+Delete", async () => {
    await abrir();
    await estudar([["Um", "1"], ["Dois", "2"]]);
    await p.route("**/ritfer", async (r) => {
      const c = JSON.parse(r.request().postData() ?? "{}");
      if (c.m === "cartao_info") return r.fulfill({ json: { id: 1, note_id: 1, baralho: "Teste", baralho_origem: null, tipo: "Básico", modelo: "Cartão 1", predefinicao: "", criado_ms: Date.now(), primeira_ms: null, ultima_ms: null, vence_ms: null, posicao: 1, intervalo_dias: 0, facilidade: null, revisoes: 0, lapsos: 0, media_s: 0, total_s: 0, fsrs: null, historico: [] } });
      if (c.m === "notas_excluir") return r.fulfill({ json: c.previa ? { notas: 1, cartoes: 2 } : { ok: true, notas: 1, cartoes: 2 } });
      return r.continue();
    });
    await p.keyboard.press("i"); await p.waitForSelector("dialog .info");
    if (!/Esquecido/.test(await p.locator("dialog").innerText())) return "faltam as informações";
    await p.keyboard.press("Escape"); await espera(400);
    if (await p.locator("dialog[open]").count()) return "o Esc não fechou as informações";
    await p.keyboard.press("Control+Delete"); await p.waitForSelector("dialog .v-perigo");
    if (await p.evaluate(() => document.activeElement?.classList.contains("v-perigo"))) return "o foco começa em Excluir";
    await p.click("dialog .v-perigo"); await p.waitForSelector(".aviso:has-text('excluída')");
    return "";
  });
  await item("resposta digitada: maiúscula, acento e ponto são detalhe", async () => {
    await abrir();
    await estudar([["Capital do Pará", "Belém"], ["Capital da França", "Paris"]], "digitar");
    const certa = async (texto) => { await p.fill(".digitar input", texto); await p.keyboard.press("Enter"); await p.waitForSelector(".notas"); await espera(500); return quadro("verso").locator("#typeans").innerText(); };
    const primeira = /Pará/.test(await quadro("frente").locator("body").innerText());
    const t = await certa(primeira ? "belem." : "paris");
    if (!/^Certo/.test(t.trim())) return `não diz certo: ${t.replace(/\s+/g, " ")}`;
    if (!/Detalhe/.test(t)) return "não diz o detalhe";
    if (await quadro("verso").locator(".typeBad").count()) return "pintou de erro";
    await p.click(".nota[data-nota='4']"); await espera(800);
    const u = await certa("Lisboa");
    return /Certo/.test(u) ? "deu Lisboa como certa" : "";
  });
  // Um artigo de lei na letra de cartaz cansava, e a fonte ("CF, art. 37") saía do tamanho da pergunta.
  await item("trecho de lei com lacuna: letra de leitura, igual nos dois lados, fonte miúda e sem rolar", async () => {
    await abrir();
    const nome = `Estudo ${marca} ${w} ${String(++n).padStart(2, "0")}`; nomesCriados.push(nome);
    const texto = "É vedada a acumulação remunerada de cargos públicos, exceto, quando houver compatibilidade de horários… a de {{c1::dois cargos de professor}}; a de um cargo de professor com outro de qualquer natureza; a de dois cargos ou empregos privativos de profissionais de saúde, com profissões regulamentadas.";
    await pedir({ m: "notas_criar", baralho: nome, estoque: 4, notas: [{ campos: [texto, "CF, art. 37, XVI, a"] }] });
    await entrar(nome);
    const ver = (lado) => quadro(lado).locator("body").evaluate((b) => { const e = getComputedStyle(b), d = b.ownerDocument.documentElement, m = b.querySelector(".ritfer-nota"); return { px: parseFloat(e.fontSize), peso: +e.fontWeight, rola: d.scrollHeight - d.clientHeight, nota: m && m.textContent + " " + parseFloat(getComputedStyle(m).fontSize) }; });
    const a = await ver("frente"); await revelar(); const v = await ver("verso");
    if (a.peso > 540) return `a frente está em peso ${a.peso}`;
    if (Math.abs(a.px - v.px) > 2) return `a letra pula de ${a.px} para ${v.px} ao virar`;
    if (a.rola > 1 || v.rola > 1) return `rola ${a.rola} e ${v.rola} px`;
    if (!v.nota?.startsWith("CF, art. 37, XVI, a ") || parseFloat(v.nota.split(" ").at(-1)) > v.px * 0.8) return `a fonte da lei: ${v.nota}`;
  });

  await item("Consultar mostra a resposta de digitar, sem código", async () => {
    await abrir();
    const nome = `Estudo ${marca} ${w} ${String(++n).padStart(2, "0")}`; // dois dígitos: "1" com "3 novos" casava com "13" nomesCriados.push(nome);
    await pedir({ m: "nota_criar", baralho: nome, frente: "Capital do Pará", verso: "Belém", etiquetas: [], tipo: "digitar" });
    await noBaralho(nome); await p.click("dialog button:has-text('Consultar os cartões')"); await espera(900);
    const frente = await p.frameLocator('iframe[title="Pergunta do cartão"]').locator("body").innerText();
    await p.click("button:has-text('Mostrar resposta')"); await espera(700);
    const v = await p.frameLocator('iframe[title="Resposta do cartão"]').locator("body").innerText();
    return /\[\[type/.test(frente + v) ? "aparece [[type:…]]" : /Belém/.test(v) ? "" : `o verso diz ${v}`;
  });
  await item("imagem com partes: a perguntada tem ?, usa a largura e amplia", async () => {
    await abrir();
    const nome = `Estudo ${marca} ${w} ${String(++n).padStart(2, "0")}`; // dois dígitos: "1" com "3 novos" casava com "13"
    nomesCriados.push(nome);
    await pedir({ m: "oclusao_criar", nome: `t-${marca}.svg`, dados: SVG_IMG, mascaras: [{ left: 0.16, top: 0.22, width: 0.3, height: 0.4, nome: "Roda: a da frente" }, { forma: "polygon", left: 0.6, top: 0.53, width: 0.25, height: 0.24, pontos: [[0.6, 0.53], [0.85, 0.53], [0.85, 0.77], [0.6, 0.77]] }], cabecalho: "As partes da bicicleta", extra: "", baralho: nome, etiquetas: [] });
    await entrar(nome); await espera(600);
    /** a imagem inteira dentro do quadro, sem rolar, e nenhuma das cores que o Anki põe nas partes */
    const confere = (lado) => quadro(lado).locator(".ritfer-io").evaluate((e) => {
      const d = e.ownerDocument, r = e.getBoundingClientRect(), raiz = d.documentElement;
      if (r.top < 0 || r.bottom > raiz.clientHeight + 1) return `a imagem vai de ${Math.round(r.top)} a ${Math.round(r.bottom)} num quadro de ${raiz.clientHeight}`;
      const cores = [...d.querySelectorAll(".ritfer-m, .ritfer-m *")].map((x) => { const c = d.defaultView.getComputedStyle(x); return `${c.backgroundColor} ${c.stroke} ${c.fill}`; }).join(" ");
      return /255, 142, 142|255, 235, 162|211, 18, 43/.test(cores) ? "a parte está com a cor do Anki" : "";
    });
    { const e = await confere("frente"); if (e) return `na frente, ${e}`; }
    if (await quadro("frente").locator(".ritfer-io-nome").count()) return "a pergunta já mostra o nome da parte";
    const f = quadro("frente");
    if ((await f.locator(".ritfer-q").count()) !== 1) return `há ${await f.locator(".ritfer-q").count()} partes com "?"`;
    const m = await f.locator(".ritfer-io").evaluate((e) => ({ l: e.getBoundingClientRect().width, i: e.querySelector("img").getBoundingClientRect().width, t: e.ownerDocument.documentElement.clientWidth }));
    if (Math.abs(m.l - m.i) > 1) return `as partes saíram do lugar: caixa ${m.l}, imagem ${m.i}`;
    if (cel && m.l < m.t * 0.9) return `a imagem usa ${Math.round(m.l)} de ${m.t} px`;
    await f.locator(".ritfer-io img").click({ position: { x: 8, y: 8 } }); await p.waitForSelector("dialog[aria-label='Imagem ampliada']");
    if (await p.locator(".notas").count()) return "o toque na imagem revelou o cartão";
    await espera(500);
    const g = await p.frameLocator("dialog iframe").locator(".ritfer-io").evaluate((e) => e.getBoundingClientRect().width);
    if (g < m.l * 1.5) return `ampliada, tem ${Math.round(g)} px`;
    const meio = await p.frameLocator("dialog iframe").locator(".ritfer-m.ativa").first().evaluate((e) => { const r = e.getBoundingClientRect(), d = e.ownerDocument.documentElement; return r.left >= 0 && r.top >= 0 && r.right <= d.clientWidth + 1 && r.bottom <= d.clientHeight + 1; });
    if (!meio) return "ampliada, a parte perguntada fica fora da vista";
    await p.keyboard.press("Escape"); await espera(400);
    if (await p.locator("dialog[open]").count()) return "o Esc não fechou";
    await revelar();
    if ((await quadro("verso").locator(".ritfer-m.destaque").count()) !== 1) return "a resposta não destaca a parte";
    { const e = await confere("verso"); if (e) return `na resposta, ${e}`; }
    const dito = await quadro("verso").locator(".ritfer-io-nome").evaluate((e) => ({ t: e.textContent, px: parseFloat(e.ownerDocument.defaultView.getComputedStyle(e).fontSize) })).catch(() => null);
    return !dito ? "a resposta não diz o nome da parte" : dito.t !== "Roda: a da frente" ? `o nome saiu "${dito.t}"` : dito.px < 24 ? `o nome tem ${dito.px} px` : "";
  });
  await item("tradução primeiro no cartão de palavra", async () => {
    await abrir();
    await estudar([["The <b>crocodile</b> slept.", "<b>crocodile</b> /ˈkɹɒkədaɪl/<br>(any of the (large) reptiles) crocodilo / jacaré"]]);
    await revelar();
    const v = quadro("verso");
    const t = (await v.locator(".ritfer-resposta").innerText()).trim().split(/\n+/).map((x) => x.trim());
    if (t[0] !== "crocodilo / jacaré") return `a primeira linha é "${t[0]}"`;
    const [a, d] = await Promise.all([".ritfer-pt", ".ritfer-def"].map((s) => v.locator(s).evaluate((e) => parseFloat(getComputedStyle(e).fontSize))));
    return a > d ? "" : `a tradução tem ${a} px e a definição ${d}`;
  });
  await item("fórmula: 20 desenhadas no estudo e em Consultar", async () => {
    await abrir();
    const nome = await estudar(FORMULAS.map(([f], k) => [`Fórmula ${k + 1}: ${f}`, f]));
    await espera(1500);
    const ver = async (q) => q.locator("body").evaluate((e) => ({ s: e.querySelectorAll(".ritfer-formula svg").length, erro: e.querySelectorAll(".ritfer-formula-crua, [data-mjx-error]").length, t: e.textContent, a: e.querySelector(".ritfer-formula svg")?.getBoundingClientRect().height ?? 0, c: getComputedStyle(e).fontSize, l: e.querySelector(".ritfer-formula")?.getAttribute("aria-label") }));
    const x = await ver(quadro("frente"));
    if (x.s !== 1) return `no estudo há ${x.s} desenhos: ${x.t.slice(0, 80)}`;
    if (!x.l) return "a fórmula não tem nome para o leitor de tela";
    await p.click(".voltar"); await noBaralho(nome); await p.click("dialog button:has-text('Consultar os cartões')");
    const ruins = [];
    for (let k = 0; k < 20; k++) {
      await espera(450);
      const y = await ver(p.frameLocator('iframe[title="Pergunta do cartão"]').last());
      if (y.s !== 1 || y.erro || y.a < 8 || /\\\(|\\\[|anki-mathjax|\[\$/.test(y.t)) ruins.push(y.t.slice(0, 60));
      if (k < 19) await p.keyboard.press("ArrowRight");
    }
    return ruins.length ? `${ruins.length} sem desenho: ${ruins.join(" | ")}` : "";
  });

  await item("pontuação depois da fórmula não cai sozinha na linha", async () => {
    await abrir();
    await estudar([["Débito cardíaco: \\(DC = FC \\times VS\\). E as raízes de \\(ax^2+bx+c\\)?", "Bhaskara"]]);
    await espera(1500);
    const r = await quadro("frente").locator("body").evaluate((e) => [...e.querySelectorAll(".ritfer-formula")].map((f) => {
      const n = f.nextSibling; if (!n) return "sem pontuação";
      const r = document.createRange(); r.setStart(n, 0); r.setEnd(n, 1);
      const c = r.getBoundingClientRect(), d = f.getBoundingClientRect();
      return c.left >= d.right - 2 && c.right <= document.documentElement.clientWidth + 1 ? "" : `"${n.textContent[0]}" em ${Math.round(c.left)}, fórmula até ${Math.round(d.right)}`;
    }));
    return r.length !== 2 ? `${r.length} fórmulas` : r.filter(Boolean).join("; ");
  });
  await item("em qualquer largura, nenhuma palavra se parte nem perde a pontuação", async () => {
    await abrir();
    await estudar([["Quem responde pelo dano nuclear, e com que tipo de responsabilidade?", "A União; objetiva"], ["Internacionalização, constitucionalidade e responsabilidade: o que as une?", "O sufixo"]]);
    const ruins = [];
    for (const largura of cel ? [320, 333, 346, 360, 375, 390, 402, 414, 420] : [800, 1024, 1100, 1280, 1366, 1536]) {
      await p.setViewportSize({ width: largura, height: h }); await espera(420);
      const r = await quadro("frente").locator(".ritfer-zoom").evaluate((e) => {
        const o = [], w = e.ownerDocument.createTreeWalker(e, NodeFilter.SHOW_TEXT);
        for (let n = w.nextNode(); n; n = w.nextNode()) for (const m of n.data.matchAll(/\S+/g)) {
          const x = e.ownerDocument.createRange(); x.setStart(n, m.index); x.setEnd(n, m.index + m[0].length);
          if (new Set([...x.getClientRects()].filter((c) => c.width > 0.5).map((c) => Math.round(c.top))).size > 1) o.push(m[0]);
        }
        return o;
      });
      if (r.length) ruins.push(`${largura}: ${r.join(", ")}`);
    }
    await p.setViewportSize({ width: w, height: h });
    return ruins.length ? `partidas em ${ruins.join("; ")}` : "";
  });
  await item("o cartão que veio voando não entra de novo", async () => {
    await abrir(); await p.emulateMedia({ reducedMotion: "no-preference" }); await espera(300);
    await p.evaluate(() => { window.__sobe = 0; addEventListener("animationstart", (e) => { if (/sobe/.test(e.animationName)) window.__sobe++; }, true); });
    await p.click(".comecar"); await p.waitForSelector(".mostrar"); await espera(1200);
    if (await p.evaluate(() => window.__sobe)) return "o primeiro cartão entrou duas vezes";
    await revelar(); await p.click(".nota[data-nota='4']"); await espera(900);
    return (await p.evaluate(() => window.__sobe)) ? "" : "o segundo não subiu do monte: o teste não mede nada";
  });
  await item("movimento: Completo vale com o sistema pedindo menos; Reduzido não tem atraso", async () => {
    await abrir(() => localStorage.setItem("ritfer:movimento", "completo"));
    await estudar([["Um", "1"], ["Dois", "2"], ["Três", "3"]]);
    const d = () => p.evaluate(() => { const e = getComputedStyle(document.querySelector(".palco")); return e.getPropertyValue("--vira").trim(); });
    if ((await d()) !== "320ms") return `em Completo a virada dura ${await d()}`;
    await abrir(() => localStorage.setItem("ritfer:movimento", "reduzido"), { reducedMotion: "no-preference" });
    await estudar([["Um", "1"], ["Dois", "2"], ["Três", "3"]]);
    const a = await p.evaluate(() => { const e = getComputedStyle(document.querySelector(".cartao")); return [e.animationDelay, getComputedStyle(document.querySelector(".dobra")).transitionDelay].join(" "); });
    return /[1-9]/.test(a) ? `em Reduzido ainda há atraso: ${a}` : "";
  });

  const abrirOutro = async (nome) => { await p.reload(); await p.waitForSelector(".hoje h1, .inteira h1"); await praticar(nome); };
  await item("sem internet, o nivelamento de ouvir espera e não grava", async () => {
    await abrir();
    await praticar("Nivelamento");
    let cair = false;
    await nosLotes((r) => (cair ? r.abort("internetdisconnected") : r.continue()));
    cair = true;
    await p.locator("button", { hasText: "Fazer o teste" }).first().click();
    await p.waitForSelector(".sem-som, [role=alert]", { timeout: 6000 }).catch(() => {});
    await espera(400);
    for (let k = 0; k < 13; k++) { await p.locator("button", { hasText: /^Próxima$/ }).click({ timeout: 1500 }).catch(() => {}); await espera(k ? 60 : 300); }
    const ev = (await eventos()).filter((e) => e.tipo === "nivel");
    if (ev.length) return `gravou ${ev.length} respostas sem som`;
    if (!/Sem internet/.test(await p.locator(".v-ex").innerText())) return "não diz que está sem internet";
    cair = false;
    await p.evaluate(() => dispatchEvent(new Event("online"))); await espera(1500);
    return /Sem internet/.test(await p.locator(".v-ex").innerText()) ? "não voltou com a rede" : "";
  });
  await item("sem internet, a história não diz que falta o áudio", async () => {
    await abrir();
    await praticar("Histórias");
    let cair = true;
    await nosLotes((r) => (cair ? r.abort("internetdisconnected") : r.continue()));
    await p.locator(".v-ex .v-destaque, .v-ex .v-linhas button").first().click(); await espera(500);
    const tocar = p.locator("[aria-label='Tocar'], button[aria-label^='Tocar'], button[aria-label^='Ouvir']").first();
    await tocar.click(); await espera(1800);
    const t = await p.locator(".v-ex").innerText();
    if (/não tem áudio/.test(t)) return "diz que o texto não tem áudio";
    if (!/Sem internet/.test(t)) return "não diz que está sem internet";
    cair = false;
    await p.evaluate(() => dispatchEvent(new Event("online"))); await espera(1500);
    return /Sem internet/.test(await p.locator(".v-ex").innerText()) ? "não voltou com a rede" : "";
  });
  await item("pares sem o arquivo: não cobra nem conta erro", async () => {
    await abrir();
    await nosLotes((r) => r.fulfill({ status: 404, body: "" }));
    await praticar("Sons parecidos");
    await p.locator(".v-linhas button").first().click(); await espera(1500);
    await p.locator(".v-ops button").first().click(); await espera(300);
    if ((await eventos()).some((e) => e.tipo === "pares")) return "gravou resposta de um som que não tocou";
    await p.click("button:has-text('Pular sem contar')"); await espera(300);
    return "";
  });
  // a sílaba forte passou a se responder pela escrita (exercício próprio do pacote, 22/12/2026): sem som ela continua
  // valendo, e só quem pede para ouvir recebe o aviso
  await item("acento sem som: pergunta pela escrita, e pedir para ouvir avisa", async () => {
    await abrir(() => { speechSynthesis.getVoices = () => []; });
    await nosLotes((r) => r.fulfill({ status: 404, body: "" }));
    await praticar("Acento dos cognatos"); await p.waitForSelector(".px-frente"); await espera(800);
    if (await p.locator(".sem-som").count()) return "avisa antes de alguém pedir o som";
    await p.locator(".px-frente button", { hasText: "Ouvir" }).click();
    return (await p.waitForSelector(".sem-som", { timeout: 6000 }).then(() => true, () => false)) ? "" : "não diz que faltou o som";
  });
  await item("gramática: Não sei, e chutar não dá nível", async () => {
    await abrir();
    await praticar("Nivelamento"); await espera(400);
    const t = await p.locator(".v-ex").innerText();
    if (/Doze/.test(t)) return "diz Doze";
    const anunciadas = Number(/(\d+) frases para completar/.exec(t)?.[1]);
    await p.locator("button", { hasText: "Fazer o teste" }).last().click(); await espera(300);
    if (!(await p.locator("button", { hasText: "Não sei" }).count())) return "falta Não sei";
    let q = 0;
    while ((await p.locator("button", { hasText: "Não sei" }).count()) && q < 20) { q++; await p.locator("button", { hasText: "Não sei" }).click(); await espera(420); }
    return q === anunciadas ? "" : `anuncia ${anunciadas} e pergunta ${q}`;
  });
  await item("microfone solto ao sair, e o relógio da volta recomeça", async () => {
    await abrir(() => {
      window.__f = [];
      const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async (c) => { const s = await g(c); window.__f.push(...s.getTracks()); return s; };
    });
    const vivas = () => p.evaluate(() => window.__f.filter((t) => t.readyState === "live").length);
    await praticar(/4\/3\/2|Falar três vezes/);
    await p.click("[aria-label='Começar a falar']"); await espera(1300);
    if (!(await vivas())) return "não abriu o microfone";
    await p.click("[aria-label='Terminar esta vez']"); await espera(600);
    if (await vivas()) return "o microfone ficou aberto na pausa";
    await p.click("[aria-label='Começar a 2ª vez']"); await espera(300);
    const r = await p.locator(".relogio").innerText();
    if (!/1:30|1:29/.test(r)) return `a segunda vez começou em ${r}`;
    await espera(600);
    await p.click(".v-ex .v-voltar, .v-ex button:has-text('Praticar')"); await espera(700);
    if (await vivas()) return "o microfone ficou aberto depois de sair";
    // Recontar: voltar aos temas com a gravação correndo
    await abrirOutro("Falar sem modelo"); await p.locator(".v-ex .v-linhas button", { hasText: "Recontar" }).click();
    await p.locator("button", { hasText: "Agora vou contar" }).click(); await espera(500);
    await p.click("[aria-label='Gravar a resposta']"); await espera(1000);
    if (!(await vivas())) return "Recontar não abriu o microfone";
    await p.locator(".v-ex button", { hasText: "Temas" }).first().click(); await espera(700);
    return (await vivas()) ? "voltar aos temas deixou o microfone aberto" : "";
  });
  await item("pergunta nova chega à vista, com o foco", async () => {
    await abrir();
    await praticar("Lição do seu material");
    await p.fill("textarea", "My sister lives in a small town near the river. Every morning she walks to the old bridge and feeds the ducks. Last week a fisherman gave her a silver bucket. She keeps the bucket in the kitchen because it reminds her of the river. Her brother thinks the bucket is ugly. She laughs and fills it with flowers.");
    await p.click("button:has-text('Montar a lição')"); await espera(1500);
    await p.click("button:has-text('Responder às perguntas')"); await espera(700);
    const v = await p.evaluate(() => { const e = document.querySelector(".perguntas"), r = e.getBoundingClientRect(); return { topo: r.top, pe: r.bottom, alto: innerHeight, foco: e.contains(document.activeElement) }; });
    if (v.topo < -1 || (v.pe > v.alto + 1 && v.topo > 60)) return `a pergunta vai de ${Math.round(v.topo)} a ${Math.round(v.pe)} em ${v.alto}`;
    return v.foco ? "" : "o foco não foi para a pergunta";
  });
  await item("perguntas: a ordem que a pessoa monta fica, e a certa conta", async () => {
    // tocar numa frase refazia o sorteio e apagava as que já estavam no lugar (22/12/2026)
    const F = ["Ana opens the small shop at seven.", "She puts fresh bread on the long table.", "An old sailor buys two warm rolls.", "He tells a story about a blue whale.", "The children listen near the window.", "At noon the shop closes for lunch."];
    await abrir();
    await praticar("Lição do seu material");
    await p.fill("textarea", F.join(" "));
    await p.click("button:has-text('Montar a lição')"); await espera(1500);
    await p.click("button:has-text('Responder às perguntas')"); await espera(500);
    for (let q = 0; q < 4; q++) {
      const ops = p.locator(".perguntas .v-ops button");
      if (!/Ponha as frases na ordem/.test(await p.locator(".perguntas").innerText())) {
        await ops.first().click(); await espera(450); await p.click("button:has-text('Próxima pergunta')", { timeout: 3000 }); await espera(450); continue;
      }
      const tres = (await ops.allInnerTexts()).sort((a, b) => F.indexOf(a) - F.indexOf(b));
      for (let k = 0; k < 3; k++) {
        await p.locator(".perguntas .v-ops button", { hasText: tres[k] }).click({ timeout: 3000 }); await espera(450);
        const n = await p.locator(".perguntas .montadas li").count();
        if (k < 2 && n !== k + 1) return `depois de ${k + 1} toques, ${n} frases no lugar`;
      }
      return /Certo/.test(await p.locator(".perguntas").innerText()) ? "" : "a ordem certa não contou";
    }
    return "nenhuma pergunta de ordem";
  });
  await item("lição: sem palavras de iniciante, cartões de uma vez, com desfazer", async () => {
    await abrir();
    await praticar("Lição do seu material");
    await p.fill("textarea", "Yesterday Mary visited the harbor and the market for bread. The fisherman showed Mary a silver bucket and a rusty anchor for the boat. She painted the anchor and sold the bucket to a merchant in Boston.");
    await p.click("button:has-text('Montar a lição')"); await espera(1500);
    const fichas = await p.locator(".v-fichas button").allInnerTexts();
    const ruins = fichas.filter((x) => ["the", "and", "for", "mary", "mare", "boston"].includes(x.toLowerCase()));
    if (ruins.length) return `palavras "novas": ${ruins.join(", ")}`;
    if (!fichas.length) return "nenhuma palavra nova";
    const total = async () => (await pedir({ m: "buscar", busca: "deck:Ritfer::Lições", limite: 1 })).total;
    const antes = await total();
    await p.locator("button", { hasText: /^Criar \d+ cart/ }).click(); await p.waitForSelector(".previa");
    if (!/harbor|bucket|anchor/.test(await p.locator(".previa ul").innerText())) return "a prévia não traz a frase do texto";
    await p.locator(".previa .v-grande").click(); await p.waitForSelector("text=/criados? em/", { timeout: 20000 });
    const criados = (await total()) - antes;
    if (criados < 1) return "não criou";
    const sobra = await p.locator(".v-fichas button").allInnerTexts();
    if (sobra.length >= fichas.length) return "a palavra criada continua nova";
    await p.click(".v-ex button:has-text('Desfazer')"); await p.waitForSelector("text=Os cartões saíram", { timeout: 20000 });
    return (await total()) === antes ? "" : "o desfazer não tirou todos";
  });
  await item("revisão por tema tem fim", async () => {
    await abrir();
    await p.route("**/ritfer", async (r) => {
      const c = JSON.parse(r.request().postData() ?? "{}");
      if (c.m === "fila_escuta") return r.fulfill({ json: { cartoes: [1, 2].map((id) => ({ id, frente: `F${id}`, verso: `F${id}<hr id=answer>V${id}`, css: "" })) } });
      if (c.m === "buscar" && /tag:/.test(c.busca)) return r.fulfill({ json: { total: 2, itens: [], por: "cartao", inicio: 0 } });
      return r.continue();
    });
    await praticar("Revisão por tema"); await espera(900);
    await p.locator(".v-linhas button:not(:disabled)").first().click(); await espera(500);
    for (let k = 0; k < 2; k++) { await p.click("button:has-text('Mostrar resposta')"); await espera(500); await p.click("button:has-text('Lembrei')", { timeout: 2000 }); await espera(500); }
    return /cartões lembrados/.test(await p.locator(".v-ex").innerText()) ? "" : "não há fim";
  });
  await item("trilha volta aberta onde estava", async () => {
    await abrir();
    await irPara(p, "ler"); await p.locator("[role=radio], [role=tab], button", { hasText: /^Trilha$/ }).first().click();
    await p.waitForSelector(".trilha .licao"); await p.locator(".trilha .linha").nth(5).click(); await espera(500);
    const titulo = await p.locator(".licao h4").innerText();
    if (await p.locator(".escolher > summary").count()) { await p.locator(".escolher > summary").click(); await espera(300); }
    const passo = p.locator(".trilha .passos button").nth(1);
    await passo.scrollIntoViewIfNeeded();
    // a altura na hora do toque: para clicar, o próprio navegador de teste rola e tira o botão de trás da barra
    await p.evaluate(() => addEventListener("click", () => { window.__y = scrollY; }, { capture: true, once: true }));
    await passo.click(); const y = await p.evaluate(() => window.__y); await p.waitForSelector(".v-ex"); await espera(400);
    await p.locator(".v-ex header button, .v-ex .v-voltar").first().click(); await p.waitForSelector(".trilha .licao"); await espera(400);
    const t2 = await p.locator(".licao h4").innerText(), y2 = await p.evaluate(() => scrollY);
    return t2 !== titulo ? `voltou em "${t2}"` : Math.abs(y - y2) > 40 ? `a página estava em ${y} e voltou em ${y2}` : "";
  });
  await item("IA sem chave leva aos Ajustes", async () => {
    await abrir();
    await praticar("Conversar com a IA").catch(async () => { await p.locator(".ex", { hasText: /IA/ }).first().click(); });
    await p.click("button:has-text('Abrir Ajustes')"); await espera(500);
    return (await p.locator(".v-ajustes").count()) ? "" : "não abriu os Ajustes";
  });
  await item("nível de palavras: escolhido uma vez, vale nos outros exercícios", async () => {
    await abrir();
    await praticar("Ditado"); await p.locator(".v-ex .v-linhas button").nth(2).click(); await p.waitForSelector(".mesa");
    await abrirOutro("Tocar o que ouviu"); await p.locator(".v-ex .mesa, .v-ex .v-linhas button").first().waitFor(); await espera(300);
    return (await p.locator(".v-ex .mesa").count()) ? "" : "perguntou o nível de novo";
  });
  await item("montar a frase pelas teclas, e a peça posta sai", async () => {
    await abrir(() => localStorage.setItem("ritfer:nivel-palavras", "1"));
    await praticar("Tocar o que ouviu"); await espera(900);
    if (!(await p.locator(".banco").count())) await p.locator(".v-ex .v-linhas button").first().click();
    await p.waitForSelector(".banco .v-palavra"); await espera(300);
    await p.keyboard.press("1"); await espera(100);
    if ((await p.locator(".v-montada .v-palavra").count()) !== 1) return "a tecla 1 não pôs a primeira peça";
    await p.locator(".v-montada .v-palavra").click(); await espera(400);
    return (await p.locator(".v-montada .v-palavra").count()) ? "a peça posta não sai" : "";
  });
  await item("Travei: mostra um modelo e deixa tentar de novo", async () => {
    await abrir();
    await praticar("Falar sem modelo"); await p.locator(".v-linhas button").first().click(); await p.waitForSelector("button:has-text('Travei')");
    const antes = await p.locator(".v-ex .v-frase").first().innerText();
    await p.click("button:has-text('Travei')"); await espera(500);
    if ((await p.locator(".v-ex .v-frase").first().innerText()) !== antes) return "pulou para outra pergunta";
    if (!/Um jeito de responder:\s+\S+/.test(await p.locator(".v-ex").innerText())) return "não mostra um modelo";
    return (await p.locator("button:has-text('Tentar de novo')").count()) ? "" : "não deixa tentar de novo";
  });
  // com a tela a 125%, o papel de baixo aparece num fio em volta do cartão: depois de virar, ele tem de ser o do verso
  await item("cartão virado: o papel de baixo é da cor do verso", async () => {
    await abrir();
    await estudar([["Um", "1"], ["Dois", "2"]]);
    const cor = (s, v) => p.evaluate(([s, v]) => { const el = document.querySelector(s), x = document.createElement("i"); x.style.background = `var(${v})`; el.append(x); const r = [getComputedStyle(el).backgroundColor, getComputedStyle(x).backgroundColor]; x.remove(); return r; }, [s, v]);
    let [a, b] = await cor(".palco", "--frente"); if (a !== b) return `a pergunta não está no papel dela: ${a} e ${b}`;
    await p.locator(".mostrar").first().click(); await espera(900);
    [a, b] = await cor(".palco", "--verso"); if (a !== b) return `no estudo, sobra a cor de baixo: ${a} e ${b}`;
    await abrirOutro("Transformar e corrigir"); await p.locator(".v-ex .v-linhas button", { hasText: "Mais natural" }).click(); await p.waitForSelector(".mesa .v-ops button"); await espera(500);
    await p.locator(".mesa .v-ops button").first().click(); await p.waitForSelector(".mesa:not(.partida) .cartao.virado"); await espera(900);
    [a, b] = await cor(".cartao.virado", "--verso"); return a === b ? "" : `no exercício, sobra a cor de baixo: ${a} e ${b}`;
  });
  // Diálogos, Fala livre e Falar três vezes não tinham teclado nenhum: o computador obrigava a ir ao mouse
  await item("exercícios de falar: Espaço grava e para, Enter segue", async () => {
    await abrir();
    const espaco = async () => { await p.evaluate(() => document.activeElement?.blur()); await p.keyboard.press("Space"); }, soltar = () => p.evaluate(() => document.activeElement?.blur());
    for (const nome of ["Falar sem modelo", "Falar três vezes", "Diálogos"]) {
      if (nome === "Falar sem modelo") await praticar(nome); else await abrirOutro(nome);
      if (nome !== "Falar três vezes") { await p.locator(".v-ex .v-linhas button").first().click(); await espera(400); }
      if (nome === "Diálogos") { await p.locator(".v-ex [role=tab]", { hasText: "Falar" }).click(); await p.waitForSelector(".v-ex [data-enter]:visible", { timeout: 30000 }); }
      // o WebKit do Playwright não tem microfone: ali não há o que gravar, e o Enter é o que vale
      const grava = MOTOR === "chromium" || (await p.locator(".v-ex .v-grava").count()) > 0;
      if (grava) { await p.waitForSelector(".v-ex .v-grava"); await espaco();
      if (!(await p.waitForSelector(".v-ex .v-parar", { timeout: 5000 }).then(() => true, () => false))) return `${nome}: o Espaço não grava`;
      await espera(500); await espaco();
      if (!(await p.waitForSelector(".v-ex .v-parar", { state: "detached", timeout: 5000 }).then(() => true, () => false))) return `${nome}: o Espaço não para`; }
      if (nome === "Falar três vezes") continue;
      const antes = await p.locator(".v-ex").innerText(); await espera(300); await soltar(); await p.keyboard.press("Enter"); await espera(700);
      if ((await p.locator(".v-ex").innerText()) === antes) return `${nome}: o Enter não segue`;
    }
  });
  await item("gravação que não coube avisa", async () => {
    await abrir(() => { const add = IDBObjectStore.prototype.add, put = IDBObjectStore.prototype.put; const nega = (f) => function (...a) { if (this.name === "gravacoes") throw new DOMException("cheio", "QuotaExceededError"); return f.apply(this, a); }; IDBObjectStore.prototype.add = nega(add); IDBObjectStore.prototype.put = nega(put); });
    await praticar("Falar sem modelo"); await p.locator(".v-linhas button").first().click();
    await p.click("[aria-label='Gravar a resposta']"); await espera(900); await p.click("[aria-label='Parar a gravação']"); await espera(900);
    return (await p.locator(".v-ex [role=alert]").count()) ? "" : "calou";
  });
  await item("texto digitado na lição volta depois de fechar", async () => {
    await abrir();
    await praticar("Lição do seu material"); await p.fill("textarea", "The old lighthouse was empty."); await espera(900);
    await abrirOutro("Lição do seu material");
    return (await p.inputValue("textarea")) === "The old lighthouse was empty." ? "" : "o texto se perdeu";
  });
  await item("legendas coladas: Repetir repete a fala tocada, e a legenda volta", async () => {
    await abrir();
    const taxa = 8000, n = taxa * 6, wav = Buffer.alloc(44 + n * 2);
    wav.write("RIFF", 0); wav.writeUInt32LE(36 + n * 2, 4); wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(taxa, 24); wav.writeUInt32LE(taxa * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(n * 2, 40);
    const srt = "1\n00:00:00,000 --> 00:00:01,000\nFirst line here.\n\n2\n00:00:01,000 --> 00:00:02,000\nSecond line here.\n\n3\n00:00:02,000 --> 00:00:03,000\nThird line here.\n";
    await praticar("Vídeo com legenda");
    await p.locator(".v-ex input[type=file]").nth(0).setInputFiles({ name: "a.wav", mimeType: "audio/wav", buffer: wav });
    await p.locator(".v-ex input[type=file]").nth(1).setInputFiles({ name: "a.srt", mimeType: "text/plain", buffer: Buffer.from(srt) });
    await p.click("[aria-label='Tocar a fala 1']"); await espera(2200);
    const texto = await p.locator("[aria-current=true], .atual").first().innerText().catch(() => "");
    const onde = await p.evaluate(() => { const m = document.querySelector("video, audio"); window.__s = []; const d = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "currentTime"); Object.defineProperty(m, "currentTime", { get() { return d.get.call(this); }, set(v) { window.__s.push(v); d.set.call(this, v); } }); return d.get.call(m); });
    await p.keyboard.press("r"); await espera(300);
    const foi = await p.evaluate(() => window.__s[0]);
    if (!(foi < 0.5)) return `a fala 1 parou em ${onde.toFixed(2)} s, e Repetir foi para ${foi} s (${texto.slice(0, 30)})`;
    await espera(1500); await abrirOutro("Vídeo com legenda"); await espera(500);
    return /3 falas/.test(await p.locator(".v-ex").innerText()) ? "" : "esqueceu a legenda";
  });
  await item("Ouvir: conta cartões, cala a fonética e a definição, avisa sem voz", async () => {
    await abrir(() => {
      localStorage.setItem("ritfer:escuta", JSON.stringify({ graduado: true, pausaBase: 0 }));
      window.__ditas = [];
      const vozes = window.__semVoz ? [] : [{ lang: "en-US", name: "en", default: true, localService: true, voiceURI: "en" }, { lang: "pt-BR", name: "pt", default: false, localService: true, voiceURI: "pt" }];
      speechSynthesis.getVoices = () => vozes;
      window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } addEventListener(n, f) { this["on" + n] = f; } };
      speechSynthesis.speak = (u) => { window.__ditas.push([u.lang ?? u.voice?.lang, u.text]); setTimeout(() => { u.onstart?.({}); u.onend?.({}); }, 5); };
    });
    // a voz segue a língua do baralho: o cartão vem do baralho de inglês da demonstração
    const plano = (bs) => bs.flatMap((x) => [x, ...plano(x.filhos)]), ingles = plano((await pedir({ m: "baralhos" })).baralhos).find((x) => x.nome === "Frases").id;
    await p.route("**/ritfer", async (r) => (JSON.parse(r.request().postData() ?? "{}").m === "fila_escuta"
      ? r.fulfill({ json: { cartoes: [{ id: 1, baralho: ingles, frente: "The <b>crocodile</b> slept near the river.", verso: "The <b>crocodile</b> slept near the river.<hr id=answer><b>crocodile</b> /ˈkɹɒkədaɪl/<br>(a large reptile that lives in water) crocodilo", css: "" }] } }) : r.continue()));
    await p.evaluate(() => { location.hash = ""; });
    await p.locator("button", { hasText: /^Ouvir/ }).first().click(); await p.waitForSelector(".escuta .v-grava"); await espera(500);
    const n = await p.locator(".escuta .n").innerText();
    if (n !== "1 de 1") return `com um cartão, diz "${n}"`;
    await p.click(".escuta .v-grava"); await espera(3500);
    const d = await p.evaluate(() => window.__ditas);
    if (!d.some(([l, t]) => /^pt/.test(l) && /crocodilo/.test(t))) return `não leu a tradução em português: ${JSON.stringify(d).slice(0, 160)}`;
    if (d.some(([, t]) => /ɹ|reptile/.test(t))) return `leu a fonética ou a definição: ${JSON.stringify(d).slice(0, 200)}`;
    return "";
  });
  await item("Ouvir: teclado, e no computador a fila ao lado", async () => {
    await abrir(() => { localStorage.removeItem("ritfer:escuta"); speechSynthesis.speak = () => {}; });
    await p.route("**/ritfer", async (r) => (JSON.parse(r.request().postData() ?? "{}").m === "fila_escuta"
      ? r.fulfill({ json: { cartoes: Array.from({ length: 40 }, (_, k) => ({ id: k + 1, frente: `Pergunta ${k + 1}`, verso: `Pergunta ${k + 1}<hr id=answer>Resposta ${k + 1}`, css: "" })) } }) : r.fallback()));
    await p.evaluate(() => { location.hash = ""; });
    await p.locator("button", { hasText: /^Ouvir/ }).first().click(); await p.waitForSelector(".escuta .v-grava"); await espera(500);
    const conta = () => p.locator(".escuta .n").innerText(), botao = () => p.locator(".escuta .v-grava").getAttribute("aria-label");
    await p.evaluate(() => document.activeElement?.blur()); await p.keyboard.press("Space"); await espera(200); if (await botao() !== "Pausar") return "o espaço não começou";
    await p.keyboard.press("Space"); await espera(200); if (await botao() === "Pausar") return "o espaço não pausou";
    for (let k = 0; k < 20; k++) await p.keyboard.press("ArrowRight"); await espera(300); if (await conta() !== "21 de 40") return `20 setas deram "${await conta()}"`;
    await p.keyboard.press("m"); await espera(200); if (!/Marcado para rever/.test(await p.locator(".escuta").innerText())) return "M não marcou";
    const largo = p.viewportSize().width >= 1100, fila = p.locator(".na-fila button"); if ((await fila.count()) !== (largo ? 40 : 0)) return `fila com ${await fila.count()} linhas`;
    if (!largo) return "";
    const m = await p.evaluate(() => { const l = document.querySelector(".na-fila ol").getBoundingClientRect(), a = document.querySelector(".na-fila [aria-current]").getBoundingClientRect(); return { dentro: a.top >= l.top - 1 && a.bottom <= l.bottom + 1, rola: document.documentElement.scrollHeight - innerHeight }; });
    if (!m.dentro || m.rola > 0) return `a vez fora da vista ou página rolando: ${JSON.stringify(m)}`;
    await fila.nth(2).click(); await espera(300); return (await conta()) === "3 de 40" ? "" : `o clique na fila deu "${await conta()}"`;
  });
  await item("sem clarão ao tocar", async () => {
    await abrir();
    const c = await p.evaluate(() => getComputedStyle(document.querySelector("button")).webkitTapHighlightColor);
    return /, 0\)$|transparent/.test(c) ? "" : c;
  });
  await item("fim do exercício oferece o próximo passo", async () => {
    await abrir();
    await irPara(p, "ler"); await p.locator("[role=radio], [role=tab], button", { hasText: /^Trilha$/ }).first().click();
    // o passo de falar tem uma pergunta só: "Consegui" já leva ao fim
    await p.waitForSelector(".trilha .licao"); await espera(400);
    if (await p.locator(".escolher > summary").count()) { await p.locator(".escolher > summary").click(); await espera(300); }
    await p.locator(".trilha .passos button", { has: p.locator("b[lang=en]") }).first().click(); await p.waitForSelector(".v-ex"); await espera(500);
    await p.locator("button", { hasText: /^Consegui/ }).click(); await espera(1500);
    return (await p.locator("text=/Próximo passo:/").count()) ? "" : "não oferece";
  });
  await item("primeiro dia: nenhum prazo inventado na sugestão", async () => {
    await abrir();
    // a mesma conta que o Hoje e o Praticar mostram, sem nada feito
    await irPara(p, "ler"); await p.getByRole("tab", { name: "Praticar" }).click(); await p.locator(".praticar .ex").first().waitFor({ state: "attached", timeout: 30000 });
    const r = await p.evaluate(async () => (await import("/src/lib/pratica/catalogo.ts")).recomendacaoAgora(true));
    return !r?.motivo ? "sem sugestão" : /há \d|semana|%/.test(r.motivo) ? `${r.c.titulo}: ${r.motivo}` : "";
  });
  await item("contraste: o assunto só depois da resposta, com a tradução", async () => {
    await abrir();
    await praticar("Contrastes para brasileiros"); await p.locator(".v-ex .v-grande, .v-ex .v-destaque").first().click(); await p.waitForSelector(".mesa .v-ops button"); await espera(500);
    const temas = pacote("en").ler("pratica").contrastes.map((x) => x.titulo);
    const antes = await p.locator(".mesa").innerText(), dado = temas.find((t) => antes.toLowerCase().includes(t.toLowerCase()));
    if (dado) return `o cartão entrega o assunto: ${dado}`;
    let lotes = 0; await nosLotes((r) => { lotes++; return r.continue(); });
    await p.locator(".mesa .v-ops button").first().click(); await espera(900);
    if (!lotes) return "a frase certa não foi dita";
    if (!(await p.getByRole("button", { name: "Ouvir a frase" }).count())) return "sem o botão de ouvir de novo";
    return (await p.locator(".mesa .v-traducao").count()) ? "" : "sem tradução depois da resposta";
  });
  // Em 24/12/2026 a chave da gravação estava no lugar de uma das duas frases: a escolha era entre uma frase e um código.
  await item("mais natural: as duas frases por extenso, e a certa dita depois", async () => {
    await abrir();
    let lotes = 0; await nosLotes((r) => { lotes++; return r.continue(); });
    await praticar("Transformar e corrigir"); await p.locator(".v-ex .v-linhas button", { hasText: "Mais natural" }).click(); await p.waitForSelector(".mesa .v-ops button"); await espera(500);
    const ops = await p.locator(".mesa .v-ops button").evaluateAll((l) => l.map((b) => [...b.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join("").trim()));
    if (ops.length !== 2 || ops.some((t) => !/^\S+(\s+\S+)+$/.test(t))) return `opção que não é frase: ${JSON.stringify(ops)}`;
    if (lotes) return "o som veio antes da resposta e entrega a certa";
    await p.keyboard.press("1"); await espera(900);
    if (!lotes) return "a frase certa não foi dita";
    if (!(await p.getByRole("button", { name: "Ouvir a frase" }).count())) return "sem o botão de ouvir de novo";
    await p.keyboard.press("Enter"); await espera(600);
    const de = await p.locator(".mesa .v-ops button").evaluateAll((l) => l.map((b) => b.innerText).join()), foco = await p.evaluate(() => document.activeElement?.outerHTML.slice(0, 80));
    return de && !de.includes(ops[0]) ? "" : `o Enter não seguiu para a próxima (foco em ${foco})`;
  });
  await item("diálogo, Montar: a fala fora da vez aparece na hora e sai", async () => {
    await abrir();
    await praticar("Diálogos"); await p.locator(".v-ex .v-linhas button, .v-ex .v-destaque").first().click(); await espera(500);
    await p.locator("[role=tab]", { hasText: "Montar" }).click(); await p.waitForSelector(".v-ops button");
    for (let k = 0; k < 12 && !(await p.locator(".conversa .fora").count()); k++) { await espera(420); await p.locator(".v-ops button").last().click(); await espera(120); }
    if (!(await p.locator(".conversa .fora").count())) return "não marca a fala fora da vez";
    const n = await p.locator(".conversa li").count(); await espera(420);
    await p.locator(".conversa .fora").click(); await espera(200);
    return (await p.locator(".conversa li").count()) === n - 1 ? "" : "a fala posta não sai";
  });
  await item("correção do ditado: want fica embaixo de wanted", async () => {
    await abrir();
    const ops = await p.evaluate(async () => (await (await import("/src/lib/pratica/comparar.ts")).comparar("I wanted to ask you about something", "I want ask you")).ops);
    const w = ops.find((o) => o.esperado === "wanted"), to = ops.find((o) => o.esperado === "to");
    return w?.digitado === "want" && to?.tipo === "falta" ? "" : JSON.stringify([w, to]);
  });
  await item("história: tocar na palavra diz o que é", async () => {
    await abrir();
    await praticar("Histórias com perguntas"); await p.locator(".v-ex .v-destaque").click(); await p.waitForSelector(".tocador"); await espera(900);
    const onde = await p.evaluate(() => {
      for (const no of (function* () { const w = document.createTreeWalker(document.querySelector(".tocador"), 4); while (w.nextNode()) yield w.currentNode; })()) {
        const m = /\b(house|day|went|people|good|time|home|small|friend|water|big|old|new|morning|work)\b/.exec(no.textContent); if (!m) continue;
        const r = document.createRange(); r.setStart(no, m.index); r.setEnd(no, m.index + m[0].length); no.parentElement.scrollIntoView({ block: "center" });
        const c = r.getBoundingClientRect(); return { x: c.x + c.width / 2, y: c.y + c.height / 2, w: m[0] };
      }
    });
    if (!onde) return "nenhuma palavra comum no texto";
    await p.mouse.click(onde.x, onde.y);
    // a palavra aparece na hora; a tradução, quando o dicionário abrir (a máquina do teste pode estar lenta)
    const naHora = await p.waitForSelector(".sentido", { timeout: 1000 }).then(() => true, () => false);
    if (!naHora) return `${onde.w}: o toque não respondeu em 1 s`;
    await p.waitForFunction(() => /:/.test(document.querySelector(".sentido span")?.textContent ?? ""), null, { timeout: 15000 }).catch(() => {});
    const t = await p.locator(".sentido").innerText({ timeout: 1500 }).catch(() => "");
    return t.startsWith(`${onde.w}:`) && !/não está/.test(t) ? "" : `${onde.w}: nada aparece ${t}`;
  });
  await p?.context().close();
}
await b.close();
// os baralhos dos testes saem (num núcleo que ainda não exclui baralho, saem as notas)
for (const nome of nomesCriados) {
  const { baralhos } = await pedir({ m: "baralhos" }).catch(() => ({ baralhos: [] }));
  const d = baralhos.find((x) => x.nome === nome);
  if (!d) continue;
  const r = await pedir({ m: "buscar", busca: `deck:"${nome}"`, limite: 200 }).catch(() => ({ itens: [] }));
  if (r.itens.length) await pedir({ m: "notas_excluir", card_ids: r.itens.map((i) => i.id) }).catch(() => {});
  await pedir({ m: "baralho_excluir", deck_ids: [d.id] }).catch(() => {});
}
console.log(falhas ? `${falhas} de ${feitos} falharam` : `${feitos} passaram`);
process.exit(falhas ? 1 : 0);
