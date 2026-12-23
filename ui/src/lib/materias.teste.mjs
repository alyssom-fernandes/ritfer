// Ritfer: o teste das matérias (materias.ts). node ui/src/lib/materias.teste.mjs
import "../../tools/ts-no-node.mjs";
import assert from "node:assert/strict";
const { separar, linguaDoNome, buscaDaMateria } = await import("./materias.ts");
let id = 10, n = 0;
const b = (nome, total, filhos = [], x = {}) => ({ id: id++, nome, novos: 0, aprendizado: 0, revisao: total ? 1 : 0, total: total + filhos.reduce((s, f) => s + f.total, 0), filtrado: false, recolhido: false, filhos, ...x });
const certo = (nome, f) => { f(); n++; console.log("ok", nome); };
const ver = (arvore, linguas = {}, ditas = {}) => {
  const porNome = new Map(); const andar = (l) => { for (const x of l) { porNome.set(x.id, x.nome); andar(x.filhos); } }; andar(arvore);
  return separar(arvore, (i) => linguas[porNome.get(i)] ?? null, (i) => ditas[porNome.get(i)]).map((m) => `${m.id.startsWith("b") ? m.nome : m.id}(${m.partes.map((p) => p.caminho).join("|")})${m.total}`);
};
certo("três baralhos de inglês são uma matéria só", () => assert.deepEqual(
  ver([b("Frases", 100), b("Vocabulário", 50), b("Direito", 30)], { Frases: "en", Vocabulário: "en" }), ["Direito(Direito)30", "en(Frases|Vocabulário)150"]));
certo("palavras soltas dentro de um baralho de inglês continuam nele", () => assert.deepEqual(
  ver([b("Meu curso", 0, [b("Frases", 60), b("Palavras", 40)])], { Frases: "en" }), ["en(Meu curso)100"]));
certo("o nome diz a língua quando os cartões não dão sinal", () => assert.deepEqual(ver([b("Espanhol", 12)]), ["es(Espanhol)12"]));
certo("o nome perde para os cartões que dizem outra língua", () => assert.deepEqual(ver([b("Inglês e mais", 12)], { "Inglês e mais": "fr" }), ["fr(Inglês e mais)12"]));
certo("um baralho que só guarda outros se divide", () => assert.deepEqual(
  ver([b("Concurso", 0, [b("Inglês", 20), b("Direito", 30), b("Português", 50)])], { Inglês: "en" }), ["Concurso(Concurso::Direito|Concurso::Português)80", "en(Concurso::Inglês)20"]));
certo("com cartões dele mesmo, não se divide", () => assert.deepEqual(
  ver([b("Concurso", 80, [b("Inglês", 20)])], { Inglês: "en" }), ["Concurso(Concurso)100"]));
certo("duas línguas no mesmo baralho", () => assert.deepEqual(
  ver([b("Idiomas", 0, [b("A", 20), b("B", 30)])], { A: "en", B: "es" }), ["en(Idiomas::A)20", "es(Idiomas::B)30"]));
certo("vale o que a pessoa disse", () => assert.deepEqual(
  ver([b("Frases", 20), b("Letras de música", 5)], { Frases: "en" }, { Frases: "outra", "Letras de música": "en" }), ["en(Letras de música)5", "Frases(Frases)20"]));
certo("sem o filtrado vazio e sem o Padrão vazio", () => assert.deepEqual(
  ver([b("Revisão extra", 0, [], { filtrado: true }), { ...b("Padrão", 0), id: 1 }, b("Vazio", 0)]), ["Vazio(Vazio)0"]));
certo("o filtrado com cartões é uma sessão à parte", () => assert.deepEqual(
  ver([b("Revisão extra", 9, [], { filtrado: true }), b("Frases", 5)], { "Revisão extra": "en", Frases: "en" }), ["en(Frases)5", "Revisão extra(Revisão extra)9"]));
certo("nome com duas línguas não decide", () => assert.equal(linguaDoNome("Inglês e espanhol"), null));
certo("a busca escapa o que o Anki lê como curinga", () => assert.equal(
  buscaDaMateria({ partes: [{ caminho: "Lei_8112" }, { caminho: 'A "B"' }] }), '(deck:"Lei\\_8112" OR deck:"A \\"B\\"")'));
console.log(`materias: ${n} casos, tudo certo`);
