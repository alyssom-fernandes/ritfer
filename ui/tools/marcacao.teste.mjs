// Ritfer: marcação que o navegador não obedece, achada só de ler os arquivos.
// Uma <table> não aceita largura menor que o conteúdo: escondida com .so-leitor, ela não aparece, mas alarga a
// página, que passa a rolar de lado (a aba Prova passava 45 px a 320 de largura, 23/12/2026). Conserto: a classe
// vai numa <div> em volta da tabela.
// E um {@const x = estado} acompanha o estado: num clique que faz "estado = null" e depois lê "x.algo", x já é
// nulo, e o botão não faz nada (o "Excluir o tipo" dos Ajustes, 23/12/2026). Conserto: ler antes de limpar.
// E letra em px não acompanha a letra maior escolhida no aparelho (eram 666 medidas, 23/12/2026): use rem.
// E o que vai de ponta a ponta desconta a margem da página pela variável dela: escrito à mão (-22px), passava 8 px da
// tela onde a margem encolhe (Diálogos e Situações com a letra a 130%, 23/12/2026).
// E a @media de tela estreita não vê a letra maior do iPhone, que só muda a raiz: use :root[data-apertada].
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
//   node ui/tools/marcacao.teste.mjs
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const raiz = join(import.meta.dirname, "..", "src");
/** as partes de tabela que levam a classe: [linha, etiqueta] */
export const tabelasEscondidas = (s) => [...s.matchAll(/<(table|caption|thead|tbody|tr|th|td)\b[^>]*\bso-leitor\b[^>]*>/g)].map((m) => [s.slice(0, m.index).split("\n").length, m[1]]);

/** os {@const} lidos depois de o estado deles ser limpo, no mesmo atributo: [linha, nome] */
export const lidosDepoisDeLimpar = (s) => [...s.matchAll(/\{@const (\w+) = (\w+)\}/g)].flatMap(([, x, estado]) =>
  [...s.matchAll(new RegExp(`\\b${estado} = null;(?:(?!\\n|\\}\\}).)*?\\b${x}[.!]`, "g"))].map((m) => [s.slice(0, m.index).split("\n").length, x]));

/** tamanho de letra em px no CSS: [linha, trecho]. Só vale o piso de 16 px dos campos: abaixo dele o iPhone dá zoom */
export const letraEmPx = (s) => [...s.matchAll(/(?:^|[\s;{])((?:font-size|font|--maior|--cede|--letra)\s*:\s*([^;{}]*\dpx[^;{}]*))/g)]
  .filter((m) => !/^max\([\d.]+rem, 16px\)$/.test(m[2].trim())).map((m) => [s.slice(0, m.index).split("\n").length, m[1].trim()]);

/** título grande no celular sem teto de largura: com a letra do aparelho maior, a palavra não cabe na tela.
 *  Vale min(2rem, 10vw), ou clamp com o menor valor assim; dentro de @media (min-width) a tela já é larga */
export function tituloSemTeto(s) {
  const css = s.replace(/\/\*[^]*?\*\//g, (c) => c.replace(/[^\n]/g, " ")), r = [], pilha = [];
  for (let i = 0, ini = 0; i < css.length; i++) {
    if (css[i] === "{") { pilha.push(/@media[^{]*min-width/.test(css.slice(ini, i))); ini = i + 1; }
    else if (css[i] === "}") { pilha.pop(); ini = i + 1; }
    else if (css[i] === ";") ini = i + 1;
    else if (!pilha.some(Boolean) && /^(?:font-size|--maior): /.test(css.slice(i, i + 12)) && !/[\w-]/.test(css[i - 1] ?? " ")) {
      const v = css.slice(i).match(/^[^;}]+/)[0], m = /: (?:clamp\()?([\d.]+)rem/.exec(v);
      if (m && +m[1] >= 1.6) r.push([css.slice(0, i).split("\n").length, v.trim()]);
    }
  }
  return r;
}
const prova4 = tituloSemTeto("h1 { font-size: 2rem; }\nh2 { font-size: min(2rem, 10vw) }\nh3 { --maior: clamp(1.9rem, 9vw, 3rem) }\n@media (min-width: 60em) { h1 { font-size: 3rem } }\np { font-size: 1.5rem }");
if (prova4.map((x) => x[0]).join() !== "1,3") { console.log("FALHOU o próprio detector:", JSON.stringify(prova4)); process.exit(1); }
/** margem da página escrita à mão, e tela estreita medida só pela @media: [linha, conserto] */
export const larguraNaMao = (s) => [[/\b(?:janela|innerWidth)\s*[<>]=?\s*1\d{3}\b/g, "a moldura do app mede em letras: use new MediaQuery(\"(min-width: Nem)\")"], [/margin[a-z-]*:[^;{}]*-22px/g, "use calc(-1 * var(--beira))"], [/tabular-nums/g, "o 1 e o 0 tabulares da Mona Sans parecem de outra letra: deixe os algarismos proporcionais"], [/@media \(max-width: 2[23](?:\.5)?em\)/g, "o iPhone não passa a letra à @media: use :root[data-apertada]"]]
  .flatMap(([re, x]) => [...s.matchAll(re)].map((m) => [s.slice(0, m.index).split("\n").length, x]));
const prova5 = larguraNaMao(".a { margin: 0 -22px; }\n.b { margin: 0 calc(-1 * var(--beira)); }\n@media (max-width: 22.5em) { .c { gap: 0 } }\n@media (max-height: 38.75em), (max-width: 22.5em) { .d { gap: 0 } }\nconst larga = $derived(janela >= 1100);\nconst x = innerWidth - 24;\n.e { font-variant-numeric: tabular-nums; }");
if (prova5.map((x) => x[0]).sort().join() !== "1,3,5,7") { console.log("FALHOU o próprio detector:", JSON.stringify(prova5)); process.exit(1); }
const prova3 = letraEmPx("a { font-size: 14px; }\nb { font: 600 1rem/1 x; font-size: max(1rem, 16px); }\nc { --maior: 30px }");
if (prova3.map((x) => x[0]).join() !== "1,3") { console.log("FALHOU o próprio detector:", JSON.stringify(prova3)); process.exit(1); }
const prova2 = lidosDepoisDeLimpar('{@const q = pergunta}\n<b onclick={() => { pergunta = null; q.fazer(); }}></b>\n<b onclick={() => { const { fazer } = q; pergunta = null; fazer(); }}>{q.botao}</b>');
if (prova2.length !== 1 || prova2[0][0] !== 2) { console.log("FALHOU o próprio detector:", JSON.stringify(prova2)); process.exit(1); }
const prova = tabelasEscondidas('<div class="so-leitor"><table><caption>a</caption></table></div>\n<table class="so-leitor x"><tr></tr></table>');
if (prova.length !== 1 || prova[0][0] !== 2) { console.log("FALHOU o próprio detector:", JSON.stringify(prova)); process.exit(1); }

let lidos = 0;
const ruins = [];
for (const f of readdirSync(raiz, { recursive: true }).map(String).filter((f) => /\.(svelte|css)$/.test(f))) {
  lidos++;
  const s = readFileSync(join(raiz, f), "utf8"), estilo = f.endsWith(".css") ? 0 : s.lastIndexOf("<style");
  if (estilo >= 0) for (const [linha, qual] of letraEmPx(s.slice(estilo))) ruins.push(`${f.replaceAll("\\", "/")}:${s.slice(0, estilo).split("\n").length + linha - 1} ${qual}: letra em px não acompanha a do aparelho, use rem`);
  if (estilo >= 0) for (const [linha, qual] of tituloSemTeto(s.slice(estilo))) ruins.push(`${f.replaceAll("\\", "/")}:${s.slice(0, estilo).split("\n").length + linha - 1} ${qual}: título sem teto de largura, a palavra não cabe com a letra grande: use min(Nrem, 5N vw)`);
  for (const [linha, x] of larguraNaMao(s)) ruins.push(`${f.replaceAll("\\", "/")}:${linha} ${x}`);
  if (f.endsWith(".css")) continue;
  for (const [linha, x] of lidosDepoisDeLimpar(s)) ruins.push(`${f.replaceAll("\\", "/")}:${linha} lê ${x} depois de limpar o estado dele: guarde antes o que vai usar`);
  for (const [linha, qual] of tabelasEscondidas(s)) ruins.push(`${f.replaceAll("\\", "/")}:${linha} <${qual}> com .so-leitor: ponha a classe numa <div> em volta`);
}
for (const r of ruins) console.log("FALHOU", r);
console.log(ruins.length ? `${ruins.length} problema(s) de marcação` : `${lidos} arquivos, marcação certa`);
process.exit(ruins.length ? 1 : 0);
