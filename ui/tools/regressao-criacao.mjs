// Ritfer: o Hoje diz o que há de verdade, o voltar não sai do app, o texto digitado não se perde, o
// desfazer vale em qualquer tela, um baralho se renomeia, muda de lugar, exporta e exclui, a lista
// anda pelo teclado, e criar e importar (lista colada, planilha com títulos e colunas a mais, lacuna
// sem código, partes de uma imagem). Tudo pela interface, conferindo no núcleo.
// Uso: node tools/regressao-criacao.mjs [URL do app de desenvolvimento] (RITFER_LARGURAS=390 roda só o celular;
//   RITFER_SO=texto,outro roda só os itens com um dos textos no nome)
// Precisa do Vite e do servidor_dev com uma CÓPIA da coleção: o roteiro cria cartões e baralhos com
// uma marca própria e os apaga no fim.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { buscarCartoes, editarCartao, escolherCartoes, folhaDoBaralho, irParaMaterias, LINHA, MARCADA, naMesa, SALVAR, sairDaBusca } from "./ir.mjs";
import { join } from "node:path";
import { motor } from "./motor.mjs";

const FOTOS = process.env.RITFER_FOTOS;
const SO = process.env.RITFER_SO?.toLowerCase();
const URL0 = (process.argv[2] ?? "http://127.0.0.1:5173").replace(/\/$/, "");
const pedir = async (corpo) => {
  const r = await (await fetch(`${URL0}/ritfer`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) })).json();
  if (r.erro) throw new Error(r.erro);
  return r;
};
const quantos = async (busca) => (await pedir({ m: "buscar", busca, limite: 1 })).total;
const config = (chave) => pedir({ m: "config_ler", chave }).then((r) => r.valor ?? null);
const IMAGEM = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAoAAAAHCAIAAAC+zks0AAAAEklEQVR4nGP4z8DAgBsTlhy+agCHCQ5WZk0pHAAAAABJRU5ErkJggg==", "base64");

/** apaga o que o roteiro criou: os baralhos com a marca no nome e os cartões que sobraram fora deles */
async function limpar(marca) {
  const ids = [], andar = (l) => l.forEach((x) => (x.nome.includes(marca) ? ids.push(x.id) : andar(x.filhos)));
  andar((await pedir({ m: "baralhos" })).baralhos);
  if (ids.length) await pedir({ m: "baralho_excluir", deck_ids: ids }).catch(() => {});
  const resto = (await pedir({ m: "buscar", busca: marca, so_ids: true })).ids;
  if (resto?.length) await pedir({ m: "notas_excluir", card_ids: resto }).catch(() => {});
}
const b = await motor.launch();
let falhas = 0, feitos = 0;
const quer = ([w]) => !process.env.RITFER_LARGURAS || process.env.RITFER_LARGURAS.split(",").includes(String(w));
try {
  for (const [w, h] of [[390, 844], [1536, 864]].filter(quer)) {
    const p = await b.newPage({ viewport: { width: w, height: h }, reducedMotion: "reduce", hasTouch: w < 720, isMobile: w < 720 });
    p.setDefaultTimeout(6000);
    const erros = [];
    p.on("pageerror", (e) => erros.push(e.message));
    const espera = (ms) => p.waitForTimeout(ms);
    // o filtro de toque duplo (lib/toqueDuplo.ts) engole um segundo toque no mesmo ponto antes de 350 ms:
    // o roteiro clica no passo de uma pessoa
    const clicar = p.click.bind(p);
    p.click = async (...a) => { await espera(360); return clicar(...a); };
    const m = `c${Date.now().toString(36)}${w}`, D1 = `Direito ${m}`, D2 = `Anatomia ${m}`;
    const igual = (tem, quer, oque) => (tem === quer ? "" : `${oque}: ${JSON.stringify(tem)}, esperava ${JSON.stringify(quer)}`);
    const abrir = async () => {
      // o Vite pode estar recarregando a página bem agora: a segunda tentativa já o encontra parado
      await p.goto("about:blank").catch(() => p.goto("about:blank"));
      await p.goto(`${URL0}/#sem-guia`, { timeout: 40000 });
      await p.waitForSelector(".hoje h1", { timeout: 40000 });
      await espera(500);
    };
    const item = async (nome, fn) => {
      if (SO && !SO.split(",").some((t) => nome.toLowerCase().includes(t))) return;
      feitos++;
      const antes = erros.length;
      try {
        await abrir();
        const r = await fn();
        if (r) throw new Error(r);
        if (erros.length > antes) throw new Error(`erro de script: ${erros.at(-1)}`);
        console.log(`ok     ${w} ${nome}`);
      } catch (e) {
        falhas++; console.log(`FALHOU ${w} ${nome}: ${String(e.message ?? e).split("\n").slice(0, 3).join(" ").slice(0, 300)}`);
        if (FOTOS) await p.screenshot({ path: join(FOTOS, `falha-${w}-${nome.replace(/[^\p{L}\d]+/gu, "-").slice(0, 60)}.png`) }).catch(() => {});
      }
    };
    const id = async (nome) => (await pedir({ m: "baralho_criar", nome })).id;
    const criar = (baralho, frente, verso, etiquetas = [m]) => pedir({ m: "nota_criar", baralho, frente, verso, etiquetas });
    const baralhos = async () => { await irParaMaterias(p); await espera(200); };
    const folhaDe = (nome, dentro) => folhaDoBaralho(p, nome, dentro);
    const buscar = async (q) => { await buscarCartoes(p, q); await p.waitForSelector(LINHA); };
    const novo = async (tipo = "Frente e verso") => { await p.click("[data-acao=novo]:visible"); await p.waitForSelector("dialog select"); await p.selectOption("dialog select", { label: tipo }); await espera(100); };
    const h1 = () => p.innerText("main h1");
    const colar = (sel, texto) => p.locator(sel).evaluate((el, t) => { el.focus(); const d = new DataTransfer(); d.setData("text/plain", t); el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true })); }, texto);

    // ------------------------------------------------------------------ Hoje
    await item("Hoje: o total é a soma dos baralhos, e nenhum plano nasce sozinho", async () => {
      const did = await id(D1);
      for (let i = 0; i < 3; i++) await criar(D1, `Artigo ${i} ${m}`, "Lei.");
      await id(D2); await criar(D2, `Fêmur ${m}`, "Coxa.");
      await abrir();
      const arvore = (await pedir({ m: "baralhos" })).baralhos.filter((x) => !(x.filtrado && x.nome.startsWith("Recuperação")));
      const soma = arvore.reduce((s, x) => s + x.novos + x.aprendizado + x.revisao, 0);
      const dito = Number((await h1()).replace(/\./g, "").match(/\d+/)?.[0]);
      if (!(await config("ritfer:plano")) && dito !== soma) return igual(dito, soma, "o título");
      if (!(await p.locator(".montes [data-materia]").count())) return "não diz quanto é de cada baralho";
      await p.click(".comecar"); await p.waitForSelector(".estudo, .palco");
      if (await config("ritfer:recuperacao").then((v) => v?.did)) return "montou o baralho do plano sem ninguém escolher";
      return did ? "" : "sem baralho";
    });
    await item("Hoje: o que o limite segurou se libera ali", async () => {
      const did = await id(D1);
      await pedir({ m: "limite_hoje", deck_id: did, novos: 1 });
      await abrir();
      await p.locator(".atraso", { hasText: /espera/ }).getByRole("button", { name: "Liberar hoje" }).first().click(); await espera(900);
      const l = await pedir({ m: "limite_hoje", deck_id: did });
      return igual(l.novos_segurados, 0, "novos segurados depois de liberar");
    });
    await item("Hoje: palavra longa não se parte no título", async () => (await p.locator("main h1").evaluate((e) => getComputedStyle(e).overflowWrap)) === "anywhere" ? "o título parte palavra" : "");
    await item("um toque dado enquanto o app abre vale assim que der", async () => {
      await p.route("**/ritfer", async (r) => { if ((r.request().postData() ?? "").includes('"estado"')) await new Promise((x) => setTimeout(x, 900)); await r.continue().catch(() => {}); });
      await p.goto("about:blank"); await p.goto(`${URL0}/#sem-guia`, { waitUntil: "commit" });
      await p.waitForSelector("[data-tela=baralhos]:visible"); await p.locator("[data-tela=baralhos]:visible").click({ force: true });
      await p.waitForSelector("main h1"); await espera(600);
      await p.unroute("**/ritfer");
      return igual(await h1(), "Matérias", "a tela");
    });
    await item("a sequência que acabou é dita uma vez, sem culpa", async () => {
      // o histórico da demonstração não tem 100 dias seguidos: a resposta do núcleo é que muda
      await p.route("**/ritfer", async (r) => {
        const c = JSON.parse(r.request().postData() ?? "{}");
        if (c.m !== "historico") return r.continue();
        const j = await (await r.fetch()).json();
        return r.fulfill({ json: { ...j, dias: Array.from({ length: 102 }, (_, k) => ({ dias_atras: 5 + k, ms: 60000, revisoes: 10 })) } });
      });
      await p.evaluate(() => localStorage.removeItem("ritfer:sequencia-fim")); await abrir();
      const t = await p.innerText(".hoje"); if (!t.includes("Você fez 102 dias seguidos. A contagem recomeça hoje.")) { await p.unroute("**/ritfer"); return "a tela não diz nada da sequência que acabou"; }
      await p.evaluate(() => { const v = JSON.parse(localStorage.getItem("ritfer:sequencia-fim")); localStorage.setItem("ritfer:sequencia-fim", JSON.stringify({ ...v, dito: v.dito - 1 })); }); await abrir();
      const de = (await p.innerText(".hoje")).includes("dias seguidos. A contagem"); await p.unroute("**/ritfer");
      return de ? "repete no dia seguinte" : "";
    });
    await item("quem traz o backup do Anki vê o que chegou, e não o questionário", async () => {
      // o app instalado pede o arquivo ao sistema: aqui, os comandos dele são respondidos pelo servidor de desenvolvimento
      const q = await b.newPage({ viewport: { width: w, height: h }, reducedMotion: "reduce" }); q.setDefaultTimeout(8000);
      try {
        await q.addInitScript(() => { let trouxe = false; window.__TAURI_INTERNALS__ = { invoke: async (c, a) => {
          if (c === "importar_colecao") { trouxe = true; return '{"ok":true}'; }
          if (c !== "ritfer") return "{}";
          const m = JSON.parse(a.pedido).m; if (m === "estado" && !trouxe) return '{"aberta":false}';
          return (await fetch("/ritfer", { method: "POST", headers: { "Content-Type": "application/json" }, body: a.pedido })).text();
        } }; });
        await q.goto(`${URL0}/#boas-vindas`); await q.waitForSelector(".boas-vindas h1");
        if (await q.locator("dialog[open]").count()) await q.keyboard.press("Escape");
        await q.evaluate(() => localStorage.clear()); await q.click(".boas-vindas summary"); await q.waitForTimeout(400); await q.click("button:has-text('Escolher um arquivo')");
        await q.waitForSelector("dialog[open]"); const t = await q.innerText("dialog[open]");
        const total = (await pedir({ m: "resumo" })).cartoes;
        return !t.includes("Cartões") || !t.includes("Revisões") || !t.includes("Dias de estudo") ? `a folha aberta diz: ${t.slice(0, 80)}` : !t.includes(total.toLocaleString("pt-BR")) ? "o recibo não traz o total de cartões" : "";
      } finally { await q.close(); }
    });
    if (w < 720) await item("celular deitado: a barra não tapa o botão de estudar", async () => {
      await p.setViewportSize({ width: 667, height: 375 }); await espera(300);
      const r = await p.locator(".comecar").evaluate((e) => { e.scrollIntoView({ block: "end" }); const c = e.getBoundingClientRect(); const t = document.elementFromPoint(c.x + c.width / 2, c.y + c.height / 2); return e.contains(t); });
      const nome = await p.locator("[data-tela=baralhos]:visible").first().evaluate((e) => e.getBoundingClientRect().width);
      await p.setViewportSize({ width: w, height: h });
      return !r ? "outro elemento cobre o botão" : nome < 10 ? "a barra perdeu os nomes" : "";
    });

    // ------------------------------------------------------------------ voltar e rascunho
    await item("voltar fecha a folha, depois a tela, e não sai do app", async () => {
      await folhaDe(D1);
      await p.goBack(); await espera(300);
      if (await p.locator("dialog[open]").count()) return "a folha ficou aberta";
      if ((await h1()) !== D1) return `saiu da matéria: ${await h1()}`;
      await p.goBack(); await espera(500);
      if ((await h1()) !== "Matérias") return `da matéria foi para ${await h1()}`;
      await p.goBack(); await espera(500);
      return (await p.locator(".hoje").count()) ? "" : "não voltou para o Hoje";
    });
    await item("o que se digita num cartão novo volta ao reabrir, com Descartar", async () => {
      await novo(); await p.fill("#campo-0", `Rascunho ${m}`); await espera(400);
      await p.goBack(); await espera(300);
      await p.click("[data-acao=novo]:visible"); await p.waitForSelector(".rascunho");
      const r = igual(await p.innerText("#campo-0"), `Rascunho ${m}`, "o campo"); if (r) return r;
      await p.reload(); await p.waitForSelector(".hoje h1"); await p.click("[data-acao=novo]:visible"); await p.waitForSelector(".rascunho");
      await p.click(".rascunho button"); await espera(400);
      return igual((await p.innerText("#campo-0")).trim(), "", "o campo depois de descartar") || igual(await p.evaluate(() => localStorage.getItem("ritfer:rascunho:novo-cartao")), null, "o rascunho guardado");
    });

    // ------------------------------------------------------------------ desfazer e editar
    await item("salvar diz Salvo, com Desfazer que não some, e Ctrl+Z desfaz noutra tela", async () => {
      await buscar(`Artigo ${m}`);
      await editarCartao(p, p.locator(LINHA).first()); await p.waitForSelector(".v-escreve .rico");
      await p.locator(".v-escreve .rico").nth(1).fill(`Mudado ${m}`);
      await p.click(SALVAR); await p.waitForSelector(".v-aviso:has-text('Salvo')");
      await espera(9000);
      if (!(await p.locator(".v-aviso:has-text('Salvo')").count())) return "o aviso sumiu sozinho";
      if (await quantos(`"Mudado ${m}"`) !== 1) return "não gravou";
      await sairDaBusca(p); await espera(200);
      await p.locator("[data-tela=relatorios]:visible").click(); await espera(500);
      await p.keyboard.press("Control+z"); await espera(700);
      return igual(await quantos(`"Mudado ${m}"`), 0, "o texto novo depois do Ctrl+Z");
    });
    await item("criar com a busca aberta não perde a busca, a rolagem nem a seleção", async () => {
      await buscar(m); await escolherCartoes(p, 0);
      await p.evaluate(() => (document.querySelector(".busca-tela, .mesa").dataset.mesma = "sim"));
      await p.keyboard.press("Alt+n"); await p.waitForSelector("dialog select"); await p.selectOption("dialog select", { label: "Frente e verso" });
      await p.fill("#campo-0", `Criado no meio ${m}`); await p.fill("#campo-1", "Sim."); await p.click("dialog .acima"); await p.waitForSelector(".criado");
      await p.click("dialog .texto"); await espera(900);
      if (!(await p.locator("[data-mesma]").count())) return "a tela foi remontada";
      return igual(await p.inputValue(".v-busca"), m, "a busca") || igual(await p.locator(MARCADA).count(), 1, "selecionados");
    });

    // ------------------------------------------------------------------ baralhos
    await item("renomear, mover para dentro, exportar e excluir um baralho", async () => {
      const nome = `Mudar ${m}`, outro = `Mudado de nome ${m}`;
      await id(D1); await id(nome); await criar(nome, `Um ${m}`, "1"); await criar(nome, `Dois ${m}`, "2"); await abrir();
      await folhaDe(nome); await p.click("dialog button:has-text('Renomear')");
      await p.fill("dialog input", outro); await p.keyboard.press("Enter"); await p.waitForSelector(`main :is(h1, .baralho):has-text("${outro}")`);
      await folhaDe(outro); await p.locator("dialog").getByRole("button", { name: /^Mover/ }).click(); await espera(400); await p.locator("dialog li button", { hasText: D1 }).click(); await espera(900);
      const den = igual(await quantos(`"deck:${D1}::${outro}"`), 2, "cartões no lugar novo"); if (den) return den;
      await folhaDe(outro, D1); await p.click("dialog button:has-text('Exportar')"); await p.click("dialog button:has-text('Preparar o arquivo')");
      await p.waitForSelector("dialog button:has-text('Salvar o arquivo (2 cartões)')", { timeout: 20000 });
      const [baixado] = await Promise.all([p.waitForEvent("download"), p.click("dialog button:has-text('Salvar o arquivo')")]);
      if (!baixado.suggestedFilename().endsWith(".apkg")) return `baixou ${baixado.suggestedFilename()}`;
      await espera(400); await folhaDe(outro, D1); await p.click("dialog button.perigo"); await p.waitForSelector("dialog .v-perigo");
      if (!(await p.innerText("dialog")).includes("2 cartões")) return "não diz quantos cartões vão junto";
      if (await p.evaluate(() => document.activeElement.classList.contains("v-perigo"))) return "o foco começa em Excluir";
      await p.click("dialog .v-perigo"); await espera(900);
      const ex = igual(await quantos(`"deck:${D1}::${outro}"`), 0, "cartões depois de excluir"); if (ex) return ex;
      await p.click(".v-aviso button:has-text('Desfazer')"); await espera(900);
      return igual(await quantos(`"deck:${D1}::${outro}"`), 2, "cartões depois de desfazer");
    });
    await item("novos por dia digitável, e só hoje", async () => {
      const did = await id(D1), antes = await pedir({ m: "opcoes_ler", deck_id: did });
      await folhaDe(D1); await p.click("dialog button:has-text('Opções')");
      await p.fill("[aria-label='Cartões novos por dia']", "37"); await espera(1000);
      const r = igual((await pedir({ m: "opcoes_ler", deck_id: did })).novos, 37, "novos por dia");
      await pedir({ m: "opcoes_gravar", deck_id: did, novos: antes.novos }); if (r) return r;
      await p.fill("[aria-label='Cartões novos só hoje']", "11"); await p.keyboard.press("Tab"); await espera(700);
      const l = await pedir({ m: "limite_hoje", deck_id: did });
      await pedir({ m: "limite_hoje", deck_id: did, novos: null });
      return igual(l.novos, 11, "novos só hoje") || igual(l.novos_so_hoje, true, "só hoje");
    });
    if (w > 720) await item("teclas: Enter na folha estuda, setas, Shift e Ctrl marcam, letras do Anki", async () => {
      await folhaDe(D1); await p.keyboard.press("Enter"); await p.waitForSelector(".palco"); await p.goBack();
      // o WebKit do teste é mais lento: espera a página, e depois a lista, em vez de um tempo fixo
      await p.waitForSelector(".palco", { state: "detached" }); await p.waitForSelector(".baralhos, .mesa"); await espera(500);
      await p.keyboard.press("b"); await p.waitForSelector(".topo-busca, .mesa .v-busca:focus");
      await p.keyboard.type(m); await espera(1000); await p.waitForSelector(LINHA); await p.keyboard.press("ArrowDown"); await espera(150);
      if (!(await p.evaluate(() => document.activeElement.matches(".achado, .fila")))) return "a seta não desce do campo para a lista";
      await p.locator(LINHA).nth(0).click({ modifiers: ["Control"] }); await p.locator(LINHA).nth(2).click({ modifiers: ["Shift"] });
      const s = igual(await p.locator(MARCADA).count(), 3, "marcados com Shift"); if (s) return s;
      await p.locator(LINHA).nth(1).click({ modifiers: ["Control"] });
      const c = igual(await p.locator(MARCADA).count(), 2, "marcados depois do Ctrl"); if (c) return c;
      await p.keyboard.press("Escape"); await p.keyboard.press("Escape"); await p.keyboard.press("Escape"); await espera(300);
      await p.evaluate(() => document.activeElement?.blur());
      await p.keyboard.press("t"); await espera(500); if (!(await p.locator(".progresso").count())) return "T não abre o Progresso";
      await p.keyboard.press("d"); await espera(400); if (!(await p.locator(".baralhos, .mesa").count())) return `D abriu ${await h1()}`;
      await p.keyboard.press("?"); await p.waitForSelector("dialog[open]"); await p.keyboard.press("Escape"); await espera(200);
      await p.keyboard.press("a"); await p.waitForSelector("dialog #campo-0"); await p.keyboard.press("Escape");
    });
    await item("a lista se ordena", async () => {
      // no computador, quem ordena é o título da coluna
      await buscar(m); if (naMesa(p)) await p.click(".titulos button:has-text('Pergunta')"); else await p.selectOption(".ordem select", { label: "Frente, de A a Z" }); await espera(900);
      const l = await p.locator(LINHA).locator("b").allInnerTexts(); if (l.length < 3) return `só ${l.length} linhas`;
      return igual(l.join("|"), [...l].sort((x, y) => x.localeCompare(y, "pt-BR")).join("|"), "a ordem");
    });
    await item("a fórmula aparece na lista como texto, e não como código", async () => {
      const F = `Fórmulas ${m}`; await id(F);
      await criar(F, "Metade \\(\\frac{a}{2}\\), com x\\(&lt;\\)y", "\\[\\sqrt{x^2} \\leq 3\\]");
      await buscar(`deck:"${F}"`);
      // no computador, a resposta está no cartão ao lado e, em tela larga, na tabela
      const l = await p.locator(LINHA).first().innerText();
      return /\\|frac|sqrt/.test(l) ? `código na linha: ${l}` : l.includes("Metade a/2, com x < y") ? "" : `linha: ${l}`;
    });

    // ------------------------------------------------------------------ criar
    await item("o tipo do + é o que a pessoa escolheu, não o do último cartão criado pelo app", async () => {
      await p.evaluate(() => localStorage.removeItem("ritfer:ultimo-tipo"));
      const o = await pedir({ m: "novo_cartao_opcoes" }).catch(() => null);
      const outro = o?.tipos?.find((t) => t.cloze && !t.oclusao);
      if (outro) await pedir({ m: "nota_adicionar", tipo_id: outro.id, deck_id: await id(D2), campos: [`{{c1::Lacuna}} ${m}`, ...outro.campos.slice(1).map(() => "")], etiquetas: [m] });
      await p.click("[data-acao=novo]:visible"); await p.waitForSelector("dialog select");
      return igual(await p.locator("dialog select").first().evaluate((s) => s.selectedOptions[0].textContent), "Frente e verso", "o tipo");
    });
    await item("lacuna aparece marcada, sem código, e o botão não muda de lugar", async () => {
      await novo("Lacunas no texto"); await p.click("#campo-0"); await p.keyboard.type(`A capital de ${m} é Paris`);
      const onde = () => p.getByRole("button", { name: "Lacuna", exact: true }).evaluate((e) => Math.round(e.getBoundingClientRect().right));
      const antes = await onde(); await p.getByRole("button", { name: "Lacuna", exact: true }).click();
      const t = await p.innerText("#campo-0"); if (t.includes("{{")) return `mostra código: ${t}`;
      if (await onde() !== antes) return "o botão Lacuna mudou de lugar";
      await p.keyboard.type(", na França");
      await p.fill("dialog input[list]", D2); await p.click("dialog .acima"); await p.waitForSelector(".criado");
      return igual(await quantos(`"*{{c1\\:\\:Paris}}, na França*" ${m}`), 1, "o cartão gravado");
    });
    await item("negrito, itálico e lista ao criar", async () => {
      await novo(); await p.click("#campo-0"); await p.keyboard.type(`Formato ${m}`); await p.click("#campo-1"); await p.keyboard.type("forte");
      await p.getByRole("button", { name: "Negrito" }).nth(1).click(); await p.keyboard.press("End"); await p.keyboard.press("Enter"); await p.keyboard.type("leve");
      await p.getByRole("button", { name: "Itálico" }).nth(1).click();
      await p.fill("dialog input[list]", D2); await p.click("dialog .acima"); await p.waitForSelector(".criado");
      const n = await quantos(`"*<b>forte</b>*<i>leve</i>*" Formato ${m}`); if (n !== 1) return "negrito e itálico não foram gravados";
      await p.click("#campo-0"); await p.keyboard.type(`Lista ${m}`); await p.click("#campo-1"); await p.getByRole("button", { name: "Lista", exact: true }).nth(1).click();
      await p.keyboard.type("um"); await p.keyboard.press("Enter"); await p.keyboard.type("dois"); await p.click("dialog .acima"); await espera(900);
      return igual(await quantos(`"*<ul><li>um</li><li>dois</li></ul>*" Lista ${m}`), 1, "a lista gravada");
    });
    await item("lista colada oferece criar os vários, com um desfazer; repetido avisa", async () => {
      await novo(); await p.fill("dialog input[list]", D2);
      await colar("#campo-0", `úmero ${m}; braço\nrádio ${m}; antebraço\npatela ${m}; joelho`);
      await p.click("dialog button:has-text('Criar os 3 cartões')"); await p.waitForSelector(".criado");
      const n = igual(await quantos(`braço OR antebraço OR joelho ${m}`) >= 3, true, "criou os 3"); if (n) return n;
      await p.click(".criado button"); await espera(900);
      const d = igual(await quantos(`patela ${m}`), 0, "depois de desfazer"); if (d) return d;
      await criar(D2, `Repetido ${m}`, "x"); await p.fill("#campo-0", `Repetido ${m}`);
      await p.waitForSelector("dialog :text('Já existe um cartão igual')");
    });

    // ------------------------------------------------------------------ importar
    await item("planilha: frente e verso, títulos fora, coluna a mais no verso, conta certa", async () => {
      // o último tipo usado é o que faz dois cartões por linha: a planilha não o herda
      const o = await pedir({ m: "novo_cartao_opcoes" }).catch(() => null), inv = o?.tipos?.find((t) => t.estoque === 1);
      if (inv) await pedir({ m: "nota_adicionar", tipo_id: inv.id, deck_id: await id(D2), campos: [`Invertido ${m}`, "x"], etiquetas: [m] });
      await baralhos();
      await p.setInputFiles("input[type=file][accept*='.csv']", { name: `ossos ${m}.csv`, mimeType: "text/csv", buffer: Buffer.from(`Termo,Definição,Onde fica\nfêmur${m},osso da coxa,perna\ntíbia${m},osso da canela,perna\n`) });
      await p.waitForSelector(".previa"); await p.waitForSelector("dialog .quantas");
      const t = await p.innerText("dialog .quantas"); if (!t.includes("2 linhas, 2 cartões")) return `a conta: ${t}`;
      if ((await p.locator(".previa .fixo").first().innerText()) !== `fêmur${m}`) return "a prévia mostra a linha dos títulos";
      await p.click("dialog button:has-text('Pôr no verso: Onde fica')");
      await p.click("dialog .rodape button:has-text('Importar 2 cartões')"); await p.waitForSelector(".grande-numero", { timeout: 30000 });
      const g = igual(await p.innerText(".grande-numero"), "2 cartões novos", "o recibo"); if (g) return g;
      await p.click("dialog button:has-text('Pronto')"); await espera(700);
      const c = igual(await quantos(`"deck:ossos ${m}"`), 2, "no baralho com o nome da planilha") || igual(await quantos(`"*Onde fica\\: perna*" fêmur${m}`), 1, "com a coluna a mais no verso") || igual(await quantos(`"deck:ossos ${m}" -tag:`) >= 0 ? await quantos(`"deck:ossos ${m}" tag:perna`) : 0, 0, "etiquetas postas sozinhas");
      if (c) return c;
      await p.click(".v-aviso button:has-text('Desfazer')"); await espera(1200);
      return igual(await quantos(`fêmur${m}`), 0, "depois de desfazer");
    });

    // ------------------------------------------------------------------ imagem
    await item("cartão de imagem: criar, a lista diz a parte, mover e apagar uma parte", async () => {
      await baralhos(); await p.click("button:has-text('Cartão com imagem')");
      await p.setInputFiles(".escolher input", { name: `osso-${m}.png`, mimeType: "image/png", buffer: IMAGEM });
      await p.waitForSelector(".caixa img"); await espera(500);
      const arrastar = async (x1, y1, x2, y2) => {
        await p.locator(".caixa").scrollIntoViewIfNeeded(); const r = await p.locator(".caixa").boundingBox(), q = (x, y) => [r.x + r.width * x, r.y + r.height * y];
        await p.mouse.move(...q(x1, y1)); await p.mouse.down(); await p.mouse.move(...q(x2, y2), { steps: 6 }); await p.mouse.up(); await espera(150);
      };
      await arrastar(0.1, 0.1, 0.3, 0.3); await arrastar(0.5, 0.5, 0.8, 0.8);
      await p.fill(".lado input[list]", D2); await p.click("button:has-text('Criar 2 cartões')"); await p.waitForSelector(".v-aviso:has-text('2 cartões criados')");
      await buscar(`osso-${m}`);
      const partes = (await p.locator(LINHA).locator("b").allInnerTexts()).map((t) => t.match(/parte \d/)?.[0]).sort().join(); const pa = igual(partes, "parte 1,parte 2", "as partes na lista"); if (pa) return pa;
      await editarCartao(p, p.locator(LINHA).first()); await p.waitForSelector("dialog .caixa img"); await espera(500);
      if ((await p.innerText("dialog")).includes("image-occlusion")) return "mostra o código das partes";
      await arrastar(0.2, 0.2, 0.4, 0.2);
      await p.locator("dialog .mascaras button").nth(1).click(); await p.click("dialog .acima"); await p.waitForSelector(".v-aviso:has-text('Salvo')"); await espera(700);
      const n = igual(await quantos(`osso-${m}`), 1, "cartões depois de apagar uma parte"); if (n) return n;
      // a posição sai em fração da imagem; o WebKit arredonda o arrasto em meio ponto
      const nota = (await pedir({ m: "buscar", busca: `osso-${m}`, limite: 1 })).itens[0]; const campos = JSON.stringify(await pedir({ m: "nota_ler", card_id: nota.id }));
      const lado = Number(/rect:left=([\d.]+)/.exec(campos)?.[1]); if (!(Math.abs(lado - 0.3) < 0.015)) return `a parte não mudou de lugar: left=${lado}`;
      await p.click(".v-aviso button:has-text('Desfazer')"); await espera(900);
      return igual(await quantos(`osso-${m}`), 2, "cartões depois de desfazer");
    });
    await p.close();
    await limpar(m).catch((e) => console.log(`a limpeza falhou: ${e.message}`));
  }
} finally {
  await b.close();
}
console.log(falhas ? `${falhas} de ${feitos} falharam` : `${feitos} itens ok`);
process.exitCode = falhas ? 1 : 0;
