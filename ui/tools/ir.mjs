// Ir de uma área a outra pelo caminho de quem usa. Desde a navegação de três áreas (Hoje, Matérias, Progresso),
// a língua é uma matéria: no computador ela está na lateral; no celular, em Matérias, na lista. E o baralho de
// primeiro nível também é uma matéria: as ações dele ficam no botão de opções da página dela.
import { LETRA, MOTOR } from "./motor.mjs";
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const MATERIAS = "[data-tela=baralhos]:visible";

/** A lista das matérias, e não a última aberta (o primeiro toque volta a ela; o segundo mostra a lista). */
export async function irParaMaterias(p) {
  const lista = p.locator(".baralhos.raiz");
  await p.locator(MATERIAS).first().waitFor();
  for (let k = 0; k < 3 && !(await lista.count()); k++) {
    await p.locator(MATERIAS).first().click();
    await lista.waitFor({ timeout: 1500 }).catch(() => {});
    // dois toques no mesmo lugar em menos de 350 ms são um só para o app
    if (!(await lista.count())) await espera(400);
  }
  await p.locator(".baralhos.raiz .baralho").first().waitFor({ timeout: 8000 }).catch(() => {});
}
/** Uma área pelo nome: inicio, baralhos, relatorios, dados, ajuda ou ler (a língua). */
export async function irPara(p, id) {
  if (id === "baralhos") return irParaMaterias(p);
  let alvo = p.locator(`[data-tela=${id}]:visible`).first();
  if (id === "ler") {
    if (!(await alvo.count())) { await irParaMaterias(p); await espera(400); }
    // com mais de uma língua, a dos testes é o inglês
    const ingles = p.locator("[data-tela=ler][data-materia=en]:visible").first();
    if (await ingles.count()) alvo = ingles;
  }
  // a Ajuda está na lateral do computador; no celular, dentro dos Ajustes
  if (id === "ajuda" && !(await alvo.count())) { await p.locator("[data-tela=dados]:visible").first().click(); await alvo.waitFor(); await espera(400); }
  await alvo.click();
}
/** A folha de um baralho (Estudar agora, Opções, Renomear…). `dentroDe`: a matéria em que ele está. O baralho de
 *  dentro é um assunto: na fita, no celular, e na lateral, no computador. Escolhido ele, as opções são as dele. */
export async function folhaDoBaralho(p, nome, dentroDe) {
  await irParaMaterias(p);
  const naLista = p.locator(".baralhos.raiz .baralho", { hasText: dentroDe ?? nome }).first();
  await espera(400);
  if (await naLista.count()) await naLista.click(); else await irPara(p, "ler");
  // o baralho de uma língua está na aba Cartões da página dela
  await p.locator("#aba-ingles-cartoes, .mais-materia").first().waitFor();
  if (await p.locator("#aba-ingles-cartoes").count()) await p.locator("#aba-ingles-cartoes").click();
  await p.locator(".mais-materia").first().waitFor();
  await espera(400);
  const assunto = p.locator(naMesa(p) ? ".coluna .assunto" : ".fita button", { hasText: nome }).first();
  if (await assunto.count()) { await assunto.click(); await espera(400); }
  await p.locator(".mais-materia").first().click();
  await p.locator("dialog[open]").first().waitFor();
  // a folha abre debaixo do dedo: um clique imediato no mesmo lugar é o segundo toque, e é engolido
  await espera(400);
}

// ---- os cartões: no computador (1100 px ou mais), uma tabela com o escolhido ao lado; abaixo disso, uma lista
// a largura conta em letras: com a do aparelho a 150%, o Chromium mostra o arranjo estreito numa janela de 1280 px
// (o em das @media cresce junto); no WebKit só a raiz da página muda, e as @media ficam como estavam
export const naMesa = (p) => p.viewportSize().width / (MOTOR === "webkit" ? 1 : LETRA) >= 1100;
export const LINHA = ":is(.achado, .fila)";
export const MARCADA = ":is(.achado[aria-pressed=true], .fila[aria-selected=true])";
export const SALVAR = "[form=form-editar]";
const NA_BUSCA = ".topo-busca, .mesa .v-busca[placeholder='Buscar em todos os cartões']";

/** Busca em todos os cartões, pelo campo da página Matérias. */
export async function buscarCartoes(p, q) {
  if (!(await p.locator(NA_BUSCA).count())) { await irParaMaterias(p); await p.click(".falsa"); await p.locator(NA_BUSCA).first().waitFor(); }
  await p.fill(".v-busca", ""); await p.fill(".v-busca", q); await espera(900);
}
export async function sairDaBusca(p) { if (await p.locator(".topo-busca .volta").count()) await p.click(".topo-busca .volta"); }
/** Escolhe linhas pela posição. */
export async function escolherCartoes(p, ...quais) {
  if (naMesa(p)) { for (const [k, i] of quais.entries()) await p.locator(".fila").nth(i).click(k ? { modifiers: ["Control"] } : {}); return; }
  await p.click(".v-elo:has-text('Selecionar')");
  for (const i of quais) await p.locator(".achado").nth(i).click();
}
/** Mover, Etiquetar, Suspender, Reativar ou Excluir os escolhidos. */
export async function agirNosCartoes(p, nome) {
  if (naMesa(p)) return p.locator(".lado .acoes button", { hasText: nome }).first().click();
  const direto = p.locator(".lote button", { hasText: nome });
  if (await direto.count()) return direto.first().click();
  await p.click(".lote button:has-text('Mais')"); await p.click(`dialog button:has-text('${nome}')`);
}
/** Abre a edição do cartão de uma linha. */
export async function editarCartao(p, linha) {
  await linha.click();
  if (naMesa(p)) await p.locator(".lado .acoes button", { hasText: "Editar" }).click();
}
/** As matérias prontas cuja amostra não cabe na capa, ou em que uma palavra se partiu no fim da linha. */
export const capasCortadas = (p) => p.evaluate(() => {
  const textos = [...document.querySelectorAll("[data-pronto] [aria-hidden=true]")].map((x) => x.querySelector(".dentro") ?? x).filter((x) => x.textContent.trim());
  if (!textos.length) return "(nenhuma capa com texto para medir)";
  return textos.flatMap((e) => {
  const no = [...e.childNodes].find((x) => x.nodeType === 3 && x.data.trim());
  if (!no) return [];
  const r = document.createRange();
  const partida = [...no.data.matchAll(/\S+/g)].some((m) => { r.setStart(no, m.index); r.setEnd(no, m.index + m[0].length); return r.getClientRects().length > 1; });
  return partida || e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1 ? [no.data.trim()] : [];
  }).join("; ");
});
/** Em cada cartão com dobra (os da página e o do estudo, que mora num quadro): a palavra que passa da borda útil, por
 *  baixo da dobra, e a que se parte no meio. Só escrita latina: no japonês a linha quebra em qualquer sílaba. */
const DO_CARTAO = (sel) => [...document.querySelectorAll(sel)].flatMap((c) => {
  const q = c.getBoundingClientRect(), cs = getComputedStyle(c);
  if (!q.width || !q.height || cs.visibility === "hidden") return [];
  const borda = Math.min(q.right, document.documentElement.clientWidth) - parseFloat(cs.paddingRight), r = document.createRange(), ruins = [];
  const w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT, (n) => (n.parentElement.closest(".so-leitor, .ritfer-io, pre, code, mjx-container, svg, [lang=ja]") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT));
  for (let n; (n = w.nextNode()); ) for (const m of n.data.matchAll(/[A-Za-zÀ-ÿ]+[?!.,;:]?/g)) {
    r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
    const rs = [...r.getClientRects()].filter((x) => x.width > 0.5);
    if (rs.some((x) => x.right > borda + 1.5)) ruins.push(`"${m[0]}" passa da borda do cartão`);
    else if (new Set(rs.map((x) => Math.round(x.top / 4))).size > 1 && m[0].length < 16) ruins.push(`"${m[0]}" partida no cartão`);
  }
  return ruins;
});
export async function palavrasDoCartao(p) {
  const o = await p.evaluate(DO_CARTAO, ".amostra, .v-ex .cartao, .vazado, .trilha .licao").catch(() => []);
  for (const f of p.frames()) if (f !== p.mainFrame()) o.push(...(await f.evaluate(DO_CARTAO, "body.card").catch(() => [])));
  return [...new Set(o)].slice(0, 4);
}
