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
import { buscarCartoes, editarCartao, escolherCartoes, folhaDoBaralho, irParaMaterias, LINHA, MARCADA, naMesa, SALVAR, sairDaBusca, irPara } from "./ir.mjs";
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

/** um cartão proposto em "Vários" */
const PROPOSTO = "dialog .lista li[data-item]";
/** um PDF pequeno, feito na hora: uma lista de linhas por página */
function pdf(paginas) {
  const o = ["<< /Type /Catalog /Pages 2 0 R >>", `<< /Type /Pages /Kids [${paginas.map((_, i) => `${4 + i * 2} 0 R`).join(" ")}] /Count ${paginas.length} >>`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"];
  paginas.forEach((l, i) => { const t = `BT /F1 14 Tf 60 740 Td 20 TL ${l.map((x) => `(${x.replace(/[()\\]/g, "\\$&")}) Tj T*`).join(" ")} ET`; o.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`, `<< /Length ${t.length} >>\nstream\n${t}\nendstream`); });
  let s = "%PDF-1.4\n"; const onde = o.map((x, i) => { const p = s.length; s += `${i + 1} 0 obj\n${x}\nendobj\n`; return p; }), x = s.length;
  s += `xref\n0 ${o.length + 1}\n0000000000 65535 f \n${onde.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${o.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return Buffer.from(s, "latin1");
}
/** um décimo de segundo de lá, em WAV */
function som() {
  const n = 1600, b = Buffer.alloc(44 + n * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(9000 * Math.sin(i * 440 * 2 * Math.PI / 16000)), 44 + i * 2);
  return b;
}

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
      // cada item começa sem o rascunho do anterior
      await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("ritfer:rascunho:")) localStorage.removeItem(k); });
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
      // o baralho, e não a chave guardada: ela fica com o número do último plano encerrado (o item "Hoje com plano", na largura de antes)
      if ((await pedir({ m: "baralhos" })).baralhos.some((x) => x.filtrado && x.nome.startsWith("Recuperação"))) return "montou o baralho do plano sem ninguém escolher";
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
    await item("Hoje com plano: abrir o estudo e sair não muda o número", async () => {
      const numero = async () => Number((await h1()).replace(/\./g, "").match(/\d+/)?.[0]);
      const novos = (l) => l.baralhos.reduce((s, x) => s + x.novos, 0);
      try {
        await pedir({ m: "config_gravar", chave: "ritfer:plano", valor: { modo: "prazo", dias: 1, minutos: 15, inicio_dia: (await pedir({ m: "resumo" })).dia_do_anki } });
        const soltos = novos(await pedir({ m: "plano_novos", cota: 9999 })) - novos(await pedir({ m: "baralhos" }));
        if (soltos <= 0) return "a coleção de prova não tem novos segurados pelos atrasados";
        await abrir(); const antes = await numero();
        await p.click(".comecar"); await p.waitForSelector(".palco iframe", { timeout: 20000 });
        await abrir();
        return igual(await numero(), antes, `o Hoje depois de montar o plano (que solta ${soltos} novos)`);
      } finally {
        await pedir({ m: "plano_encerrar" }); await pedir({ m: "config_gravar", chave: "ritfer:plano", valor: null });
      }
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
    await item("o aviso é de uma ação só: não tapa o botão principal, sai com outra ação e nunca desfaz outra", async () => {
      const editar = async (texto) => {
        await editarCartao(p, p.locator(LINHA).first()); await p.waitForSelector(".v-escreve .rico");
        await p.locator(".v-escreve .rico").nth(1).fill(`${texto} ${m}`);
        await p.click(SALVAR); await p.waitForSelector(".v-aviso:has-text('Salvo')"); await espera(700);
      };
      await criar(D1, `Aviso ${m}`, "antes"); await abrir();
      await buscar(`Aviso ${m}`);
      await editar("Primeira");
      const tapado = () => p.evaluate(() => {
        const a = document.querySelector(".v-aviso").getBoundingClientRect();
        return [...document.querySelectorAll("nav.abas-celular, .topo-busca, main .v-grande, main .v-voltar, main [role=toolbar], main h1")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && getComputedStyle(e).visibility !== "hidden" && r.top < a.bottom && r.bottom > a.top && r.left < a.right && r.right > a.left; }).map((e) => (e.textContent.trim() || e.className).slice(0, 30));
      });
      let tapa = await tapado(); if (tapa.length) return `o aviso tapa ${tapa.join(", ")}`;
      // com vários escolhidos, a barra da seleção entra no pé
      await escolherCartoes(p, 0); await espera(700);
      tapa = await tapado(); if (tapa.length) return `com um cartão escolhido, o aviso tapa ${tapa.join(", ")}`;
      if (w < 720) { await p.keyboard.press("Escape"); await p.waitForSelector(".lote", { state: "hidden" }); }
      // outra mudança entra sem a tela saber (outra aba): o botão do aviso velho não mexe nela
      await criar(`Outro ${m}`, `Por cima ${m}`, "1");
      await p.click(".v-aviso button:has-text('Desfazer')"); await espera(900);
      if (await quantos(`"Por cima ${m}"`) !== 1) return "o aviso desfez a outra ação";
      if (await quantos(`"Primeira ${m}"`) !== 1) return "o aviso desfez a edição por baixo da outra";
      // e, com a outra ação feita na tela, o aviso sai
      await editar("Segunda");
      await p.keyboard.press("Alt+n"); await p.waitForSelector("dialog select"); await p.selectOption("dialog select", { label: "Frente e verso" });
      await p.fill("#campo-0", `Depois do aviso ${m}`); await p.fill("#campo-1", "Sim."); await p.click("dialog .acima"); await p.waitForSelector(".criado");
      await p.click("dialog .texto"); await espera(900);
      return await p.locator(".v-aviso:has-text('Salvo')").count() ? "o aviso de antes ficou na tela" : "";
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
    await item("Esc volta um nível, e num campo só tira o cursor", async () => {
      await id(D1); await criar(D1, `Volta ${m}`, "Um nível.");
      await folhaDe(D1); await p.click("dialog button:has-text('Opções')");
      const campo = p.locator("[aria-label='Cartões novos por dia']"); await campo.waitFor(); await espera(400);
      await campo.focus(); await p.keyboard.press("Escape"); await espera(300);
      if (!(await campo.count())) return "com o cursor num campo, o Esc saiu da tela";
      if (await campo.evaluate((e) => e === document.activeElement)) return "o cursor ficou no campo";
      await p.keyboard.press("Escape"); await espera(600);
      if (await campo.count()) return "o Esc não saiu das opções";
      if ((await h1()) !== D1 && (await h1()) !== "Matérias") return `das opções foi para ${await h1()}`;
      await irPara(p, "dados"); await espera(300);
      if (w < 720) { await p.locator("main [data-secao]:visible").first().click(); await espera(500); await p.keyboard.press("Escape"); await espera(500); if ((await h1()) !== "Ajustes") return `da seção dos Ajustes foi para ${await h1()}`; }
      return "";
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
      const pv = await previa(/Paris/); if (pv) return pv;
      await p.fill("dialog input[list]", D2); await p.click("dialog .acima"); await p.waitForSelector(".criado");
      return igual(await quantos(`"*{{c1\\:\\:Paris}}, na França*" ${m}`), 1, "o cartão gravado");
    });
    await item("negrito, itálico e lista ao criar", async () => {
      await novo(); await p.click("#campo-0"); await p.keyboard.type(`Formato ${m}`); await p.click("#campo-1"); await p.keyboard.type("forte");
      await p.getByRole("button", { name: "Negrito" }).nth(1).click(); await p.keyboard.press("End"); await p.keyboard.press("Enter"); await p.keyboard.type("leve");
      await p.getByRole("button", { name: "Itálico" }).nth(1).click();
      await p.fill("dialog input[list]", D2); await p.click("dialog .acima"); await p.waitForSelector(".criado");
      const n = await quantos(`"*<b>forte</b>*<i>leve</i>*" Formato ${m}`); if (n !== 1) return "negrito e itálico não foram gravados";
      await p.click("#campo-0"); await p.keyboard.type(`Lista ${m}`); await p.click("#campo-1"); await p.getByRole("button", { name: "Lista", exact: true }).last().click();
      await p.keyboard.type("um"); await p.keyboard.press("Enter"); await p.keyboard.type("dois"); await p.click("dialog .acima"); await espera(900);
      return igual(await quantos(`"*<ul><li>um</li><li>dois</li></ul>*" Lista ${m}`), 1, "a lista gravada");
    });
    await item("lista colada num campo vira vários cartões, com um desfazer; repetido avisa", async () => {
      await novo(); await p.fill("dialog input[list]", D2);
      await colar("#campo-0", `úmero ${m}; braço\nrádio ${m}; antebraço\npatela ${m}; joelho`);
      await p.waitForSelector(PROPOSTO); const l = igual(await p.locator(PROPOSTO).count(), 3, "propostos"); if (l) return l;
      if (await p.inputValue("dialog input[list]:visible") !== D2) return "a matéria escolhida se perdeu ao trocar de aba";
      await p.click("dialog .acima"); await p.waitForSelector(".criado:visible button");
      const n = igual(await quantos(`braço OR antebraço OR joelho ${m}`) >= 3, true, "criou os 3"); if (n) return n;
      await p.click(".criado:visible button"); await espera(900);
      const d = igual(await quantos(`patela ${m}`), 0, "depois de desfazer"); if (d) return d;
      await criar(D2, `Repetido ${m}`, "x"); await p.click("#aba-um"); await p.fill("#campo-0", `Repetido ${m}`);
      await p.waitForSelector("dialog :text('Já existe um cartão igual')");
    });

    // ------------------------------------------------------------------ vários de uma vez
    const varios = async (texto) => {
      await p.click("[data-acao=novo]:visible"); await p.waitForSelector("dialog select"); await p.click("#aba-varios"); await p.waitForSelector(".origem textarea");
      if (texto) { await colar(".origem textarea", texto); await p.waitForSelector(".propostos"); }
    };
    const criarVarios = async () => { await p.fill("dialog input[list]:visible", D2); await p.click("dialog .acima"); await p.waitForSelector(".criado:visible button", { timeout: 15000 }); };
    // lista e texto usam content-visibility: no quadro em que aparecem, o que ainda não foi pintado não tem texto nem altura certa
    const pintado = () => p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(ok, 30)))));
    const verTexto = async () => { if (w < 1100) await p.click(".lados button:has-text('Texto')"); await p.waitForSelector(".fonte"); await pintado(); };
    const verCartoes = async () => { if (w < 1100) await p.click(".lados button:has-text('Cartões')"); };
    if (w >= 720) await item("buscar: o que tem o nome digitado vem primeiro, e o resto procura cartões", async () => {
      await p.evaluate(() => (document.activeElement?.blur(), null)); await p.keyboard.press("/"); await p.waitForSelector("dialog.paleta input"); await p.keyboard.type("ouvir");
      const linha = async (n) => (await p.locator("#paleta-lista .rot").nth(n).innerText()).trim();
      if (!/^Ouvir as revisões/.test(await linha(0))) return `"ouvir" oferece primeiro: ${await linha(0)}`;
      if (!/^Buscar cartões/.test(await linha(1))) return `a busca de cartões não ficou logo abaixo: ${await linha(1)}`;
      await p.fill("dialog.paleta input", "senado"); if (!/^Buscar cartões/.test(await linha(0))) return `"senado" oferece primeiro: ${await linha(0)}`;
      await p.keyboard.press("Escape");
    });
    if (w >= 720) await item("arquivo solto em qualquer tela: vira cartões, e nunca tira a pessoa do app", async () => {
      const solta = (nome, texto) => p.evaluate(([nome, texto]) => { const d = new DataTransfer(); d.items.add(new File([texto], nome, { type: "text/plain" })); const alvo = document.querySelector("main") ?? document.body;
        const faz = (tipo) => { const e = new DragEvent(tipo, { dataTransfer: d, bubbles: true, cancelable: true }); alvo.dispatchEvent(e); return e.defaultPrevented; };
        return [faz("dragover"), faz("drop")]; }, [nome, texto]);
      const x = await solta("resumo.txt", `Proa ${m}: frente do barco\nPopa ${m}: parte de trás`);
      if (!x.every(Boolean)) return "o navegador abriria o arquivo no lugar do app";
      await p.waitForSelector(PROPOSTO); const n = igual(await p.locator(PROPOSTO).count(), 2, "propostos"); if (n) return n;
      if ((await solta("outro.txt", "a: b"))[1] !== true) return "com uma janela aberta, soltar fora dela sai do app";
      await p.keyboard.press("Escape"); await espera(500);
      for (const b of await p.locator("dialog button:has-text('Descartar'):visible").all()) await b.click();
      // pela busca: "importar" abre a escolha do arquivo
      await p.keyboard.press("Escape"); await espera(300); await p.evaluate(() => (document.activeElement?.blur(), null)); await p.click("[data-tela=inicio]:visible"); await espera(700); await p.keyboard.press("/"); await p.waitForSelector("dialog.paleta input"); await p.keyboard.type("imp");
      const [escolha] = await Promise.all([p.waitForEvent("filechooser", { timeout: 4000 }), p.keyboard.press("Enter")]);
      await espera(600); if (await p.locator(".estudo").count()) return "o Enter da busca também começou o estudo no Hoje";
      return escolha ? "" : "a busca não abriu a escolha do arquivo";
    });
    await item("vários: colar logo depois de escolher a aba já vale, sem clicar no campo", async () => {
      await varios(); await p.click("#aba-varios"); await espera(150);
      await colar("#aba-varios", `Remo ${m}: barco sem vela\nQuilha ${m}: base do casco`); await espera(500);
      return igual(await p.locator(PROPOSTO).count(), 2, "propostos");
    });
    await item("vários: a tabela colada perde o título, troca de coluna e se cria com um desfazer", async () => {
      await varios(`Órgão\tFunção\nSenado ${m}\tJulga o Presidente\nCâmara ${m}\tAutoriza o processo`);
      const n = igual(await p.locator(PROPOSTO).count(), 2, "propostos"); if (n) return n;
      await p.click("button[aria-label='Trocar as colunas']"); await espera(200);
      const t = igual((await p.locator(`${PROPOSTO} .rico`).first().innerText()).trim(), "Julga o Presidente", "a frente depois da troca"); if (t) return t;
      await p.click("button[aria-label='Trocar as colunas']"); await p.locator(`${PROPOSTO} .marcar`).nth(1).click(); await criarVarios();
      const c = igual(await quantos(`"Senado ${m}"`), 1, "o marcado") || igual(await quantos(`"Câmara ${m}"`), 0, "o desmarcado"); if (c) return c;
      await p.click(".criado:visible button"); await espera(900);
      return igual(await quantos(`"Senado ${m}"`), 0, "depois de desfazer");
    });
    await item("vários: do texto corrido saem cartões, e um toque numa palavra faz mais um", async () => {
      await varios(`O Senado ${m} tem 81 senadores. O voto é secreto e direto.\n\nHabeas corpus ${m} é a garantia contra prisão ilegal.`);
      const n = igual(await p.locator(PROPOSTO).count(), 2, "propostos"); if (n) return n;
      await verTexto();
      const onde = await p.locator(".fonte span[data-a]", { hasText: "secreto" }).evaluate((e) => { const r = document.createRange(), t = e.firstChild, i = t.data.indexOf("secreto"); r.setStart(t, i); r.setEnd(t, i + 7); const b = r.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; });
      await p.mouse.click(...onde); await espera(200);
      await p.focus(".fonte"); await verCartoes(); await p.waitForSelector(PROPOSTO);
      const d = igual(await p.locator(PROPOSTO).count(), 3, "depois do toque"); if (d) return d;
      await criarVarios();
      return igual(await quantos(`"*voto é {{c1\\:\\:secreto}} e direto*"`) >= 1, true, "a lacuna tocada") || igual(await quantos(`"*tem {{c1\\:\\:81}} senadores*" ${m}`), 1, "o número") || igual(await quantos(`"*garantia contra prisão ilegal*" ${m}`), 1, "a definição");
    });
    await item("vários: dividir, juntar e trocar os lados de um cartão", async () => {
      await varios(`Poderes ${m}: Executivo; Legislativo; Judiciário\nDolo ${m}: vontade de praticar o crime`);
      const opcao = async (k, nome) => { await p.locator(`${PROPOSTO} .pontos`).nth(k).click(); await p.getByRole("menuitem", { name: nome }).click(); await espera(200); };
      await opcao(0, /Dividir em 3/); const a = igual(await p.locator(PROPOSTO).count(), 4, "depois de dividir"); if (a) return a;
      await opcao(0, /Juntar/); const b = igual(await p.locator(PROPOSTO).count(), 3, "depois de juntar"); if (b) return b;
      await opcao(2, /Trocar frente/);
      return igual((await p.locator(`${PROPOSTO} .rico`).nth(4).innerText()).trim().toLowerCase(), "vontade de praticar o crime", "a frente trocada");
    });
    await item("vários: o que foi colado volta depois de recarregar", async () => {
      await varios(`fêmur ${m}: osso da coxa\ntíbia ${m}: osso da canela`); await espera(500);
      await p.reload(); await p.waitForSelector(".hoje h1"); await espera(500); await p.click("[data-acao=novo]:visible"); await p.waitForSelector(PROPOSTO);
      const n = igual(await p.locator(PROPOSTO).count(), 2, "propostos que voltaram"); if (n) return n;
      await p.click(".rascunho button"); await espera(600);
      return igual(await p.evaluate(() => localStorage.getItem("ritfer:rascunho:varios-cartoes")), null, "o rascunho guardado");
    });
    await item("vários: planilha CSV abre na mesma prévia, com vírgula dentro da célula", async () => {
      await varios(); await p.setInputFiles(".abrir input[accept*='.csv']", { name: "ossos.csv", mimeType: "text/csv", buffer: Buffer.from(`Osso,Onde fica\nfêmur ${m},"coxa, na perna"\nrádio ${m},antebraço\n`) });
      await p.waitForSelector(PROPOSTO);
      return igual(await p.locator(PROPOSTO).count(), 2, "propostos") || igual((await p.locator(`${PROPOSTO} .rico`).nth(1).innerText()).trim(), "coxa, na perna", "o verso");
    });
    await item("vários: PDF escolhe as páginas, lê o texto e propõe", async () => {
      await varios(); await p.setInputFiles(".abrir input[accept*='.pdf']", { name: "lei.pdf", mimeType: "application/pdf", buffer: pdf([[`O Senado ${m} tem 81 senadores.`], ["Esta segunda linha fica de fora."]]) });
      await p.waitForSelector(".paginas li canvas", { timeout: 25000 });
      const n = igual(await p.locator(".paginas li [aria-pressed=true]").count(), 2, "páginas já marcadas"); if (n) return n;
      await p.locator(".paginas li button").nth(1).click(); await p.click(".paginas button:has-text('Usar 1 página')"); await p.waitForSelector(PROPOSTO, { timeout: 15000 }); await pintado();
      const t = await p.locator(PROPOSTO).first().innerText(); return t.includes(`O Senado ${m} tem 81`) ? "" : `propôs: ${t}`;
    });
    await item("vários: a foto se lê neste aparelho e vira cartão", async () => {
      const foto = await p.evaluate(() => { const c = document.createElement("canvas"); c.width = 1100; c.height = 320; const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, 1100, 320); x.fillStyle = "#111"; x.font = "44px Arial"; x.fillText("O Senado Federal tem 81 senadores.", 60, 110); x.fillText("O mandato deles é de oito anos.", 60, 200); return c.toDataURL("image/png").split(",")[1]; });
      const fora = []; const olha = (r) => { if (!/^(https?:\/\/(127\.0\.0\.1|localhost)|data:|blob:)/.test(r.url())) fora.push(r.url()); }; p.on("request", olha);
      await varios(); await p.setInputFiles(".abrir input[accept='image/*']", { name: "quadro.png", mimeType: "image/png", buffer: Buffer.from(foto, "base64") });
      await p.click("button:has-text('Ler o texto')"); await p.waitForSelector(PROPOSTO, { timeout: 90000 }); await pintado(); p.off("request", olha);
      if (fora.length) return `saiu do app: ${fora[0]}`;
      const t = await p.locator("ul.lista").innerText(); return /81/.test(t) && /oito anos/.test(t) ? "" : `leu: ${t}`;
    });

    await item("vários: a IA só aparece com chave, avisa para onde vai, e o que ela inventa fica de fora", async () => {
      const texto = `O Senado ${m} tem 81 senadores. O voto é secreto e direto.`;
      await varios(texto); if (await p.locator("button:has-text('Pedir à IA')").count()) return "aparece sem chave";
      // chave de mentira e resposta feita aqui: nada sai do computador
      await p.evaluate(() => localStorage.setItem("ritfer:ia-chave", "de-mentira"));
      let pedidos = 0;
      await p.route("https://api.groq.com/**", (r) => { pedidos++; return r.fulfill({ json: { choices: [{ message: { content: JSON.stringify({ cartoes: [{ tipo: "pergunta", frente: "Como é o voto?", verso: "Secreto e direto", trecho: "O voto é secreto e direto." }, { tipo: "pergunta", frente: "Quem inventou o voto?", verso: "Ninguém sabe", trecho: "O voto foi inventado na Grécia." }] }) } }] } }); });
      try {
        await abrir(); await varios(texto); await p.click("button:has-text('Pedir à IA')");
        if (pedidos || !(await p.locator(".antes-da-ia:has-text('Groq')").count())) return "enviou sem avisar";
        await p.click("button:has-text('Enviar o texto')"); await p.waitForSelector(`${PROPOSTO} .selo`);
        return igual(await p.locator(`${PROPOSTO} .selo`).count(), 1, "cartões da IA com trecho no texto");
      } finally { await p.unroute("https://api.groq.com/**"); await p.evaluate(() => localStorage.removeItem("ritfer:ia-chave")); }
    });
    await item("vários: a coleção inteira do Anki leva aos Ajustes", async () => {
      await varios(); await p.setInputFiles(".abrir input[accept*='.apkg']", { name: "colecao.colpkg", mimeType: "application/octet-stream", buffer: Buffer.from("x") });
      await p.click("button:has-text('Abrir Ajustes')"); await espera(700);
      return igual(await p.locator("#aba-varios").count(), 0, "a janela de criar ainda aberta");
    });

    // ------------------------------------------------------------------ cartão para qualquer matéria
    const guardou = async (texto, busca, oque) => { await p.fill("dialog input[list]:visible", D2); await p.click("dialog .acima"); await p.waitForSelector(".criado:visible button"); return igual(await quantos(`${busca} ${texto}`), 1, oque); };
    const por = async (nome) => { const direto = p.getByRole("button", { name: nome, exact: true }).last(); if (await direto.isVisible().catch(() => false)) return direto.click(); await p.getByRole("button", { name: /^Pôr lista/ }).last().click(); await p.getByRole("menuitem", { name: nome }).click(); };
    /** o que o cartão da prévia mostra: `o que` é um texto (RegExp) ou um seletor */
    async function previa(oque) {
      if (w < 1100) await p.click("dialog .ver");
      for (let k = 0; k < 40; k++) {
        for (const f of p.frames().slice(1)) if (await f.evaluate((q) => (q.sel ? [...document.querySelectorAll(q.sel)].some((e) => e.tagName !== "IMG" || e.naturalWidth > 0) : new RegExp(q.re).test(document.body?.innerText ?? "")), oque instanceof RegExp ? { re: oque.source } : { sel: oque }).catch(() => false)) { if (w < 1100) await p.click("dialog .ver"); return ""; }
        await espera(150);
      }
      return `a prévia não mostra ${oque}`;
    }
    await item("fórmula: escolhe, vê desenhada, grava e aparece no cartão", async () => {
      await novo(); await p.click("#campo-0"); await p.keyboard.type(`Bhaskara ${m}`); await p.click("#campo-1"); await por("Fórmula");
      await p.locator("dialog textarea:visible").last().fill("x=\\frac{-b}{2a}"); await espera(600); await p.getByRole("button", { name: /^(Pôr|Usar|Pronto)/ }).last().click(); await espera(300);
      const largura = await p.locator("#campo-1 .formula").evaluate((e) => e.getBoundingClientRect().width); if (largura < 40) return `a fórmula tem ${largura} px no campo`;
      return (await previa(".ritfer-formula svg")) || guardou(m, '"*frac*" Bhaskara', "a fórmula gravada");
    });
    await item("código: letra de máquina e recuo mantido", async () => {
      await novo(); await p.click("#campo-0"); await p.keyboard.type(`Laço ${m}`); await p.click("#campo-1"); await por("Código");
      await p.keyboard.type("for i in x:"); await p.keyboard.press("Enter"); await p.keyboard.type("  print(i)"); await espera(200);
      const g = (await previa("pre code")) || await guardou(m, '"*<pre*" Laço', "o código gravado"); if (g) return g;
      const nota = (await pedir({ m: "buscar", busca: `Laço ${m}`, limite: 1 })).itens[0], campos = JSON.stringify(await pedir({ m: "nota_ler", card_id: nota.id }));
      return /for i in x:(\\n|<br>)  print\(i\)/.test(campos) ? "" : `o recuo se perdeu: ${campos.slice(0, 300)}`;
    });
    await item("imagem num campo: escolhida do aparelho, aparece e grava", async () => {
      await novo(); await p.click("#campo-0"); await p.keyboard.type(`Que osso ${m}`); await p.click("#campo-1");
      const [escolha] = await Promise.all([p.waitForEvent("filechooser"), por("Imagem")]);
      await escolha.setFiles({ name: `osso${m}.png`, mimeType: "image/png", buffer: IMAGEM }); await p.waitForSelector("#campo-1 img");
      return (await previa("img")) || guardou(m, '"*<img*" osso', "a imagem gravada");
    });
    await item("som num campo: de um arquivo, e grava", async () => {
      await novo(); await p.click("#campo-0"); await p.keyboard.type(`Que nota ${m}`); await p.click("#campo-1"); await por("Som");
      await p.locator("dialog input[accept*='audio']").last().setInputFiles({ name: `la${m}.wav`, mimeType: "audio/wav", buffer: som() }); await espera(500);
      const ok = p.getByRole("button", { name: /^(Pôr|Usar|Pronto)/ }).last(); if (await ok.isVisible().catch(() => false)) await ok.click();
      await espera(500); return guardou(m, '"*[sound\\:*" nota', "o som gravado");
    });
    await item("digitar a resposta: a prévia mostra onde se digita, e o tipo fica", async () => {
      await novo("Digitar a resposta"); await p.fill("#campo-0", `Capital do Peru ${m}`); await p.fill("#campo-1", "Lima");
      const n = await guardou(m, "Peru", "o cartão gravado"); if (n) return n;
      return igual(await p.locator("dialog select").first().evaluate((s) => s.selectedOptions[0].textContent), "Digitar a resposta", "o tipo do próximo");
    });
    await item("lacuna num cartão de pergunta: vira lacuna, e o próximo volta a ser pergunta", async () => {
      await novo(); await p.click("#campo-0"); await p.keyboard.type(`O mandato ${m} dura quatro`); await p.getByRole("button", { name: "Lacuna", exact: true }).click(); await espera(200);
      const g = await guardou(m, '"*{{c1\\:\\:quatro}}*"', "a lacuna gravada"); if (g) return g;
      return igual(await p.locator("dialog select").first().evaluate((s) => s.selectedOptions[0].textContent), "Frente e verso", "o tipo do próximo");
    });
    await item("em série, só com o teclado: Ctrl+Enter cria e volta ao primeiro campo", async () => {
      await novo(); await p.fill("dialog input[list]", D2); await p.click("#campo-0");
      for (const k of ["um", "dois", "três"]) { await p.keyboard.type(`Série ${k} ${m}`); await p.keyboard.press("Tab"); if ((await p.evaluate(() => document.activeElement?.id)) !== "campo-1") return "Tab não foi da frente ao verso"; await p.keyboard.type("sim"); await p.keyboard.press("Control+Enter"); await p.waitForFunction((t) => document.querySelector(".criado")?.textContent.includes(t), `Série ${k}`); await espera(150); if ((await p.evaluate(() => document.activeElement?.id)) !== "campo-0") return "o foco não voltou ao primeiro campo"; }
      const n = igual(await quantos(`Série ${m}`), 3, "criados"); if (n) return n;
      await p.click(".criado:visible button"); await espera(900);
      return igual(await quantos(`Série ${m}`), 2, "depois de desfazer o último");
    });
    await item("no estudo: fórmula, código e imagem aparecem", async () => {
      const D3 = `Tudo ${m}`, nome = `f${m}.png`; await pedir({ m: "midia_adicionar", nome, dados: IMAGEM.toString("base64") }).catch(() => {});
      await criar(D3, "\\(x^2\\)", "<pre style=\"text-align:left\"><code>a\n  b</code></pre>");
      await folhaDe(D3); await p.click("dialog button:has-text('Estudar agora')"); await p.waitForSelector(".mostrar", { timeout: 15000 });
      const tem = async (sel) => { for (let k = 0; k < 40; k++) { for (const f of p.frames()) if (await f.locator(sel).count().catch(() => 0)) return true; await espera(150); } return false; };
      if (!(await tem(".ritfer-formula svg"))) return "a fórmula não se desenhou no estudo";
      await p.click(".mostrar"); return (await tem("pre code")) ? "" : "o código não apareceu no verso";
    });

    // ------------------------------------------------------------------ importar
    await item("planilha: frente e verso, títulos fora, coluna a mais no verso, conta certa", async () => {
      // o último tipo usado é o que faz dois cartões por linha: a planilha não o herda
      const o = await pedir({ m: "novo_cartao_opcoes" }).catch(() => null), inv = o?.tipos?.find((t) => t.estoque === 1);
      if (inv) await pedir({ m: "nota_adicionar", tipo_id: inv.id, deck_id: await id(D2), campos: [`Invertido ${m}`, "x"], etiquetas: [m] });
      await baralhos();
      await p.setInputFiles("input[accept='.apkg,.csv,.tsv,.txt']", { name: `ossos ${m}.csv`, mimeType: "text/csv", buffer: Buffer.from(`Termo,Definição,Onde fica\nfêmur${m},osso da coxa,perna\ntíbia${m},osso da canela,perna\n`) });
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
