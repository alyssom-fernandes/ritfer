// Ritfer: as matérias prontas, usadas como uma pessoa usaria: procurar ao digitar, ver uns cartões, adicionar, estudar na
// ordem da lista e desfazer; a mesma pronta não entra duas vezes; sem internet, a folha diz e deixa criar a matéria.
//   node ui/tools/regressao-prontos.mjs [endereço]
// RITFER_LARGURAS=390,1280  RITFER_SO=trecho do nome  RITFER_FOTOS=pasta  RITFER_MOTOR=webkit
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { motor, MOTOR, pagina } from "./motor.mjs";
import { capasCortadas, irParaMaterias } from "./ir.mjs";

const URL0 = (process.argv[2] ?? "http://127.0.0.1:5173").replace(/\/$/, ""), LARGURAS = (process.env.RITFER_LARGURAS ?? "390,1280").split(",").map(Number);
const SO = process.env.RITFER_SO?.toLowerCase(), FOTOS = process.env.RITFER_FOTOS;
if (FOTOS) mkdirSync(FOTOS, { recursive: true });
const navegador = await motor.launch();
let certos = 0;
const falhas = [];
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const pedir = async (corpo) => {
  const r = await (await fetch(`${URL0}/ritfer`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) })).json();
  if (r.erro) throw new Error(`${corpo.m}: ${r.erro}`);
  return r;
};
const total = async (busca) => (await pedir({ m: "buscar", busca, limite: 1 })).total;
const DELA = '"deck:Capitais do mundo"';
/** o que uma volta interrompida deixou */
const limpar = async () => { const t = (await pedir({ m: "prontos_tem" })).tem.capitais; if (t) await pedir({ m: "baralho_excluir", deck_ids: [(await pedir({ m: "baralhos" })).baralhos.find((b) => b.nome === "Capitais do mundo")?.id ?? t.deck_id] }); };
await limpar();

async function item(nome, larg, fazer, opcoes = {}) {
  if (SO && !nome.toLowerCase().includes(SO)) return;
  const cx = await navegador.newContext({ ...pagina(larg, larg < 700 ? 844 : 800), ...opcoes });
  const pg = await cx.newPage(), erros = [];
  pg.on("pageerror", (e) => erros.push(e.message));
  try {
    await pg.goto(`${URL0}/#sem-guia`, { waitUntil: "load" });
    pg.setDefaultTimeout(12_000);
    await pg.waitForSelector("[data-tela=baralhos]:visible", { timeout: 40_000 });
    await irParaMaterias(pg);
    await fazer(pg, larg, cx);
    if (erros.length) throw new Error(`erro na página: ${erros[0]}`);
    certos++; console.log(`ok   ${larg} ${nome}`);
  } catch (e) {
    falhas.push(`${larg} ${nome}`);
    console.log(`FALHOU ${larg} ${nome}: ${String(e.message).split("\n")[0].slice(0, 260)}`);
    if (FOTOS) await pg.screenshot({ path: join(FOTOS, `ERRO-${larg}-${nome.replace(/[^a-z0-9]+/gi, "-").slice(0, 50)}.png`) }).catch(() => {});
  } finally { await cx.close(); }
}
const conferir = (certo, mensagem) => { if (!certo) throw new Error(mensagem); };
const foto = async (pg, nome) => { if (FOTOS) await pg.screenshot({ path: join(FOTOS, `${nome}.png`) }); };
const folha = async (pg) => {
  await pg.locator("button", { hasText: /^\s*Nova matéria/ }).filter({ visible: true }).first().click();
  await pg.locator("dialog.folha[open] [data-pronto]").first().waitFor();
};

for (const larg of LARGURAS) {
  await item("no computador, as prontas ficam embaixo das matérias e abrem na prévia", larg, async (pg) => {
    const meus = await pg.locator(".baralhos.raiz .baralho").count(), ha = pg.locator(".para-comecar [data-pronto]");
    if (larg < 1100 || meus > 6) { await espera(600); conferir(!(await ha.count()), "a vitrine aparece onde não devia"); return; }
    await ha.first().waitFor(); await espera(400); await foto(pg, `para-comecar-${larg}`);
    conferir(!(await capasCortadas(pg)).length, "capa cortada");
    conferir(!(await pg.locator('.para-comecar [data-pronto="capitais"]').count()) === !!(await pedir({ m: "prontos_tem" })).tem.capitais, "mostra uma que a pessoa já tem, ou esconde uma que ela não tem");
    const p = pg.locator(".para-comecar [data-pronto]").first(), nome = await p.locator(".nome").innerText();
    await p.focus(); await pg.keyboard.press("Enter"); await pg.locator("dialog.folha[open]").waitFor(); await espera(500);
    conferir((await pg.locator("dialog.folha[open]").innerText()).includes(nome), "a folha não abriu na prévia da escolhida");
    await pg.keyboard.press("Escape"); await espera(500);
    conferir(await pg.locator("dialog.folha[open] [data-pronto]").count() || !(await pg.locator("dialog.folha[open]").count()), "o Esc não voltou");
  });
  await item("o que se digita deixa só as prontas sobre isso, e o resto volta ao apagar", larg, async (pg) => {
    await folha(pg);
    const todas = await pg.locator("dialog.folha [data-pronto]").count();
    conferir(todas >= 10, `${todas} prontas à mostra`);
    const cortadas = await capasCortadas(pg); conferir(!cortadas, `a capa corta: ${cortadas}`);
    await foto(pg, `folha-${larg}`);
    await pg.fill("dialog.folha input", "Direito Constitucional");
    await pg.waitForFunction(() => document.querySelectorAll("dialog.folha [data-pronto]").length === 1);
    conferir((await pg.locator("dialog.folha [data-pronto]").getAttribute("data-pronto")) === "constituicao", "não achou a Constituição");
    await pg.fill("dialog.folha input", "Contabilidade");
    await pg.waitForFunction((n) => document.querySelectorAll("dialog.folha [data-pronto]").length === n, todas);
  });

  await item("a prévia vira o cartão, troca de cartão e volta para a lista", larg, async (pg) => {
    await folha(pg);
    await pg.locator("dialog.folha [data-pronto=capitais]").click();
    const quadro = pg.frameLocator("dialog.folha .palco iframe:not(.espera)");
    await quadro.first().getByText("Brasil").first().waitFor();
    await foto(pg, `previa-${larg}`);
    await pg.getByRole("button", { name: "Ver a resposta" }).click();
    await pg.locator("dialog.folha .palco.virado").waitFor();
    await espera(500);
    await foto(pg, `previa-virada-${larg}`);
    await pg.getByRole("button", { name: "Outro cartão" }).click();
    await pg.waitForFunction(() => !document.querySelector("dialog.folha .palco.virado"));
    // um toque fora do palco não fecha; o voltar leva à lista, com a folha aberta
    await pg.goBack();
    await pg.locator("dialog.folha [data-pronto=capitais]").waitFor();
    conferir(await pg.locator("dialog.folha[open]").count() === 1, "o voltar fechou a folha inteira");
  });

  await item("adicionar, estudar na ordem da lista e desfazer", larg, async (pg) => {
    await folha(pg);
    await pg.locator("dialog.folha [data-pronto=capitais]").click();
    await pg.getByRole("radio", { name: "5", exact: true }).click();
    await pg.getByRole("button", { name: /^Adicionar/ }).click();
    await pg.locator("dialog.folha").waitFor({ state: "detached", timeout: 60_000 });
    const n = await total(DELA);
    conferir(n === 385, `${n} cartões na coleção, e não 385`);
    // a matéria abre, com o nome dela, e o aviso traz o Desfazer
    await pg.getByRole("heading", { name: "Capitais do mundo" }).first().waitFor();
    await pg.locator(".v-aviso.geral", { hasText: "385 cartões" }).getByRole("button", { name: "Desfazer" }).waitFor();
    await foto(pg, `materia-${larg}`);
    const opcoes = await pedir({ m: "opcoes_ler", deck_id: (await pedir({ m: "baralhos" })).baralhos.find((b) => b.nome === "Capitais do mundo").id });
    conferir(opcoes.novos === 5, `novos por dia: ${opcoes.novos}`);
    // de novo: a vitrine diz que ela já está aqui, e a prévia abre a matéria em vez de repetir
    await irParaMaterias(pg);
    await folha(pg);
    await pg.locator("dialog.folha [data-pronto=capitais]", { hasText: "Já está nas suas matérias" }).click();
    conferir(await pg.getByRole("button", { name: /^Adicionar/ }).count() === 0, "ofereceu adicionar de novo");
    await pg.getByRole("button", { name: "Abrir", exact: true }).click();
    await pg.getByRole("heading", { name: "Capitais do mundo" }).first().waitFor();
    await pedir({ m: "desfazer" });
    conferir((await total(DELA)) === 0, "o desfazer deixou cartões");
  });

  // a bandeira quadrada (Suíça, Vaticano) tomava o cartão inteiro, e a pergunta ficava fora da vista
  if (larg >= 1100) await item("no cartão ao lado da lista, a foto cede altura para a pergunta aparecer", larg, async (pg) => {
    await folha(pg);
    await pg.locator("dialog.folha [data-pronto=bandeiras]").click();
    await pg.getByRole("button", { name: /^Adicionar/ }).click();
    await pg.locator("dialog.folha").waitFor({ state: "detached", timeout: 60_000 });
    try {
      await pg.getByRole("heading", { name: "Bandeiras do mundo" }).first().waitFor();
      await pg.locator(".mesa .v-busca").first().fill("Vaticano"); await espera(1500);
      const q = pg.frames().filter((f) => f !== pg.mainFrame()).at(-1);
      const r = await q.evaluate(() => { const d = document.documentElement, i = document.querySelector("img"); return { sobra: d.scrollHeight - d.clientHeight, foto: Math.round(i?.clientHeight ?? 0), texto: document.body.innerText.trim() }; });
      await foto(pg, `foto-cede-${larg}`);
      conferir(/país/.test(r.texto) && r.foto >= 100, `cartão errado: ${JSON.stringify(r)}`);
      conferir(r.sobra <= 1, `o cartão rola ${r.sobra} px, com a foto de ${r.foto} px`);
    } finally { await pedir({ m: "desfazer" }); }
  });
  await item("sem os arquivos das prontas, a folha diz e a matéria nova se cria", larg, async (pg) => {
    // a lista já veio com as Matérias (no computador, elas a mostram embaixo): a página recomeça sem ela
    await pg.route("**/baralhos/**", (r) => r.abort()); await pg.reload(); await pg.waitForSelector("[data-tela=baralhos]:visible", { timeout: 40_000 }); await irParaMaterias(pg);
    conferir(!(await pg.locator(".para-comecar").count()), "sem os arquivos, sobrou a vitrine vazia nas Matérias");
    await pg.locator("button", { hasText: /^\s*Nova matéria/ }).filter({ visible: true }).first().click();
    await pg.locator("dialog.folha .prontas [role=alert]").waitFor();
    conferir(await pg.locator("dialog.folha input").isEnabled(), "o campo ficou preso");
  });

  await item("matéria sem cartões: um toque abre a criação já em colar, e não há busca que não acha nada", larg, async (pg) => {
    const nome = `Vazia ${Date.now().toString(36)} ${larg}`;
    try {
      await folha(pg); await pg.locator("dialog[open] input").first().fill(nome); await pg.keyboard.press("Enter");
      await pg.locator(".primeiro").waitFor(); await foto(pg, `${larg}-materia-vazia`);
      conferir(!(await pg.locator("main .v-busca:visible").count()), "a matéria sem cartões mostra a busca");
      await pg.locator(".primeiro .v-grande").click();
      await pg.locator("dialog[open] textarea").waitFor();
      conferir((await pg.locator("#aba-varios").getAttribute("aria-selected")) === "true", "a criação não abriu em Vários");
    } finally {
      const b = (await pedir({ m: "baralhos" })).baralhos.find((x) => x.nome === nome); if (b) await pedir({ m: "baralho_excluir", deck_ids: [b.id] });
    }
  });
  await item("língua sem o pacote: diz o que vem, e de um toque até a Trilha nunca há tela vazia", larg, async (pg) => {
    const achar = async () => (await pedir({ m: "baralhos" })).baralhos.find((x) => x.nome === "Francês"), tinha = await achar();
    if (!tinha) { await pedir({ m: "baralho_criar", nome: "Francês" }); await pg.reload({ waitUntil: "load" }); await pg.waitForSelector("[data-tela=baralhos]:visible"); await irParaMaterias(pg); }
    try {
      await pg.locator("[data-materia=fr]:visible").first().click();
      await pg.locator("#aba-ingles-trilha").click(); await pg.locator(".porta.vem li").nth(2).waitFor();
      conferir(/^Baixar, [\d,]+ MB$/.test((await pg.locator(".vem .v-grande").innerText()).trim()), "o botão não diz o tamanho");
      await foto(pg, `${larg}-lingua-sem-pacote`);
      await pg.evaluate(() => { window.__vazios = 0; const olha = () => { const t = document.querySelector("#painel-ingles")?.innerText.trim() ?? ""; if (t.length < 20) window.__vazios++; requestAnimationFrame(olha); }; requestAnimationFrame(olha); });
      await pg.locator(".vem .v-grande").click(); await pg.locator(".licao .v-ir").waitFor({ timeout: 30_000 }); await espera(300);
      const vazios = await pg.evaluate(() => window.__vazios);
      conferir(vazios <= 2, `${vazios} quadros sem nada entre o Baixar e a Trilha`);
    } finally { if (!tinha) { const b = await achar(); if (b) await pedir({ m: "baralho_excluir", deck_ids: [b.id] }); } }
  });
  await item("fontes e licenças: o aplicativo, as línguas e cada matéria, com o crédito de cada imagem", larg, async (pg) => {
    await pg.goto(`${URL0}/#ajustes/fontes`, { waitUntil: "load" });
    await pg.getByRole("heading", { name: "As matérias prontas" }).waitFor();
    conferir((await pg.locator("details").count()) >= 10, "faltam matérias");
    await pg.locator("details", { hasText: "Quadros famosos" }).locator("summary").click();
    await pg.waitForFunction(() => [...document.querySelectorAll("details[open] .miudas li")].length === 80);
    await foto(pg, `fontes-${larg}`);
  });
}
await navegador.close();
await limpar();
console.log(falhas.length ? `${certos} certos, ${falhas.length} falharam:\n  ${falhas.join("\n  ")}` : `matérias prontas (${MOTOR}): ${certos} itens, 0 falhas`);
process.exit(falhas.length ? 1 : 0);
