// Ritfer: prova da lição pronta com os pacotes de verdade: as três primeiras lições de cada capacidade, em cada língua.
// Rodar com Node 24, na pasta ui: node src/lib/pratica/licao.teste.mjs
// Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later
import "../../../tools/ts-no-node.mjs";
import { readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { PACOTES, pacote } from "../../../tools/pacote-no-teste.mjs";
const L = await import("./licao.ts");
const { estadosDosPassos } = await import("./dominio.ts");
const { juntar } = await import("../lingua/exercicios/rodada.ts");
const { tokens } = await import("../lingua/texto.ts");
let n = 0, ruins = 0;
const certo = (nome, ok, extra = "") => { n++; if (!ok) { ruins++; if (ruins <= 25) console.log(`ERRO ${nome} ${extra}`); } };
/** as palavras da frase no japonês, como a tela as corta (LicaoPronta.svelte) */
const cortarJa = (cortes) => (t) => tokens("ja", t, cortes).reduce((l, k) => { if (k.palavra || !l.length) l.push(k.t); else l[l.length - 1] += k.t; return l; }, []);
const limpo = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const estados = async (caps, eventos) => new Map(await Promise.all(caps.map(async (c) => [c.id, await estadosDosPassos(c.passos, eventos, c.nivel)])));

/** responde a lição inteira e devolve os registros, como a tela faz */
function fazer(licao, em, acertar = () => true) {
  let a = L.comecarLicao(licao), voltas = 0;
  const evs = [];
  while (L.passoDe(a)) {
    const p = L.passoDe(a), ok = acertar(p, a.i);
    em += 15_000; voltas++;
    if (voltas > 60) throw new Error("a lição não acaba");
    if (p.reg) evs.push({ tipo: p.reg.tipo, item: p.reg.item, ok, em, detalhe: { licao: licao.id, ...(p.reg.nivel ? { nivel: p.reg.nivel } : {}) } });
    if (p.tela === "responder") evs.push({ tipo: "fala", item: p.pergunta, ok: true, em });
    if (p.tela === "situacao") evs.push({ tipo: "roleplay", item: p.situacao, ok: true, em });
    if (p.tela === "item" || p.tela === "escrever") a = L.responderLicao(a, ok);
    a = L.avancarLicao(a, a.gasto + 15_000);
  }
  const r = L.resultadoDe(a);
  if (licao.fonte.tipo === "dialogo") evs.push({ tipo: "dialogo", item: licao.fonte.id, ok: r.trecho >= 0.8, em });
  evs.push({ tipo: "licao-pronta", item: licao.capacidade, ok: r.certas / r.total >= 0.8, em, detalhe: { fonte: `${licao.fonte.tipo}:${licao.fonte.id}` } });
  return { evs, em, r, voltas };
}

/** japonês: quem faz só a lição pronta aprende o hiragana inteiro, depois katakana e kanji, sem letra nova repetida */
async function letrasNaTrilha(m, caps) {
  let eventos = [], em = Date.UTC(2026, 11, 1, 12), hira = 0; const novas = new Map(), n = { hira: 46 + 25 + 34, kata: 81 };
  for (let k = 0; k < 135; k++) {
    const dia = new Date(em).toLocaleDateString("sv"), x = L.montarLicao(m, { eventos, estados: new Map(), le: "nada" }, { lingua: "ja", dia, capacidade: caps[k % caps.length].id });
    const ls = x.passos.filter((p) => p.tela === "letra");
    certo(`ja lição ${k + 1}: no máximo cinco letras`, ls.length <= 5, String(ls.length));
    if (!k) certo("ja: a primeira ensina あ, い, う, え", ls.map((p) => p.x.sinal).join("") === "あいうえ", ls.map((p) => p.x.sinal).join(""));
    for (const p of ls) { if (p.nova) { certo(`ja: ${p.x.sinal} é nova uma vez só`, !novas.has(p.x.id)); novas.set(p.x.id, k + 1); } else certo(`ja: ${p.x.sinal} volta em outro dia`, novas.get(p.x.id) < k + 1); }
    if (!hira && [...novas.keys()].filter((i) => /^ka-/.test(i) && +i.slice(3) <= n.hira).length === n.hira) hira = k + 1;
    const f = fazer(x, em); eventos = [...eventos, ...f.evs]; em = f.em + 86_400_000;
  }
  const kanji = [...novas.keys()].filter((i) => i.startsWith("kj-")).length;
  certo("ja: o hiragana inteiro em até 36 lições", hira > 0 && hira <= 36, String(hira));
  certo("ja: o katakana inteiro na trilha", [...novas.keys()].filter((i) => /^ka-/.test(i)).length === n.hira + n.kata, String(novas.size));
  certo("ja: cem kanji ou mais na trilha", kanji >= 100, String(kanji));
  for (const [le, sinal] of [["hiragana", /[ァ-ヶ一-鿿]/], ["kana", /[一-鿿]/]]) {
    const x = L.montarLicao(m, { eventos: [], estados: new Map(), le }, { lingua: "ja", dia: "2026-12-01" });
    certo(`ja: quem lê ${le} começa adiante`, x.passos.filter((p) => p.tela === "letra").every((p) => sinal.test(p.x.sinal)) && x.passos.some((p) => p.tela === "letra"));
  }
  console.log(`ja: hiragana inteiro na lição ${hira}, katakana e hiragana ${[...novas.keys()].filter((i) => /^ka-/.test(i)).length}, kanji ${kanji} em 135 lições`);
}

for (const l of readdirSync(PACOTES).filter((x) => existsSync(join(PACOTES, x, "manifesto.json")))) {
  const P = pacote(l), pr = P.ler("pratica"), m = { ...pr, textos: P.ler("textos") }, caps = pr.capacidades;
  const tamanhos = [], telas = {}, cortar = l === "ja" ? cortarJa(P.ler("leituras")) : undefined;
  for (const c of caps) {
    let eventos = [], em = Date.UTC(2026, 11, 1), fontes = [];
    for (let v = 1; v <= 3; v++) {
      const h = { eventos, estados: await estados(caps, eventos), nivel: c.nivel }, pedido = { lingua: l, dia: `2026-12-0${v}`, capacidade: c.id, cortar };
      const x = L.montarLicao(m, h, pedido), onde = `${l} ${c.id} lição ${v}`;
      certo(`${onde}: existe`, !!x); if (!x) continue;
      certo(`${onde}: a mesma ao reabrir`, JSON.stringify(x) === JSON.stringify(L.montarLicao(m, h, pedido)));
      const por = (b) => x.passos.filter((p) => p.bloco === b);
      for (const p of x.passos) telas[p.tela === "item" ? p.x.motor : p.tela] = (telas[p.tela === "item" ? p.x.motor : p.tela] ?? 0) + 1;
      certo(`${onde}: ordem dos blocos`, x.passos.map((p) => "aquecer letras ouvir montar notar falar fechar".split(" ").indexOf(p.bloco)).every((b, k, t) => !k || b >= t[k - 1]));
      certo(`${onde}: ids sem repetir`, new Set(x.passos.map((p) => p.id)).size === x.passos.length, x.passos.map((p) => p.id).join(" "));
      const falas = por("ouvir")[0]?.falas ?? [];
      certo(`${onde}: trecho de 4 a 10 falas`, falas.length >= 4 && falas.length <= 10, `${x.fonte.tipo} ${x.fonte.id} ${falas.length}`);
      certo(`${onde}: toda fala com som e português`, falas.every((f) => f.a && f.pt && f.t));
      certo(`${onde}: ouvir com perguntas`, por("ouvir").length === (por("aquecer").length || por("letras").length ? 3 : 4), `${por("ouvir").length - 1}`);
      // com letras para aprender, a lição encolhe para caber nos mesmos minutos
      certo(`${onde}: três para montar`, por("montar").length === (por("letras").length ? 2 : 3), `${por("montar").length} ${x.fonte.id}`);
      certo(`${onde}: de dois a três para notar`, por("notar").length >= 2 && por("notar").length <= 3, `${por("notar").length}`);
      certo(`${onde}: falar`, por("falar").length === 3 || por("falar")[0]?.tela === "situacao", `${por("falar").length}`);
      certo(`${onde}: sem aquecer na primeira`, v > 1 || !por("aquecer").length);
      for (const p of x.passos) {
        if (p.tela === "item" && p.x.motor === "escolha") {
          certo(`${onde}: escolha com resposta`, p.x.o[p.x.c] !== undefined && new Set(p.x.o).size === p.x.o.length, `${p.id} ${JSON.stringify(p.x.o)}`);
          certo(`${onde}: escolha com o que ler ou ouvir`, !!(p.x.f || p.x.pergunta || p.x.palavra || (p.x.ouvido && p.x.a)), p.id);
        }
        if (p.tela === "item" && p.x.motor === "montar") {
          const alvo = limpo(p.x.r[0]);
          certo(`${onde}: peças cabem no teclado`, p.x.pecas.length <= 9, `${p.id} ${p.x.pecas.length}`);
          if (p.bloco === "montar") {
            // a resposta sai das peças
            const usa = (resto, livres) => !resto || livres.some((y, k) => limpo(y) && resto.startsWith(limpo(y)) && usa(resto.slice(limpo(y).length), livres.filter((_, q) => q !== k)));
            certo(`${onde}: a frase sai das peças`, usa(alvo, p.x.pecas), `${p.id} ${JSON.stringify(p.x.pecas)}`);
            certo(`${onde}: já não vem pronta`, limpo(juntar(l, p.x.pecas)).startsWith(alvo) === false, `${p.id} ${p.x.pecas.join(" ")}`);
          }
        }
        if (p.tela === "escrever") certo(`${onde}: escrever com som ou lacuna`, !!(p.x.a || p.x.f) && p.x.r.length > 0, p.id);
      }
      const fim = L.fechamento({ licao: x, i: 0, fila: [], feitas: [], gasto: 0 }), montadas = por("montar").filter((p) => p.x?.motor === "montar").map((p) => p.x.r[0].length);
      if (x.nivel === "A1" && fim?.x?.modo === "ditado") certo(`${onde}: no A1, o ditado do fim é a frase mais curta`, fim.x.t.length === Math.min(...montadas), `${fim.x.t} (${montadas})`);
      fontes.push(`${x.fonte.tipo}:${x.fonte.id}:${falas[0]?.t}`); tamanhos.push(x.passos.length);
      // na segunda lição, erra dois: um volta antes do fim, e o fechamento é ele digitado
      const f = fazer(x, em, (p, i) => !(v === 2 && p.bloco === "notar" && i < 40 && p.id === por("notar")[0]?.id));
      if (v === 2 && por("notar")[0]?.reg?.tipo === "contraste" && por("notar")[0].x.o[por("notar")[0].x.c] !== "—") certo(`${onde}: o errado volta e fecha digitado`, f.voltas === x.passos.length + 1 && f.evs.filter((e) => e.item === por("notar")[0].reg.item).length === 3, `${f.voltas} ${x.passos.length}`);
      eventos = [...eventos, ...f.evs]; em = f.em + 2 * 86_400_000;
    }
    certo(`${l} ${c.id}: o trecho muda de uma lição para a outra`, fontes[0] !== fontes[1] && fontes[1] !== fontes[2], fontes.join(" "));
  }
  // a trilha: quem faz as lições na ordem passa por todas as capacidades, sem mais de duas seguidas na mesma
  let eventos = [], em = Date.UTC(2026, 11, 1); const ordem = [];
  for (let k = 0; k < 24; k++) {
    const x = L.montarLicao(m, { eventos, estados: await estados(caps, eventos) }, { lingua: l, dia: "2026-12-01", cortar });
    ordem.push(x.capacidade); const f = fazer(x, em); eventos = [...eventos, ...f.evs]; em = f.em + 86_400_000;
  }
  if (l === "ja") await letrasNaTrilha(m, caps);
  certo(`${l}: começa na primeira do A1`, ordem[0] === caps[0].id);
  certo(`${l}: nunca três seguidas na mesma`, ordem.every((c, k) => k < 2 || !(c === ordem[k - 1] && c === ordem[k - 2])), ordem.join(" "));
  certo(`${l}: a trilha anda`, new Set(ordem).size >= 7, ordem.join(" "));
  const b1 = L.capacidadeDaVez(caps, { eventos: [], estados: new Map(), nivel: "B1" });
  certo(`${l}: quem é B1 começa no B1`, b1.nivel === "B1", b1.id);
  tamanhos.sort((a, b) => a - b);
  console.log(`${l}: ${caps.length} capacidades, passos por lição ${tamanhos[0]} a ${tamanhos.at(-1)} (mediana ${tamanhos[tamanhos.length >> 1]}); telas ${JSON.stringify(telas)}; ordem ${ordem.slice(0, 9).join(" ")}`);
}

// ---- o tempo: passados sete minutos, só o fechamento ainda vem
{
  const P = pacote("en"), m = { ...P.ler("pratica"), textos: P.ler("textos") }, x = L.montarLicao(m, { eventos: [], estados: new Map() }, { lingua: "en", dia: "2026-12-01" });
  let a = L.comecarLicao(x); a = L.avancarLicao(a, 8 * 60_000);
  certo("depois de sete minutos, fecha", L.passoDe(a)?.bloco === "fechar" && L.passoDe(a)?.tela === "escrever", JSON.stringify(L.passoDe(a)));
  a = L.avancarLicao(a); certo("e acaba", L.passoDe(a) === null);
  // dois erros seguidos ao montar tiram as peças a mais
  let b = L.comecarLicao(x); const ini = x.passos.findIndex((p) => p.bloco === "montar");
  while (b.i < ini) b = L.avancarLicao(b);
  b = L.avancarLicao(L.responderLicao(b, false)); b = L.avancarLicao(L.responderLicao(b, false));
  const p = x.passos[ini + 2], s = L.semPecasAMais(b, p);
  certo("dois erros: menos peças", s.x.pecas.length < p.x.pecas.length && s.x.pecas.length >= 3, `${p.x.pecas} | ${s.x.pecas}`);
}
certo("peças: junta as curtas sem atravessar o ponto", JSON.stringify(L.pecasDe("He’s in the garden. He is with a dog now.".split(" "), 7)) === JSON.stringify(["He’s", "in the", "garden.", "He is", "with a", "dog", "now."]) || L.pecasDe("He’s in the garden. He is with a dog now.".split(" "), 7).length === 7, JSON.stringify(L.pecasDe("He’s in the garden. He is with a dog now.".split(" "), 7)));
certo("janela: as duas perguntas dentro", JSON.stringify(L.janela(12, [5, 9], 6, [...Array(12).keys()])) === "[4,10]", JSON.stringify(L.janela(12, [5, 9], 6, [...Array(12).keys()])));
console.log(ruins ? `${ruins} de ${n} conferências com erro` : `${n} conferências certas`);
process.exit(ruins ? 1 : 0);
