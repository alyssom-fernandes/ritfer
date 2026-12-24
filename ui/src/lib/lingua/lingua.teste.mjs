// Ritfer: teste do corte de palavras e da comparação de respostas nas línguas do app.
// Rodar com Node 24, na pasta ui: node src/lib/lingua/lingua.teste.mjs
// Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later
import "../../../tools/ts-no-node.mjs";
import { readFileSync } from "node:fs";
const { tokens, palavras, lerCorte, buscas, grupos, pedaco, vaos } = await import("./texto.ts");
const { comparar, compararVarias, longe, porExtenso, normalizar } = await import("./comparar.ts");
const { linguaDaMarca } = await import("./linguas.ts");
let ruins = 0, n = 0;
const igual = (nome, veio, esperado) => { n++; const a = JSON.stringify(veio), b = JSON.stringify(esperado); if (a !== b) { ruins++; console.log(`ERRO ${nome}\n  veio     ${a}\n  esperado ${b}`); } };

// ---- cortes
igual("es palavras", palavras("es", "¿Qué va a tomar el niño?"), ["qué", "va", "a", "tomar", "el", "niño"]);
igual("fr elisão", tokens("fr", "J’ai soif, qu'est-ce que c'est ?").filter((t) => t.palavra).map((t) => t.t), ["ai", "soif", "est-ce", "que", "est"]);
igual("fr aujourd'hui", palavras("fr", "Aujourd’hui, l’eau est froide."), ["aujourd'hui", "eau", "est", "froide"]);
igual("de composta", palavras("de", "Die Straßenbahn fährt über die Brücke."), ["die", "straßenbahn", "fährt", "über", "die", "brücke"]);
igual("en contração", palavras("en", "I don’t know, it's fine."), ["i", "don't", "know", "it's", "fine"]);
igual("o texto se refaz", tokens("fr", "« L'été », dit-il.").map((t) => t.t).join(""), "« L'été », dit-il.");
igual("ja corte do pacote", lerCorte("食[た]べました>食べる|友[とも]だち|は|10日[とおか]|。").map((t) => [t.t, t.palavra, t.lema ?? null, t.leitura ?? null]),
  [["食べました", true, "食べる", [["食", "た"], ["べました", null]]], ["友だち", true, null, [["友", "とも"], ["だち", null]]], ["は", true, null, null], ["10日", true, null, [["10日", "とおか"]]], ["。", false, null, null]]);
igual("ja sem pacote", tokens("ja", "猫が好きです。", null, (w) => ({ 猫: "ねこ" })[w]).filter((t) => t.palavra).map((t) => [t.t, t.leitura?.[0][1] ?? null])[0], ["猫", "ねこ"]);
igual("busca pela base", buscas("Corrió", undefined, { corrió: "correr" }), ["corrió", "correr"]);
igual("marca da voz", ["es_MX", "pt-BR", "ja", "", "fr-CA"].map(linguaDaMarca), ["es", null, "ja", null, "fr"]);

// ---- o que não se separa na quebra de linha
const gr = (l, t, c) => grupos(l, tokens(l, t, c)).map((g) => g.map((k) => k.t).join(""));
igual("fr grupos", gr("fr", "« J’ai\u00a0faim\u00a0», dit-il."), ["«", " ", "J’ai\u00a0faim\u00a0»,", " ", "dit-il."]);
igual("es grupos", gr("es", "Sí. ¿Y tú, «Ana»?"), ["Sí.", " ", "¿Y", " ", "tú,", " ", "«Ana»?"]);
igual("ja grupos", gr("ja", "x", { x: "ゆきさん|は|「|駅[えき]|の|前[まえ]|」|に|入[はい]ります>入る|。" }), ["ゆきさんは", "「駅の", "前」に", "入ります。"]);
igual("grupos não perdem nada", gr("de", "Er sagt: „Komm!“ Und\ndann?").join(""), "Er sagt: „Komm!“ Und dann?");

// ---- o vão da leitura: por cima de kana avança um quarto de letra; por cima de outro kanji, nada
igual("ja vão entre kana", vaos(lerCorte("は|私[わたし]|は")), [[[0, 0]], [[0, 0]], [[0, 0]]]);
igual("ja vão entre kanji", vaos(lerCorte("今日[きょう]|私[わたし]|は|志[こころざし]|を")), [[[0, 0]], [[0.25, 0]], [[0, 0]], [[0.5, 0.5]], [[0, 0]]]);
igual("ja vão dentro da palavra", vaos(lerCorte("承[うけたまわ]ります")), [[[0.75, 0.5], [0, 0]]]);
igual("ja vão junto da pontuação", vaos(lerCorte("承[うけたまわ]|。")), [[[0.75, 0]], [[0, 0]]]);
igual("ja vão com pontuação no meio", vaos(lerCorte("承[うけたまわ]|、|承[うけたまわ]")), [[[0.75, 0.3]], [[0, 0]], [[0.3, 0.75]]]);
igual("ja letra e número soltos não são palavra", lerCorte("M|302|OK|3階[さんがい]").map((t) => t.palavra), [false, false, true, true]);
igual("ja vão com número", vaos(lerCorte("10日[とおか]|に")), [[[0, 0]], [[0, 0]]]);

// ---- números
igual("es números", [0, 16, 21, 31, 100].map((x) => porExtenso("es", x)), ["cero", "dieciséis", "veintiuno", "treinta y uno", "cien"]);
igual("fr números", [21, 70, 71, 80, 81, 91, 99].map((x) => porExtenso("fr", x)), ["vingt et un", "soixante-dix", "soixante et onze", "quatre-vingts", "quatre-vingt-un", "quatre-vingt-onze", "quatre-vingt-dix-neuf"]);
igual("de números", [1, 21, 30, 77].map((x) => porExtenso("de", x)), ["eins", "einundzwanzig", "dreißig", "siebenundsiebzig"]);

// ---- respostas
const certo = (l, a, b, ap) => igual(`${l} certo: ${a} = ${b}`, comparar(l, a, b, ap).certo, true);
const erra = (l, a, b, causas, ap) => igual(`${l} erro: ${a} ≠ ${b}`, comparar(l, a, b, ap).ops.filter((o) => o.tipo !== "ok").map((o) => o.causa ?? o.tipo), causas);
certo("es", "¿Qué va a tomar?", "que va a tomar".replace("que", "qué"));
certo("es", "Tengo 21 años.", "tengo veintiuno años");
erra("es", "El niño come.", "el nino come", ["acento"]);
erra("es", "Voy a la oficina.", "boy a la oficina", ["grafia"]);
erra("es", "Lo vi ayer.", "la vi ayer", ["escuta"], { conhece: (w) => ["la", "lo"].includes(w) });
erra("es", "Vi a María en el mercado.", "vi María en el mercado", ["falta"]);
certo("fr", "J’ai deux enfants.", "j'ai 2 enfants");
certo("fr", "Ma sœur est là.", "ma soeur est là");
certo("fr", "Qu’est-ce que c’est ?", "qu'est ce que c'est");
erra("fr", "Il a parlé.", "il a parler", ["grafia"]);
erra("fr", "Il est à Paris.", "il est a paris", ["acento"]);
certo("de", "Die Straße ist schön.", "die strasse ist schoen");
certo("de", "Ich heiße Müller.", "ich heiße müller");
erra("de", "Ich sehe den Hund.", "ich sehe dem hund", ["escuta"], { conhece: (w) => w === "dem" });
igual("de caixa na tela", comparar("de", "Ich trinke Kaffee.", "ich trinke tee").ops.at(-1).mostra, "Kaffee");
igual("várias respostas", compararVarias("es", ["Se lo voy a dar.", "Voy a dárselo."], "voy a dárselo").resposta, "Voy a dárselo.");

const cortes = { "明日、友だちと映画を見ます。": "明日[あした]|、|友[とも]だち|と|映画[えいが]|を|見[み]ます>見る|。", "コーヒーを二つください。": "コーヒー|を|二[ふた]つ|ください>くださる|。" };
const leituraDe = (w) => ({ 友達: "ともだち", 映画: "えいが", 明日: "あした" })[w];
const ap = { cortes, leituraDe };
certo("ja", "明日、友だちと映画を見ます。", "明日友だちと映画を見ます", ap);
certo("ja", "明日、友だちと映画を見ます。", "あしたともだちとえいがをみます", ap);
certo("ja", "明日、友だちと映画を見ます。", "あした友達と映画を見ます。", ap);
certo("ja", "コーヒーを二つください。", "こーひーをふたつください", ap);
certo("ja", "コーヒーを二つください。", "コーヒーを二つ下さい".replace("下さい", "ください"), ap);
erra("ja", "明日、友だちと映画を見ます。", "あしたともだちがえいがをみます", ["escuta"], ap);
erra("ja", "コーヒーを二つください。", "コヒーを二つください", ["grafia"], ap);
erra("ja", "明日、友だちと映画を見ます。", "あしたえいがをみます", ["falta", "falta"], ap);
igual("ja palavra do erro", comparar("ja", "明日、友だちと映画を見ます。", "あしたともだちがえいがをみます", ap).ops.filter((o) => o.tipo === "troca").map((o) => [o.mostra, o.digitado]), [["と", "が"]]);
igual("ja vazio", comparar("ja", "はい。", "").certo, false);

// ---- dicionário: a palavra mais provável na frente, as outras leituras ao lado
const { achar } = await import("./conteudo.ts");
const dic = { vino: { s: [{ c: "s", pt: ["vinho"] }] }, venir: { s: [{ c: "v", pt: ["vir"] }] }, saco: { depois: 1, s: [{ c: "s", pt: ["saco"] }] }, sacar: { s: [{ c: "v", pt: ["tirar"] }] }, 食べる: { s: [{ c: "v", pt: ["comer"] }] } };
const flex = { vino: "venir", saco: "sacar", 食べました: "食べる" }, acha = (w, l) => { const a = achar(dic, flex, w, l); return a && [a.chave, a.tambem.map((x) => x.chave)]; };
igual("verbete próprio vem antes da flexão", acha("Vino"), ["vino", ["venir"]]);
igual("o que quase sempre é flexão cede a vez", acha("saco"), ["sacar", ["saco"]]);
igual("flexão acha a base", acha("食べました"), ["食べる", []]);
igual("palavra de fora", acha("xyz"), null);
igual("nome de propriedade do objeto não é palavra", achar({}, {}, "constructor"), null);

// ---- a mesma grafia pode ser nome e forma de verbo: quem decide é a frase
const { tokensDe } = await import("./conteudo.ts");
const duas = {
  es: { talla: ["talla", "tallar"], trabajo: ["trabajo", "trabajar"], dicho: ["decir", "dicho"], podemos: "poder" },
  en: { building: ["building", "build"], saw: ["see", "saw"], left: ["leave", "left"], means: ["means", "mean"], interesting: ["interesting", "interest"], children: "child" },
  fr: { porte: ["porte", "porter"], suis: ["être", "suis"] },
};
const lemas = (l, t) => Object.fromEntries(tokensDe({ l, cortes: null, leituraDe: () => undefined, formas: duas[l] }, t).filter((k) => k.lema).map((k) => [k.t, k.lema]));
igual("es nome depois do artigo", lemas("es", "Una talla menos."), { talla: "talla" });
igual("es verbo depois da pessoa", lemas("es", "Yo trabajo aquí y él talla madera."), { trabajo: "trabajar", talla: "tallar" });
igual("es nome com possessivo", lemas("es", "Mi trabajo me gusta."), { trabajo: "trabajo" });
igual("es particípio e ditado", lemas("es", "Ya lo ha dicho: es un dicho."), { dicho: "dicho" });
igual("en prédio e construir", lemas("en", "The building is old. They are building a new one."), { building: "build" });
igual("en ver e serrote", lemas("en", "I saw the saw."), { saw: "saw" });
igual("en plural não vem depois de this", lemas("en", "This means a lot."), { means: "mean" });
igual("en adjetivo depois de very", lemas("en", "A very interesting book"), { interesting: "interesting" });
igual("en à esquerda", lemas("en", "It is on the left. She left early."), { left: "leave" });
igual("fr porta e vestir", lemas("fr", "Il porte un manteau devant la porte."), { porte: "porte" });
igual("a frase de antes não conta", lemas("en", "I know the. Building it now"), { Building: "building" });
igual("flexão de uma leitura só fica com a tabela", lemas("en", "The children"), {});

// ---- o sentido que a palavra tem nesta frase
const { pelaFrase, antesDe } = await import("./sentido.ts");
{
  const vb = (...ss) => ({ ipa: null, sentidos: ss.map(([classe, ...pt]) => ({ classe, pt })) });
  const diz = (v, onde) => pelaFrase(v, onde).sentidos[0].pt[0];
  const cough = vb(["verb", "tossir"], ["noun", "tosse"]), work = vb(["verb", "trabalhar", "funcionar"], ["noun", "trabalho"]), brush = vb(["verb", "escovar"], ["noun", "escova"]), call = vb(["verb", "chamar", "ligar"], ["noun", "ligação"]);
  igual("sentido: a cough, com a tradução", diz(cough, { lingua: "en", palavra: "cough", lema: "cough", antes: "a", pt: "Você está com tosse?" }), "tosse");
  igual("sentido: a cough, sem a tradução", diz(cough, { lingua: "en", palavra: "cough", lema: "cough", antes: "a" }), "tosse");
  igual("sentido: I cough", diz(cough, { lingua: "en", palavra: "cough", lema: "cough", antes: "I", pt: "Eu tusso à noite." }), "tossir");
  igual("sentido: she brushes", diz(brush, { lingua: "en", palavra: "brushes", lema: "brush", antes: "and", pt: "Ela lava o rosto e escova os dentes." }), "escovar");
  igual("sentido: go to work", diz(work, { lingua: "en", palavra: "work", lema: "work", antes: "to", pt: "Vou para o trabalho." }), "trabalho");
  igual("sentido: want to work", diz(work, { lingua: "en", palavra: "work", lema: "work", antes: "to", pt: "Quero trabalhar aqui." }), "trabalhar");
  igual("sentido: I work", diz(work, { lingua: "en", palavra: "work", lema: "work", antes: "I", pt: "Eu trabalho aqui." }), "trabalhar");
  igual("sentido: a outra tradução do mesmo verbo", diz(call, { lingua: "en", palavra: "called", lema: "call", antes: "He", pt: "Ele ligou ontem." }), "ligar");
  igual("sentido: alemão com minúscula não é nome", diz(vb(["noun", "compra"], ["verb", "comprar"]), { lingua: "de", palavra: "kauft", lema: "kaufen", antes: "Achim", pt: "Achim compra um sanduíche." }), "comprar");
  igual("sentido: espanhol pela tradução", diz(vb(["adv", "amanhã"], ["noun", "manhã"]), { lingua: "es", palavra: "mañana", lema: "mañana", antes: "esta", pt: "O técnico veio hoje de manhã." }), "manhã");
  igual("sentido: sem pista, fica a ordem do dicionário", diz(cough, { lingua: "en", palavra: "cough", lema: "cough", antes: "and", pt: "Outra coisa." }), "tossir");
  igual("sentido: palavra de função não muda", diz(vb(["article", "um"], ["noun", "letra"]), { lingua: "en", palavra: "a", lema: "a", antes: "have", pt: "Uma letra." }), "um");
  igual("a palavra de antes para no ponto", [antesDe([{ t: "Hi", palavra: true }, { t: ". ", palavra: false }, { t: "Cough", palavra: true }], 1), antesDe([{ t: "a", palavra: true }, { t: " ", palavra: false }, { t: "cough", palavra: true }], 1)], [undefined, "a"]);
}

// ---- e a tabela que o montador escreve
const { formasDoApp } = await import("../../../../conteudo/ferramentas/montar-lingua.mjs");
const v = (...s) => ({ sentidos: s.map(([classe, ...pt]) => ({ classe, pt })) });
const dicEs = { talla: v(["noun", "tamanho"]), tallar: v(["verb", "esculpir"]), la: v(["article", "a"]), ella: v(["pron", "ela"]), dicho: v(["noun", "ditado"]), decir: v(["verb", "dizer"]), casas: v(["noun", "casas"]), casa: v(["noun", "casa"]), podar: v(["verb", "podar"]), poder: v(["verb", "poder"]), votar: v(["verb", "votar"]), botar: v(["verb", "atirar"]) };
const tab = formasDoApp("es", { talla: "tallar", la: "ella", dicho: "decir", casas: "casa", podemos: ["podar", "poder"], votar: "botar", votamos: "votar" }, dicEs, "la talla\tx\nsu talla\tx\nha dicho\tx\nlo dicho\tx\nyo talla\tx", new Map([["poder", 1], ["podar", 900]]));
igual("tabela: nome mais comum", tab.talla, ["talla", "tallar"]);
igual("tabela: verbo mais comum", tab.dicho, ["decir", "dicho"]);
igual("tabela: palavra de função vale por si", tab.la, undefined);
igual("tabela: plural volta ao singular", tab.casas, "casa");
igual("tabela: a origem mais comum na frente", tab.podemos, ["poder", "podar"]);
igual("tabela: forma de dicionário não vira outra palavra", tab.votar, undefined);

// ---- o palpite da língua de um baralho: na dúvida, nenhuma
const { linguaDosCampos } = await import("./adivinhar.ts");
for (const [nome, cartoes] of Object.entries({
  "Física com fórmulas": [["Velocidade média", "v = s / t"], ["Segunda lei", "F = m a"], ["Energia", "E = m c² ; t em s, d em m"]],
  "Química": [["N", "Nitrogênio"], ["S", "Enxofre"], ["C", "Carbono"]], "Direito": [["Artigo 0 cmt9t390", "Lei."], ["Artigo 1 cmt9t390", "Lei."]],
  // letra grudada em número não é palavra ("am" é alemão), nem a mesma palavra em todos os cartões é prova bastante
  "código com letras no meio": [0, 1, 2, 3].map((n) => [`Artigo ${n} cmy0am5691536`, "Lei."]), "horas": [["Abre o fórum", "8 am"], ["Audiência", "9 am"], ["Almoço", "11 am"], ["Volta", "1 pm"]],
  "nome repetido": ["Mogno", "Cedro", "Ipê", "Pinho"].map((x) => [x, `Madeira, catálogo The ${x}`]),
  "Anatomia": [["Fêmur", "Coxa."]], "unidades": [["5 l em ml", "5000 ml"], ["3 m em cm", "300 cm"]],
})) igual("palpite: " + nome, linguaDosCampos(cartoes), null);
const nosDois = (l) => l.flatMap(([a, b]) => [[a, b], [b, a]]);
igual("palpite: inglês nos dois sentidos", linguaDosCampos(nosDois([["A chaleira era mais velha que eu.", "The kettle was older than me."], ["Onde está o veludo?", "Where is the velvet?"], ["Ela não quer sair com você.", "She doesn't want to go out with you."], ["Isso é tudo que eu tenho.", "That is all I have."]])), "en");
igual("palpite: espanhol nos dois sentidos", linguaDosCampos(nosDois([["Ele não sabe onde estão as chaves.", "Él no sabe dónde están las llaves."], ["Eu também quero ir com vocês.", "Yo también quiero ir con ustedes."], ["Hoje faz muito frio.", "Hoy hace mucho frío."], ["A menina está lendo um livro.", "La niña está leyendo un libro."], ["O que você vai fazer amanhã?", "¿Qué vas a hacer mañana?"]])), "es");
igual("palpite: Direito nos dois sentidos", linguaDosCampos(nosDois([["Qual é o prazo de validade de um concurso público?", "Até dois anos, prorrogável uma vez pelo mesmo período."], ["Quem pode propor ação direta de inconstitucionalidade?", "Os legitimados do artigo 103 da Constituição."], ["O que é a legalidade para a administração?", "Só fazer o que a lei autoriza."], ["Princípio da impessoalidade", "O ato não serve para promover ninguém."]])), null);
// 52 cartões de inglês nos dois sentidos e 8 de Direito criados depois no mesmo baralho: continua sendo de inglês
{
  const en = [["Onde está a escada?", "Where is the ladder?"], ["Deixei a escada perto da porta.", "I left the ladder near the door."], ["Eu não gosto de esperar.", "I don't like to wait."], ["Ela vai viajar amanhã.", "She is going to travel tomorrow."], ["Você pode me ajudar com isto?", "Can you help me with this?"], ["Nós moramos aqui há dez anos.", "We have lived here for ten years."], ["O que você quer comer?", "What do you want to eat?"], ["Ele não sabe onde estão as chaves.", "He doesn't know where the keys are."], ["Fecha a janela, por favor.", "Please close the window."], ["A sopa está quente.", "The soup is hot."], ["Eu preciso de uma toalha limpa.", "I need a clean towel."], ["Quanto custa este casaco?", "How much is this coat?"], ["Meu irmão trabalha à noite.", "My brother works at night."]];
  const lei = [["O que é a casa?", "O asilo inviolável do indivíduo: ninguém pode entrar sem consentimento do morador"], ["Qual é a função do habeas data?", "Conhecer informações sobre a própria pessoa em registros públicos"], ["O voto é obrigatório para os maiores de quantos anos?", "Os maiores de dezoito anos são obrigados a votar"], ["Quem pode propor a ação popular?", "Qualquer cidadão que esteja no gozo dos seus direitos"], ["O que o mandado de segurança protege?", "O direito líquido e certo que não é amparado por habeas corpus"], ["Qual é a forma de governo do Brasil?", "A república, com o presidencialismo como sistema de governo"], ["De quanto tempo é o mandato do presidente?", "É de quatro anos, e ele pode ser reeleito uma vez"], ["Os homens e as mulheres são iguais em quê?", "Em direitos e obrigações, nos termos da Constituição"]];
  igual("palpite: poucos cartões de Direito num baralho de inglês", linguaDosCampos([...lei, ...nosDois(en), ...nosDois(en)]), "en");
  igual("palpite: poucos cartões de inglês num baralho de Direito", linguaDosCampos([...lei, ...lei, ...lei, ...en.slice(0, 6)]), null);
}
igual("palpite: francês de verdade", linguaDosCampos([["Il n'est pas dans la maison.", "Ele não está em casa."], ["C'est à moi.", "É meu."]]), "fr");
igual("palpite: vocabulário alemão, só artigo e nome", linguaDosCampos([["der Hund", "o cachorro"], ["die Katze", "a gata"], ["das Haus", "a casa"]]), "de");
igual("palpite: japonês com número grudado", linguaDosCampos([["3時に起きます", "Acordo às três."], ["5時です", "São cinco horas."]]), "ja");
igual("palpite: inglês de verdade", linguaDosCampos([["The cat is on the table", "O gato está na mesa"]]), "en");

// ---- quase nada bate: a tela mostra as duas frases inteiras em vez de "faltou, faltou, faltou"
const perto = (nome, l, a, b, x) => igual("longe: " + nome, longe(comparar(l, a, b, ap).ops), x);
perto("outra frase", "es", "Vivo en la calle del Río.", "yo tengo hambre", true);
perto("uma palavra trocada", "es", "Vivo en la calle del Río.", "vivo en la calle del rio", false);
perto("faltou o fim", "es", "Vivo en la calle del Río.", "vivo en la", false);
perto("frase de duas palavras", "de", "Guten Tag!", "ja", false);
perto("sobrou muito, mas disse tudo", "de", "Ich trinke Kaffee.", "ja also ich trinke immer gern Kaffee", false);

// ---- a peça de montar tem o corte da frase, e não o de quem a lê sozinha
const FRASE = lerCorte("302|号室[ごうしつ]|の|ラウラ|です|。|今日[きょう]|は");
igual("peça com o corte da frase", pedaco(FRASE, "のラウラです。")?.map((t) => t.t), ["の", "ラウラ", "です", "。"]);
igual("peça com a leitura da frase", pedaco(FRASE, "今日は")?.[0].leitura, FRASE[6].leitura);
igual("peça que não é da frase", pedaco(FRASE, "車"), null);
igual("peça que parte uma palavra", pedaco(FRASE, "ラウ"), null);
// ---- o corte do montador e o do app falam a mesma língua: cada linha se refaz no texto
for (const [texto, linha] of Object.entries(JSON.parse(readFileSync(new URL("../../../../conteudo/ferramentas/prova/leituras.json", import.meta.url), "utf8")))) igual("ja se refaz: " + texto, lerCorte(linha).map((t) => t.t).join(""), texto);
console.log(ruins ? `${ruins} de ${n} falharam` : `${n} casos certos`);
process.exitCode = ruins ? 1 : 0;
void normalizar;
