// Ir de uma área a outra pelo caminho de quem usa. Desde a navegação de três áreas (Hoje, Matérias, Progresso),
// a língua é uma matéria: no computador ela está na lateral; no celular, em Matérias, na lista. E o baralho de
// primeiro nível também é uma matéria: as ações dele ficam no botão de opções da página dela.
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
/** A folha de um baralho (Estudar agora, Opções, Renomear…). `dentroDe`: a matéria em que ele está. */
export async function folhaDoBaralho(p, nome, dentroDe) {
  await irParaMaterias(p);
  const naLista = p.locator(".baralhos.raiz .baralho", { hasText: dentroDe ?? nome }).first();
  await espera(400);
  if (await naLista.count()) await naLista.click(); else await irPara(p, "ler");
  // o baralho de uma língua está na aba Cartões da página dela
  await p.locator("#aba-ingles-cartoes, .baralhos:not(.raiz)").first().waitFor();
  if (await p.locator("#aba-ingles-cartoes").count()) await p.locator("#aba-ingles-cartoes").click();
  await p.locator(".baralhos:not(.raiz)").waitFor();
  const linha = p.locator(".baralhos:not(.raiz) .baralho", { hasText: nome }).first();
  await espera(400);
  if (await linha.count()) await linha.click(); else await p.locator(".mais-materia").click();
  await p.locator("dialog[open]").first().waitFor();
  // a folha abre debaixo do dedo: um clique imediato no mesmo lugar é o segundo toque, e é engolido
  await espera(400);
}
