// Ritfer: o que se faz com os cartões propostos, e as páginas de um PDF.   node ui/src/lib/criar/lote.teste.mjs
// Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later
import "../../../tools/ts-no-node.mjs";
const { dividir, emItem, juntar, palavraEm, pedacos, tocar, trechosDe, trocar } = await import("./lote.ts");
const { propor } = await import("./propor.ts");
const { emLinhas, semRepetidos } = await import("./paginas.ts");
let falhas = 0, feitos = 0;
const igual = (tem, quer, oque) => { feitos++; if (JSON.stringify(tem) !== JSON.stringify(quer)) { falhas++; console.log(`FALHOU ${oque}\n   tem   ${JSON.stringify(tem)}\n   quer  ${JSON.stringify(quer)}`); } };
const item = (m) => emItem({ tipo: "basico", frente: "", verso: "", etiquetas: [], regra: "par", ini: 0, fim: 0, ...m });

igual((({ frente, verso }) => [frente, verso])(trocar(item({ frente: "a", verso: "b" }))), ["b", "a"], "trocar os lados");
igual(dividir(item({ frente: "Fases da mitose: quais? (2)", verso: "Prófase\nMetáfase" })).map((i) => [i.frente, i.verso]), [["Fases da mitose: quais? (1 de 2)", "Prófase"], ["Fases da mitose: quais? (2 de 2)", "Metáfase"]], "um item por cartão");
igual(dividir(item({ frente: "a", verso: "só um" })), null, "nada a dividir");
igual(dividir(item({ tipo: "lacuna", frente: "De {{c1::1864}} a {{c2::1870}}" })).map((i) => i.frente), ["De {{c1::1864}} a 1870", "De 1864 a {{c1::1870}}"], "uma lacuna por cartão");
igual(juntar(item({ frente: "Dolo", verso: "Vontade" }), item({ frente: "de praticar", verso: "" })).verso, "Vontade<br>de praticar", "juntar o que se partiu");
igual(juntar(item({ tipo: "lacuna", frente: "A {{c1::x}}" }), item({ tipo: "lacuna", frente: "B {{c1::y}}" })).frente, "A {{c1::x}}. B {{c2::y}}", "juntar lacunas sem repetir o número");

const T = "O Cerrado cobre o Planalto Central. Ele tem duas estações.\nOutra linha aqui.";
const em = (p, de = 0) => palavraEm(T, T.indexOf(p, de) + 1);
igual(T.slice(em("Cerrado").a, em("Cerrado").b), "Cerrado", "a palavra tocada");
let r = tocar(T, [], em("Cerrado"));
igual(r.lista.map((i) => i.frente), ["O {{c1::Cerrado}} cobre o Planalto Central"], "tocar faz a lacuna");
r = tocar(T, r.lista, em("Planalto")); r = tocar(T, r.lista, em("Central"));
igual(r.lista.map((i) => i.frente), ["O {{c1::Cerrado}} cobre o {{c2::Planalto Central}}"], "a palavra ao lado cresce a mesma lacuna");
r = tocar(T, r.lista, em("Cerrado"));
igual(r.lista[0].frente, "O Cerrado cobre o {{c1::Planalto Central}}", "tocar de novo tira");
r = tocar(T, r.lista, em("Planalto"));
igual(r.lista.length, 0, "sem lacuna, o cartão sai");
r = tocar(T, tocar(T, [], em("linha")).lista, em("duas"));
igual(r.lista.map((i) => i.frente), ["Ele tem {{c1::duas}} estações", "Outra {{c1::linha}} aqui"], "na ordem do texto");
const p = propor("A água ferve a 100 °C no nível do mar."), i0 = emItem(p.propostas[0]);
igual(trechosDe(p.texto, i0).map((t) => p.texto.slice(t.a, t.b)), ["100 °C"], "a lacuna que a regra fez se acha no texto");
igual(tocar(p.texto, [i0], palavraEm(p.texto, p.texto.indexOf("água") + 1)).lista[0].frente, "A {{c1::água}} ferve a {{c2::100 °C}} no nível do mar", "e se completa com um toque");
igual(trechosDe(p.texto, { ...i0, frente: "Outra coisa {{c1::x}}" }), null, "frase mudada à mão não se mexe pelo texto");
igual(pedacos(0, "abc def", [{ a: 0, b: 7, id: 9 }], [{ a: 4, b: 7 }], null).map((x) => [x.t, x.id, x.lacuna]), [["abc ", 9, false], ["def", 9, true]], "pedaços da linha");

const P = (t, x, y, l = t.length * 5) => ({ t, x, y, l, a: 10 });
igual(emLinhas([P("Capital", 0, 10), P("do Peru", 38, 10), P("Lima", 200, 10), P("outra", 0, 24)]).map((l) => l.t), ["Capital do Peru\tLima", "outra"], "pedaços do PDF em linhas, vão largo é coluna");
const pagina = (n) => ({ alto: 800, linhas: [{ t: "Apostila de Direito", x: 0, y: 20, a: 9 }, { t: `Texto da página ${n} que segue.`, x: 0, y: 300, a: 10 }, { t: `${n}`, x: 0, y: 780, a: 9 }] });
igual(semRepetidos([pagina(1), pagina(2), pagina(3)]), "Texto da página 1 que segue.\n\nTexto da página 2 que segue.\n\nTexto da página 3 que segue.", "cabeçalho e número da página saem");
console.log(falhas ? `${falhas} de ${feitos} falharam` : `${feitos} itens ok`);
process.exitCode = falhas ? 1 : 0;
