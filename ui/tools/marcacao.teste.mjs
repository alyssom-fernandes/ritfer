// Ritfer: marcação que o navegador não obedece, achada só de ler os arquivos.
// Uma <table> não aceita largura menor que o conteúdo: escondida com .so-leitor, ela não aparece, mas alarga a
// página, que passa a rolar de lado (a aba Prova passava 45 px a 320 de largura, 23/12/2026). Conserto: a classe
// vai numa <div> em volta da tabela.
// E um {@const x = estado} acompanha o estado: num clique que faz "estado = null" e depois lê "x.algo", x já é
// nulo, e o botão não faz nada (o "Excluir o tipo" dos Ajustes, 23/12/2026). Conserto: ler antes de limpar.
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

const prova2 = lidosDepoisDeLimpar('{@const q = pergunta}\n<b onclick={() => { pergunta = null; q.fazer(); }}></b>\n<b onclick={() => { const { fazer } = q; pergunta = null; fazer(); }}>{q.botao}</b>');
if (prova2.length !== 1 || prova2[0][0] !== 2) { console.log("FALHOU o próprio detector:", JSON.stringify(prova2)); process.exit(1); }
const prova = tabelasEscondidas('<div class="so-leitor"><table><caption>a</caption></table></div>\n<table class="so-leitor x"><tr></tr></table>');
if (prova.length !== 1 || prova[0][0] !== 2) { console.log("FALHOU o próprio detector:", JSON.stringify(prova)); process.exit(1); }

let lidos = 0;
const ruins = [];
for (const f of readdirSync(raiz, { recursive: true }).map(String).filter((f) => f.endsWith(".svelte"))) {
  lidos++;
  const s = readFileSync(join(raiz, f), "utf8");
  for (const [linha, x] of lidosDepoisDeLimpar(s)) ruins.push(`${f.replaceAll("\\", "/")}:${linha} lê ${x} depois de limpar o estado dele: guarde antes o que vai usar`);
  for (const [linha, qual] of tabelasEscondidas(s)) ruins.push(`${f.replaceAll("\\", "/")}:${linha} <${qual}> com .so-leitor: ponha a classe numa <div> em volta`);
}
for (const r of ruins) console.log("FALHOU", r);
console.log(ruins.length ? `${ruins.length} problema(s) de marcação` : `${lidos} arquivos, marcação certa`);
process.exit(ruins.length ? 1 : 0);
