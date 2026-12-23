// Ritfer: a prova com data, da pergunta ao dia, com o núcleo de verdade: marcar, a faixa dos dias, os novos por dia que
// voltam ao que eram, a revisão final que não muda data nenhuma (conferida cartão por cartão), sair no meio, o Hoje,
// o dia da prova e o depois.
// Uso: node tools/regressao-prova.mjs [URL do app de desenvolvimento]
//   RITFER_LARGURAS=390 roda só o celular (há 320, 390, 1280 e 1920); RITFER_SO="reta" roda os itens com esse texto no
//   nome; RITFER_FOTOS=pasta guarda as telas. Precisa de uma CÓPIA da coleção de demonstração (tem revisões antigas).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { irParaMaterias, LINHA } from "./ir.mjs";
import { motor } from "./motor.mjs";

const URL0 = (process.argv[2] ?? "http://127.0.0.1:5173").replace(/\/$/, ""), FOTOS = process.env.RITFER_FOTOS;
const SO = process.env.RITFER_SO ? new RegExp(process.env.RITFER_SO, "i") : null;
if (FOTOS) mkdirSync(FOTOS, { recursive: true });
const LARGURAS = [[320, 568], [390, 844], [1280, 800], [1920, 1080]].filter(([w]) => (process.env.RITFER_LARGURAS ?? "390,1280").split(",").includes(String(w)));
const pedir = async (corpo) => {
  const r = await (await fetch(`${URL0}/ritfer`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) })).json();
  if (r.erro) throw new Error(`${corpo.m}: ${r.erro}`);
  return r;
};
const dia = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const quais = async (busca) => (await pedir({ m: "buscar", busca, limite: 500 })).itens;
/** o que a revisão final não pode mexer: quando cada cartão volta, o intervalo e os erros */
const datas = async (busca) => JSON.stringify((await quais(busca)).map((x) => [x.id, x.vence, x.intervalo, x.lapsos, x.revisoes]).sort());
const provas = (v) => pedir({ m: "config_gravar", chave: "ritfer:provas", valor: v });
const igual = (tem, quer, oque) => (tem === quer ? "" : `${oque}: ${JSON.stringify(tem)}, esperava ${JSON.stringify(quer)}`);

const nav = await motor.launch();
let falhas = 0, feitos = 0;
for (const [w, h] of LARGURAS) {
  const celular = w < 720, mesa = w >= 1100, nome = `Prova p${Date.now().toString(36)}${w}`;
  // a matéria: sete cartões já vistos há tempo, tirados da demonstração e devolvidos no fim, e oito novos, em dois assuntos
  const did = (await pedir({ m: "baralho_criar", nome })).id;
  for (let i = 0; i < 8; i++) await pedir({ m: "nota_criar", baralho: `${nome}::${i % 2 ? "Poderes" : "Direitos"}`, frente: `Pergunta ${i} ${nome}`, verso: `Resposta ${i}`, etiquetas: [] });
  const arvore = async () => (await pedir({ m: "baralhos" })).baralhos, minha = async () => (await arvore()).find((b) => b.id === did);
  const filho = async (n) => (await minha()).filhos.find((b) => b.nome.endsWith(n)).id;
  const vistos = (await quais("is:review -is:learn -is:suspended -is:buried -rated:30 deck:Frases::Casa")).slice(0, 7).map((x) => x.id);
  await pedir({ m: "cartoes_baralho", card_ids: vistos.slice(0, 4), deck_id: await filho("Direitos") });
  await pedir({ m: "cartoes_baralho", card_ids: vistos.slice(4), deck_id: await filho("Poderes") });
  await pedir({ m: "prova_ritmo", deck_id: did, novos: 1 });
  // os cartões emprestados são em inglês: sem dizer que é outra matéria, o app a juntaria ao Inglês
  const linguas = (await pedir({ m: "config_ler", chave: "ritfer:linguas" })).valor ?? {};
  await pedir({ m: "config_gravar", chave: "ritfer:linguas", valor: { ...linguas, [did]: "outra" } });
  const doTeste = `cid:${vistos.join(",")}`;

  const abrir = async (marcada) => {
    await provas(marcada ? { [did]: marcada } : {});
    const ctx = await nav.newContext({ viewport: { width: w, height: h }, hasTouch: celular, reducedMotion: "reduce", colorScheme: "dark", locale: "pt-BR", deviceScaleFactor: FOTOS && celular ? 2 : 1 });
    const p = await ctx.newPage(); p.setDefaultTimeout(9000);
    const erros = []; p.on("pageerror", (e) => erros.push(e.message));
    await p.goto(`${URL0}/#sem-guia`, { timeout: 40000 });
    await p.waitForSelector("[data-tela=baralhos]:visible", { timeout: 40000 });
    return { ctx, p, erros };
  };
  const irParaProva = async (p) => {
    await irParaMaterias(p); await p.waitForTimeout(400);
    await p.locator(".baralhos.raiz .baralho", { hasText: nome }).first().click();
    await p.locator("#aba-materia-prova").waitFor(); await p.waitForTimeout(400);
    await p.locator("#aba-materia-prova").click();
    await p.locator("#dia-da-prova, .prova .fatos").first().waitFor();
  };
  const largo = (p) => p.evaluate(() => {
    const o = [], d = document.documentElement;
    if (d.scrollWidth > document.documentElement.clientWidth + 1) o.push(`página larga: ${d.scrollWidth} em ${document.documentElement.clientWidth}`);
    for (const b of document.querySelectorAll("main button, main input")) {
      const r = b.getBoundingClientRect(); if (!r.width || getComputedStyle(b).visibility === "hidden") continue;
      // a fita dos assuntos rola de lado por desenho: o que passa ali se alcança com o dedo
      let rola = b.parentElement; while (rola && !/auto|scroll/.test(getComputedStyle(rola).overflowX)) rola = rola.parentElement;
      if (rola && rola !== d && rola !== document.body && rola.getBoundingClientRect().right <= document.documentElement.clientWidth + 1) continue;
      if (r.right > document.documentElement.clientWidth + 1 || r.left < -1) o.push(`fora da tela: "${(b.textContent || b.id).trim().slice(0, 30)}"`);
      if (matchMedia("(pointer: coarse)").matches && r.height < 43.5) o.push(`alvo de ${Math.round(r.height)} px: "${(b.textContent || b.id).trim().slice(0, 30)}"`);
    }
    return o.slice(0, 4).join("; ");
  });
  const foto = async (p, n) => { if (FOTOS) { await p.waitForTimeout(400); await p.screenshot({ path: join(FOTOS, `prova-${n}-${w}.png`), fullPage: true }); } };
  const item = async (oque, marcada, fn) => {
    if (SO && !SO.test(oque)) return;
    feitos++; let s;
    try {
      s = await abrir(marcada);
      const r = await fn(s.p) || await largo(s.p);
      if (r) throw new Error(r);
      if (s.erros.length) throw new Error(`erro de script: ${s.erros[0]}`);
      console.log(`ok     ${w} ${oque}`);
    } catch (e) {
      falhas++; console.log(`FALHOU ${w} ${oque}: ${String(e.message ?? e).split("\n").slice(0, 3).join(" ").slice(0, 330)}`);
      if (FOTOS) await s?.p.screenshot({ path: join(FOTOS, `ERRO-prova-${oque.replace(/[^\p{L}\d]+/gu, "-").slice(0, 40)}-${w}.png`) }).catch(() => {});
    } finally { await s?.ctx.close(); }
  };
  const texto = async (p, q) => (await p.locator(q).first().innerText()).replace(/\s+/g, " ").trim();
  /** responde "Bom" até o fim da sessão, ou só `n` vezes */
  const responder = async (p, n = 99) => {
    let feitas = 0;
    for (; feitas < n; feitas++) {
      await p.locator(".mostrar, .fim").first().waitFor();
      if (await p.locator(".fim").count()) break;
      await p.locator(".mostrar").click(); await p.locator('.nota[data-nota="3"]').waitFor(); await p.waitForTimeout(420);
      await p.locator('.nota[data-nota="3"]').click(); await p.waitForTimeout(420);
    }
    return feitas;
  };
  const semTemporario = async () => ((await arvore()).some((b) => b.filtrado) ? "sobrou o baralho temporário da revisão final" : "");
  const DE_LONGE = { data: dia(20), desde: dia(0) }, NA_RETA = { data: dia(2), desde: dia(-27) }, VESPERA = { data: dia(1), desde: dia(-27) };

  try {
    await item("marcar: a pergunta, a prévia dos dias e a data gravada", null, async (p) => {
      await irParaProva(p); await foto(p, "pergunta");
      await p.fill("#dia-da-prova", dia(20)); await p.locator(".previa .dia").first().waitFor();
      const linhas = await p.locator(".previa tbody tr").count(); if (linhas < 3) return `a prévia tem ${linhas} dias na tabela`;
      if (!/Faltam 20 dias\. Revisão final a partir de/.test(await texto(p, ".previa > p"))) return `a prévia diz "${await texto(p, ".previa > p")}"`;
      await foto(p, "previa"); await p.waitForTimeout(400); await p.getByRole("button", { name: "Marcar a data" }).click(); await p.locator(".prova .fatos").waitFor();
      if (await texto(p, ".prova h2") !== "20 dias") return `o título diz "${await texto(p, ".prova h2")}"`;
      if (!await p.evaluate(() => document.activeElement?.matches(".prova h2"))) return "o foco não foi para o título";
      const g = (await pedir({ m: "config_ler", chave: "ritfer:provas" })).valor?.[did]; if (g?.data !== dia(20) || g?.desde !== dia(0)) return `gravou ${JSON.stringify(g)}`;
      const [v, , n] = await p.locator(".fatos dd").allInnerTexts(); if (v !== "7" || n !== "8") return `conta ${v} vistos e ${n} novos, eram 7 e 8`;
      await foto(p, "caminho");
      // a mesma data aparece na lista das matérias
      await irParaMaterias(p); return /prova em 20 dias/.test(await texto(p, `.baralhos.raiz .baralho:has-text("${nome}")`)) ? "" : "a lista de matérias não diz quando é a prova";
    });
    await item("a faixa dos dias se lê pelo teclado", DE_LONGE, async (p) => {
      await irParaProva(p); const l = p.locator(".faixa .linha"); await l.waitFor(); await l.focus();
      await p.keyboard.press("ArrowRight"); await p.keyboard.press("End"); await p.waitForTimeout(60);
      const fim = await texto(p, ".faixa [role=status]"); if (!/revisão final/.test(fim)) return `o último dia diz "${fim}"`;
      await p.keyboard.press("Home"); await p.waitForTimeout(60);
      return /^Hoje: /.test(await texto(p, ".faixa [role=status]")) ? "" : `o primeiro dia diz "${await texto(p, ".faixa [role=status]")}"`;
    });
    await item("os assuntos, do mais fraco ao mais firme, abrem os cartões deles", DE_LONGE, async (p) => {
      await irParaProva(p); await p.locator(".assuntos li").nth(1).waitFor();
      const l = await p.locator(".assuntos li").evaluateAll((t) => t.map((x) => [x.querySelector("button").textContent, ...[...x.querySelectorAll("b, .total")].map((c) => parseInt(c.textContent))]));
      const parte = (x) => (x[1] + x[2] / 1000) / x[3];
      if (l.length !== 2 || parte(l[0]) > parte(l[1])) return `fora de ordem: ${JSON.stringify(l)}`;
      if (l.reduce((s, x) => s + x[3], 0) !== 15) return `os assuntos somam ${l.reduce((s, x) => s + x[3], 0)} cartões, eram 15`;
      await p.locator(".assuntos li button").first().click(); await p.locator(LINHA).first().waitFor();
      if (await p.locator("#aba-materia-cartoes").getAttribute("aria-selected") !== "true") return "não abriu os cartões";
      return igual(await p.locator(mesa ? ".coluna .assunto[aria-current=true]" : ".fita button[aria-pressed=true]").first().innerText().then((t) => t.split("\n")[0].trim()), l[0][0], "o assunto escolhido");
    });
    await item("os novos por dia mudam só até a prova", DE_LONGE, async (p) => {
      // vinte dias dão conta de oito novos com 1 por dia; em quatro, não
      await provas({ [did]: { data: dia(5), desde: dia(0) } }); await p.reload(); await p.waitForSelector("[data-tela=baralhos]:visible", { timeout: 40000 });
      await irParaProva(p); const b = p.getByRole("button", { name: /^Usar \d+ por dia$/ }); await b.waitFor();
      const n = +/\d+/.exec(await b.innerText())[0]; await b.click(); await p.getByText(new RegExp(`Com ${n} novos por dia`)).waitFor();
      if ((await pedir({ m: "prova_ritmo", deck_id: did })).novos !== n) return "o limite do baralho não mudou";
      await p.waitForTimeout(400); await p.getByRole("button", { name: "Tirar", exact: true }).click(); await p.locator("#dia-da-prova").waitFor();
      return igual((await pedir({ m: "prova_ritmo", deck_id: did })).novos, 1, "novos por dia depois de tirar a data");
    });
    const antes = await datas(doTeste);
    await item("a reta final passa a parte de hoje sem mudar data nenhuma", NA_RETA, async (p) => {
      await irParaProva(p); if (await texto(p, ".prova h2") !== "2 dias") return `o título diz "${await texto(p, ".prova h2")}"`;
      if (!/^0 de 7 já na revisão final/.test(await texto(p, ".dir .final"))) return `a conta diz "${await texto(p, ".dir .final")}"`;
      await foto(p, "reta");
      const b = p.getByRole("button", { name: /^Rever \d+/ }).first(), n = +/\d+/.exec(await b.innerText())[0]; if (n !== 4) return `a parte de hoje é ${n}, eram 4 (7 em 2 dias)`;
      await b.click(); await p.locator(".mostrar").waitFor(); await foto(p, "sessao");
      const feitas = await responder(p); if (feitas !== n) return `passaram ${feitas} cartões, eram ${n}`;
      const fim = await texto(p, "main"); if (!/Revisão final feita/.test(fim) || !/Nenhuma data mudou/.test(fim)) return `o fim diz "${fim.slice(0, 120)}"`;
      await foto(p, "fim"); await p.locator("button:has-text('Voltar à prova')").click(); await p.locator(".dir .final").waitFor();
      if (!/^4 de 7/.test(await texto(p, ".dir .final"))) return `depois, a conta diz "${await texto(p, ".dir .final")}"`;
      if (await datas(doTeste) !== antes) return "a revisão final mudou a data de um cartão";
      if ((await quais(`${doTeste} rated:1`)).length !== n) return "as respostas não ficaram no histórico";
      return semTemporario();
    });
    await item("sair no meio devolve os cartões ao lugar", VESPERA, async (p) => {
      await irParaProva(p); await p.getByRole("button", { name: /^(Adiantar|Rever) \d+/ }).first().click(); await p.locator(".mostrar").waitFor();
      await responder(p, 1); await p.waitForTimeout(300); await p.keyboard.press("Escape");
      await p.locator(".dir .final").waitFor(); await p.waitForTimeout(300);
      if (await datas(doTeste) !== antes) return "sair no meio mudou a data de um cartão";
      return semTemporario();
    });
    await item("o Hoje oferece a parte da revisão final", VESPERA, async (p) => {
      const l = p.locator(`[data-final="${did}"]`); await l.waitFor({ timeout: 20000 }); await foto(p, "hoje");
      const diz = (await l.innerText()).replace(/\s+/g, " ").trim(), n = +/(\d+) da revisão final/.exec(diz)?.[1]; if (!n) return `a linha diz "${diz}"`;
      await l.click(); await p.locator(".mostrar").waitFor(); await responder(p, n); await p.waitForTimeout(500);
      // acabada a parte do dia, a sequência segue para os cartões de hoje da matéria, e o temporário some
      const c = await pedir({ m: "prova_contas", deck_id: did, dias: 1, desde: 7 }); if (c.faltam) return `ainda faltam ${c.faltam}`;
      return await datas(doTeste) !== antes ? "mudou a data de um cartão" : semTemporario();
    });
    await item("no dia, a tela só propõe aquecer; depois, marcar outra", { data: dia(0), desde: dia(-30) }, async (p) => {
      await irParaProva(p); if (await texto(p, ".prova h2") !== "É hoje") return `o título diz "${await texto(p, ".prova h2")}"`;
      const a = await texto(p, ".prova .acoes"); if (!/^(Aquecer com|Você já viu tudo hoje)/.test(a)) return `no dia, a tela propõe "${a}"`;
      await foto(p, "dia"); await provas({ [did]: { data: dia(-2), desde: dia(-30) } }); await p.reload(); await p.waitForSelector("[data-tela=baralhos]:visible", { timeout: 40000 });
      await irParaProva(p); if (await texto(p, ".prova h2") !== "Passou") return `depois dela o título diz "${await texto(p, ".prova h2")}"`;
      await foto(p, "passou"); await p.getByRole("button", { name: "Marcar outra data" }).click(); await p.locator("#dia-da-prova").waitFor(); return igual(await p.inputValue("#dia-da-prova"), "", "o campo da data nova");
    });
    await item("as abas andam pelas setas, e o voltar sai da prova", DE_LONGE, async (p) => {
      await irParaProva(p); await p.locator("#aba-materia-prova").focus(); await p.keyboard.press("ArrowLeft"); await p.waitForTimeout(200);
      if (await p.evaluate(() => document.activeElement?.id) !== "aba-materia-cartoes") return "a seta não levou a Cartões";
      await p.keyboard.press("ArrowRight"); await p.locator(".prova .fatos").waitFor();
      return await p.locator("#aba-materia-prova").getAttribute("aria-selected") === "true" ? "" : "a seta não voltou à Prova";
    });
  } finally {
    // a coleção de teste fica como estava
    await provas({}); await pedir({ m: "prova_guardar" }).catch(() => {}); await pedir({ m: "config_gravar", chave: "ritfer:linguas", valor: linguas });
    const casa = (await arvore()).find((b) => b.nome === "Frases")?.filhos.find((b) => b.nome.endsWith("Casa"))?.id;
    if (casa) await pedir({ m: "cartoes_baralho", card_ids: vistos, deck_id: casa });
    await pedir({ m: "baralho_excluir", deck_ids: [did] });
  }
}
await nav.close();
console.log(falhas ? `${falhas} de ${feitos} falharam` : `${feitos} de ${feitos} ok`);
process.exit(falhas ? 1 : 0);
