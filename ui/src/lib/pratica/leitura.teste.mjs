// Ritfer: teste da divisão de um texto colado em frases, em cada língua, e das listas da prática que saem do pacote.
// Rodar com Node 24, na pasta ui: node src/lib/pratica/leitura.teste.mjs
// Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later
import "../../../tools/ts-no-node.mjs";
const { dividir, corridoDe } = await import("./leitura.ts");
const { montarGrupos, exercicioDe } = await import("./catalogo.ts");
const { emQualLado, linguaDosCampos } = await import("../lingua/adivinhar.ts");
const { trechos } = await import("../trechos.ts");
let n = 0, ruins = 0;
const igual = (nome, a, b) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { ruins++; console.log(`ERRO ${nome}\n  veio     ${JSON.stringify(a)}\n  esperado ${JSON.stringify(b)}`); } };
const fr = (t) => dividir(t).map((x) => x.t);

// ---- a aspa que fecha depois do ponto não some
igual("aspa inglesa", fr("“I’m here.” She opened the door. “Come in!” he said."), ["“I’m here.”", "She opened the door.", "“Come in!” he said."]);
igual("espanhol", fr("¿Qué hora es? ¡Son las tres! Vamos."), ["¿Qué hora es?", "¡Son las tres!", "Vamos."]);
igual("francês", fr("« Tu viens ? » Elle sourit. Oui."), ["« Tu viens ? »", "Elle sourit.", "Oui."]);
igual("alemão", fr("„Komm!“ Er lachte. Dann ging er."), ["„Komm!“", "Er lachte.", "Dann ging er."]);
igual("japonês", fr("今日は暑いです。水を飲みます。「行こう。」と言いました。"), ["今日は暑いです。", "水を飲みます。", "「行こう。」と言いました。"]);
igual("parágrafos", dividir("One. Two.\n\nThree.").map((x) => x.p), [0, 0, 1]);
igual("número e abreviação no meio", fr("It costs 3.50 dollars. Ok."), ["It costs 3.50 dollars.", "Ok."]);
igual("texto corrido", corridoDe({ paragrafos: [{ f: [["A b.", "x"], ["C.", "y"]] }, { f: [["D.", "z"]] }] }, 0), "A b. C.\n\nD.");

// ---- o que só o inglês tem não aparece nas outras línguas; o próprio de cada uma entra no grupo do motor
const proprios = [{ ex: "gemelas", titulo: "Gêmeas", motor: "escolha", como: "c", itens: [], exemplo: "el viaje" }, { ex: "sonidos", titulo: "Sons", motor: "pares", como: "c", itens: [] }];
const doEs = montarGrupos(proprios, "es"), itens = (g) => g.itens.map((c) => c.ex);
igual("revisor de escrita fora do espanhol", doEs.some((g) => itens(g).includes("escrita")), false);
igual("revisor de escrita no inglês", montarGrupos([], "en").some((g) => itens(g).includes("escrita")), true);
igual("sons no Ouvir", itens(doEs.find((g) => g.titulo === "Ouvir")).includes("sonidos"), true);
igual("a amostra é o texto da linha", doEs.flatMap((g) => g.itens).find((c) => c.ex === "gemelas")?.texto, "el viaje");
igual("exercício de um registro próprio", exercicioDe({ tipo: "proprio", item: "gemelas:g1", ok: true, em: 1 }), "gemelas");

// ---- cada lado do cartão na voz da língua em que está escrito
igual("frente em espanhol", emQualLado("¿Dónde está la biblioteca?", "es"), "es");
igual("verso em português", emQualLado("Onde fica a biblioteca? Não sei.", "es"), "pt");
igual("palavra que as duas têm fica com o baralho", emQualLado("casa", "es"), "es");
igual("baralho de história", linguaDosCampos([["Quando foi a Independência do Brasil?", "Em 1822, no dia 7 de setembro."], ["O que foi a Inconfidência?", "Uma conjuração em Minas Gerais, em 1789."]]), null);
igual("trechos na língua do baralho", trechos("Tengo hambre.<br>Estou com fome.", (h) => h.replace(/<[^>]+>/g, ""), (t) => /Tengo/.test(t), "es-MX"), [{ texto: "Tengo hambre.", lang: "es-MX" }, { texto: "Estou com fome.", lang: "pt-BR" }]);

console.log(`leitura e listas: ${n - ruins} de ${n} ok`);
process.exit(ruins ? 1 : 0);
