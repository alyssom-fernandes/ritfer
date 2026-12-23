// Ritfer: as regras que tiram cartões de texto, lista e tabela, e a medida delas em textos.
//   node ui/src/lib/criar/propor.teste.mjs [ver]     (com "ver", escreve cada proposta)
// Cada proposta foi lida e julgada: serve sem edição? As que não servem estão em PEDEM_EDICAO, e o número de propostas
// de cada texto está em QUANTAS: se uma regra muda, a conta muda e o julgamento tem de ser refeito. A régua é 7 em cada 10.
// Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later
import "../../../tools/ts-no-node.mjs";
const { arrumar, daFrase, frasesDe, parDaLinha, propor } = await import("./propor.ts");
const { TEXTOS, NUNCA_VISTOS } = await import("./textosDeProva.mjs");
let falhas = 0, feitos = 0;
const igual = (tem, quer, oque) => { feitos++; if (JSON.stringify(tem) !== JSON.stringify(quer)) { falhas++; console.log(`FALHOU ${oque}\n   tem   ${JSON.stringify(tem)}\n   quer  ${JSON.stringify(quer)}`); } };
const pares = (t, a) => propor(t, a).propostas.map((p) => [p.frente, p.verso]);

// ---- lista
igual(pares("fêmur: osso da coxa\ntíbia: osso da canela"), [["fêmur", "Osso da coxa"], ["tíbia", "Osso da canela"]], "termo: definição");
igual(pares("- Dolo - vontade de praticar o crime\n- Culpa - imprudência, negligência ou imperícia"), [["Dolo", "Vontade de praticar o crime"], ["Culpa", "Imprudência, negligência ou imperícia"]], "termo - definição, com marcador");
igual(pares("1) Quem julga o presidente nos crimes comuns? O STF.\n2) Quantos são os ministros do STF? Onze."), [["Quem julga o presidente nos crimes comuns?", "O STF"], ["Quantos são os ministros do STF?", "Onze"]], "pergunta? resposta");
igual(pares("O que é dolo?\nVontade de praticar o crime.\n\nO que é culpa?\nR: Falta de cuidado."), [["O que é dolo?", "Vontade de praticar o crime"], ["O que é culpa?", "Falta de cuidado"]], "pergunta numa linha, resposta na outra");
igual(parDaLinha("A aula começa às 10:30 em ponto"), null, "a hora não é separador");
igual(parDaLinha("guarda-chuva"), null, "o hífen da palavra não separa");
igual(parDaLinha("Atenção: não esquecer o documento"), null, "rótulo não é termo");
igual(pares("Comprar pão\nLigar para o banco\nPagar a luz"), [], "lista de tarefas não vira cartão");
// ---- tabela
igual(pares("País\tCapital\nPeru\tLima\nChile\tSantiago"), [["Peru", "Lima"], ["Chile", "Santiago"]], "tabulação, com o cabeçalho fora");
igual(pares("Quem julga? ; STF\r\n\r\nQuem sanciona?; Presidente"), [["Quem julga?", "STF"], ["Quem sanciona?", "Presidente"]], "ponto e vírgula");
igual(pares("| Osso | Onde |\n|---|---|\n| fêmur | coxa |\n| tíbia | canela |"), [["fêmur", "coxa"], ["tíbia", "canela"]], "Markdown");
igual(pares("Termo\tDefinição\tOnde fica\tEtiquetas\nfêmur\tosso da coxa\tperna\tossos perna"), [["fêmur", "Definição: osso da coxa\nOnde fica: perna"]], "coluna a mais vai para o verso com o nome");
igual(propor("Termo\tDefinição\tEtiquetas\nfêmur\tosso da coxa\tossos perna").propostas[0].etiquetas, ["ossos", "perna"], "etiquetas");
igual(pares('Termo\tDefinição\nDolo\t"vontade\nde praticar"'), [["Dolo", "vontade\nde praticar"]], "célula com quebra de linha");
igual(pares("1\tfêmur\tcoxa\n2\ttíbia\tcanela"), [["fêmur", "coxa"], ["tíbia", "canela"]], "a coluna do número de ordem sai");
igual(pares("País\tCapital\nPeru\tLima", { frente: 1, verso: 0 }), [["Lima", "Peru"]], "colunas trocadas");
igual(propor("A Constituição é a lei maior; as outras a seguem.\nEla tem 250 artigos.").forma, "texto", "um parágrafo não é tabela");
// ---- texto
igual(frasesDe("O art. 5º da CF. fala disso. O Dr. Silva mede 1.70 m. Fim").map((f) => f.t), ["O art. 5º da CF. fala disso.", "O Dr. Silva mede 1.70 m.", "Fim"], "abreviatura não acaba a frase");
igual(arrumar("A mitose é a divisão celular que dá ori-\ngem a duas células geneticamente iguais\nà célula de onde elas saíram no começo."), "A mitose é a divisão celular que dá origem a duas células geneticamente iguais à célula de onde elas saíram no começo.", "linha e palavra quebradas pela página");
igual(daFrase("Ele durou 21 anos no poder daquele país."), null, "frase que aponta para outra fica de fora");
igual(daFrase("O texto está no artigo 5 da lei 8.112 de todos nós."), null, "número de artigo e de lei não é fato");
for (const [k, t] of Object.entries({ ...TEXTOS, ...NUNCA_VISTOS })) {
  const r = propor(t);
  igual(r.propostas.filter((p) => !(p.ini >= 0 && p.fim <= r.texto.length && p.ini < p.fim)).length, 0, `${k}: posições`);
  // nada inventado: cada palavra da resposta e da lacuna está no trecho de onde o cartão saiu (ou no título, que vai na frente)
  const so = (x) => x.toLowerCase().normalize("NFD").replace(/[^\p{L}\p{N} \n]/gu, " ").split(/\s+/).filter((w) => w.length > 2);
  for (const p of r.propostas) { const de = new Set(so(r.texto.slice(p.ini, p.fim))); const fora = so(p.verso).filter((w) => !de.has(w)); igual(fora, [], `${k}: "${p.frente}" tem palavra que não está no texto`); }
}

// ---- a medida
const QUANTAS = { "Direito, lei": 6, "Direito, doutrina": 6, "Biologia, célula": 9, "Biologia, corpo": 10, "História, Brasil": 9, "História, mundo": 9, "Trânsito": 9, "Receita": 9, "Aula em tópicos": 10, "Geografia": 9,
  "Direito, Constituição": 2, "Química": 7, "Português, anotação corrida": 7, "Enfermagem": 9, "Crônica": 0 };
const PEDEM_EDICAO = {
  "Direito, lei": ["A República Federativa do Brasil"], // a frente é o caput inteiro
  "Direito, Constituição": ["A soberania popular"], // o mesmo
  "Biologia, corpo": ["Qual é a função das plaquetas"], // "A coagulação" está certo, mas soa cortado
  "Química": ["Uma solução neutra"], // cobre também os 25 °C, que são a condição
  "Português, anotação corrida": ["antes de horas usa"], // fala da crase, e a frente não diz
};
const medir = (textos) => {
  let n = 0, ruins = 0;
  for (const [k, t] of Object.entries(textos)) {
    const l = propor(t).propostas, r = l.filter((p) => (PEDEM_EDICAO[k] ?? []).some((x) => p.frente.startsWith(x)));
    igual(l.length, QUANTAS[k], `${k}: número de propostas (mudou? julgue de novo)`);
    igual(r.length, (PEDEM_EDICAO[k] ?? []).length, `${k}: as que pedem edição`);
    if (process.argv[2] === "ver") { console.log(`\n## ${k}`); for (const p of l) console.log(`${r.includes(p) ? "x" : " "} [${p.regra}] ${p.frente}${p.verso ? `  =>  ${p.verso.replace(/\n/g, " / ")}` : ""}`); }
    n += l.length; ruins += r.length;
  }
  igual((n - ruins) / n >= 0.7, true, "a régua de 7 em cada 10");
  return `${n - ruins} de ${n} propostas servem sem edição (${(100 * (n - ruins) / n).toFixed(0)}%)`;
};
console.log(`dez textos: ${medir(TEXTOS)}`);
console.log(`cinco textos escritos depois das regras: ${medir(NUNCA_VISTOS)}`);
console.log(falhas ? `${falhas} de ${feitos} falharam` : `${feitos} itens ok`);
process.exitCode = falhas ? 1 : 0;
