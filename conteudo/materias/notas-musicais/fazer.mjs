// Ritfer: baralho "Notas na pauta". Desenha cada pauta em SVG e grava em PNG de 480 px.
// Rodar (com a vez do navegador): node dados/nivel-mundial/ferramentas/trava.mjs navegador Bte -- node conteudo/materias/notas-musicais/fazer.mjs
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
// Os sinais (claves, cabeças, pausas, acidentes e números) são da fonte Bravura, da Steinberg, sob SIL OFL 1.1
// (https://github.com/steinbergmedia/bravura); ela é baixada na hora e não entra no repositório.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { motor } from "../../../ui/tools/motor.mjs";

const AQUI = import.meta.dirname, TMP = join(AQUI, "..", "..", "..", "dados", "nivel-mundial", "dev", "baralhos-textos", "bravura"), EM = "2026-12-23";
const FONTE = join(TMP, "Bravura.otf");
if (!existsSync(FONTE)) {
  mkdirSync(TMP, { recursive: true });
  const r = await fetch("https://raw.githubusercontent.com/steinbergmedia/bravura/master/redist/otf/Bravura.otf", { headers: { "User-Agent": "baralhos/1.0" } });
  if (!r.ok) throw new Error(`fonte: ${r.status}`);
  writeFileSync(FONTE, Buffer.from(await r.arrayBuffer()));
}

// pauta: espaço de 24 px; "grau" conta linhas e espaços a partir da linha de baixo (0)
const S = 24, L = 480, H = 320, BASE = 208, TOPO = BASE - 4 * S, y = (grau) => BASE - (grau * S) / 2;
const g = (cod, x, yy) => `<text x="${x}" y="${yy}" font-family="Bravura" font-size="${4 * S}">&#x${cod};</text>`;
const linha = (x1, y1, x2, y2, w = 2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#000" stroke-width="${w}"/>`;
const pauta = () => [0, 2, 4, 6, 8].map((n) => linha(36, y(n), 444, y(n))).join("");
const clave = (c) => (c === "sol" ? g("E050", 52, y(2)) : g("E062", 52, y(6)));
const svg = (corpo) => `<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${H}" viewBox="0 0 ${L} ${H}"><rect width="${L}" height="${H}" fill="#fff"/>${pauta()}${corpo}</svg>`;
const CABECA = { semibreve: ["E0A2", 1.69], minima: ["E0A3", 1.18], preta: ["E0A4", 1.18] };

function nota(grau, forma, x = 270) {
  const [cod, larg] = CABECA[forma], w = larg * S;
  let s = "";
  for (let n = -2; n >= grau; n -= 2) s += linha(x - 0.4 * S, y(n), x + w + 0.4 * S, y(n), 2.5);
  for (let n = 10; n <= grau; n += 2) s += linha(x - 0.4 * S, y(n), x + w + 0.4 * S, y(n), 2.5);
  return s + g(cod, x, y(grau));
}
function figura(nome) {
  const x = 270, grau = 2;
  if (nome === "semibreve") return nota(grau, "semibreve", x);
  const forma = nome === "minima" ? "minima" : "preta", w = CABECA[forma][1] * S, topo = y(grau) - 3.5 * S;
  let s = nota(grau, forma, x) + linha(x + w - 1.4, y(grau) - 4, x + w - 1.4, topo, 2.9);
  if (nome === "colcheia") s += g("E240", x + w - 2.8, topo);
  if (nome === "semicolcheia") s += g("E242", x + w - 2.8, topo);
  return s;
}
const PAUSAS = { semibreve: ["E4E3", 6], minima: ["E4E4", 4], seminima: ["E4E5", 4], colcheia: ["E4E6", 4], semicolcheia: ["E4E7", 4] };
const SUST = [8, 5, 9, 6], BEM = [4, 7, 3, 6];
const armadura = (tipo, n) => (tipo === "#" ? SUST : BEM).slice(0, n).map((grau, i) => g(tipo === "#" ? "E262" : "E260", 150 + i * 30, y(grau))).join("");
const digitos = (n, x, yy) => g((0xe080 + n).toString(16).toUpperCase(), x, yy);
const compasso = (num, den) => digitos(num, 160, TOPO + S) + digitos(den, 160, TOPO + 3 * S);

const desenhos = new Map(), cartoes = [];
const img = (nome, titulo, corpo) => { desenhos.set(`${nome}.png`, { titulo, svg: svg(corpo) }); return `${nome}.png`; };
const cartao = (k, a, frente, verso, extra, imagem) => cartoes.push({ k, a, tipo: "basico", frente, verso, ...(extra ? { extra } : {}), ...(imagem ? { imagem } : {}) });

const NOMES = ["Dó", "Ré", "Mi", "Fá", "Sol", "Lá", "Si"], SEM = ["do", "re", "mi", "fa", "sol", "la", "si"];
const ORD = ["1", "2", "3", "4", "5"];
function lugar(grau) {
  if (grau >= 0 && grau <= 8) return grau % 2 ? `no ${ORD[(grau - 1) / 2]}º espaço` : `na ${ORD[grau / 2]}ª linha`;
  if (grau === -1) return "no espaço logo abaixo da pauta";
  if (grau === 9) return "no espaço logo acima da pauta";
  if (grau === -3) return "no espaço abaixo da 1ª linha suplementar inferior";
  if (grau === 11) return "no espaço acima da 1ª linha suplementar superior";
  return grau < 0 ? `na ${-grau / 2}ª linha suplementar inferior` : `na ${(grau - 8) / 2}ª linha suplementar superior`;
}
/** n = altura diatônica contada do dó 0 (dó central = 28, o C4) */
function notas(clv, de, ate, grauDe, ordem) {
  const lista = [];
  for (let n = de; n <= ate; n++) lista.push({ n, grau: grauDe + (n - de) });
  // primeiro o miolo da pauta, depois as linhas suplementares
  lista.sort((a, b) => Math.abs(a.grau - ordem) - Math.abs(b.grau - ordem) || a.grau - b.grau);
  for (const { n, grau } of lista) {
    const i = n % 7, oitava = Math.floor(n / 7), k = `${clv}-${SEM[i]}${oitava}`;
    const im = img(`nota-${k}`, `${NOMES[i]}${oitava} na clave de ${clv === "sol" ? "sol" : "fá"}`, clave(clv) + nota(grau, "semibreve"));
    const onde = lugar(grau);
    cartao(k, clv === "sol" ? "Clave de sol" : "Clave de fá", "Que nota é esta?", NOMES[i], `${onde[0].toUpperCase()}${onde.slice(1)}${n === 28 ? "; é o dó central" : ""}`, im);
  }
}
// sol: do dó central (C4 = 28) ao dó duas oitavas acima; fá: do dó grave (C2 = 14) ao dó central
notas("sol", 28, 42, -2, 3);
notas("fa", 14, 28, -4, 5);
cartao("clave-sol", "Clave de sol", "Que clave é esta?", "Clave de sol", "Marca o sol na 2ª linha", img("clave-sol", "Clave de sol", clave("sol")));
cartao("clave-fa", "Clave de fá", "Que clave é esta?", "Clave de fá", "Marca o fá na 4ª linha", img("clave-fa", "Clave de fá", clave("fa")));

const FIG = [["semibreve", "Semibreve", 4], ["minima", "Mínima", 2], ["seminima", "Semínima", 1], ["colcheia", "Colcheia", 0.5], ["semicolcheia", "Semicolcheia", 0.25]];
const TEMPOS = { 4: "4 tempos", 2: "2 tempos", 1: "1 tempo", 0.5: "meio tempo", 0.25: "um quarto de tempo" };
for (const [k, nome, t] of FIG) cartao(`figura-${k}`, "Figuras e pausas", "Que figura é esta?", nome, `Vale ${TEMPOS[t]} quando a semínima vale 1`, img(`figura-${k}`, `Figura: ${nome}`, clave("sol") + figura(k)));
for (const [k, nome, t] of FIG) cartao(`pausa-${k}`, "Figuras e pausas", "Que pausa é esta?", `Pausa de ${nome.toLowerCase()}`, `Silêncio de ${TEMPOS[t]} quando a semínima vale 1`, img(`pausa-${k}`, `Pausa de ${nome.toLowerCase()}`, clave("sol") + g(PAUSAS[k][0], 270, y(PAUSAS[k][1]))));
cartao("semibreve-minimas", "Figuras e pausas", "Quantas mínimas cabem numa semibreve?", "Duas");
cartao("minima-seminimas", "Figuras e pausas", "Quantas semínimas cabem numa mínima?", "Duas");
cartao("seminima-colcheias", "Figuras e pausas", "Quantas colcheias cabem numa semínima?", "Duas");
cartao("colcheia-semicolcheias", "Figuras e pausas", "Quantas semicolcheias cabem numa colcheia?", "Duas");
cartao("semibreve-seminimas", "Figuras e pausas", "Quantas semínimas cabem numa semibreve?", "Quatro");
cartao("ponto-aumento", "Figuras e pausas", "Quanto o ponto de aumento acrescenta à duração da figura?", "A metade do valor dela");

const ARM = [["", 0, "Dó", "Lá", "do"], ["#", 1, "Sol", "Mi", "sol"], ["b", 1, "Fá", "Ré", "fa"], ["#", 2, "Ré", "Si", "re"], ["b", 2, "Si bemol", "Sol", "sib"], ["#", 3, "Lá", "Fá sustenido", "la"], ["b", 3, "Mi bemol", "Dó", "mib"], ["#", 4, "Mi", "Dó sustenido", "mi"], ["b", 4, "Lá bemol", "Fá", "lab"]];
for (const [tipo, n, maior, menor, k] of ARM) {
  const oq = !n ? "Sem sustenidos nem bemóis" : `${n} ${tipo === "#" ? (n > 1 ? "sustenidos" : "sustenido") : n > 1 ? "bemóis" : "bemol"}`;
  const im = img(`armadura-${k}`, `Armadura de ${maior} maior`, clave("sol") + (n ? armadura(tipo, n) : ""));
  cartao(`armadura-${k}-maior`, "Armaduras", "Que tonalidade maior tem esta armadura?", `${maior} maior`, `${oq}; a relativa é ${menor} menor`, im);
  cartao(`armadura-${k}-menor`, "Armaduras", "Que tonalidade menor tem esta armadura?", `${menor} menor`, `${oq}; a relativa é ${maior} maior`, im);
}
cartao("ordem-sustenidos", "Armaduras", "Em que ordem os sustenidos entram na armadura?", "Fá, dó, sol, ré, lá, mi, si");
cartao("ordem-bemois", "Armaduras", "Em que ordem os bemóis entram na armadura?", "Si, mi, lá, ré, sol, dó, fá");

const COMP = [[2, 4, "Binário", "2 tempos", "semínima"], [3, 4, "Ternário", "3 tempos", "semínima"], [4, 4, "Quaternário", "4 tempos", "semínima"], [2, 2, "Binário", "2 tempos", "mínima"], [3, 8, "Ternário", "3 tempos", "colcheia"]];
for (const [n, d, classe, tempos, figuraDoTempo] of COMP) {
  const k = `compasso-${n}-${d}`, im = img(k, `Compasso ${n} por ${d}`, clave("sol") + compasso(n, d));
  cartao(`${k}-tempos`, "Compassos", "Quantos tempos tem cada compasso desta fórmula?", tempos, `${n}/${d}: compasso simples ${classe.toLowerCase()}`, im);
  cartao(`${k}-unidade`, "Compassos", "Que figura vale um tempo neste compasso?", `A ${figuraDoTempo}`, `O número de baixo, ${d}, indica a ${figuraDoTempo}`, im);
}

// desenha
const b64 = readFileSync(FONTE).toString("base64");
const pagina = (s, escala = 1) => `<!doctype html><style>@font-face{font-family:Bravura;src:url(data:font/otf;base64,${b64})}html,body{margin:0;background:#fff}svg{display:block;width:${L * escala}px;height:${H * escala}px}</style>${s}`;
rmSync(join(AQUI, "midia"), { recursive: true, force: true });
mkdirSync(join(AQUI, "midia"));
const nav = await motor.launch({ semLingua: true });
const tela = await nav.newPage({ viewport: { width: L, height: H }, deviceScaleFactor: 1 });
const gravar = async (s, destino, escala = 1) => {
  await tela.setViewportSize({ width: L * escala, height: H * escala });
  await tela.setContent(pagina(s, escala));
  await tela.evaluate(async () => { await document.fonts.load("96px Bravura"); await document.fonts.ready; });
  if (!(await tela.evaluate(() => document.fonts.check("96px Bravura")))) throw new Error("a fonte não carregou");
  await tela.screenshot({ path: destino });
};
for (const [nome, d] of desenhos) await gravar(d.svg, join(AQUI, "midia", nome));
const amostra = cartoes.find((c) => c.k === "sol-sol4");
await gravar(desenhos.get(amostra.imagem).svg, join(AQUI, "capa.png"), 0.5);
await nav.close();

writeFileSync(join(AQUI, "midia.json"), JSON.stringify([...desenhos].map(([arquivo, d]) => ({ arquivo, titulo: d.titulo, autor: "desenho do Ritfer; sinais da fonte Bravura (Steinberg), SIL OFL 1.1", licenca: "feito para o Ritfer", licenca_url: "https://openfontlicense.org/", em: EM })), null, 1) + "\n");
writeFileSync(join(AQUI, "baralho.json"), JSON.stringify({
  id: "notas-musicais", nome: "Notas na pauta", resumo: "Ler notas, figuras, armaduras e compassos na pauta.", area: "Música",
  amostra: amostra.k, capa: "capa.png",
  fontes: [{ nome: "Desenhos do Ritfer, com os sinais da fonte Bravura (SIL OFL 1.1)", licenca: "feito para o Ritfer", em: EM }],
  cartoes,
}, null, 1) + "\n");
console.log(`${cartoes.length} cartões, ${desenhos.size} imagens`);
