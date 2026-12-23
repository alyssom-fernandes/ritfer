// Ritfer: passa o conteúdo do inglês, escrito antes do pacote por língua, para o formato 1.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// JÁ RODOU, em 22/12/2026. Não rode de novo: os JSON de conteudo/en foram corrigidos à mão depois e valem mais que a fonte antiga.
// Uso (uma vez): node conteudo/ferramentas/converter-ingles.mjs --de-novo
// Lê o pacote antigo (ui/public/pacotes/en/*.json) e o conteúdo novo (conteudo/en/novo) e grava
// conteudo/en/{textos,livres,pratica,proprios}. Depois disso, a fonte do inglês são esses arquivos.
// Os ids e as frases que identificam um item no histórico da pessoa não mudam.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { RAIZ } from "./conferir.mjs";

const VELHO = join(RAIZ, "ui", "public", "pacotes", "en"), EN = join(RAIZ, "conteudo", "en");
if (!process.argv.includes("--de-novo")) { console.error("o inglês já foi convertido; veja o topo do arquivo"); process.exit(1); }
const ler = (p) => JSON.parse(readFileSync(p, "utf8"));
/** apóstrofo de texto impresso (It’s); `k` guarda a frase antiga dos itens que já têm histórico */
const FORA = new Set(["k", "id", "ex", "url", "audio", "licenca", "fonte"]);
const curva = (v, c) => typeof v === "string" ? (FORA.has(c) ? v : v.replace(/(?<=\p{L})'(?=\p{L})/gu, "’").replace(/(?<=\p{L}s)'(?=\s)/gu, "’").replace(/(?<=\s)'(?=(?:em|til|cause)\b)/g, "’"))
  : Array.isArray(v) ? v.map((x) => curva(x, c)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, curva(x, k)])) : v;
const comK = (x, campo) => (/'/.test(x[campo]) && !x.k ? { ...x, k: x[campo] } : x);
const grava = (rel, bruto) => {
  const v = curva(bruto);
  const p = join(EN, rel); mkdirSync(join(p, ".."), { recursive: true });
  writeFileSync(p, Array.isArray(v) ? "[\n" + v.map((x) => JSON.stringify(x)).join(",\n") + "\n]\n" : JSON.stringify(v, null, 1) + "\n");
  console.log(rel, Array.isArray(v) ? v.length : Object.entries(v).map(([k, x]) => k + (Array.isArray(x) ? " " + x.length : "")).join(", "));
};
const antigo = existsSync(join(VELHO, "textos.json")) ? VELHO : null;
if (!antigo) throw new Error("o pacote antigo do inglês não está mais aqui: a fonte já é conteudo/en");

// ---------- frases ----------
const ABREV = /(?<![\p{L}\d])(Mr|Mrs|Ms|Dr|St|Jr|Sr|Sra|Dra|Profa?|Sta|vs|etc|Gen|Gov|Sen|Rep|Lt|Col|Capt|U\.S|U\.N|U\.K|D\.C|[A-HJ-Z])\.$/u;
/** corta um parágrafo em frases: não para em "Mr." nem em "9:30 a.m. on", nem antes de "disse ela" */
export function cortar(p) {
  const t = p.trim().replace(/\s+/g, " "), out = []; let de = 0;
  for (const m of t.matchAll(/[.!?…]+["”’')\]]*(?=\s|$)/g)) {
    const ate = m.index + m[0].length, resto = t.slice(ate).trimStart();
    if (/^(["“'‘(—–-]\s*)?\p{Ll}/u.test(resto) || (/["”]$/.test(m[0]) && /^I (said|say|asked|ask|answered|thought|shouted|replied)[.]/.test(resto)) || (m[0] === "." && ABREV.test(t.slice(de, ate))) || (/\b[ap]\.m\.$/.test(t.slice(de, ate)) && !/^["“]?[A-Z]/.test(resto)) || (/\bNo\.$/.test(t.slice(de, ate)) && /^\d/.test(resto))) continue;
    out.push(t.slice(de, ate).trim()); de = ate;
  }
  if (t.slice(de).trim()) out.push(t.slice(de).trim());
  return out;
}
/** "— Omar, levanta! — diz ela. — Está na hora." vira “Omar, levanta!”, diz ela. “Está na hora.” */
export function aspas(linha) {
  if (!/^—\s*/.test(linha)) return linha.replace(/"([^"]*)"/g, "“$1”");
  const ps = linha.replace(/^—\s*/, "").split(/\s+—(?=[\s,.])/).map((x) => x.trim());
  let r = "";
  ps.forEach((x, i) => {
    if (i % 2) { r += (/[,]$/.test(ps[i - 1]) ? " " : ", ") + x; return; }
    const virgula = /^,\s*/.test(x); // "— Da próxima vez — falei —, você faz."
    r += (i ? (virgula ? ", " : " ") : "") + "“" + x.replace(/^,\s*/, "").replace(/,$/, "") + "”";
  });
  return r;
}
const curvas = (s) => s.replace(/(^|[\s(—])"/g, "$1“").replace(/"/g, "”").replace(/'/g, "’");

// ---------- falas com contração (nos diálogos, ninguém fala por extenso) ----------
const NEG = { "do not": "don't", "does not": "doesn't", "did not": "didn't", "is not": "isn't", "are not": "aren't", "was not": "wasn't", "were not": "weren't", "will not": "won't", "would not": "wouldn't", "could not": "couldn't", "should not": "shouldn't", "have not": "haven't", "has not": "hasn't", cannot: "can't", "can not": "can't" };
const casa = (orig, novo) => (/^[A-Z]/.test(orig) ? novo[0].toUpperCase() + novo.slice(1) : novo);
export function contrair(s) {
  return s
    .replace(/\b(I) am (?=\w)/g, "I'm ")
    .replace(/\b(you|we|they) are (?=\w)/gi, "$1're ")
    .replace(/\b(it|that|he|she|there|what|where|who|here) is (?!(it|he|she|they|that|this)[?.!,])(?=\w)/gi, "$1's ")
    .replace(/\b(I|you|we|they|he|she|it|that) will (?=\w)/gi, "$1'll ")
    .replace(/\b(I|you|we|they) have (?=(been|had|got|just|never|already|lost|tried|seen|heard|made|done|checked|used|paid|bought)\b)/gi, "$1've ")
    .replace(/\b(I|you|we|they|he|she) would (?=(like|love|prefer|rather)\b)/gi, "$1'd ")
    .replace(/\blet us (?=\w)/gi, (m) => casa(m, "let's "))
    .replace(/\b(do not|does not|did not|is not|are not|was not|were not|will not|would not|could not|should not|have not|has not|cannot|can not)\b(?=\s+\w)/gi, (m) => casa(m, NEG[m.toLowerCase()]));
}

// ---------- quem fala ----------
const GENERO = { Ben: "m", Nora: "f", Dani: "f", Priya: "f", Nico: "m", Eli: "m", Malik: "m", Woman: "f", Waiter: "m", Jamal: "m", Rosie: "f", Leo: "m", Paulo: "m", Felix: "m", Nadia: "f", Carl: "m", Lena: "f", Lourdes: "f", "Mrs. Costa": "f", Dev: "m", Gabriel: "m", Mei: "f", Pete: "m", Pablo: "m", Aisha: "f", Zainab: "f", Mechanic: "m", Nia: "f", Ivy: "f", Celia: "f", Fatima: "f", Alex: "m", Tunde: "m", Daichi: "m", Ken: "m", Sara: "f", Rita: "f", Caleb: "m", Valeria: "f", Kwame: "m", Maria: "f", Victor: "m", Jonah: "m", Nina: "f", "Mr. Silva": "m", Jade: "f", Clara: "f", Tariq: "m", Eva: "f", Joel: "m", Elena: "f", Anita: "f", "Mr. Brooks": "m", Hannah: "f", Lucia: "f", Wes: "m", Olivia: "f", Tina: "f", Ngozi: "f", Arjun: "m", "Ms. Lopez": "f", Daniel: "m", Rachel: "f", "Mr. Hill": "m", Maya: "f", Chloe: "f", "Mr. Carter": "m", Marcus: "m", Tanya: "f", Greta: "f", Kofi: "m" };
const ROTULO = /^([A-Z][\w.'’ -]{0,24}):\s+/;
/** papel sem nome (Clerk, Agent): o português diz ("Obrigada"); sem pista, a voz contrária à do outro */
function generos(quem, falas) {
  const g = {};
  for (const q of quem) {
    const pt = falas.filter((f) => f.q === q).map((f) => f.pt).join(" "), m = /obrigad([oa])\b/i.exec(pt);
    g[q] = m ? (m[1] === "o" ? "m" : "f") : GENERO[q];
  }
  for (const q of quem) if (!g[q]) { const outros = quem.filter((x) => x !== q && g[x]).map((x) => g[x]); g[q] = outros[0] === "f" ? "m" : "f"; }
  return g;
}

// ---------- capacidade de cada texto ----------
const CAP = [
  [/rotina|cozinhar|limpeza|tarefas|dormir|café da manhã|beber água|corrida|academia|ioga|natação|home office|trabalho em casa|celular$|turno/, { A1: "rotina", A2: "ontem", B1: "experiencias" }],
  [/hotel|hostel|imigração|bagagem|check-in|conexão|mala|quarto|hospedagem|acampamento|cartão-postal|mensagem ao chegar/, { A1: "viagem", A2: "viagem", B1: "experiencias" }],
  [/ônibus|metrô|táxi|trem|voo|trânsito|carro|balsa|rodoviária|gps|road trip/, { A1: "transporte", A2: "transporte", B1: "problema" }],
  [/direções|perder|mapa/, { A1: "direcoes", A2: "direcoes", B1: "direcoes" }],
  [/restaurante|café|comida|refeição|padaria|almoço|lanche/, { A1: "pedir-comida", A2: "pedir-comida", B1: "compras" }],
  [/clima|chuva|praia|piquenique/, { A1: "clima-planos", A2: "fim-de-semana", B1: "historia" }],
  [/convid|convite|festa|aniversário|churrasco|cinema|show/, { A1: "clima-planos", A2: "convite", B1: "historia" }],
  [/médico|sintoma|gripe|dor|dente|dentista|farmácia|remédio|exame|vacina|plano de saúde|consulta|saúde|resfriado|corte|emergência|óculos|fisio|cirurgia|pai doente|pronto|queda|estresse|ansiedade/, { A1: "saude", A2: "saude", B1: "conselhos" }],
  [/conserto|vizinho|dividir apartamento|mudança|morar|casa nova|bairro/, { A1: "onde-moro", A2: "conserto", B1: "problema" }],
  [/filhos|crianças|avós|animais|família/, { A1: "familia", A2: "familia", B1: "historia" }],
  [/defeito|devol|reembolso|garantia|cobrança|entrega|troca|troco|cancelar|assinatura|enganosa|recusado/, { A1: "loja", A2: "loja", B1: "compras" }],
  [/comparar|promoção|plano de celular|parcelas/, { A1: "comparar", A2: "comparar", B1: "compras" }],
  [/aluguel|conta no banco|banco|documento|contas|orçamento|gastos|fundo|despesas|economizar/, { A1: "numeros", A2: "burocracia", B1: "burocracia" }],
  [/compra|supermercado|feira|loja|provador|presente|mercado|livraria|venda|barbearia|móvel|caixa|gorjeta|mensalidade|passe|vaquinha/, { A1: "loja", A2: "loja", B1: "compras" }],
  [/entrevista|currículo|vaga|proposta/, { A1: "apresentar", A2: "entrevista", B1: "entrevista" }],
  [/reunião|videochamada|chamada/, { A1: "agenda", A2: "reunioes", B1: "reunioes" }],
  [/prazo|agenda|horário|folga|atras/, { A1: "agenda", A2: "agenda", B1: "negociar" }],
  [/ajuda|favor|voluntári/, { A1: "favor", A2: "favor", B1: "conselhos" }],
  [/apresent/, { A1: "apresentar", A2: "apresentacao", B1: "apresentacao" }],
  [/fim de semana|hobby|música|jogo|futebol|série|videogame|basquete|livro|fotografia|jardinagem|bicicleta|museu|trilha|dança|pintura|pescaria|karaokê|instrumento|feriado/, { A1: "gostos", A2: "fim-de-semana", B1: "experiencias" }],
];
const PADRAO = { A1: "rotina", A2: "ontem", B1: "historia" };
const capacidade = (t) => (CAP.find(([re]) => re.test(t.situacao ?? "")) ?? [0, PADRAO])[1][t.nivel];

// ---------- a palavra-chave como ela aparece no texto ("wake up" → "wakes up") ----------
const FORMAS = ler(join(VELHO, "formas.json")), IRR = { is: "be", are: "be", was: "be", were: "be", am: "be", been: "be" };
const base = (w) => { const x = w.toLowerCase(); return new Set([x, IRR[x], FORMAS[x], x.replace(/(ies)$/, "y"), x.replace(/(es|s|d|ed|ing|ly)$/, ""), x.replace(/(ing|ed)$/, "e"), x.replace(/(.)\1(ing|ed)$/, "$1")].flat().filter(Boolean)); };
function noTexto(chave, texto) {
  if (new RegExp(`(?<![A-Za-z])${chave.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z])`, "i").test(texto)) return chave;
  const alvo = chave.toLowerCase().split(/\s+/).filter((w) => !/^(a|an|the|to|someone|something|somebody|one's|your)$/.test(w)), ws = [...texto.matchAll(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g)];
  for (let i = 0; i < ws.length; i++) {
    let j = i, k = 0, ultimo = i;
    while (k < alvo.length && j < ws.length && j - ultimo <= 4) { const a = base(ws[j][0]), b = base(alvo[k]); if ([...a].some((x) => b.has(x))) { ultimo = j; k++; } else if (!k) break; j++; }
    if (k === alvo.length) { const s = texto.slice(ws[i].index, ws[ultimo].index + ws[ultimo][0].length); if (!/[.!?\n]/.test(s)) return s.replace(/'/g, "’"); }
  }
  return null;
}

// ---------- textos ----------
// o que a revisão achou e a rodada anterior não mexeu
const TROCAS = {
  "casa-a1-03": [["texto_pt", "\n— Pode — diz", "\n\n— Pode — diz"]],
  "compras-a1-06": [["texto_pt", "Tenho, sim. Aqui está um P.", "Tenho, sim, aqui está um P."]],
};
const velhos = ler(join(VELHO, "textos.json")), lote = {}, livres = {}, falta = [];
for (const t of velhos) {
  if (t.fonte !== "Ritfer") {
    const nome = /African/.test(t.fonte) ? "african-storybook" : /VOA/.test(t.fonte) ? "voa" : "storyweaver";
    const paragrafos = t.texto_en.split(/\n+/).map((p) => cortar(p)).filter((p) => p.length).map((p) => ({ f: p.map((s) => [curvas(s)]) }));
    (livres[nome] ??= []).push({ id: t.id, nivel: t.nivel.replace("+", ""), titulo: curvas(t.titulo.trim()), genero: nome === "voa" ? "noticia" : "historia", fonte: t.fonte.replace(/ \(.*/, ""), licenca: t.licenca.replace(/ \(.*/, ""), creditos: t.creditos, ...(t.url ? { url: t.url } : {}), ...(t.audio_mp3 ? { audio: t.audio_mp3 } : {}), paragrafos });
    continue;
  }
  for (const [campo, de, para] of TROCAS[t.id] ?? []) { if (!t[campo].includes(de)) throw new Error(`${t.id}: não achei "${de}"`); t[campo] = t[campo].replace(de, para); }
  const en = t.texto_en.split(/\n+/).map((x) => x.trim()).filter(Boolean);
  // no português, a fala com travessão vem em linha própria dentro do mesmo parágrafo
  let pt = t.texto_pt.split(/\n{2,}/).map((x) => x.split(/\n+/).map((l) => aspas(l.trim())).join(" ").trim()).filter(Boolean);
  if (pt.length !== en.length) pt = t.texto_pt.split(/\n+/).map((x) => aspas(x.trim())).filter(Boolean);
  if (en.length !== pt.length) { falta.push(`${t.id}: ${en.length} × ${pt.length} parágrafos`); continue; }
  const dialogo = en.filter((p) => ROTULO.test(p)).length >= 3, falas = [], quem = [];
  const paragrafos = en.map((p, i) => {
    let q, a = p, b = pt[i];
    if (dialogo && ROTULO.test(p)) { q = ROTULO.exec(p)[1]; a = p.replace(ROTULO, ""); b = b.replace(/^[^:]{1,30}:\s+/, ""); if (!quem.includes(q)) quem.push(q); a = contrair(a); falas.push({ q, pt: b }); }
    const x = cortar(a), y = cortar(b);
    // quando o português juntou ou separou uma frase, o parágrafo inteiro vira um par
    const f = x.length === y.length ? x.map((s, k) => [curvas(s), y[k]]) : (falta.push(`${t.id} §${i}: ${x.join(" | ")} × ${y.join(" | ")}`), [[curvas(a), b]]);
    return q ? { q, f } : { f };
  });
  (lote[t.tema] ??= []).push({
    id: t.id, nivel: t.nivel, tema: t.tema, capacidade: capacidade(t), genero: dialogo ? "dialogo" : "narrativa", titulo: curvas(t.titulo), titulo_pt: "",
    ...(dialogo ? { vozes: generos(quem, falas) } : {}), situacao: t.situacao, paragrafos, nomes: [], palavras: t.palavras_chave.map((k) => { const f = noTexto(k.en, t.texto_en); return { t: k.en, pt: k.pt, ...(f && f !== k.en ? { f } : {}) }; }), perguntas: [],
  });
}
const arquivo = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z]+/g, "-");
for (const [tema, l] of Object.entries(lote)) grava(`textos/${arquivo(tema)}.json`, l);
for (const [nome, l] of Object.entries(livres)) grava(`livres/${nome}.json`, l);
console.log(falta.length ? "\nconferir:\n" + falta.join("\n") : "todas as frases casadas");

// ---------- prática ----------
const P = (f) => ler(join(VELHO, "pratica", f)), N = (f) => ler(join(EN, "novo", f));
const NIVEL = { "pp-past": "B1", "for-since": "A2", regencia: "B1", artigos: "A2", incontaveis: "B1", auxiliares: "A1", terceira: "A1", "there-is": "A1", sujeito: "A1", "be-have": "A1", "falsos-cognatos": "B1" };
// com duas opções quem chuta acerta metade: a terceira é outro erro de brasileiro, e nunca uma resposta possível
const TERCEIRA = {
  "pp-past": { 0: "have been", 1: "eat", 3: "seen", 4: "haven't finish", 5: "were", 6: "has have", 8: "are living" },
  "for-since": { 0: "from", 1: "ago", 3: "from", 4: "during", 7: "from" },
  regencia: { 0: "in", 1: "of", 2: "on", 3: "for", 5: "to", 8: "to" },
  artigos: { 1: "an", 3: "an", 5: "—", 7: "the" },
  incontaveis: { 0: "an advice", 1: "an information", 3: "a furniture", 4: "few", 5: "a homework" },
  auxiliares: { 0: "are", 1: "Do", 4: "isn't", 6: "weren't" },
  terceira: { 0: "working", 2: "going", 3: "leaving", 5: "liking" },
  "there-is": { 0: "There are", 1: "There is", 2: "Are there", 3: "There is", 6: "There were" },
  sujeito: { 0: "He's", 1: "There's", 4: "He", 5: "There's" },
  "be-have": { 0: "does", 1: "am with", 2: "am with", 3: "does", 6: "did" },
  "falsos-cognatos": { 0: "Eventually", 1: "attend", 3: "Put", 5: "actually", 6: "intend" },
};
// o par de cima da tela: primeiro o erro do brasileiro, depois o certo (como nos 19 novos)
const PAR = {
  "pp-past": ["I have lived in Recife in 2010.", "I lived in Recife in 2010."], "for-since": ["I have worked here since five years.", "I have worked here for five years."], regencia: ["It depends of the weather.", "It depends on the weather."],
  artigos: ["My mother is teacher.", "My mother is a teacher."], incontaveis: ["She gave me an advice.", "She gave me some advice."], auxiliares: ["Where you work?", "Where do you work?"], terceira: ["My father work from home.", "My father works from home."],
  "there-is": ["Have a pharmacy near my house.", "There is a pharmacy near my house."], sujeito: ["Is cold today.", "It's cold today."], "be-have": ["I have 30 years.", "I'm 30 years old."], "falsos-cognatos": ["I pretend to travel next year.", "I intend to travel next year."],
};
/** o que faltava para oito itens */
const MAIS_ITENS = {
  "there-is": [{ f: "___ two chairs in the kitchen.", pt: "Tem duas cadeiras na cozinha.", o: ["There are", "Have", "There is"], c: 0, e: "Plural: there are." }],
  sujeito: [{ f: "___ snowed all night in Chicago.", pt: "Nevou a noite toda em Chicago.", o: ["It", "—", "There"], c: 0, e: "O clima precisa do sujeito it: It snowed." }],
  "be-have": [{ f: "She ___ in a hurry this morning.", pt: "Ela estava com pressa hoje de manhã.", o: ["was", "had", "did"], c: 0, e: "Pressa: be in a hurry." }],
};
const EXPLICA = {
  "pp-past": { 4: "Com yet, have + particípio. Nos EUA também se ouve “didn't finish yet”.", 8: "Começou em 2015 e continua: have lived, não o presente simples." },
  artigos: { 4: "São pessoas específicas: the people we met. Em geral, sem artigo: people." },
};
const MODELO = {
  f01: " I'm thirty years old and I work in a bank.", f02: " On Sundays I eat eggs too.", f08: " It's hot all year, but I'm used to it.", f15: " I study a little every morning before work.", f16: " I'd also visit my grandparents.", f17: " It clears my head after a long day.", f22: " I also want to finish my degree.",
};
const PISTA = /\s*\(([^)]+)\)\s*$/;
grava("pratica/contrastes.json", [
  ...P("contrastes.json").padroes.map((p) => ({ id: p.id, nivel: NIVEL[p.id], titulo: p.titulo, regra: p.regra, contraste: PAR[p.id],
    // a pista em português sai da frase; `k` guarda a frase antiga, que é o nome do item no histórico
    itens: p.itens.map((x, i) => ({ f: x.f.replace(PISTA, ""), pt: x.pt, o: [...x.o, ...(TERCEIRA[p.id][i] ? [TERCEIRA[p.id][i]] : [])], c: x.c, e: EXPLICA[p.id]?.[i] ?? x.e, ...(PISTA.test(x.f) ? { pista: PISTA.exec(x.f)[1], k: x.f } : /'/.test(x.f) ? { k: x.f } : {}) })).concat(MAIS_ITENS[p.id] ?? []) })),
  ...N("contrastes.json"),
]);

/** o que cada diálogo antigo ganha: capacidade, nomes, papel de quem estuda, a fala que faltava e as duas perguntas */
const D = {
  apresentar: { capacidade: "apresentar", nomes: { A: "Ana", B: "Lucas" }, eu: "A", mais: [{ q: "B", t: "Thanks, Ana. See you around!", pt: "Obrigado, Ana. A gente se vê por aí!" }],
    perguntas: [{ tipo: "detalhe", q: "Em que equipe o Lucas trabalha?", o: ["Vendas", "Financeiro", "Suporte"], c: 0, onde: 3 }, { tipo: "conclusao", q: "O que o Lucas propõe?", o: ["Marcar uma reunião", "Almoçar juntos um dia", "Trocar de andar"], c: 1, onde: 5 }] },
  cafe: { capacidade: "pedir-comida", nomes: { A: "Barista", B: "Sarah" }, eu: "B",
    perguntas: [{ tipo: "detalhe", q: "O que ela pede para comer?", o: ["Um bolo", "Nada", "Um sanduíche de queijo"], c: 2, onde: 3 }, { tipo: "detalhe", q: "Onde ela vai comer?", o: ["Vai levar para fora", "No balcão", "Numa mesa do café"], c: 0, onde: 5 }] },
  caminho: { capacidade: "direcoes", nomes: { A: "Emma", B: "George" }, eu: "A",
    perguntas: [{ tipo: "detalhe", q: "Onde ela deve virar à esquerda?", o: ["No parque", "No banco", "Na farmácia"], c: 1, onde: 3 }, { tipo: "conclusao", q: "Como ela pode ir?", o: ["Só de carro", "De ônibus", "A pé, em uns cinco minutos"], c: 2, onde: 5 }] },
  hotel: { capacidade: "viagem", nomes: { A: "Recepção", B: "Mr. Silva" }, eu: "B", mais: [{ q: "B", t: "Thank you. Good night.", pt: "Obrigado. Boa noite." }],
    perguntas: [{ tipo: "detalhe", q: "Quantas noites ele vai ficar?", o: ["Três", "Duas", "Sete"], c: 0, onde: 2 }, { tipo: "detalhe", q: "Onde está a senha do Wi-Fi?", o: ["Na recepção", "No cartão, junto com a chave", "Na porta do quarto"], c: 1, onde: 6 }] },
  aeroporto: { capacidade: "viagem", nomes: { A: "Agente", B: "Laura" }, eu: "B", mais: [{ q: "B", t: "Thank you. Have a good day.", pt: "Obrigada. Tenha um bom dia." }],
    perguntas: [{ tipo: "assunto", q: "Por que ela está viajando?", o: ["A trabalho", "Para estudar", "De férias"], c: 2, onde: 3 }, { tipo: "detalhe", q: "Onde ela vai ficar?", o: ["Na casa de uma amiga", "Num hotel", "Num hostel"], c: 0, onde: 5 }] },
  "reuniao-marcar": { capacidade: "agenda", nomes: { A: "Adam", B: "Emma" }, eu: "A", mais: [{ q: "B", t: "Sounds good. Talk to you then.", pt: "Ótimo. A gente se fala na sexta." }],
    perguntas: [{ tipo: "detalhe", q: "Para quando fica a ligação?", o: ["Quinta às duas", "Sexta às dez", "Sexta à tarde"], c: 1, onde: 5 }, { tipo: "assunto", q: "Qual é o assunto da ligação?", o: ["Um convite de festa", "Uma vaga na equipe", "O cronograma do projeto"], c: 2, onde: 2 }] },
  problema: { capacidade: "problema", nomes: { A: "Suporte", B: "Michael" }, eu: "B",
    perguntas: [{ tipo: "assunto", q: "What's the problem?", o: ["He can't log in", "His computer won't turn on", "He lost his phone"], c: 0, onde: 1 }, { tipo: "conclusao", q: "How is it solved?", o: ["He finds the old email", "Support resets his password", "He buys a new account"], c: 1, onde: 6 }] },
  esclarecer: { capacidade: "reunioes", nomes: { A: "George", B: "Helen" }, eu: "B", mais: [{ q: "B", t: "Sounds good. I'll start the thread.", pt: "Combinado. Eu começo a conversa por e-mail." }],
    perguntas: [{ tipo: "detalhe", q: "When is the presentation now?", o: ["Next Monday", "This Friday", "On the thirtieth"], c: 2, onde: 4 }, { tipo: "conclusao", q: "What is still undecided?", o: ["Who reviews the numbers", "The new deadline", "Where they will meet"], c: 0, onde: 5 }] },
  entrevista: { capacidade: "entrevista", nomes: { A: "Sarah", B: "Adam" }, eu: "B",
    perguntas: [{ tipo: "detalhe", q: "How long has he worked as a developer?", o: ["Two years", "Six years", "Ten years"], c: 1, onde: 1 }, { tipo: "conclusao", q: "How did they rebuild the old system?", o: ["All at once, over a weekend", "They paid another company", "Little by little, with real users"], c: 2, onde: 5 }] },
  "fim-de-semana": { capacidade: "fim-de-semana", nomes: { A: "Helen", B: "George" }, eu: "B", mais: [{ q: "B", t: "Please do. I need something new to watch.", pt: "Manda, sim. Preciso de alguma coisa nova para ver." }],
    perguntas: [{ tipo: "detalhe", q: "O que o George fez?", o: ["Foi à praia com a família", "Ficou em casa", "Trabalhou"], c: 0, onde: 1 }, { tipo: "detalhe", q: "O que a Helen viu?", o: ["Um filme de ação", "Uma série de detetive", "Um jogo"], c: 1, onde: 6 }] },
  farmacia: { capacidade: "saude", nomes: { A: "Farmacêutico", B: "Sarah" }, eu: "B", mais: [{ q: "B", t: "Okay, I will. Thank you.", pt: "Está bem. Obrigada." }],
    perguntas: [{ tipo: "detalhe", q: "Desde quando ela está assim?", o: ["Desde hoje de manhã", "Há uma semana", "Desde ontem"], c: 2, onde: 3 }, { tipo: "detalhe", q: "De quanto em quanto tempo ela toma o remédio?", o: ["A cada oito horas", "Uma vez por dia", "A cada quatro horas"], c: 0, onde: 6 }] },
  devolver: { capacidade: "compras", nomes: { A: "Emma", B: "Vendedor" }, eu: "A",
    perguntas: [{ tipo: "assunto", q: "Why is she returning the jacket?", o: ["It has a hole", "It's too small", "She found a cheaper one"], c: 1, onde: 2 }, { tipo: "conclusao", q: "How will she get her money back?", o: ["In cash, today", "As store credit", "On her card, in a few days"], c: 2, onde: 7 }] },
};
const sexo = (v) => (v[1] === "f" ? "f" : "m");
grava("pratica/dialogos.json", [
  ...P("dialogos.json").dialogos.map((d) => { const x = D[d.id]; return { id: d.id, nivel: d.nivel, capacidade: x.capacidade, titulo: d.titulo, vozes: Object.fromEntries(Object.entries(d.vozes).map(([k, v]) => [k, sexo(v)])), nomes: x.nomes, eu: x.eu, falas: [...d.falas.map((f) => ({ q: f.q, t: f.en, pt: f.pt, ...(f.nota ? { nota: f.nota } : {}) })), ...(x.mais ?? [])], perguntas: x.perguntas }; }),
  ...N("dialogos.json"),
]);

/** a tradução de cada opção das quatro situações antigas, na ordem */
const OP = {
  "rp-cafe": ["Pode me ver um café com leite, por favor?", "Quero um café com leite.", "Me dá um café com leite.", "Médio, por favor.", "Um médio, por favor.", "Médio, por favor.", "Desculpe, pedi leite comum, não leite de aveia.", "Desculpe, pedi leite comum, não leite de aveia."],
  "rp-hotel": ["Oi, aqui é do quarto 512. O ar-condicionado não está funcionando.", "Oi, aqui é do quarto 512. O ar-condicionado não funciona.", "Olhei, sim, mas não acontece nada.", "Sim, tentei, mas não acontece nada.", "Sim, tentei ontem.", "Obrigado, ajudou muito.", "Obrigado, ajudou muito."],
  "rp-atraso": ["Na verdade, eu queria falar com você sobre isso. Vou precisar de mais dois dias.", "Na verdade, preciso falar com você sobre isso. Vou precisar de mais dois dias.", "Atualmente, preciso de mais dois dias.", "Consigo. Mando um rascunho com os pontos principais até o meio-dia.", "Consigo. Mando um rascunho até o meio-dia."],
  "rp-entrevista": ["Trabalho como analista há três anos. Sou responsável pelos relatórios mensais.", "Trabalho como analista há três anos. Sou responsável pelos relatórios mensais.", "Estou procurando novos desafios e uma chance de crescer.", "Estou procurando novos desafios e crescer."],
};
const CAPRP = { "rp-cafe": "pedir-comida", "rp-hotel": "viagem", "rp-atraso": "negociar", "rp-entrevista": "entrevista" };
grava("pratica/situacoes.json", [
  ...P("roleplays.json").roleplays.map((r) => {
    const trad = [...OP[r.id]];
    const nos = Object.fromEntries(Object.entries(r.nos).map(([k, n]) => [k, { t: n.en, pt: n.pt, ...(n.opcoes ? { opcoes: n.opcoes.map((o) => ({ t: o.en, pt: trad.shift(), vai: o.vai, ...(o.quase ? { quase: o.quase, motivo: o.motivo } : {}) })) } : {}), ...(n.livre ? { livre: n.livre } : {}), ...(n.fim ? { fim: true } : {}) }]));
    if (trad.length) throw new Error(`${r.id}: sobraram traduções`);
    return { id: r.id, nivel: r.nivel, capacidade: CAPRP[r.id], titulo: r.titulo, voz: sexo(r.voz), papel: r.papel, inicio: r.inicio, nos };
  }),
  ...N("situacoes.json"),
]);

const niv = new Map([...Object.entries(NIVEL), ...N("contrastes.json").map((x) => [x.id, x.nivel])]);
const s = P("sistema.json"), n = N("sistema.json"), dois = (i) => String(i + 1).padStart(2, "0");
grava("pratica/sistema.json", {
  transformar: [...s.transformar.map((x, i) => comK({ id: `t-${dois(i)}`, nivel: niv.get(x.padrao) ?? "A2", ...x }, "f")), ...n.transformar],
  corrigir: [...s.corrigir.map((x, i) => comK({ id: `c-${dois(i)}`, nivel: niv.get(x.padrao) ?? "A2", ...x }, "f")), ...n.corrigir],
  natural: [...s.natural.map((x, i) => comK({ id: `n-${dois(i)}`, nivel: "B1", ...x }, "a")), ...n.natural],
});
const CAPF = { f01: "apresentar", f02: "rotina", f03: "familia", f04: "gostos", f05: "onde-moro", f06: "ontem", f07: "viagem", f08: "comparar", f09: "transporte", f10: "fim-de-semana", f11: "opiniao", f12: "instrucoes", f13: "entrevista", f14: "problema", f15: "experiencias", f16: "planos", f17: "opiniao", f18: "instrucoes", f19: "historia", f20: "argumentar", f21: "entrevista", f22: "planos" };
grava("pratica/perguntas.json", [...P("fala.json").perguntas.map((x) => ({ id: x.id, nivel: x.nivel, capacidade: CAPF[x.id] ?? "", t: x.en, pt: x.pt, ajuda: x.ajuda, modelo: x.modelo + (MODELO[x.id] ?? "") })), ...N("perguntas.json")]);

grava("pratica/ditado.json", ler(join(EN, "pratica", "ditado.json")));

// ---------- exercícios só do inglês ----------
const MAIS_PARES = { "s-inicial": [["stray", "astray"], ["sleep", "asleep"]], "u-uu": [["stood", "stewed"], ["hood", "who'd"]], "th-f": [["death", "deaf"], ["threat", "fret"]] };
const pr = P("pares.json");
grava("proprios/pares.json", { ex: "pares", titulo: "Pares mínimos", como: "Ouça e escolha a palavra que tocou.", frente: "entender", motor: "pares", vozes: pr.vozes, itens: pr.contrastes.map((c) => ({ id: c.id, titulo: c.titulo, dica: c.dica, prioridade: c.prioridade, ...(c.vozes ? { vozes: pr.vozes.filter((v) => v[0] === c.vozes) } : {}), pares: [...(MAIS_PARES[c.id] ?? []), ...c.pares] })) });
grava("proprios/conectada.json", { ex: "conectada", titulo: "Fala conectada", como: "Escreva a frase inteira que você ouviu, sem as reduções.", frente: "entender", motor: "ditado", itens: P("conectada.json").frases.map((x, i) => ({ id: `fc-${dois(i)}`, nivel: /have|'d|been|supposed|used to/.test(x.fala) ? "B1" : "A2", f: x.fala, r: x.r, pt: x.pt, e: "Na fala rápida, " + x.reducao.replace(/"/g, "").split(/;\s*/).map((y) => y.replace(/^(.*?) → (.*)$/, "“$1” vira “$2”")).join("; ") + "." })) });

/** [partes, a forte, tradução, onde fica a força em português] */
const ACENTO = [
  ["com-fort-a-ble", 0, "confortável", "TÁ"], ["veg-e-ta-ble", 0, "vegetal", "TAL"], ["choc-o-late", 0, "chocolate", "LA"], ["in-ter-est-ing", 0, "interessante", "SAN"], ["res-tau-rant", 0, "restaurante", "RAN"], ["de-vel-op", 1, "desenvolver", "VER"],
  ["ho-tel", 1, "hotel", "TEL"], ["com-pu-ter", 1, "computador", "DOR"], ["tel-e-vi-sion", 0, "televisão", "SÃO"], ["hos-pi-tal", 0, "hospital", "TAL"], ["an-i-mal", 0, "animal", "MAL"], ["cap-i-tal", 0, "capital", "TAL"], ["im-por-tant", 1, "importante", "TAN"],
  ["pho-tog-ra-phy", 1, "fotografia", "FI"], ["pho-to-graph", 0, "foto", "FO"], ["e-con-o-my", 1, "economia", "MI"], ["dif-fer-ent", 0, "diferente", "REN"], ["fam-i-ly", 0, "família", "MÍ"], ["ba-na-na", 1, "banana", "NA"], ["mu-se-um", 1, "museu", "SEU"],
  ["prob-lem", 0, "problema", "BLE"], ["cel-e-brate", 0, "celebrar", "BRAR"], ["ma-te-ri-al", 1, "material", "AL"], ["nat-u-ral", 0, "natural", "RAL"], ["o-rig-i-nal", 1, "original", "NAL"], ["e-vent", 1, "evento", "VEN"],
  ["pro-gram", 0, "programa", "GRA"], ["mo-ment", 0, "momento", "MEN"], ["sec-re-tar-y", 0, "secretária", "TÁ"], ["de-moc-ra-cy", 1, "democracia", "CI"], ["psy-chol-o-gy", 1, "psicologia", "GI"], ["bi-ol-o-gy", 1, "biologia", "GI"], ["tech-nol-o-gy", 1, "tecnologia", "GI"],
  ["in-dus-try", 0, "indústria", "DÚS"], ["char-ac-ter", 0, "personagem", "NA"], ["prod-uct", 0, "produto", "DU"], ["proj-ect", 0, "projeto", "JE"], ["con-tact", 0, "contato", "TA"], ["cal-en-dar", 0, "calendário", "DÁ"], ["el-e-va-tor", 0, "elevador", "DOR"],
  ["ex-cel-lent", 0, "excelente", "LEN"], ["el-e-phant", 0, "elefante", "FAN"], ["croc-o-dile", 0, "crocodilo", "DI"], ["vi-o-lence", 0, "violência", "LÊN"], ["pos-i-tive", 0, "positivo", "TI"], ["neg-a-tive", 0, "negativo", "TI"], ["gov-ern-ment", 0, "governo", "VER"],
  ["par-a-graph", 0, "parágrafo", "RÁ"], ["av-e-nue", 0, "avenida", "NI"], ["ma-chine", 1, "máquina", "MÁ"], ["a-cad-e-my", 1, "academia", "MI"], ["en-er-gy", 0, "energia", "GI"], ["cat-e-gor-y", 0, "categoria", "RI"], ["mem-o-ry", 0, "memória", "MÓ"],
  ["his-to-ry", 0, "história", "TÓ"], ["sal-a-ry", 0, "salário", "LÁ"], ["nec-es-sar-y", 0, "necessário", "SÁ"], ["or-gan-ize", 0, "organizar", "ZAR"], ["vis-it", 0, "visita", "SI"], ["con-cert", 0, "concerto", "CER"],
];
grava("proprios/acento.json", { ex: "acento", titulo: "Acento dos cognatos", como: "Toque na sílaba mais forte.", frente: "estudar", motor: "tocar", itens: ACENTO.map(([p, forte, pt, em]) => {
  const partes = p.split("-"), palavra = partes.join("");
  return { id: palavra, nivel: "A2", palavra, partes, certas: [forte], pt, e: palavra === "photograph" ? "Em photograph, PHO; em photography, a força passa para TOG." : `Em inglês, a força fica em ${partes[forte].toUpperCase()}. Em português, em ${em}.` };
}) });

/** as palavras que a fala rápida engole: somem da frase e a pessoa completa de ouvido */
const FRACAS = new Set("a an the to of in on at for from with and but or is are was were am be been has have had do does did can could will would should him her them his us your you as than that some".split(" "));
const ditado = ler(join(EN, "pratica", "ditado.json"));
const fracas = ditado.map((x) => ({ x, f: x.t.replace(/(?<![\w’'])([A-Za-z]+)(?![\w’'])/g, (m) => (FRACAS.has(m.toLowerCase()) ? `[${m}]` : m)) })).filter(({ x, f }) => { const n = (f.match(/\[/g) ?? []).length, t = x.t.split(/\s+/).length; return n >= 2 && n <= 5 && n / t <= 0.6 && t >= 4 && t <= 14; });
// 25 por nível, espalhadas
const porNivel = ["A1", "A2", "B1", "B2"].flatMap((v) => { const l = fracas.filter(({ x }) => x.nivel === v), passo = Math.max(1, l.length / 25); return Array.from({ length: Math.min(25, l.length) }, (_, i) => l[Math.floor(i * passo)]); });
grava("proprios/fracas.json", { ex: "fracas", titulo: "Palavras fracas", como: "Ouça e complete as palavras que a fala rápida engole.", frente: "entender", motor: "lacunas", itens: porNivel.map(({ x, f }) => ({ id: x.id, nivel: x.nivel, f, pt: x.pt })) });
