// Ritfer: Progresso, Ajustes, primeira abertura e Ajuda, usados pela interface: com pouco e com muito dado, só com o
// teclado e no toque. O que o núcleo responde sobre a pessoa vem daqui; nada é gravado na coleção de teste.
// Uso: node tools/regressao-progresso.mjs [URL do app de desenvolvimento]
//   RITFER_LARGURAS=390 roda só o celular (há 320, 375, 390, 800, 1280, 1536, 1920 e 2560); RITFER_SO="ajustes" roda
//   só os itens com esse texto no nome; RITFER_FOTOS=pasta guarda as telas; RITFER_TEMA=claro|escuro
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { capasCortadas, irPara } from "./ir.mjs";
import { motor, MOTOR } from "./motor.mjs";

const URL0 = (process.argv[2] ?? "http://127.0.0.1:5173").replace(/\/$/, ""), FOTOS = process.env.RITFER_FOTOS;
const SO = process.env.RITFER_SO ? new RegExp(process.env.RITFER_SO, "i") : null, TEMA = process.env.RITFER_TEMA ?? "escuro";
if (FOTOS) mkdirSync(FOTOS, { recursive: true });
const TAMANHOS = [[320, 568], [375, 667], [390, 844], [800, 1000], [1280, 720], [1536, 864], [1920, 1080], [2560, 1440]];
const LARGURAS = TAMANHOS.filter(([w]) => (process.env.RITFER_LARGURAS ?? "390,1280").split(",").includes(String(w)));
const DIA = 86_400_000, agora = Date.now();

// ------------------------------------------------------------------ as pessoas
const baralho = (id, nome, novos, revisao, total, filhos = []) => ({ id, nome, novos, aprendizado: 0, revisao, total, filhos, filtrado: false, recolhido: true, novos_segurados: 0, revisoes_seguradas: 0 });
const relatorio = (x = {}) => ({ retencao: [7, 30, 90, 365].map((dias) => ({ dias, revisoes: 0, acertos: 0 })), por_hora: Array.from({ length: 24 }, (_, hora) => ({ hora, revisoes: 0, acertos: 0 })),
  por_nota: { de_novo: 0, dificil: 0, bom: 0, facil: 0 }, tempo_por_dia: [], novos_primeira_semana: { novos: 0, sem_erro: 0 }, problemas: [], carga: [], maduros: [], total_revisoes: 0, ...x });
const resumo = (x = {}) => ({ vencidos: 0, dias_sem_estudar: 0, media_ms_resposta: 8000, respostas_na_media: 500, cartoes: 900, dia_do_anki: 400, proximo_dia_ms: agora + DIA / 2, ...x });
/** quantos cartões uma busca acha: a primeira regra que casa */
const buscar = (...regras) => (q) => ({ por: "cartao", itens: [], total: regras.find(([re]) => re.test(q.busca))?.[1] ?? 0 });
const comum = { notas_estudo: { tipos: [], notas: [] }, config_ler: { valor: null } };
const PERGUNTAS = ["Quem julga o presidente da República nos crimes comuns?", "Prazo do mandado de segurança", "I should have called you earlier.", "Qual nervo inerva o músculo deltoide?", "Quantos senadores cada estado elege, e por quantos anos?", "She used to live there.", "O que é repristinação?"];
/** quem estuda há um ano, três matérias */
const MUITO = { ...comum,
  relatorios: relatorio({
    retencao: [[7, 310, 270], [30, 1284, 1131], [90, 3900, 3420], [365, 14200, 12496]].map(([dias, revisoes, acertos]) => ({ dias, revisoes, acertos })),
    carga: [[0, 36], [1, 41], [2, 28], [3, 52], [4, 19], [5, 23], [6, 31], [9, 44], [14, 17], [20, 12]].map(([dia, cartoes]) => ({ dia, cartoes })),
    por_nota: { de_novo: 460, dificil: 120, bom: 3100, facil: 220 }, por_hora: Array.from({ length: 24 }, (_, hora) => ({ hora, revisoes: hora > 6 && hora < 23 ? 40 + hora * 5 : 0, acertos: hora > 6 && hora < 23 ? Math.round((40 + hora * 5) * (0.95 - hora / 200)) : 0 })),
    tempo_por_dia: Array.from({ length: 30 }, (_, d) => ({ dias_atras: d, ms: d % 6 === 5 ? 0 : (8 + ((d * 7) % 13)) * 60000 })), novos_primeira_semana: { novos: 240, sem_erro: 190 },
    problemas: PERGUNTAS.map((frente, i) => ({ card_id: 100 + i, lapsos: 9 - i, revisoes: 40 - i, frente, suspenso: i === 3, motivo: i > 4 ? "precoce" : "lapsos", erros_iniciais: 3 })),
    maduros: Array.from({ length: 40 }, (_, i) => ({ dia_ms: agora - (300 - i * 7) * DIA, total: 10 + i * 12 })), total_revisoes: 14200 }),
  resumo: resumo({ vencidos: 36 }),
  historico: { dia_do_anki: 400, dias: Array.from({ length: 330 }, (_, d) => ({ dias_atras: d, revisoes: d % 6 === 5 ? 0 : 20 + ((d * 37) % 60), ms: 480000 })).filter((d) => d.revisoes) },
  baralhos: { atual: 1, baralhos: [baralho(1, "Direito Constitucional", 5, 14, 620), baralho(2, "Inglês", 10, 18, 480), baralho(3, "Anatomia", 0, 4, 160)] },
  buscar: buscar([/^-is:new.*Direito/, 540], [/^-is:new.*Ingl/, 402], [/^-is:new.*Anatomia/, 96], [/ivl>=21.*Direito/, 388], [/ivl>=21.*Ingl/, 211], [/ivl>=21.*Anatomia/, 12], [/is:review.*due<=0/, 36], [/due<0/, 0]),
  fila_escuta: (q) => ({ cartoes: PERGUNTAS.map((f, i) => ({ id: 100 + i, frente: f, verso: `${f}<hr id=answer>A resposta ${i + 1}`, css: "" })).filter((c) => q.busca.includes(c.id)) }),
};
/** quem começou ontem: uma matéria, doze cartões vistos */
const POUCO = { ...comum,
  relatorios: relatorio({ total_revisoes: 34, carga: [{ dia: 0, cartoes: 3 }, { dia: 1, cartoes: 5 }, { dia: 3, cartoes: 4 }] }),
  resumo: resumo({ vencidos: 3, respostas_na_media: 34, cartoes: 40, dia_do_anki: 1 }), historico: { dia_do_anki: 1, dias: [{ dias_atras: 1, revisoes: 34, ms: 300000 }] },
  baralhos: { atual: 1, baralhos: [baralho(1, "Anatomia", 20, 3, 40)] }, buscar: buscar([/^-is:new/, 12], [/is:review.*due<=0/, 3]) };
/** a coleção sem nenhum cartão */
const VAZIA = { ...comum, relatorios: relatorio(), resumo: resumo({ respostas_na_media: 0, media_ms_resposta: 0, cartoes: 0, dia_do_anki: 0 }), historico: { dia_do_anki: 0, dias: [] },
  baralhos: { atual: 1, baralhos: [baralho(1, "Padrão", 0, 0, 0)] }, buscar: buscar() };
/** quem nunca respondeu nada */
const NADA = { ...comum, relatorios: relatorio(), resumo: resumo({ respostas_na_media: 0, media_ms_resposta: 0, cartoes: 6, dia_do_anki: 0 }), historico: { dia_do_anki: 0, dias: [] },
  baralhos: { atual: 1, baralhos: [baralho(1, "Direito", 6, 0, 6)] }, buscar: buscar() };

const nav = await motor.launch();
let falhas = 0, feitos = 0;
for (const [w, h] of LARGURAS) {
  const celular = w < 720, mesa = w >= 1100;
  async function abrir(respostas = {}, { guardado = {}, fragmento = "sem-guia", antes = null, semRede = null } = {}) {
    const ctx = await nav.newContext({ viewport: { width: w, height: h }, hasTouch: celular, isMobile: celular && MOTOR === "chromium", deviceScaleFactor: FOTOS && celular ? 2 : 1, reducedMotion: "reduce", colorScheme: TEMA === "claro" ? "light" : "dark" });
    await ctx.addInitScript((g) => { for (const [k, v] of Object.entries(g)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); }, { "ritfer:guia-visto": "1", "ritfer:objetivo-dispensado": "1", ...guardado });
    if (antes) await ctx.addInitScript(antes);
    const p = await ctx.newPage(); p.setDefaultTimeout(9000);
    // o app instalado busca as línguas e as prontas na pasta ao lado dele (casca/tauri/src/main.rs); aqui, do servidor
    await p.route("http://acervo.localhost/**", async (r) => {
      const x = await fetch(r.request().url().replace("http://acervo.localhost", URL0)).catch(() => null);
      return x ? r.fulfill({ status: x.status, headers: { "Access-Control-Allow-Origin": "*", "Content-Type": x.headers.get("content-type") ?? "" }, body: Buffer.from(await x.arrayBuffer()) }) : r.abort();
    });
    if (semRede) await p.route(semRede, (r) => r.abort());
    const erros = [], pedidos = []; p.on("pageerror", (e) => erros.push(e.message));
    await p.route(`${URL0}/ritfer`, async (rota) => {
      const q = rota.request().postDataJSON(); pedidos.push(q);
      const dar = (x) => rota.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(x) }).catch(() => {});
      const r = respostas[q.m]; if (r !== undefined) { const x = typeof r === "function" ? await r(q) : r; if (x !== undefined) return dar(x); }
      // nada do que se faz aqui chega à coleção de teste
      if (/gravar|criar|excluir|plano_|novos_hoje|suspender|mover|restaurar|responder/.test(q.m)) return dar({ ok: true });
      return rota.continue().catch(() => {});
    });
    await p.goto(`${URL0}/#${fragmento}`, { timeout: 40000 });
    return { ctx, p, erros, pedidos };
  }
  const larga = (p) => p.evaluate(() => {
    const d = document.documentElement, o = [];
    if (d.scrollWidth > document.documentElement.clientWidth + 1) o.push(`página larga: ${d.scrollWidth} em ${document.documentElement.clientWidth}`);
    for (const b of document.querySelectorAll("main button, main input, main select, main summary")) {
      const r = b.getBoundingClientRect(); if (!r.width || getComputedStyle(b).visibility === "hidden") continue;
      if (r.right > document.documentElement.clientWidth + 1 || r.left < -1) o.push(`fora da tela: "${(b.textContent || b.getAttribute("aria-label") || b.type).trim().slice(0, 30)}"`);
      // alvo de toque: a altura do botão (um texto corrido com botão no meio tem a linha inteira como alvo)
      if (matchMedia("(pointer: coarse)").matches && r.height < 43.5 && !b.closest(".dica, p") && !/checkbox|radio|file|range/.test(b.type) && b.tagName !== "INPUT") o.push(`alvo de ${Math.round(r.height)} px: "${b.textContent.trim().slice(0, 30)}"`);
    }
    return [...new Set(o)].slice(0, 5).join("; ");
  });
  const foto = async (p, nome, inteira = true) => { if (FOTOS) { await p.waitForTimeout(350); await p.screenshot({ path: join(FOTOS, `${nome}-${w}-${TEMA}.png`), fullPage: inteira }); } };
  const item = async (nome, fn, ...args) => {
    if (SO && !SO.test(nome)) return;
    feitos++; let s;
    try {
      s = await abrir(...args);
      const r = await fn(s.p, s) || await larga(s.p);
      if (r) throw new Error(r);
      if (s.erros.length) throw new Error(`erro de script: ${s.erros[0]}`);
      console.log(`ok     ${w} ${nome}`);
    } catch (e) {
      falhas++; console.log(`FALHOU ${w} ${nome}: ${String(e.message ?? e).split("\n").slice(0, 3).join(" ").slice(0, 330)}`);
      if (FOTOS) await s?.p.screenshot({ path: join(FOTOS, `ERRO-${nome.replace(/[^\p{L}\d]+/gu, "-").slice(0, 40)}-${w}.png`) }).catch(() => {});
    } finally { await s?.ctx.close(); }
  };
  const corpo = async (p) => (await p.locator("main").first().innerText()).replace(/\s+/g, " ");
  const casa = (p) => p.waitForSelector("[data-tela=relatorios]:visible", { timeout: 40000 });

  // ------------------------------------------------------------------ Progresso
  const progresso = async (p) => { await casa(p); await p.click("[data-tela=relatorios]:visible"); await p.waitForSelector(".progresso :is(.mais-numeros, .v-vazio)", { timeout: 20000 }); await p.waitForTimeout(300); };
  /** a prática de dois idiomas, no aparelho */
  const praticar = (p) => p.evaluate(async () => {
    const m = await import("/src/lib/pratica/armazem.ts");
    for (const [tipo, n, certos] of [["ditado", 40, 26], ["historia", 22, 20], ["contraste", 60, 49], ["fala", 14, 11]]) for (let i = 0; i < n; i++) await m.registrar({ tipo, item: `t${i}`, ok: i < certos });
  });
  await item("progresso com muito dado", async (p) => {
    await casa(p); await praticar(p); await progresso(p); await foto(p, "prog-muito");
    const t = await corpo(p);
    if (!/lembra de 88 em cada 100/.test(t)) return "o número grande não é 88 (1.131 de 1.284)";
    if ((t.match(/30 dias/g) ?? []).length > 2) return "o período aparece mais de uma vez no mesmo assunto";
    if (!/388 de 540/.test(t) || !/12 de 96/.test(t)) return "a estante não diz os firmes de cada matéria";
    if (!/136 exercícios, 78% certos/.test(t)) return "sem a prática da língua";
    // as peças de cor guardam a proporção dos números, na mesma escala para todas
    const [a, b] = await p.locator(".estante li").evaluateAll((l) => l.slice(0, 2).map((x) => [x.querySelectorAll(".firme").length, x.querySelectorAll(".fila i").length]));
    if (Math.abs(a[0] / a[1] - 388 / 540) > 0.05 || Math.abs(b[1] / a[1] - 402 / 540) > 0.06) return `as peças não seguem os números: ${a} e ${b}`;
    if (mesa) { const [x, y] = await Promise.all(["header", ".dois"].map((q) => p.locator(`.progresso ${q}`).boundingBox())); if (Math.abs(x.y - y.y) > 2 || y.x < x.x + x.width) return "não há duas colunas"; const f = x.width / (x.width + y.width); if (w < 1888 && (f < 0.53 || f > 0.67)) return `colunas em ${Math.round(f * 100)}%`; }
  }, MUITO);
  await item("progresso: rever os que escapam é treino e volta ao lugar", async (p, s) => {
    await progresso(p); await p.getByRole("button", { name: "Rever estes 4" }).click(); await p.waitForSelector(".rever");
    await foto(p, "prog-treino", false);
    for (let i = 0; i < 4; i++) { await p.keyboard.press("Space"); await p.waitForTimeout(80); await p.keyboard.press("2"); await p.waitForTimeout(80); }
    await p.getByText("Você lembrou os 4.").waitFor();
    if (await p.evaluate(() => document.activeElement?.id) !== "t-escapam") return "o foco não voltou à seção";
    return s.pedidos.some((q) => /responder/.test(q.m)) ? "contou como revisão" : "";
  }, MUITO);
  await item("progresso: mais números, cada assunto abre e a volta devolve o foco", async (p) => {
    await progresso(p); await p.locator(".mais-numeros button").click(); await p.waitForSelector(".secoes"); await foto(p, "prog-mais");
    const l = p.locator(".secoes > details:not(.larga) > summary"), n = await l.count(); if (n < 6) return `só ${n} assuntos`;
    for (let i = 0; i < n; i++) { await l.nth(i).focus(); await p.keyboard.press("Enter"); }
    await p.waitForTimeout(300); await foto(p, "prog-mais-aberto"); const x = await larga(p); if (x) return x;
    if (await p.locator(".secoes .so-leitor table").count() < 3) return "gráfico sem tabela para o leitor de tela";
    await p.locator(".v-voltar").click(); await p.waitForTimeout(200);
    return (await p.evaluate(() => document.activeElement?.tagName)) === "H1" ? "" : "o foco se perdeu na volta";
  }, MUITO);
  await item("progresso com pouco dado", async (p) => {
    await progresso(p); await foto(p, "prog-pouco"); const t = await corpo(p);
    if (!/34 respostas até agora/.test(t)) return "não diz o que já foi feito";
    if (/escapam|Exercícios em/.test(t)) return "mostra seção vazia";
    return /0 de 12/.test(t) ? "" : "a estante não mostra os 12 em estudo";
  }, POUCO);
  await item("progresso sem nenhuma resposta", async (p) => {
    await progresso(p); await foto(p, "prog-nada"); const t = await corpo(p);
    if (await p.locator(".carga, .estante").count()) return "gráfico vazio na tela";
    if (/Mais números|Deixar os/.test(t)) return "mostra seção vazia";
    if (await p.locator(".v-vazio .v-grande").innerText() !== "Começar") return "sem o botão de começar";
    return /6 novos/.test(t) ? "" : "não diz o que há para hoje";
  }, NADA);
  await item("progresso sem nenhum cartão: uma frase e o que fazer", async (p) => {
    await progresso(p); await foto(p, "prog-vazio"); const t = await corpo(p);
    if (/Mais números|Mudar quantos|Nenhum cartão/.test(t)) return "mostra seção vazia";
    if (!/Seu progresso começa/.test(t)) return "sem a frase";
    return await p.locator(".v-vazio .v-grande").count() === 1 ? "" : "sem o que fazer";
  }, VAZIA);

  // ------------------------------------------------------------------ Ajustes
  const ajustes = async (p) => { await casa(p); await p.locator("[data-tela=dados]:visible").first().click(); await p.waitForSelector(".menu .v-busca:visible"); await p.waitForTimeout(250); };
  const foco = (p) => p.evaluate(() => { const e = document.activeElement; return e?.dataset?.secao ?? (e?.classList.contains("titulo-secao") ? "titulo" : e?.tagName); });
  const endereco = (p) => p.evaluate(() => location.hash);
  const titulo = async (p) => (await p.locator(".titulo-secao").innerText()).trim();
  const lado = w >= 720;
  const TODAS = ["estudo", "objetivo", "metas", "lembretes", "aparencia", "voz", "linguas", "conta", "dados", "privacidade", "tipos", "ia", "ajuda", "fontes"];
  await item("ajustes: cada seção só com o teclado, com o próprio endereço", async (p) => {
    await ajustes(p); const o = [];
    let comControle = 0;
    await p.locator(".menu .v-busca").focus(); await p.keyboard.press("ArrowDown");
    for (const [i, id] of TODAS.entries()) {
      if (i && lado) await p.keyboard.press("ArrowDown");
      if (!lado) { if (i) { await p.locator(`[data-secao=${TODAS[i - 1]}]`).focus(); await p.keyboard.press("ArrowDown"); } await p.keyboard.press("Enter"); }
      await p.waitForTimeout(180);
      if (await endereco(p) !== `#ajustes/${id}`) o.push(`${id}: o endereço é ${await endereco(p)}`);
      if ((await p.locator(".conteudo").innerText()).trim().length < 45) o.push(`${id}: vazia`);
      const l = await larga(p); if (l) o.push(`${id}: ${l}`);
      await foto(p, `aj-${id}`);
      if (lado) {
        if (await foco(p) !== id) o.push(`${id}: o foco saiu da lista (${await foco(p)})`);
        await p.keyboard.press("ArrowRight"); if (await foco(p) !== "titulo") o.push(`${id}: a seta não entra na seção`);
        await p.keyboard.press("Escape"); if (await foco(p) !== id) o.push(`${id}: Esc não volta à lista (${await foco(p)})`);
        // e de dentro: do primeiro controle da seção (na busca da Ajuda e no seletor, o Esc é do próprio campo)
        const c = p.locator(".secoes").locator("button:visible:enabled, input:not([type=search]):visible:enabled, summary:visible, a[href]:visible").first();
        if (await c.count()) {
          await c.focus(); await p.waitForTimeout(60); const dica = await p.locator(".dica .balao.aberta").count();
          await p.keyboard.press("Escape"); if (dica) await p.keyboard.press("Escape"); // o primeiro Esc fecha a dica
          if (await foco(p) !== id) o.push(`${id}: Esc não volta de um controle (${await foco(p)})`);
          comControle++;
        }
      } else {
        if (await foco(p) !== "titulo") o.push(`${id}: o foco não foi para o título`);
        await p.locator(".v-voltar").focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(120);
        if (await foco(p) !== id) o.push(`${id}: o voltar não devolve o foco (${await foco(p)})`);
      }
    }
    if (lado && comControle < 9) o.push(`só ${comControle} seções com controle para testar o Esc`);
    return o.slice(0, 5).join("; ");
  }, MUITO);
  await item("ajustes: o endereço abre a seção, e sair o limpa", async (p) => {
    await p.waitForSelector(".titulo-secao:visible", { timeout: 40000 }); if (await titulo(p) !== "Aparência") return `abriu em ${await titulo(p)}`;
    for (const [id, nome] of [["voz", "Voz e áudio"], ["google", "Voz do Google"], ["conta", "Conta e sincronização"]]) {
      await p.evaluate((x) => { location.hash = `ajustes/${x}`; }, id); await p.waitForTimeout(900);
      if (await titulo(p) !== nome || await endereco(p) !== `#ajustes/${id}`) return `${id}: ${await titulo(p)}, ${await endereco(p)}`;
    }
    await p.click("[data-tela=relatorios]:visible"); await p.waitForSelector(".progresso"); await p.waitForTimeout(300);
    return await endereco(p) ? `sobrou ${await endereco(p)}` : "";
  }, MUITO, { fragmento: "ajustes/aparencia" });
  await item("ajustes: o voltar do aparelho sobe um nível", async (p) => {
    await ajustes(p);
    if (lado) { await p.locator("[data-secao=metas]").click(); await p.goBack(); await p.waitForSelector(".mesa, .hoje, .inicio, [data-tela=inicio][aria-current]"); return await endereco(p) ? "o endereço ficou" : ""; }
    await p.locator("[data-secao=voz]").click(); await p.waitForTimeout(400); await p.getByRole("button", { name: /Voz do Google/ }).click(); await p.waitForTimeout(400);
    await p.goBack(); await p.waitForTimeout(400); if (await titulo(p) !== "Voz e áudio") return "não voltou a Voz e áudio";
    await p.goBack(); await p.waitForTimeout(400); return await p.locator(".menu .v-busca").isVisible() ? "" : "não voltou à lista";
  }, MUITO);
  // as palavras com que se procura um ajuste, e onde ele está
  const PROCURAS = { "tema escuro": "aparencia", fonte: "aparencia", "aumentar letra": "aparencia", animação: "aparencia", "dois botões": "estudo", digitar: "estudo", "novos por dia": "estudo", barulho: "voz", microfone: "voz", velocidade: "voz", "baixar inglês": "linguas",
    senha: "conta", "ankiweb": "conta", importar: "dados", planilha: "dados", "cópia de segurança": "dados", exportar: "dados", notificação: "lembretes", calendário: "lembretes", folga: "metas", prova: "ajuda", "tipo de cartão": "tipos", licença: "fontes", sequência: "metas", nível: "objetivo", groq: "ia", atalhos: "ajuda", privacidade: "privacidade" };
  await item("ajustes: a busca leva ao ajuste", async (p) => {
    await ajustes(p); const o = [];
    for (const [q, secao] of Object.entries(PROCURAS)) {
      const c = p.locator(".menu .v-busca"); await c.fill(q); await p.waitForTimeout(40); if (q === "letra" || q === "fonte") await foto(p, "aj-busca", false);
      await c.press("Enter"); await p.waitForTimeout(150);
      const onde = (await endereco(p)).replace("#ajustes/", ""); if (onde !== secao) o.push(`"${q}" levou a ${onde || "nada"}`);
      const v = p.locator(".v-voltar:visible"); if (!lado && await v.count()) { await v.click(); await p.waitForTimeout(120); }
    }
    if (o.length) return o.join("; ");
    await p.locator(".menu .v-busca").fill("xyz"); await p.getByRole("button", { name: "Procurar na Ajuda" }).click(); await p.waitForTimeout(200);
    return await p.locator(".ajuda .v-busca").inputValue() === "xyz" ? "" : "a Ajuda não recebeu a palavra";
  }, MUITO);
  await item("ajustes: nada do que havia sumiu", async (p) => {
    const HA = { estudo: ["Quatro botões", "Dois botões", "Só revelar, sem digitar", "Abrir Matérias"], objetivo: ["Ler", "Ouvir", "Falar e escrever", "Um pouco de tudo", "Como quer ser chamado", "Minutos por dia", "Seu nível hoje", "Por que você está estudando", "Quando e onde"],
      metas: ["Meta mínima do dia", "Meta da semana", "Mostrar a sequência no Hoje", "Quero chegar a"], lembretes: ["Baixar o lembrete"], aparencia: ["Automático", "Escuro", "Claro", "Reduzido", "Completo", "Tamanho", "Usar a letra do Ritfer"],
      voz: ["Som na batida", "Sons da prática", "Voz do Google", "Línguas neste aparelho"], google: ["Chave da API do Google Cloud"], conta: ["Servidor", "E-mail da conta", "Senha", "Entrar"], dados: ["Criar backup agora", "Importar planilha ou baralho", "Importar backup do Anki"],
      privacidade: ["Sincronizar", "O que a máquina entendeu", "Lembrete à noite", "Links"], ia: ["Guardar a chave"], fontes: ["Tatoeba", "As matérias prontas"] };
    await p.waitForSelector(".titulo-secao:visible", { timeout: 40000 }); const o = [];
    for (const [id, l] of Object.entries(HA)) {
      await p.evaluate((x) => { location.hash = `ajustes/${x}`; }, id); await p.waitForTimeout(500);
      const t = await p.locator(".conteudo").evaluate((e) => e.innerText + [...e.querySelectorAll("[aria-label]")].map((x) => x.getAttribute("aria-label")).join(" "));
      for (const x of l) if (!t.includes(x)) o.push(`${id}: ${x}`);
    }
    return o.join("; ");
  }, { ...MUITO, estado: { aberta: true, servidor: null } }, { fragmento: "ajustes/estudo" });

  // ------------------------------------------------------------------ Ajuda
  await item("ajuda: dentro dos Ajustes, com busca e teclas", async (p) => {
    await casa(p); await irPara(p, "ajuda"); await p.waitForSelector("h1:has-text('Ajuda'):visible"); await p.waitForTimeout(300); await foto(p, "ajuda");
    if (lado !== await p.locator(".menu").isVisible()) return "a lista de seções não está ao lado";
    if (mesa && !(await p.locator("[data-tela=ajuda][aria-current=page]").count())) return "a lateral não acende a Ajuda";
    const s = p.locator(".ajuda summary").first(); await s.focus(); await p.keyboard.press("Enter"); await p.getByRole("button", { name: "Ir para Hoje" }).first().waitFor();
    await p.locator("h1:has-text('Ajuda')").focus(); await p.keyboard.press("Control+f"); await p.keyboard.type("desfazer"); await p.waitForTimeout(150); await foto(p, "ajuda-busca", false);
    if (!/Como desfaço/.test(await p.locator(".ajuda summary").first().innerText())) return "a primeira resposta não é a de desfazer";
    const longas = await p.evaluate(() => { const c = document.querySelector(".ajuda .v-busca"); c.value = ""; c.dispatchEvent(new Event("input", { bubbles: true })); return new Promise((r) => setTimeout(() => r([...document.querySelectorAll(".ajuda details > p")].map((x) => x.textContent.split(/\s+/).length).filter((n) => n > 32)), 80)); });
    return longas.length ? `respostas longas: ${longas}` : "";
  }, MUITO);

  // ------------------------------------------------------------------ primeira abertura
  /** o app instalado, sem coleção: a casca que a cria e a traz do Anki é de mentira */
  const casca = () => { let ha = false; window.__TAURI_INTERNALS__ = { transformCallback: () => 0, invoke: async (c, a) => {
    if (c === "criar_colecao" || c === "importar_colecao") { ha = true; window.__casca = c; return '{"ok":true}'; }
    if (c !== "ritfer") return "{}";
    if (JSON.parse(a.pedido).m === "estado" && !ha) return '{"aberta":false}';
    return (await fetch("/ritfer", { method: "POST", headers: { "Content-Type": "application/json" }, body: a.pedido })).text();
  } }; };
  const novo = { fragmento: "", antes: casca, guardado: { "ritfer:objetivo-dispensado": "", "ritfer:guia-visto": "1" } };
  const inicio = (p) => p.waitForSelector(".boas-vindas .linha", { timeout: 40000 });
  // com a letra a 200% rolar é esperado: a lista fica numa coluna só
  if (Number(process.env.RITFER_LETRA ?? 100) <= 130)
  // as matérias prontas ficavam embaixo do botão, sem sinal de que a lista continuava
  await item("abertura: a lista inteira aparece sem rolar", async (p) => {
    await inicio(p); await p.getByText("Espanhol", { exact: true }).first().waitFor(); const era = p.viewportSize(), ruim = [];
    for (const [w, h] of era.width < 700 ? [[390, 844], [390, 664], [375, 667], [360, 640], [320, 568]] : [[1280, 720], [1536, 864]]) {
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(400); await foto(p, `ab-lista-${w}x${h}`, false);
      const n = await p.evaluate(() => { scrollTo(0, 0); const pe = document.querySelector(".boas-vindas form .pe").getBoundingClientRect(); return [...document.querySelectorAll(".boas-vindas .linha")].filter((l) => l.getBoundingClientRect().bottom > pe.top + 1).length; });
      if (n) ruim.push(`${w}×${h}: ${n} escondidas`);
    }
    // no iPhone, o toque um pouco mais longo selecionava "Outra matéria" em vez de marcar (simulador do GitHub, 24/12/2026)
    const sel = await p.evaluate(() => [...document.querySelectorAll(".boas-vindas .linha")].filter((l) => { const s = getComputedStyle(l); return (s.webkitUserSelect || s.userSelect) !== "none"; }).length);
    if (sel) ruim.push(`segurar seleciona o texto de ${sel} linhas`);
    await p.setViewportSize(era); return ruim.join(", ");
  }, POUCO, novo);
  await item("abertura: uma língua, até a primeira resposta", async (p) => {
    await inicio(p); await p.getByText("Espanhol", { exact: true }).first().waitFor(); await p.waitForTimeout(300); await foto(p, "ab-0"); let x = await larga(p); if (x) return x;
    const t0 = Date.now(); let toques = 0; const tocar = async (l) => { toques++; await l.click(); };
    if (await p.getByRole("button", { name: "Continuar" }).isEnabled()) return "continua sem escolha";
    await tocar(p.locator(".linha", { hasText: "Espanhol" })); await p.waitForTimeout(300); await foto(p, "ab-1");
    if (!/viaje/.test(await p.locator(".monte .frente").innerText())) return "o cartão não reagiu à escolha";
    await tocar(p.getByRole("button", { name: "Continuar" }));
    await p.waitForSelector("h1:has-text('Lição'), .licao, .v-ex", { timeout: 60000 }); await p.waitForTimeout(500);
    if (await p.locator("dialog[open]").count()) return "uma pergunta tapou a lição";
    await foto(p, "ab-licao", false); const s0 = ((Date.now() - t0) / 1000).toFixed(1), n0 = toques;
    const opcoes = p.locator(".v-ex .v-ops button:visible:enabled");
    for (let i = 0; i < 6 && !(await opcoes.count()); i++) { const m = p.getByRole("button", { name: "Mostrar tudo" });
      // "Mostrar tudo" some sozinho quando a conversa acaba: se sumiu no meio do toque, a volta seguinte toca no botão que ficou
      if (await m.count()) await m.click({ timeout: 1500 }).then(() => toques++, () => {}); else await tocar(p.locator(".v-ex .v-grande:visible:enabled").first());
      await p.waitForTimeout(350);
      const fora = await p.evaluate(() => { const b = [...document.querySelectorAll(".v-ex .v-grande")].filter((e) => e.offsetWidth).at(-1)?.getBoundingClientRect(); return b && b.bottom > innerHeight + 1 ? Math.round(b.bottom - innerHeight) : 0; });
      if (fora) return `o botão principal sai ${fora} px da tela`; }
    await tocar(opcoes.first()); await p.waitForTimeout(300);
    console.log(`       à lição: ${n0} toques, ${s0} s; à primeira resposta: ${toques} toques`);
    return toques <= 7 ? "" : `${toques} toques até a primeira resposta`;
  }, POUCO, novo);
  await item("abertura: outra matéria, só com o teclado, até o primeiro cartão", async (p, s) => {
    await inicio(p); await p.locator(".linha input").last().focus(); await p.keyboard.press("Space"); await p.waitForTimeout(150);
    if (await p.evaluate(() => document.activeElement?.className.split(" ")[0]) !== "qual") return "o foco não foi para o nome";
    await p.keyboard.type("Direito Civil"); await p.waitForTimeout(200); await foto(p, "ab-materia"); await p.keyboard.press("Enter");
    await p.waitForSelector("dialog[open]"); await p.waitForTimeout(500); await foto(p, "ab-cartao", false);
    if (!s.pedidos.some((q) => q.m === "baralho_criar" && q.nome === "Direito Civil")) return "não criou a matéria";
    if (!s.pedidos.some((q) => q.m === "escolher_baralho" && q.deck_id === 77)) return "o cartão não nasce na matéria";
    if (/ingl|língua/i.test(await p.locator("dialog[open]").innerText())) return "fala de língua a quem quer Direito";
  }, { ...POUCO, baralho_criar: { id: 77, existia: false }, escolher_baralho: { ok: true }, baralhos: { atual: 77, baralhos: [baralho(77, "Direito Civil", 0, 0, 0)] } }, novo);
  const CAPITAIS = { ...POUCO, baralho_pronto: { deck_id: 88, criadas: 385, cartoes: 385, ja_tinha: 0 }, escolher_baralho: { ok: true }, baralhos: { atual: 88, baralhos: [baralho(88, "Capitais do mundo", 20, 0, 385)] } };
  await item("abertura: matéria pronta, da folha ao estudo dela", async (p, s) => {
    // as prontas moram em "Outra matéria" (as seis IAs, 24/12/2026: escolhas demais na primeira tela)
    await inicio(p); const porta = p.getByRole("button", { name: /Matérias prontas/ }); if (await porta.count()) return "as prontas disputam a primeira tela";
    await p.locator(".linha", { hasText: "Outra matéria" }).click(); await porta.waitFor(); await p.waitForTimeout(300); await foto(p, "ab-pronta-0"); let x = await larga(p); if (x) return x;
    await porta.click(); await p.waitForSelector("dialog[open] [data-pronto=capitais]"); await foto(p, "ab-pronta-1", false);
    if (await p.locator("dialog[open] [data-pronto]").count() < 12) return "faltam matérias na folha";
    // a amostra cabe na capa, da tela mais estreita à folha do computador; e lá as doze enchem a folha
    const tela = p.viewportSize();
    for (const width of [320, 360, tela.width]) { await p.setViewportSize({ ...tela, width }); await p.waitForTimeout(120); const c = await capasCortadas(p); if (c) return `a ${width} px a capa corta: ${c}`; }
    if (tela.width >= 720) { const sobra = await p.evaluate(() => { const m = document.querySelector("dialog[open] .miolo"), u = [...m.querySelectorAll("li")].at(-1); return Math.round(m.getBoundingClientRect().bottom - u.getBoundingClientRect().bottom); }); if (sobra > 40) return `sobram ${sobra} px vazios embaixo das matérias`; }
    await p.click("dialog[open] [data-pronto=capitais]"); const escolher = p.getByRole("button", { name: /^Escolher/ }); await escolher.waitFor(); await p.getByRole("radio", { name: "20", exact: true }).click(); await foto(p, "ab-pronta-2", false);
    await escolher.click(); await p.waitForSelector("dialog[open]", { state: "detached" }); await foto(p, "ab-pronta-3");
    if (!/Brasil/.test(await p.locator(".monte .frente").innerText())) return "o cartão não mostra a matéria escolhida";
    if (await p.locator(".qual").count()) return "ficou também a matéria sem nome";
    if (!/^Baixa [\d,]+ [KM]B e abre sem internet\.$/.test(await p.locator(".pesa").innerText())) return "não diz quanto vai baixar";
    if (!(await p.locator(".linha", { hasText: "Capitais do mundo" }).locator("input").isChecked())) return "a escolhida não entrou na lista";
    x = await larga(p); if (x) return x;
    await p.waitForTimeout(400); await p.getByRole("button", { name: "Continuar" }).click(); await p.waitForSelector(".estudo", { timeout: 20000 });
    const q = s.pedidos.find((y) => y.m === "baralho_pronto"); if (!q) return "não pôs os cartões na coleção";
    if (q.id !== "capitais" || q.novos !== 20 || q.cartoes.length < 200) return `pôs ${q.id}, ${q.novos} por dia e ${q.cartoes.length} cartões`;
    if (!s.pedidos.some((y) => y.m === "escolher_baralho" && y.deck_id === 88)) return "não abriu no baralho dela";
    // quem começou aqui lê, nas primeiras respostas, o que cada nota quer dizer (a tela é do regressao-estudo)
    if (await p.evaluate(() => localStorage.getItem("ritfer:notas-novas")) !== "8") return "as primeiras respostas não vão explicar as notas";
    return await p.locator("dialog[open]").count() ? "uma pergunta tapou o estudo" : "";
  }, CAPITAIS, novo);
  await item("abertura: matéria pronta começa direto da folha, sem voltar à lista", async (p, s) => {
    await inicio(p); await p.locator(".linha", { hasText: "Outra matéria" }).click(); await p.getByRole("button", { name: /Matérias prontas/ }).click();
    await p.click("dialog[open] [data-pronto=capitais]"); const vai = p.getByRole("button", { name: /^Começar, / }); await vai.waitFor({ timeout: 4000 }); await p.waitForTimeout(400); await foto(p, "ab-direto", false);
    const x = await larga(p); if (x) return x;
    await vai.click(); await p.waitForSelector(".estudo", { timeout: 20000 });
    const q = s.pedidos.find((y) => y.m === "baralho_pronto"); if (q?.id !== "capitais") return `pôs ${q?.id}`;
    if (!s.pedidos.some((y) => y.m === "escolher_baralho" && y.deck_id === 88)) return "não abriu no baralho dela";
  }, CAPITAIS, novo);
  await item("abertura: o nome escrito que já existe pronto", async (p, s) => {
    await inicio(p); await p.locator(".linha input").last().focus(); await p.keyboard.press("Space"); await p.waitForTimeout(150); await p.keyboard.type("bandeiras");
    const elo = p.getByRole("button", { name: "Bandeiras do mundo" }); await elo.waitFor(); await foto(p, "ab-parecida", false); const x = await larga(p); if (x) return x;
    if (await elo.evaluate((e) => { const r = e.getBoundingClientRect(), a = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !(a && e.contains(a)); })) return "a sugestão nasce atrás do Continuar";
    await elo.click(); await p.getByRole("button", { name: /^Escolher/ }).click(); await p.waitForSelector("dialog[open]", { state: "detached" }); await p.waitForTimeout(400);
    if (await p.locator(".qual").count()) return "ficou também a matéria vazia com o mesmo nome";
    if (await p.locator(".linha input:checked").count() !== 1) return "a pronta não ficou escolhida";
    // tirar é tocar de novo na linha
    await p.locator(".linha", { hasText: "Bandeiras do mundo" }).click(); await p.waitForTimeout(200);
    if (await p.locator(".linha", { hasText: "Bandeiras do mundo" }).count() || await p.getByRole("button", { name: "Continuar" }).isEnabled()) return "não saiu da lista";
    return s.pedidos.some((y) => /baralho_(criar|pronto)/.test(y.m)) ? "mexeu na coleção antes do Continuar" : "";
  }, POUCO, novo);
  await item("abertura: já uso o Anki, até o primeiro cartão", async (p) => {
    await inicio(p); await p.getByText("Já uso o Anki").click(); await p.waitForTimeout(300); await foto(p, "ab-anki"); const x = await larga(p); if (x) return x;
    await p.getByRole("button", { name: /Escolher um arquivo/ }).click(); await p.getByRole("button", { name: "Ver o que há para hoje" }).click();
    await p.locator(".comecar:visible").first().click(); await p.waitForSelector(".palco iframe", { timeout: 20000 });
    return await p.locator("dialog[open]").count() ? "uma pergunta tapou o estudo" : "";
  }, {}, novo);
  await item("abertura: sem internet, a outra matéria continua", async (p) => {
    await inicio(p); await p.getByText("as línguas não aparecem").waitFor(); return await larga(p) || (await p.locator(".linha").count() === 1 ? "" : "sem a outra matéria");
  }, POUCO, { ...novo, semRede: /linguas\.json|baralhos\/indice\.json/ });
  await item("abertura: o download que cai deixa tentar de novo, e nada é criado", async (p) => {
    await inicio(p); await p.locator(".linha", { hasText: "Espanhol" }).click(); await p.getByRole("button", { name: "Continuar" }).click(); await p.getByRole("alert").waitFor(); await foto(p, "ab-caiu");
    if (await p.evaluate(() => window.__casca)) return "criou a coleção sem a língua"; return await p.getByRole("button", { name: "Tentar de novo" }).isEnabled() ? "" : "não deixa tentar de novo";
  }, POUCO, { ...novo, semRede: /pacotes\/es\/.*\.bin/ });
  await item("objetivo: perguntado depois, no fim do Hoje, sem tapar nada", async (p) => {
    await casa(p); await p.locator(".primeira h2").waitFor(); if (await p.locator("dialog[open]").count()) return "abriu por cima"; await foto(p, "objetivo"); const x = await larga(p); if (x) return x;
    await p.locator(".primeira .fichas button").nth(1).click(); await p.waitForTimeout(200); await p.locator(".primeira .fichas button").nth(1).click(); await p.waitForTimeout(200);
    const o = await p.evaluate(() => JSON.parse(localStorage.getItem("ritfer:objetivo") ?? "null")); if (o?.nivel !== "A2" || o?.minutos !== 10) return `gravou ${JSON.stringify(o)}`;
    return await p.locator(".primeira").count() ? "não sumiu" : "";
  }, MUITO, { fragmento: "", guardado: { "ritfer:objetivo-dispensado": "", "ritfer:lingua": "en" } });
}
await nav.close();
console.log(falhas ? `${falhas} de ${feitos} falharam` : `${feitos} de ${feitos} ok`);
process.exit(falhas ? 1 : 0);
