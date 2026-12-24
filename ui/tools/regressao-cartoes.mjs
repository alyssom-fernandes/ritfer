// Ritfer: criar, editar, mover, etiquetar, suspender, reativar, excluir, desfazer, importar uma
// planilha, mudar as opções de um baralho, pôr bandeira, mudar a data, voltar a novo, trocar texto, mexer nos
// tipos de cartão e verificar a coleção, pela interface, conferindo cada resultado no núcleo.
// Uso: node tools/regressao-cartoes.mjs [URL do app de desenvolvimento] (RITFER_LARGURAS=390 roda só o celular;
// RITFER_SO="bandeira,verificar" roda só os itens com esse trecho no nome)
// Precisa do Vite e do servidor_dev com uma CÓPIA da coleção: o roteiro muda os cartões dela.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { agirNosCartoes, buscarCartoes, editarCartao, escolherCartoes, folhaDoBaralho, irPara, irParaMaterias, LINHA, naMesa, SALVAR, sairDaBusca } from "./ir.mjs";
import { join } from "node:path";
import { motor } from "./motor.mjs";

/** com RITFER_FOTOS, a tela de cada falha fica guardada (no GitHub, vai no artefato) */
const FOTOS = process.env.RITFER_FOTOS;

const URL0 = (process.argv[2] ?? "http://127.0.0.1:5173").replace(/\/$/, "");
const pedir = async (corpo) => {
  const r = await (await fetch(`${URL0}/ritfer`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) })).json();
  if (r.erro) throw new Error(r.erro);
  return r;
};
const quantos = async (busca) => (await pedir({ m: "buscar", busca, limite: 1 })).total;
const marca = `r${Date.now().toString(36)}`;
const A = `Teste ${marca}`, B = `Outro ${marca}`;

// A coleção de demonstração já nasce com o que consertar: 799 cartões têm histórico escrito por SQL, sem o
// horário da última revisão. Parte de um banco limpo, para o item "verificar" medir só o que o roteiro deixou.
await pedir({ m: "verificar_banco" });

const b = await motor.launch();
let falhas = 0, feitos = 0;
const quer = ([w]) => !process.env.RITFER_LARGURAS || process.env.RITFER_LARGURAS.split(",").includes(String(w));
for (const [w, h] of [[390, 844], [1280, 800]].filter(quer)) {
  const p = await b.newPage({ viewport: { width: w, height: h }, reducedMotion: "reduce", hasTouch: w < 720, isMobile: w < 720 });
  p.setDefaultTimeout(8000);
  const erros = [];
  p.on("pageerror", (e) => erros.push(e.message));
  const espera = (ms) => p.waitForTimeout(ms);
  // o filtro de toque duplo (lib/toqueDuplo.ts) engole um segundo toque no mesmo ponto antes de 350 ms:
  // o roteiro clica no passo de uma pessoa
  const clicar = p.click.bind(p);
  p.click = async (...a) => { await espera(360); return clicar(...a); };
  const suf = String(w), DA = `${A} ${suf}`, DB = `${B} ${suf}`, palavra = `${marca}${suf}`;
  const item = async (nome, fn) => {
    if (process.env.RITFER_SO && !process.env.RITFER_SO.split(",").some((t) => nome.toLowerCase().includes(t))) return;
    feitos++;
    try {
      const antes = erros.length;
      const r = await fn();
      if (r) throw new Error(r);
      if (erros.length > antes) throw new Error(`erro de script: ${erros.at(-1)}`);
      console.log(`ok     ${w} ${nome}`);
    } catch (e) {
      falhas++; console.log(`FALHOU ${w} ${nome}: ${String(e.message ?? e).split("\n").slice(0, 3).join(" ").slice(0, 300)}`);
      if (FOTOS) await p.screenshot({ path: join(FOTOS, `falha-${w}-${nome.replace(/[^\p{L}\d]+/gu, "-").slice(0, 60)}.png`) }).catch(() => {});
      // uma falha não pode derrubar as seguintes: fecha o que ficou aberto e volta ao começo
      await p.goto(`${URL0}/#sem-guia`).catch(() => {}); await p.reload().catch(() => {}); await espera(800);
    }
  };
  const igual = (tem, quer, oque) => (tem === quer ? "" : `${oque}: ${tem}, esperava ${quer}`);
  const buscar = (q) => buscarCartoes(p, q);
  const desfazer = async () => { await p.click(".v-aviso button"); await espera(700); };

  await p.goto(`${URL0}/#sem-guia`, { timeout: 40000 });
  await p.waitForSelector(".hoje h1, .inteira h1", { timeout: 40000 });

  await item("novo baralho vazio aparece na lista", async () => {
    await irParaMaterias(p);
    await p.locator(".baralhos button:has-text('Nova matéria')").click();
    await p.fill("dialog input", DA);
    await p.click("dialog button:has-text('Criar matéria')");
    await p.waitForSelector(`main h1:has-text("${DA}")`); await espera(400); await irParaMaterias(p);
    await p.waitForSelector(`.baralho:has-text("${DA}")`);
    return (await p.locator(`.baralho:has-text("${DA}")`).innerText()).includes("Sem cartões ainda") ? "" : "não diz que está sem cartões";
  });
  await item("criar cartão, com a pergunta antes de descartar", async () => {
    await p.click("[data-acao=novo]:visible");
    await p.waitForSelector("dialog select"); await p.selectOption("dialog select", { label: "Frente e verso" });
    await p.fill("#campo-0", `Onde fica ${palavra}?`);
    await p.click("dialog .texto");
    await p.click("button:has-text('Continuar escrevendo')");
    await p.fill("#campo-1", "Bem ali.");
    await p.fill("dialog input[list]", DA);
    await p.click("dialog .acima");
    await p.waitForSelector(".criado");
    await p.fill("#campo-0", `Segundo ${palavra}`); await p.fill("#campo-1", "Dois.");
    await p.click("dialog .acima"); await espera(700);
    await p.click("dialog .texto"); await espera(300);
    return igual(await quantos(`deck:"${DA}"`), 2, "cartões no baralho");
  });
  await item("cartão de lacunas", async () => {
    await p.click("[data-acao=novo]:visible");
    await p.waitForSelector("dialog select");
    await p.selectOption("dialog select", { label: "Lacunas no texto" });
    await p.fill("#campo-0", `A capital ${palavra} Paris`);
    // o campo agora mostra a lacuna marcada, e não {{c1::…}}: o código se confere no núcleo, no fim
    await p.click("#campo-0"); await p.keyboard.press("Control+End"); for (let i = 0; i < 5; i++) await p.keyboard.press("Shift+ArrowLeft");
    await p.getByRole("button", { name: "Lacuna", exact: true }).click();
    const v = await p.locator("#campo-0 .lacuna").innerText();
    if (v !== "Paris") return `a lacuna ficou ${v}`;
    await p.fill("dialog input[list]", DA);
    await p.click("dialog .acima"); await p.waitForSelector(".criado");
    await p.click("dialog .texto"); await espera(300);
    const g = igual(await quantos(`"*{{c1\\:\\:Paris}}*" ${palavra}`), 1, "a lacuna gravada"); if (g) return g;
    return igual(await quantos(`deck:"${DA}"`), 3, "cartões no baralho");
  });
  await item("editar pela busca e sublinhar o termo", async () => {
    await buscar(palavra);
    if (!(await p.locator("mark").count())) return "o termo não aparece marcado";
    await editarCartao(p, p.locator(LINHA, { hasText: "Segundo" }).first());
    await p.waitForSelector(".v-escreve .rico");
    await p.locator(".v-escreve .rico").nth(1).fill("Dois e meio.");
    await p.click(SALVAR); await espera(900);
    return igual(await quantos(`"Dois e meio." ${palavra}`), 1, "nota editada");
  });
  await item("negrito: aparece sem código, põe, tira e grava <b>", async () => {
    const abrir = async () => { await buscar(palavra); await editarCartao(p, p.locator(LINHA, { hasText: "Segundo" }).first()); await p.waitForSelector(".v-escreve .rico"); };
    const verso = p.locator(".v-escreve .rico").nth(1);
    await abrir();
    // o cursor no começo da palavra pega ela, e não a anterior
    await verso.click(); await p.keyboard.press("Control+Home");
    await p.locator(".v-escreve [aria-label=Negrito]").nth(1).click();
    if ((await verso.innerHTML()) !== "<b>Dois</b> e meio.") return `o campo ficou ${await verso.innerHTML()}`;
    await p.click(SALVAR); await espera(900);
    const g = igual(await quantos(`"Verso:<b>Dois</b> e meio." ${palavra}`) + await quantos(`"Back:<b>Dois</b> e meio." ${palavra}`), 1, "nota com o negrito"); if (g) return g;
    await abrir();
    if ((await verso.innerText()).includes("<")) return "o código aparece no campo";
    if (!(await p.locator(SALVAR).isDisabled())) return "abrir já conta como mudança";
    await verso.click(); await p.keyboard.press("Control+Home"); await p.keyboard.press("ArrowRight");
    await p.locator(".v-escreve [aria-label=Negrito]").nth(1).click();
    if ((await verso.innerHTML()) !== "Dois e meio.") return `sem o negrito, ficou ${await verso.innerHTML()}`;
    // pôr de novo, escrever em seguida e apagar o que escreveu: a palavra continua lá
    await p.locator(".v-escreve [aria-label=Negrito]").nth(1).click(); await p.keyboard.type("s");
    if ((await verso.innerText()) !== "Doiss e meio.") return `escrever depois do negrito deixou ${await verso.innerText()}`;
    await p.keyboard.press("Backspace"); await p.locator(".v-escreve [aria-label=Negrito]").nth(1).click();
    if ((await verso.innerHTML()) !== "Dois e meio.") return `na segunda vez, ficou ${await verso.innerHTML()}`;
    await p.keyboard.press("End"); await p.keyboard.press("Enter"); await p.keyboard.type("a < b & c");
    await p.click(SALVAR); await espera(900);
    return igual(await quantos(`Verso:*&lt;*&amp;* ${palavra}`) + await quantos(`Back:*&lt;*&amp;* ${palavra}`), 1, "nota com quebra e sinais");
  });
  await item("etiquetar dois e desfazer", async () => {
    await buscar(palavra);
    await escolherCartoes(p, 0, 1); await agirNosCartoes(p, "Etiquetar"); await p.fill("dialog input", palavra); await p.click("dialog button:has-text('Pôr')"); await espera(900);
    const pos = igual(await quantos(`tag:${palavra}`), 2, "com a etiqueta"); if (pos) return pos;
    await desfazer();
    return igual(await quantos(`tag:${palavra}`), 0, "com a etiqueta depois de desfazer");
  });
  await item("mover só pelo teclado: o foco nasce no primeiro destino, a letra pula e Enter move", async () => {
    await buscar(palavra); await escolherCartoes(p, 0); await agirNosCartoes(p, "Mover"); await p.waitForSelector("dialog .v-linhas button"); await espera(150);
    const nomes = (await p.locator("dialog .v-linhas button span").allInnerTexts()).map((x) => x.trim()), emFoco = () => p.evaluate(() => document.activeElement?.querySelector("span")?.textContent?.trim() ?? document.activeElement?.tagName);
    // no toque o foco não nasce na lista (o anel só confundiria): quem liga um teclado chega com o Tab
    if (w < 720) await p.locator("dialog .v-linhas button").first().focus();
    const f = igual(await emFoco(), nomes[0], "o foco ao abrir"); if (f) return f;
    await p.keyboard.press("End"); const u = igual(await emFoco(), nomes.at(-1), "End"); if (u) return u;
    await p.keyboard.press("Home"); const letra = nomes.at(-1)[0].toLowerCase(); await p.keyboard.press(letra);
    if ((await emFoco())[0].toLowerCase() !== letra) return `a letra ${letra} levou a ${await emFoco()}`;
    const antes = await quantos(`deck:"${DA}"`), destino = await emFoco(); await p.keyboard.press("Enter"); await espera(900);
    if (destino !== DA && antes - await quantos(`deck:"${DA}"`) !== 1) return `Enter não moveu para ${destino}`;
    if (destino !== DA) await desfazer();
  });
  await item("mover para um baralho novo e desfazer", async () => {
    await buscar(palavra);
    await escolherCartoes(p, 0); await agirNosCartoes(p, "Mover"); await p.fill("dialog input", DB); await p.click("dialog .rodape button"); await espera(900);
    const m = igual(await quantos(`deck:"${DB}"`), 1, "no baralho novo"); if (m) return m;
    await desfazer();
    return igual(await quantos(`deck:"${DA}"`), 3, "de volta ao baralho");
  });
  await item("suspender, ver como suspenso e reativar", async () => {
    await buscar(palavra);
    if (naMesa(p)) { await p.locator(".fila").first().click(); await p.keyboard.press("Control+a"); } else { await p.click(".v-elo:has-text('Selecionar')"); await p.click(".v-elo:has-text('Todos')"); }
    await agirNosCartoes(p, "Suspender"); await espera(900);
    const s = igual(await quantos(`is:suspended ${palavra}`), 3, "suspensos"); if (s) return s;
    if (!(await p.locator(":is(.achado small, .fila span):has-text('Suspenso')").count())) return "a lista não diz Suspenso";
    await agirNosCartoes(p, "Reativar"); await espera(900);
    return igual(await quantos(`is:suspended ${palavra}`), 0, "suspensos depois de reativar");
  });
  await item("excluir com confirmação e desfazer", async () => {
    await buscar(palavra);
    await escolherCartoes(p, 0); await agirNosCartoes(p, "Excluir");
    await p.click("dialog .v-perigo"); await espera(900);
    const e = igual(await quantos(palavra), 2, "depois de excluir"); if (e) return e;
    await desfazer();
    return igual(await quantos(palavra), 3, "depois de desfazer");
  });
  await item("consultar e ver a lista de um baralho", async () => {
    await sairDaBusca(p);
    await folhaDoBaralho(p, "Frases"); await p.click("dialog button:has-text('Consultar')");
    await p.waitForSelector(".palco .aparece"); await p.click("button:has-text('Mostrar resposta')"); await p.waitForSelector(".palco.virado");
    await p.click(".v-voltar");
    // a lista dos cartões está na própria página do baralho
    if (!(await p.locator(LINHA).count())) return "a página do baralho não mostra os cartões dele";
  });
  await item("Progresso: ver e editar um cartão que escapa", async () => {
    await p.click("[data-tela=relatorios]:visible"); await p.waitForSelector(".progresso .mais-numeros");
    if (!(await p.locator(".escapam button").count())) return;
    await p.locator(".escapam button").first().click(); await p.click("dialog button:has-text('Ver e editar')"); await p.waitForSelector(LINHA); await sairDaBusca(p);
  });
  await item("opções: novos por dia gravam e voltam", async () => {
    const did = (await pedir({ m: "baralho_criar", nome: DA })).id;
    const antes = await pedir({ m: "opcoes_ler", deck_id: did });
    await sairDaBusca(p);
    await folhaDoBaralho(p, DA); await p.click("dialog button:has-text('Opções')");
    await p.click("[aria-label='Mais cartões novos']"); await p.click("[aria-label='Mais cartões novos']"); await espera(1200);
    const r = await pedir({ m: "opcoes_ler", deck_id: did });
    const certo = igual(r.novos, (Math.floor(antes.novos / 5) + 2) * 5, "novos por dia") || igual(r.revisoes, antes.revisoes, "revisões por dia") || igual(r.retencao, antes.retencao, "retenção");
    await pedir({ m: "opcoes_gravar", deck_id: did, novos: antes.novos });
    await p.click(".v-voltar"); await espera(400);
    return certo;
  });
  await item("importar uma planilha com a prévia como cartão", async () => {
    await irParaMaterias(p);
    await p.setInputFiles("input[accept='.apkg,.csv,.tsv,.txt']", { name: "frases.csv", mimeType: "text/csv", buffer: Buffer.from(`vela ${palavra},candle\nsela ${palavra},saddle\n`) });
    await p.waitForSelector(".previa");
    const frente = await p.locator(".previa .fixo").first().innerText();
    await p.click("[aria-label='Próxima linha']");
    const outra = await p.locator(".previa .fixo").first().innerText();
    if (frente === outra) return "a prévia não anda";
    await p.click("dialog .rodape button:has-text('Importar')");
    await p.waitForSelector(".grande-numero", { timeout: 30000 });
    await p.click("dialog button:has-text('Pronto')"); await espera(500);
    return igual(await quantos(palavra), 5, "cartões com a palavra");
  });

  // ------------------------------------------------------------------ mais ações: dois cartões novos num baralho só deles
  const DM = `Ações ${palavra}`, dele = `deck:"${DM}"`;
  await pedir({ m: "baralho_criar", nome: DM });
  for (const osso of ["Fêmur", "Úmero"]) await pedir({ m: "nota_criar", baralho: DM, frente: `${osso} comprido ${palavra}`, verso: "Osso comprido.", etiquetas: [] });
  /** escolhe os dois e abre a folha com as outras ações */
  const mais = async (acao) => {
    await sairDaBusca(p); await buscar(dele); await p.waitForSelector(LINHA); await escolherCartoes(p, 0, 1);
    if (naMesa(p)) await p.locator(".lado .acoes button", { hasText: "Mais ações" }).first().click(); else await p.click(".lote button:has-text('Mais')");
    await p.locator("dialog .mais button", { hasText: acao }).click(); await espera(400);
  };
  await item("bandeira: marca os dois, aparece na linha ao lado do suspenso, e o desfazer tira", async () => {
    await mais("Bandeira"); await p.locator("dialog .bandeiras button", { hasText: "Laranja" }).click(); await espera(900);
    let r = igual(await quantos(`${dele} flag:2`), 2, "com bandeira laranja") || igual(await p.locator(`${LINHA} .bandeira`).count(), 2, "marcas na lista"); if (r) return r;
    await desfazer();
    r = igual(await quantos(`${dele} flag:0`), 2, "sem bandeira depois de desfazer"); if (r) return r;
    // a cor da linha do Anki diz uma coisa só, e a bandeira escondia que o cartão estava suspenso
    const { ids } = await pedir({ m: "buscar", busca: dele, so_ids: true });
    await pedir({ m: "lote", card_ids: ids, acao: "bandeira", bandeira: 4 }); await pedir({ m: "lote", card_ids: ids, acao: "suspender" });
    await sairDaBusca(p); await buscar(dele); await p.waitForSelector(LINHA); await espera(300);
    const linha = await p.locator(LINHA).first().innerText(), marca = await p.locator(LINHA).first().locator(".bandeira").count();
    await pedir({ m: "lote", card_ids: ids, acao: "reativar" }); await pedir({ m: "lote", card_ids: ids, acao: "bandeira", bandeira: 0 });
    return !marca ? "suspenso, perdeu a bandeira" : /suspenso/i.test(linha) ? "" : `com bandeira, não diz que está suspenso: ${linha.replace(/\s+/g, " ")}`;
  });
  await item("mudar a data: volta em sete dias, e o desfazer devolve", async () => {
    await mais("Mudar a data"); await p.locator("dialog .prazos button", { hasText: "Em 7 dias" }).click(); await p.click("dialog button:has-text('Mudar a data'):visible"); await espera(900);
    const r = igual(await quantos(`${dele} prop:due=7`), 2, "marcados para daqui a sete dias"); if (r) return r;
    await desfazer();
    return igual(await quantos(`${dele} is:new`), 2, "novos depois de desfazer");
  });
  await item("voltar a ser novo: esquece o agendamento, e o desfazer devolve", async () => {
    const { ids } = await pedir({ m: "buscar", busca: dele, so_ids: true });
    await pedir({ m: "lote", card_ids: ids, acao: "vencimento", dias: "3" });
    const antes = igual(await quantos(`${dele} is:review`), 2, "em revisão antes"); if (antes) return antes;
    await mais("Voltar a ser novo"); await p.click("dialog button.v-grande:has-text('Voltar a ser novo')"); await espera(900);
    const r = igual(await quantos(`${dele} is:new`), 2, "novos"); if (r) return r;
    await desfazer();
    return igual(await quantos(`${dele} is:review`), 2, "em revisão depois de desfazer");
  });
  await item("trocar um texto em dois cartões, com um desfazer", async () => {
    await mais("Trocar um texto"); await p.fill("dialog input[autocapitalize]", "comprido"); await p.locator("dialog input[autocapitalize]").nth(1).fill("longo");
    await p.click("dialog button.v-grande:has-text('Trocar')"); await espera(900);
    const r = igual(await quantos(`${dele} longo`), 2, "com o texto novo") || igual(await quantos(`${dele} comprido`), 0, "com o texto velho"); if (r) return r;
    await desfazer();
    return igual(await quantos(`${dele} comprido`), 2, "com o texto de antes, depois de desfazer");
  });
  if (naMesa(p)) await item("teclas do Anki: Ctrl+3 põe e tira a bandeira, Ctrl+Shift+D abre a data", async () => {
    await sairDaBusca(p); await buscar(dele); await p.waitForSelector(LINHA); await escolherCartoes(p, 0);
    await p.keyboard.press("Control+3"); await espera(700);
    let r = igual(await quantos(`${dele} flag:3`), 1, "com a bandeira verde"); if (r) return r;
    await p.keyboard.press("Control+3"); await espera(700);
    r = igual(await quantos(`${dele} flag:3`), 0, "com a verde depois da segunda vez"); if (r) return r;
    await p.keyboard.press("Control+Shift+D"); await p.waitForSelector("dialog .prazos"); await p.keyboard.press("Escape"); await espera(400);
    return (await p.locator("dialog[open]").count()) ? "o Esc não fechou a folha" : "";
  });
  // ------------------------------------------------------------------ tipos de cartão, em Ajustes
  const T1 = `Tipo ${palavra}`;
  const tipos = async () => (await pedir({ m: "tipos_ler" })).tipos;
  const tipo = async (nome) => { const t = (await tipos()).find((x) => x.nome === nome); return t && pedir({ m: "tipo_ler", tipo_id: t.id }); };
  const nomes = (t) => t.campos.map((c) => c.nome).join(", ");
  const irAosTipos = async () => {
    // o voltar da busca anda no histórico: trocar o endereço antes de ele chegar seria desfeito por ele
    await sairDaBusca(p); await espera(500); await p.evaluate(() => (location.hash = "#ajustes/tipos"));
    await p.waitForSelector(".tipos [data-tipo], .tipos .editor"); await espera(400);
    if (await p.locator(".tipos .editor").count()) { await p.keyboard.press("Escape"); await p.waitForSelector(".tipos [data-tipo]"); }
  };
  const abrirTipo = async (nome) => { await p.locator(".tipos [data-tipo]", { hasText: nome }).first().click(); await p.waitForSelector(`.titulo-secao:has-text("${nome}")`); await espera(400); };
  const aba = async (nome) => { await p.locator(".tipos .v-seg button", { hasText: nome }).click(); await espera(300); };
  await item("tipos: criar um igual a outro, mudar os campos na hora e desfazer", async () => {
    const { ids } = await pedir({ m: "buscar", busca: dele, so_ids: true }), { tipo_id } = await pedir({ m: "nota_ler", card_id: ids[0] });
    await irAosTipos();
    const naTela = await p.locator(".tipos [data-tipo]").count(), noNucleo = (await tipos()).length;
    let r = igual(naTela, noNucleo, "tipos na lista"); if (r) return r;
    await p.click(".tipos button:has-text('Novo tipo')"); await p.fill("dialog input", T1); await p.selectOption("dialog select", String(tipo_id));
    await p.click("dialog button:has-text('Criar')"); await p.waitForSelector(`.titulo-secao:has-text("${T1}")`); await espera(500);
    const antes = nomes(await tipo(T1)), [a] = antes.split(", ");
    const primeiro = p.locator(".tipos .campos li").first().locator("input");
    await primeiro.fill("Osso"); await primeiro.press("Enter"); await espera(800);
    let t = await tipo(T1);
    if (t.campos[0].nome !== "Osso" || !t.modelos[0].frente.includes("{{Osso}}")) return `renomear deixou ${nomes(t)} e a frente ${t.modelos[0].frente}`;
    await desfazer();
    r = igual(nomes(await tipo(T1)), antes, "campos depois de desfazer") || igual(await primeiro.inputValue(), a, "o campo na tela depois de desfazer"); if (r) return r;
    await p.fill(".tipos .novo input", "Dica"); await p.press(".tipos .novo input", "Enter"); await espera(800);
    r = igual(nomes(await tipo(T1)), `${antes}, Dica`, "campos com o novo"); if (r) return r;
    const doNovo = p.locator(".tipos .campos li[data-campo=Dica]");
    await doNovo.locator("[data-anda=sobe]").click(); await espera(800);
    r = igual((await tipo(T1)).campos[1].nome, "Dica", "o segundo campo depois de subir")
      || igual(await p.evaluate(() => document.activeElement?.closest("li")?.dataset.campo), "Dica", "o foco segue o campo"); if (r) return r;
    await doNovo.locator("[aria-label^='Excluir']").click(); await espera(800);
    r = igual(nomes(await tipo(T1)), antes, "campos sem o que saiu"); if (r) return r;
    // o Esc sobe um nível: do tipo para a lista, e não para fora dos Ajustes
    await p.locator(".titulo-secao").focus(); await p.keyboard.press("Escape"); await espera(600);
    return (await p.locator(".tipos [data-tipo]").count()) ? "" : "o Esc não voltou à lista de tipos";
  });
  await item("mudar o tipo de dois cartões, com o mapa dos campos, e o desfazer devolve", async () => {
    const trocarOsDois = async () => {
      await mais("Mudar o tipo"); await p.waitForSelector("dialog .mapa select"); await p.selectOption("dialog .v-campo select >> nth=0", { label: T1 }); await espera(500);
      await p.click("dialog button.v-grande:has-text('Mudar o tipo')"); await espera(1000);
    };
    await trocarOsDois();
    let r = igual(await quantos(`${dele} note:"${T1}"`), 2, "no tipo novo") || igual(await quantos(`${dele} comprido`), 2, "com o texto de antes"); if (r) return r;
    await desfazer();
    r = igual(await quantos(`${dele} note:"${T1}"`), 0, "no tipo novo depois de desfazer"); if (r) return r;
    await trocarOsDois();
    return igual(await quantos(`${dele} note:"${T1}"`), 2, "no tipo novo, da segunda vez");
  });
  await item("tipos: modelo com erro não salva, o que falta salvar espera, e o segundo cartão nasce ao salvar", async () => {
    await irAosTipos(); await abrirTipo(T1); await aba("Frente");
    const codigo = p.locator(".tipos .codigo textarea"), salvar = p.locator(".tipos .salvar .primario"), eraAssim = await codigo.inputValue();
    await codigo.fill("{{Nada disso}}"); await p.waitForSelector(".tipos .erro");
    if (!(await salvar.isDisabled())) return "dá para salvar um modelo com campo que não existe";
    await codigo.fill(`Qual é? ${eraAssim}`); await p.waitForSelector(".tipos .erro", { state: "detached" }); await espera(900);
    const naPrevia = await Promise.all(p.frames().slice(1).map((f) => f.evaluate(() => document.body.innerText).catch(() => "")));
    if (!naPrevia.some((x) => /Qual é\?\s+(Fêmur|Úmero)/.test(x))) return `a prévia não mostra a frente nova com um cartão de verdade: ${naPrevia.join(" | ").slice(0, 160)}`;
    await p.locator(".titulo-secao").focus(); await p.keyboard.press("Escape"); await p.waitForSelector(".tipos [data-tipo]"); await espera(400);
    if (!(await p.locator(".tipos [data-tipo]", { hasText: T1 }).innerText()).includes("por salvar")) return "a lista não diz que há mudança por salvar";
    await abrirTipo(T1); await aba("Frente");
    let r = igual(await codigo.inputValue(), `Qual é? ${eraAssim}`, "o que estava escrito, ao voltar"); if (r) return r;
    await salvar.click(); await espera(900);
    r = igual((await tipo(T1)).modelos[0].frente, `Qual é? ${eraAssim}`, "a frente gravada") || igual(await salvar.count(), 0, "botão de salvar depois de salvo"); if (r) return r;
    await p.click(".tipos button:has-text('Mais um cartão')"); await espera(400); await salvar.click(); await espera(1000);
    r = igual(await quantos(`note:"${T1}"`), 4, "cartões com dois modelos"); if (r) return r;
    await desfazer();
    r = igual(await quantos(`note:"${T1}"`), 2, "cartões depois de desfazer") || igual(await p.locator(".tipos .quais .v-fichas button").count(), 0, "fichas de modelos depois de desfazer"); if (r) return r;
    if (await p.locator(".tipos .sobre button:has-text('Excluir')").count()) return "oferece excluir um tipo com cartões";
    await p.click(".tipos .sobre button:has-text('Copiar')"); await p.fill("dialog input", `${T1} B`); await p.click("dialog button:has-text('Criar')"); await p.waitForSelector(`.titulo-secao:has-text("${T1} B")`); await espera(500);
    await p.click(".tipos .sobre button:has-text('Excluir')"); await p.click("dialog button:has-text('Excluir o tipo')"); await p.waitForSelector(".tipos [data-tipo]"); await espera(500);
    return (await tipo(`${T1} B`)) ? "o tipo sem cartões não saiu" : "";
  });
  await item("verificar a coleção: arquivo faltando, sem uso, lixeira e cartão vazio", async () => {
    const some = `falta-${palavra}.png`, sobra = `sobra-${palavra}.png`;
    await pedir({ m: "nota_criar", baralho: DM, frente: `Imagem ${palavra} <img src="${some}">`, verso: "Sem arquivo.", etiquetas: [] });
    await pedir({ m: "midia_adicionar", nome: sobra, dados: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==" });
    // lacuna que perdeu a segunda parte: o cartão dela fica sem pergunta
    const { note_ids: [nid] } = await pedir({ m: "notas_criar", baralho: DM, estoque: 4, notas: [{ campos: [`{{c1::Rádio}} e {{c2::ulna}} ${palavra}`] }] });
    const nota = await pedir({ m: "nota_ler", note_id: nid });
    await pedir({ m: "nota_gravar", note_id: nid, campos: nota.campos.map((c) => (typeof c === "string" ? c : c.valor)).map((c) => c.replace(/\{\{c2::ulna\}\}/, "ulna")) });
    await p.evaluate(() => (location.hash = "#ajustes/dados")); await p.click("#aj-verificar button:has-text('Verificar')"); await p.waitForSelector("#aj-verificar .resultados > li:nth-child(3)", { timeout: 60000 });
    const quadro = p.locator("#aj-verificar .resultados"), diz = async (t) => new RegExp(t, "i").test((await quadro.innerText()).replace(/\s+/g, " "));
    for (const s of await quadro.locator("summary").all()) await s.click();
    const tudo = await quadro.innerText();
    // nada do que o roteiro fez até aqui pode deixar conserto para o banco
    if (!(await diz("sem problemas"))) return `o banco tinha o que consertar: ${tudo.replace(/\s+/g, " ").slice(0, 200)}`;
    if (!tudo.includes(some)) return "não acusou o arquivo que falta";
    if (!tudo.includes(sobra)) return "não acusou o arquivo sem uso";
    if (!(await diz("cartão sem pergunta|cartões sem pergunta"))) return "não acusou o cartão vazio";
    await quadro.locator("button:has-text('Mandar para a lixeira')").click(); await p.waitForSelector("#aj-verificar button:has-text('Restaurar')");
    if (await diz("sem uso")) return "continuou como sem uso depois da lixeira";
    await quadro.locator("button:has-text('Restaurar')").click(); await p.waitForSelector("#aj-verificar button:has-text('Mandar para a lixeira')");
    await quadro.locator("button:has-text('Mandar para a lixeira')").click(); await p.waitForSelector("#aj-verificar button:has-text('Esvaziar')"); await espera(400);
    await quadro.locator("button:has-text('Esvaziar')").click(); await espera(400); await quadro.locator("button:has-text('Apagar mesmo')").click(); await espera(900);
    if (await diz("na lixeira")) return "a lixeira não esvaziou";
    const antes = await quantos(`nid:${nid}`); await quadro.locator(":scope > li:nth-child(3) button:has-text('Excluir')").click(); await espera(1200);
    // excluir os vazios chamava o "coleção trocada" dos backups, e a pessoa ia parar no Hoje sem ver o resultado
    if (!(await quadro.count())) return `saiu dos Ajustes depois de excluir os vazios: ${await p.locator("main h1").first().innerText()}`;
    return igual(`${antes} e ${await quantos(`nid:${nid}`)}`, "2 e 1", "cartões da nota, antes e depois de excluir os vazios");
  });
  // o que este roteiro criou para as ações não fica na coleção de teste
  const feitosAqui = (await pedir({ m: "baralhos" })).baralhos.filter((x) => x.nome === DM).map((x) => x.id);
  if (feitosAqui.length) await pedir({ m: "baralho_excluir", deck_ids: feitosAqui }).catch(() => {});
  for (const t of (await tipos()).filter((x) => (x.nome.startsWith(T1) || /^Omissão de Palavras\+*$/.test(x.nome)) && !x.notas)) await pedir({ m: "tipo_excluir", tipo_id: t.id, aceita_completa: true }).catch(() => {});
  await p.close();
}
await b.close();
console.log(`\n${feitos - falhas} de ${feitos} itens ok`);
process.exit(falhas ? 1 : 0);
