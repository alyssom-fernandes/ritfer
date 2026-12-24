// Ritfer: leitor, teste de palavras, Progresso, Ajustes (IA) e Ajuda, pela interface.
// Uso: node tools/regressao-leitura.mjs [URL do app de desenvolvimento]
//   RITFER_LARGURAS=390 roda só o celular; RITFER_SO="L1|T31" roda só os itens com esse código;
//   RITFER_FOTOS=pasta guarda a tela de cada item.
// O que muda a coleção (marcas, cartões) é respondido aqui mesmo, sem chegar ao núcleo: o roteiro
// não deixa nada nos dados e o resultado não depende de quem mais estiver usando o servidor.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { irPara } from "./ir.mjs";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { motor, MOTOR } from "./motor.mjs";
import { pacote } from "./pacote-no-teste.mjs";

const URL0 = (process.argv[2] ?? "http://127.0.0.1:5173").replace(/\/$/, "");
const FOTOS = process.env.RITFER_FOTOS, SO = process.env.RITFER_SO ? new RegExp(process.env.RITFER_SO) : null;
if (FOTOS) mkdirSync(FOTOS, { recursive: true });
const EN = pacote("en"), DIC = EN.ler("dicionario");
const TEXTOS = [...EN.ler("textos"), ...EN.ler("livres")];
const LONGO = TEXTOS.find((t) => t.nivel === "B1" && t.n > 350 && t.n < 700);
const DIA = 86_400_000;

// as telas do Anki têm outra origem no desenvolvimento; no PWA é a mesma. Sem a barreira, o
// roteiro exercita aqui o mesmo caminho do PWA
const b = await motor.launch(MOTOR === "chromium" ? { args: ["--disable-web-security", "--disable-site-isolation-trials"] } : {});
let falhas = 0, feitos = 0;
const LARGURAS = [[390, 844], [1280, 720], [1536, 864]].filter(([w]) => (process.env.RITFER_LARGURAS ?? "390,1280").split(",").includes(String(w)));

/** uma pessoa: o que o núcleo responde sobre ela; o que não estiver aqui vai ao núcleo de verdade */
const NOVA = { notas_estudo: { tipos: [], notas: [] }, config_ler: { valor: null } };
const REL = (carga) => ({ retencao: [{ dias: 30, revisoes: 0, acertos: 0 }], por_hora: [], por_nota: { de_novo: 0, dificil: 0, bom: 0, facil: 0 }, tempo_por_dia: [],
  novos_primeira_semana: { novos: 0, sem_erro: 0 }, problemas: [], carga, maduros: [], total_revisoes: 0 });

for (const [w, h] of LARGURAS) {
  const celular = w < 720;
  async function abrir(respostas = {}, { marcas = [], guardado = {} } = {}) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: celular, isMobile: celular && MOTOR === "chromium", reducedMotion: "reduce", colorScheme: process.env.RITFER_TEMA ?? "dark" });
    await ctx.addInitScript((g) => { for (const [k, v] of Object.entries(g)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); },
      { "ritfer:guia-visto": "1", "ritfer:objetivo": JSON.stringify({ foco: "tudo", nome: "Teste", minutos: 10 }), ...guardado });
    const p = await ctx.newPage(); p.setDefaultTimeout(9000);
    const erros = [], pedidos = []; p.on("pageerror", (e) => erros.push(e.message));
    await p.route(`${URL0}/ritfer`, async (rota) => {
      const q = rota.request().postDataJSON(); pedidos.push(q);
      const dar = (x) => rota.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(x) });
      if (q.m === "marcas_ler") return dar({ linhas: marcas });
      if (q.m === "marcas_gravar") { marcas.push(...q.linhas); return dar({ ok: true }); }
      const r = respostas[q.m];
      if (r !== undefined) { const x = typeof r === "function" ? await r(q) : r; if (x !== undefined) return dar(x); }
      if (/gravar|criar|excluir|plano_|novos_hoje/.test(q.m)) return dar({ ok: true });
      // a coleção de teste envelhece: aqui a pessoa estudou ontem, para o Hoje abrir sempre igual
      if (q.m === "resumo") { const x = await rota.fetch().then((y) => y.json()).catch(() => null); return x ? dar({ ...x, dias_sem_estudar: 0 }).catch(() => {}) : undefined; }
      return rota.continue();
    });
    await p.goto(`${URL0}/#sem-guia`, { timeout: 40000 });
    await p.waitForSelector("[data-tela=baralhos]:visible", { timeout: 40000 });
    return { ctx, p, erros, marcas, pedidos };
  }
  const irLer = async (p) => { await irPara(p, "ler"); await p.getByRole("tab", { name: "Ler" }).click(); };
  const irProgresso = (p) => p.click("[data-tela=relatorios]:visible");
  // a primeira visita de cada pessoa baixa o pacote da língua
  const pronto = (p) => p.waitForSelector(".textos .texto", { timeout: 30000 });
  const corpo = async (p) => (await p.locator("main").first().innerText()).replace(/\s+/g, " ");
  const abrirLongo = async (p) => {
    await p.getByRole("radio", { name: "Todos", exact: true }).click(); await p.fill(".procura .v-busca", LONGO.titulo);
    await p.locator(".textos .texto").first().click(); await p.waitForSelector(".leitor .palavra"); await p.waitForTimeout(400);
  };
  const item = async (nome, fn, ...args) => {
    if (SO && !SO.test(nome)) return;
    feitos++; let s;
    try {
      s = await abrir(...args);
      const r = await fn(s.p, s);
      if (FOTOS) await s.p.screenshot({ path: join(FOTOS, `${nome.split(" ")[0]}-${nome.replace(/[^\p{L}\d]+/gu, "-").slice(0, 40)}-${w}.png`) }).catch(() => {});
      if (r) throw new Error(r);
      if (s.erros.length) throw new Error(`erro de script: ${s.erros[0]}`);
      console.log(`ok     ${w} ${nome}`);
    } catch (e) {
      falhas++; console.log(`FALHOU ${w} ${nome}: ${String(e.message ?? e).split("\n").slice(0, 3).join(" ").slice(0, 330)}`);
    } finally { await s?.ctx.close(); }
  };

  // ------------------------------------------------------------------ leitor
  await item("L1 a palavra tocada continua à vista, fora do painel", async (p) => {
    await irLer(p); await pronto(p); await abrirLongo(p);
    const n = await p.locator(".palavra").count(), ruins = [];
    for (const [parte, alto] of [[0.15, 0.3], [0.4, 0.5], [0.6, 0.86], [0.8, 0.12], [0.995, 0.7]]) {
      const i = Math.floor((n - 1) * parte), pal = p.locator(".palavra").nth(i);
      const teto = celular ? h - 90 : h;
      await pal.evaluate((el, y) => scrollBy({ top: el.getBoundingClientRect().top - y, behavior: "instant" }), Math.min(alto * h, teto - 40)); await p.waitForTimeout(120);
      const a = await pal.boundingBox(); await p.mouse.click(a.x + a.width / 2, a.y + a.height / 2);
      await p.waitForSelector(".palavra-painel"); await p.waitForTimeout(700);
      const d = await pal.boundingBox(), pn = await p.locator(".palavra-painel").boundingBox(), cab = await p.locator(".cab").boundingBox();
      const tapada = d.y + d.height > pn.y && d.y < pn.y + pn.height && d.x + d.width > pn.x && d.x < pn.x + pn.width;
      if (d.y < cab.y + cab.height - 1 || d.y + d.height > h || tapada) ruins.push(`palavra ${i}: ${Math.round(a.y)} para ${Math.round(d.y)}${tapada ? " (atrás do painel)" : ""}`);
      if (!celular && Math.abs(d.x - a.x) > 2) ruins.push(`palavra ${i} pulou ${Math.round(d.x - a.x)} px de lado`);
      await p.getByRole("button", { name: "Fechar", exact: true }).click(); await p.waitForTimeout(150);
    }
    return ruins.join("; ");
  }, NOVA);
  await item("T20 o tocador continua à mão com a palavra aberta", async (p) => {
    await irLer(p); await pronto(p); await abrirLongo(p);
    const quem = p.locator(".toca .tocador"); await quem.evaluate((el) => (el.dataset.mesmo = "1"));
    await p.locator(".palavra").nth(12).click(); await p.waitForSelector(".palavra-painel"); await p.waitForTimeout(400);
    if (!(await quem.count()) || !(await quem.isVisible())) return "o tocador saiu da tela";
    if ((await quem.getAttribute("data-mesmo")) !== "1") return "o tocador foi refeito: o áudio para no meio";
    // os dois no mesmo instante: sem voz no aparelho, o tocador vira um aviso, de outra altura
    const [t, pn] = await p.evaluate(() => [".toca .tocador", ".palavra-painel"].map((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { y: r.y, height: r.height }; }));
    if (t.y + t.height > h + 1 || t.y < pn.y + pn.height - 1) return `o tocador não está embaixo do painel (${Math.round(t.y)})`;
    return "";
  }, NOVA);
  await item("T20 sem conhecer a pessoa, o nível no lugar da porcentagem", async (p) => {
    await irLer(p); await pronto(p); let t = await corpo(p);
    if (/\d+% conhecido/.test(t)) return `a lista diz "${t.match(/\d+% conhecido/)[0]}"`;
    if (!/iniciante|básico/i.test(t)) return "a lista não diz o que é o nível";
    await abrirLongo(p); t = await corpo(p);
    return /Você conhece \d+%/.test(t) ? "o leitor diz a porcentagem" : /B1/.test(t) ? "" : "o leitor não diz o nível";
  }, NOVA);
  await item("T20 com o teste feito, a porcentagem aparece", async (p) => {
    await irLer(p); await pronto(p); return /\d+% conhecido/.test(await corpo(p)) ? "" : "sem a porcentagem";
  }, NOVA, { marcas: [{ t: "semente", faixa: 3000, em: Date.now() - DIA }] });
  await item("T21 a lista chega pronta: sem 'nenhum texto' e sem empurrão", async (p) => {
    await p.route("**/pacotes/en/*.bin", async (r) => { await new Promise((ok) => setTimeout(ok, 900)); await r.continue(); });
    await p.evaluate(() => {
      window.__visto = { vazio: false, ys: new Set(), quando: 0 };
      const ver = () => { const v = window.__visto; if (/Nenhum texto com esse filtro/.test(document.body.innerText)) v.vazio = true; const l = document.querySelector(".textos .texto, .v-niveis"); if (l && l.getClientRects().length) v.ys.add(Math.round(l.getBoundingClientRect().top + scrollY)); requestAnimationFrame(ver); }; ver();
    });
    await irLer(p); await p.waitForTimeout(300);
    const espera = await corpo(p); await pronto(p); await p.waitForTimeout(900);
    const v = await p.evaluate(() => ({ vazio: window.__visto.vazio, ys: [...window.__visto.ys] }));
    if (v.vazio) return "disse que não há texto enquanto carregava";
    if (v.ys.length > 1) return `a lista mudou de lugar: ${v.ys.join(", ")}`;
    return /Carregando|Trazendo|Baixando/i.test(espera) ? "" : "não diz que está carregando";
  }, NOVA);
  const cria = { nota_idioma_criar: { note_id: 1, deck_id: 5, cartoes: 4, esperando: 3 }, nota_criar: { note_id: 1, deck_id: 5 } };
  const baralhos = (novos, revisao = 0) => ({ atual: 5, baralhos: [{ id: 5, nome: "Ritfer", novos, aprendizado: 0, revisao, total: 30, filtrado: false, recolhido: false, filhos: [{ id: 6, nome: "Fábrica", novos, aprendizado: 0, revisao: 0, total: 30, filtrado: false, recolhido: false, filhos: [] }] }], voltas: {} });
  const guardar = async (p) => {
    await irLer(p); await pronto(p); await abrirLongo(p);
    for (let i = 5; i < 60; i++) { await p.locator(".palavra").nth(i).click(); await p.waitForSelector(".palavra-painel"); if (await p.getByRole("button", { name: "Criar o cartão" }).count()) break; }
    await p.getByRole("button", { name: "Criar o cartão" }).click(); await p.waitForSelector(".palavra-painel .feito"); await p.waitForTimeout(500);
    return (await p.locator(".palavra-painel").innerText()).replace(/\s+/g, " ");
  };
  await item("TECLAS as setas andam pelas palavras e o Enter guarda a que está aberta", async (p) => {
    await irLer(p); await pronto(p); await abrirLongo(p);
    const aberta = () => p.locator(".palavra-painel strong").first().innerText(), marcada = () => p.evaluate(() => [...document.querySelectorAll(".corpo .palavra")].findIndex((x) => x.classList.contains("atual")));
    await p.keyboard.press("ArrowRight"); await p.waitForSelector(".palavra-painel"); const a = await marcada();
    await p.keyboard.press("ArrowRight"); await p.waitForTimeout(300); if (await marcada() !== a + 1) return `a seta foi de ${a} para ${await marcada()}`;
    await p.keyboard.press("ArrowLeft"); await p.waitForTimeout(300); if (await marcada() !== a) return "a seta para trás não voltou";
    for (let i = 0; i < 60 && !(await p.getByRole("button", { name: "Criar o cartão" }).count()); i++) { await p.keyboard.press("ArrowRight"); await p.waitForTimeout(80); }
    const w = await aberta(); await p.keyboard.press("Enter"); await p.waitForSelector(".palavra-painel .feito", { timeout: 5000 });
    if (await aberta() !== w) return "o Enter trocou de palavra";
    const painel = await p.locator(".palavra-painel").innerText(); if (/Ver depois|Já sei|cartão que você estuda/.test(painel)) return `sobra no painel de quem já guardou: ${painel.replace(/\s+/g, " ")}`;
    await p.keyboard.press("Escape"); await p.waitForTimeout(400); return await p.locator(".palavra-painel").count() ? "o Esc não fechou a palavra" : "";
  }, { ...NOVA, ...cria, baralhos: baralhos(3), buscar: { total: 3, por: "cartao", itens: [] } });
  await item("T19 guardar a palavra diz quando ela volta", async (p) => {
    const t = await guardar(p);
    if (/::|Nota criada|reconhecer|baralho da/i.test(t)) return `linguagem de dentro do app: ${t.slice(0, 200)}`;
    return /Guardada\. Aparece no estudo de hoje\./.test(t) ? "" : `sem o aviso: ${t.slice(0, 200)}`;
  }, { ...NOVA, ...cria, baralhos: baralhos(3), buscar: { total: 3, por: "cartao", itens: [] } });
  await item("T19 com o limite de novos cheio, não promete hoje", async (p) => {
    const t = await guardar(p); return /estudo de hoje/.test(t) ? "promete hoje com 20 novos na frente" : /Guardada\. Entra nos próximos dias/.test(t) ? "" : `sem o aviso: ${t.slice(0, 200)}`;
  }, { ...NOVA, ...cria, baralhos: baralhos(2), buscar: { total: 23, por: "cartao", itens: [] } });
  await item("FIM do texto diz o que fazer depois", async (p) => {
    await irLer(p); await pronto(p); await abrirLongo(p);
    await p.getByRole("button", { name: "Terminei de ler" }).click(); const t = await corpo(p);
    if (!/Texto lido/.test(t)) return "não confirma";
    const prox = p.locator(".depois button"); if (!(await prox.count())) return "sem próximo passo";
    await prox.first().click(); await p.waitForTimeout(500);
    return (await p.locator(".leitor h1").innerText()) !== LONGO.titulo && (await p.evaluate(() => scrollY)) < 5 ? "" : "o próximo texto não abriu do começo";
  }, NOVA);
  await item("X3 o texto colado volta depois de sair", async (p) => {
    await irLer(p); await pronto(p); await p.getByRole("button", { name: /Colar e ler/ }).click();
    const campo = p.locator("textarea"); await campo.waitFor(); await campo.fill("The cat sat near the old lamp."); await p.waitForTimeout(400);
    await p.reload(); await p.waitForSelector("[data-tela=baralhos]:visible"); await irLer(p); await pronto(p); await p.getByRole("button", { name: /Colar e ler/ }).click(); await campo.waitFor();
    if ((await campo.inputValue()) !== "The cat sat near the old lamp.") return "o texto se perdeu";
    await p.getByRole("button", { name: "Descartar" }).click(); return (await campo.inputValue()) ? "não descartou" : "";
  }, NOVA);
  await item("X2 o voltar fecha a palavra e depois o texto", async (p) => {
    await irLer(p); await pronto(p); await abrirLongo(p); await p.locator(".palavra").nth(12).click(); await p.waitForSelector(".palavra-painel"); await p.waitForTimeout(200);
    await p.goBack(); await p.waitForTimeout(400); if (await p.locator(".palavra-painel").count()) return "a palavra ficou aberta"; if (!(await p.locator(".leitor").count())) return "saiu do texto de uma vez";
    await p.goBack(); await p.waitForTimeout(400); return (await p.locator(".textos .texto").count()) ? "" : "não voltou à lista";
  }, NOVA);

  // ------------------------------------------------------------------ teste de palavras
  const fazerTeste = async (p, quantas) => {
    await p.getByRole("button", { name: /Fazer o teste|teste de palavras/i }).first().click(); await p.waitForSelector(".v-fichas button");
    const fichas = p.locator(".v-fichas button"), lista = await fichas.allInnerTexts();
    const inventadas = lista.map((x) => x.trim()).filter((x) => !DIC[x.toLowerCase()]);
    let n = 0; for (let i = 0; i < lista.length && n < quantas; i++) if (!inventadas.includes(lista[i].trim())) { await fichas.nth(i).click(); n++; }
    return { lista, inventadas };
  };
  await item("L2 o resultado do teste fica na tela e o convite vira Refazer", async (p) => {
    await irLer(p); await pronto(p); await fazerTeste(p, 99); await p.locator(".pe button").click();
    await p.getByRole("button", { name: "Usar este resultado" }).click(); await pronto(p); await p.waitForTimeout(300);
    const olhar = async () => { const t = await corpo(p); return /Fazer o teste/.test(t) ? "voltou ao convite" : !/cerca de [\d.]+ palavras/.test(t) ? "não diz quantas palavras" : !/Textos (A1|A2|B1|B2) combinam/.test(t) ? "não diz o nível de texto" : !/Refazer/.test(t) ? "sem Refazer" : ""; };
    const r = await olhar(); if (r) return r;
    await p.reload(); await p.waitForSelector("[data-tela=baralhos]:visible"); await irLer(p); await pronto(p); const r2 = await olhar(); if (r2) return `depois de reabrir: ${r2}`;
    // o texto do convite é do nível que a própria tela disse combinar
    const nivel = (await corpo(p)).match(/Textos (A1|A2|B1|B2) combinam/)[1];
    await p.locator(".v-destaque").click(); await p.waitForSelector(".leitor .palavra");
    const no = (await corpo(p)).match(/Nível (A1|A2|B1|B2)/)?.[1] ?? "sem nível"; await p.goBack(); await pronto(p);
    return no === nivel ? "" : `diz que ${nivel} combina e convida para ${no}`;
  }, NOVA);
  await item("L2 quem não conhece nenhuma também tem resultado", async (p) => {
    await irLer(p); await pronto(p); await fazerTeste(p, 0); await p.locator(".pe button").click(); await p.getByRole("button", { name: "Usar este resultado" }).click(); await pronto(p);
    const t = await corpo(p); return /Fazer o teste/.test(t) ? "voltou ao convite" : /começando.*Textos A1 combinam/.test(t) ? "" : "sem o resultado";
  }, NOVA);
  await item("T22 no teste, só palavra de verdade (e as inventadas)", async (p) => {
    const F = EN.bruto("frases").split("\n").slice(1).map((l) => l.split("\t")[0] ?? "");
    const min = new Map(), mai = new Map();
    for (const f of F) for (const m of f.matchAll(/[A-Za-z]+/g)) { if (!m.index) continue; const k = m[0].toLowerCase(), q = m[0] === k ? min : mai; q.set(k, (q.get(k) ?? 0) + 1); }
    const D = DIC, ruins = new Set(); let inv = 0;
    await irLer(p); await pronto(p);
    for (let i = 0; i < 6; i++) {
      const { lista, inventadas } = await fazerTeste(p, 0); inv = Math.max(inv, inventadas.length);
      for (const x of lista.map((y) => y.trim())) if (!inventadas.includes(x) && ((min.get(x) ?? 0) < (mai.get(x) ?? 0) || !D[x]?.sentidos.some((s) => s.pt.length))) ruins.add(x);
      await p.locator(".v-voltar:visible").first().click(); await pronto(p);
    }
    return ruins.size ? `nomes ou palavras estrangeiras: ${[...ruins].slice(0, 12).join(", ")}` : inv >= 5 ? "" : `só ${inv} inventadas de controle`;
  }, NOVA);
  await item("T22 as palavras do dia não têm nome de gente nem de lugar", async (p) => {
    // as palavras vêm do pacote da língua, que a primeira visita baixa
    await irLer(p); await pronto(p);
    const r = await p.evaluate(async () => { const m = await import("/src/lib/idioma/palavrasDoDia.ts"), c = await import("/src/lib/idioma/conhecidas.ts"); await c.prepararLemas(); return (await m.escolher({ estado: () => "nova" }, 4000, new Set())).map((x) => x.lema); });
    const nomes = "tom mary martin david virginia joe maria daniel hen-not george illinois hong mani sam william jack paul einstein apollo jersey tina louis shanghai joseph oscar albert alaska richard sudan leo peter alexander chad gale draco jonah edward bob oliver caroline benjamin jacob".split(" ").filter((x) => r.includes(x));
    if (nomes.length) return `entram: ${nomes.join(", ")}`;
    return ["monday", "english", "american"].every((x) => r.includes(x)) ? "" : "tirou palavra útil (monday, english)";
  }, NOVA);

  // ------------------------------------------------------------------ Progresso
  const carga = [[0, 170], [1, 85], [2, 3], [3, 40], [5, 6]].map(([dia, cartoes]) => ({ dia, cartoes }));
  const resumo = { vencidos: 170, dias_sem_estudar: 0, media_ms_resposta: 8000, respostas_na_media: 500, cartoes: 800, dia_do_anki: 40, proximo_dia_ms: Date.now() + DIA / 2 };
  const tarde = (x) => async () => { await new Promise((ok) => setTimeout(ok, 250)); return x; };
  const comAtraso = { relatorios: REL(carga), resumo: tarde(resumo), historico: tarde({ dia_do_anki: 40, dias: [{ dias_atras: 0, revisoes: 60, ms: 480000 }] }), config_ler: tarde({ valor: null }),
    baralhos: tarde(baralhos(3, 167)), buscar: async (q) => ({ total: /due<0/.test(q.busca) ? 134 : /is:review.*due<=0/.test(q.busca) ? 167 : 0, por: "cartao", itens: [] }), notas_estudo: NOVA.notas_estudo };
  await item("T31 nenhum número muda nem sai do lugar na frente da pessoa", async (p) => {
    await p.evaluate(() => { window.__v = { n: new Set(), y: {} }; const ver = () => { const b0 = document.querySelector(".progresso .carga b"); if (b0) window.__v.n.add(b0.textContent); for (const x of document.querySelectorAll(".progresso h2, .progresso .mais-numeros")) { if (x.getClientRects().length) (window.__v.y[x.textContent.trim().slice(0, 24)] ??= new Set()).add(Math.round(x.getBoundingClientRect().top + scrollY)); } requestAnimationFrame(ver); }; ver(); });
    await irProgresso(p); await p.waitForSelector(".carga"); await p.waitForTimeout(2200);
    const v = await p.evaluate(() => ({ n: [...window.__v.n], y: Object.entries(window.__v.y).map(([k, s]) => [k, [...s]]) }));
    if (v.n.length !== 1) return `"hoje" mostrou ${v.n.join(" e depois ")}`;
    if (v.n[0] !== "170") return `"hoje" diz ${v.n[0]}, e há 170 para rever`;
    const pulou = v.y.filter(([, s]) => s.length > 1); if (pulou.length) return `mudou de lugar: ${pulou.map(([k, s]) => `${k} ${s.join(">")}`).join("; ")}`;
    return /3 novos e 167 para rever, 134 de dias anteriores/.test(await corpo(p)) ? "" : "não diz quantos ficaram para trás";
  }, comAtraso);
  await item("CARGA a altura da barra é proporcional", async (p) => {
    await irProgresso(p); await p.waitForSelector(".carga"); await p.waitForTimeout(900);
    const a = await p.locator(".carga .monte").evaluateAll((l) => l.map((x) => x.getBoundingClientRect().height));
    if (Math.abs(a[1] / a[0] - 0.5) > 0.03) return `85 de 170 tem ${Math.round((a[1] / a[0]) * 100)}% da altura`;
    if (Math.abs(a[3] / a[0] - 40 / 170) > 0.03) return `40 de 170 tem ${Math.round((a[3] / a[0]) * 100)}% da altura`;
    return a[2] >= 2 && a[2] < a[3] / 3 && a[4] === 0 ? "" : `3 cartões: ${a[2]} px; nenhum: ${a[4]} px`;
  }, comAtraso);
  const abrirPrecisao = async (p) => { await irProgresso(p); await p.locator(".mais-numeros button").click(); const d = p.locator(".secoes details", { hasText: "Precisão das datas" }); await d.locator("summary").click(); await p.waitForTimeout(900); return (await d.innerText()).replace(/\s+/g, " "); };
  const opc = (retencao) => ({ nome: "Ritfer", novos: 20, revisoes: 200, retencao, predefinicao: "Padrão", baralhos: 1, dias_sem_otimizar: null });
  await item("T32 com o FSRS desligado, diz o que é e como ligar", async (p, s) => {
    const t = await abrirPrecisao(p);
    if (s.pedidos.some((q) => q.m === "calibracao")) return "calculou o FSRS desligado";
    if (/Quanto o FSRS acerta|FSRS pede|de erro/.test(t)) return `fala como se estivesse ligado: ${t.slice(0, 160)}`;
    return /desligad[oa]/.test(t) && /Para ligar/.test(t) ? "" : `não explica: ${t.slice(0, 160)}`;
  }, { ...comAtraso, opcoes_ler: opc(null), calibracao: { erro: "histórico insuficiente" } });
  await item("T32 com o FSRS ligado, mostra a medida", async (p) => { const t = await abrirPrecisao(p); return /4,2%/.test(t) ? "" : `sem a medida: ${t.slice(0, 160)}`; },
    { ...comAtraso, opcoes_ler: opc(0.9), calibracao: { log_loss: 0.3, rmse: 0.042, otimizados: true, baralho: "Ritfer" } });
  await item("EXERCICIOS aparecem para quem só fez exercício", async (p) => {
    await p.evaluate(async () => { const m = await import("/src/lib/pratica/armazem.ts"); for (let i = 0; i < 12; i++) await m.registrar({ tipo: "contraste", item: `t${i}`, ok: i < 9 }); });
    await irProgresso(p); await p.waitForSelector(".progresso h2"); await p.waitForTimeout(500); const t = await corpo(p);
    if (!/12 exercícios/.test(t)) return "os 12 exercícios não aparecem";
    if (!/75%/.test(t)) return "sem o acerto (9 de 12)";
    return (await p.locator(".progresso .carga").count()) ? "sete zeros no lugar de um gráfico" : "";
  }, { ...comAtraso, relatorios: REL([]), resumo: { ...resumo, vencidos: 0 }, baralhos: baralhos(0), buscar: { total: 0, por: "cartao", itens: [] } });
  // as telas do Anki não estão no repositório (saem da instalação do Anki): sem elas, não há o que medir
  if (MOTOR === "chromium") await item("T10 os gráficos do Anki com a letra do app, em português, na coleção inteira", async (p) => {
    await irProgresso(p); await p.locator(".mais-numeros button").click();
    // em 1536 os dois toques caem no mesmo ponto, e lib/toqueDuplo.ts engole o segundo se vier em 350 ms
    await p.waitForTimeout(500); await p.locator("summary", { hasText: "Gráficos completos" }).click();
    await p.waitForSelector("iframe.pronto", { timeout: 25000 }); await p.waitForTimeout(2500);
    const q = p.frames().find((f) => /\/graphs/.test(f.url())); const letra = await p.evaluate(() => getComputedStyle(document.body).fontFamily.split(",")[0]);
    const r = await q.evaluate(() => ({ letras: [...new Set([...document.querySelectorAll("body, h1, label, td, button, svg text")].map((x) => getComputedStyle(x).fontFamily.split(",")[0]))], colecao: document.querySelectorAll(".range-box input[type=radio]")[1]?.checked, texto: document.body.innerText.replace(/[\u2068\u2069]/g, "") }));
    if (FOTOS) { await p.locator("iframe.pronto").evaluate((x) => x.scrollIntoView({ block: "start" })); await p.waitForTimeout(400); }
    if (!r.colecao) return "abre filtrado no baralho atual";
    if (r.letras.length !== 1 || r.letras[0] !== letra) return `letras: ${r.letras.join(", ")}; a do app é ${letra}`;
    const cru = ["foi estudada", "A Revisar amanhã", "Carga diária.:", "questões que você já", "N/A", "Rever a taxa", "s/card", "Contagem de repetições"].filter((x) => r.texto.includes(x));
    return cru.length ? `sem tradução boa: ${cru.join(", ")}` : /toda a coleção/i.test(r.texto) ? "" : "não diz que é a coleção inteira";
  }, { config_ler: { valor: null } });

  // a palavra sai do próprio texto: o acervo muda de uma versão para outra
  const FORMAS = EN.ler("formas"), CORPO = LONGO.paragrafos.flatMap((x) => x.f.map((y) => y[0])).join(" ");
  const NOVA_NO_TEXTO = (CORPO.match(/(?<![\w'’])[a-z]{5,}(?![\w'’])/g) ?? []).find((x) => DIC[x]?.sentidos?.some((y) => y.pt.length) && !FORMAS[x]);
  await item("D10 'já sei' não relê a coleção inteira", async (p, s) => {
    await irLer(p); await pronto(p); await abrirLongo(p); const quantas = () => s.pedidos.filter((q) => q.m === "notas_estudo").length;
    const nova = p.locator(".leitor .palavra.nova, .leitor .palavra").filter({ hasText: new RegExp(`^${NOVA_NO_TEXTO}$`) }).first(); await nova.click(); await p.waitForSelector(".palavra-painel");
    const antes = quantas(), cls = await nova.getAttribute("class"); await p.getByRole("button", { name: "Já sei" }).click(); await p.waitForTimeout(500);
    if (!s.marcas.some((m) => m.t === "ja_sei" && m.lema === NOVA_NO_TEXTO)) return "não gravou a marca";
    if (quantas() !== antes) return "releu as notas da coleção";
    return (await nova.getAttribute("class")) === cls ? "a palavra continua como nova no texto" : "";
  }, NOVA);

  // ------------------------------------------------------------------ Ajustes e Ajuda
  // 450 ms: o app engole um segundo toque no mesmo lugar em até 350 ms, e a máquina rápida chegava antes disso
  const irAjustes = async (p, q) => { await p.keyboard.press("Alt+4"); await p.waitForSelector(".menu .v-busca"); if (q) { await p.locator(".menu button", { hasText: q }).click(); await p.waitForTimeout(450); } };
  await item("T36 a chave da IA vem depois de uma linha e um link", async (p) => {
    await irAjustes(p, "Inteligência artificial"); const antes = await p.evaluate(() => { const c = document.querySelector("section[aria-labelledby=t-ia]"), i = c.querySelector("input"); const r = document.createRange(); r.setStart(c, 0); r.setEndBefore(i); return r.toString().trim().split(/\s+/).length; });
    if (antes > 25) return `${antes} palavras antes do campo`;
    return (await p.locator("section[aria-labelledby=t-ia] a[href*='console.groq.com']").count()) === 1 ? "" : "sem o link para criar a chave";
  }, NOVA);
  await item("P20 o exercício que pede a chave abre os Ajustes na seção dela", async (p) => {
    await irPara(p, "ler"); await p.getByRole("tab", { name: "Praticar" }).click();
    const gaveta = p.locator(".v-secoes details", { hasText: "Conversar com a IA" }); await gaveta.waitFor();
    if (!(await gaveta.evaluate((d) => d.open))) { await gaveta.locator("summary").click(); await p.waitForTimeout(400); }
    await p.locator("button.ex", { hasText: "Conversar com a IA" }).first().click(); await p.waitForTimeout(400);
    await p.getByRole("button", { name: "Abrir Ajustes" }).click();
    const campo = p.locator("section[aria-labelledby=t-ia] input");
    return (await campo.waitFor({ state: "visible", timeout: 3000 }).then(() => true, () => false)) ? "" : `abriu em: ${(await corpo(p)).slice(0, 120)}`;
  }, NOVA);
  await item("D7 o backup com a prática oferece cartões e palavras em separado", async (p, s) => {
    await irAjustes(p, "Dados e backups"); await p.locator(".abre-backup").first().click(); await p.getByRole("button", { name: "Restaurar", exact: true }).click();
    const c = p.getByLabel("Cartões", { exact: true }), q = p.getByLabel("Palavras e exercícios");
    if (!(await c.count()) || !(await q.count())) return "não oferece os dois";
    if (!(await c.isChecked()) || !(await q.isChecked())) return "não vem com os dois marcados";
    await c.uncheck(); await p.getByRole("button", { name: "Restaurar mesmo" }).click(); await p.getByText("já estavam aqui").waitFor();
    if (s.pedidos.some((x) => x.m === "backup_restaurar")) return "trocou a coleção sem pedir";
    return s.pedidos.some((x) => x.m === "backup_pratica_ler") ? "" : "não leu a prática do backup";
  }, { ...NOVA, backups: { itens: [{ nome: "backup-2026-12-20-10.00.00.colpkg", quando_ms: Date.now() - DIA, bytes: 5e6, pratica: true }], total_bytes: 5e6, limite: 30, teto_bytes: null },
    backup_restaurar: { backup_anterior: null }, backup_pratica_ler: { dados: null } });
  await item("T3 a Ajuda acha as dúvidas comuns", async (p) => {
    await p.evaluate(() => (document.querySelector("[data-tela=ajuda]") ?? [...document.querySelectorAll("button, a")].find((x) => x.textContent.trim() === "Ajuda"))?.click());
    await p.waitForSelector(".ajuda .v-busca"); const faltam = [];
    for (const q of ["atalho", "atalhos", "teclado", "desfazer", "prova", "novos por dia", "exportar", "tipo de nota", "limite", "planilha", "renomear", "limite novos"]) { await p.fill(".ajuda .v-busca", q); await p.waitForTimeout(120); if (!(await p.locator(".ajuda details:visible").count())) faltam.push(q); }
    if (faltam.length) return `nada para: ${faltam.join(", ")}`;
    await p.fill(".ajuda .v-busca", "teclado"); await p.waitForTimeout(150);
    return (await p.locator(".ajuda kbd").evaluateAll((l) => l.filter((x) => x.getClientRects().length).length)) ? "" : "não mostra as teclas";
  }, NOVA);
}
await b.close();
console.log(`${feitos - falhas} de ${feitos} passaram`);
process.exit(falhas ? 1 : 0);
