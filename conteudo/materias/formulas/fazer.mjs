// Ritfer: baralho "Fórmulas de exatas". Rodar: node conteudo/materias/formulas/fazer.mjs
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
// Cada fórmula leva um exemplo de número: o valor pela fórmula do cartão tem de bater com o valor
// obtido por outro caminho (soma, contagem, integral numérica, simulação ou geometria de coordenadas).
import { writeFileSync } from "node:fs";
import { join } from "node:path";

const r = String.raw, { sin, cos, tan, sqrt, PI, abs, log, log10, exp, atan, hypot } = Math;
/** integral de Simpson */
const I = (f, a, b, n = 2000) => { const h = (b - a) / n; let s = f(a) + f(b); for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * f(a + i * h); return (s * h) / 3; };
/** derivada numérica */
const D = (f, x, h = 1e-5) => (f(x + h) - f(x - h)) / (2 * h);
const soma = (n, f) => Array.from({ length: n }, (_, i) => f(i + 1)).reduce((a, b) => a + b, 0);
const prod = (n, f) => Array.from({ length: n }, (_, i) => f(i + 1)).reduce((a, b) => a * b, 1);
const fat = (n) => prod(n, (i) => i);
const perms = (v) => (v.length < 2 ? [v] : v.flatMap((x, i) => perms([...v.slice(0, i), ...v.slice(i + 1)]).map((p) => [x, ...p])));
const sub = (v, k) => (k === 0 ? [[]] : v.flatMap((x, i) => sub(v.slice(i + 1), k - 1).map((s) => [x, ...s])));
/** área de polígono por coordenadas */
const poli = (...p) => abs(p.reduce((s, [x, y], i) => { const [a, b] = p[(i + 1) % p.length]; return s + x * b - a * y; }, 0)) / 2;
/** movimento com aceleração a(t, x, v), em passos pequenos (ponto médio) */
const simular = (x, v, a, T, n = 20000) => { const h = T / n; for (let i = 0; i < n; i++) { const t = i * h, vm = v + (a(t, x, v) * h) / 2, xm = x + (v * h) / 2, am = a(t + h / 2, xm, vm); x += vm * h; v += am * h; } return [x, v]; };
const A = 0.7, B = 0.4;

const L = [];
let assunto = "";
const S = (a) => { assunto = a; };
/** chave, frente, verso, o que é cada letra, exemplo: [pela fórmula, por outro caminho] */
// no Brasil se escreve sen, tg, cossec e cotg; o LaTeX escreve sin, tan, csc e cot
const BR = { sin: "sen", tan: "tg", csc: "cossec", cot: "cotg" };
const brasil = (t) => t && t.replace(/\\(sin|tan|csc|cot)(?![a-z])/g, (_, f) => r`\operatorname{${BR[f]}}`).replace(/(?<![\\\w{])(sin|tan|csc|cot)(?=[\s(])/g, (_, f) => BR[f]);
const F = (k, frente, verso, extra, teste) => L.push({ k, a: assunto, frente, verso, extra, teste });

S("Geometria plana");
F("area-quadrado", "Área do quadrado de lado L", r`\(A = L^2\)`, "L: lado", () => [3 ** 2, poli([0, 0], [3, 0], [3, 3], [0, 3])]);
F("diagonal-quadrado", "Diagonal do quadrado de lado L", r`\(d = L\sqrt{2}\)`, "L: lado", () => [3 * sqrt(2), hypot(3, 3)]);
F("area-retangulo", "Área do retângulo de base b e altura h", r`\(A = b \cdot h\)`, "b: base; h: altura", () => [5 * 3, poli([0, 0], [5, 0], [5, 3], [0, 3])]);
F("diagonal-retangulo", "Diagonal do retângulo de base b e altura h", r`\(d = \sqrt{b^2 + h^2}\)`, "b: base; h: altura", () => [sqrt(25 + 144), hypot(5, 12)]);
F("area-triangulo", "Área do triângulo de base b e altura h", r`\(A = \dfrac{b \cdot h}{2}\)`, "b: base; h: altura relativa à base", () => [(6 * 4) / 2, poli([0, 0], [6, 0], [2, 4])]);
F("area-triangulo-equilatero", "Área do triângulo equilátero de lado L", r`\(A = \dfrac{L^2\sqrt{3}}{4}\)`, "L: lado", () => [(16 * sqrt(3)) / 4, poli([0, 0], [4, 0], [2, 4 * sin(PI / 3)])]);
F("altura-triangulo-equilatero", "Altura do triângulo equilátero de lado L", r`\(h = \dfrac{L\sqrt{3}}{2}\)`, "L: lado", () => [(4 * sqrt(3)) / 2, sqrt(16 - 4)]);
F("area-triangulo-seno", "Área do triângulo com lados a e b e ângulo C entre eles", r`\(A = \dfrac{a \cdot b \cdot \sin C}{2}\)`, "a, b: lados; C: ângulo entre eles", () => [(5 * 7 * sin(A)) / 2, poli([0, 0], [5, 0], [7 * cos(A), 7 * sin(A)])]);
F("heron", "Fórmula de Heron para a área do triângulo", r`\(A = \sqrt{p(p-a)(p-b)(p-c)}\)`, "a, b, c: lados; p: semiperímetro", () => [sqrt(21 * 8 * 7 * 6), poli([0, 0], [14, 0], [5, 12])]);
F("pitagoras", "Teorema de Pitágoras", r`\(a^2 = b^2 + c^2\)`, "a: hipotenusa; b, c: catetos", () => [hypot(3, 4) ** 2, 9 + 16]);
F("area-trapezio", "Área do trapézio", r`\(A = \dfrac{(B + b) \cdot h}{2}\)`, "B: base maior; b: base menor; h: altura", () => [((8 + 4) * 3) / 2, poli([0, 0], [8, 0], [5, 3], [1, 3])]);
F("area-losango", "Área do losango", r`\(A = \dfrac{D \cdot d}{2}\)`, "D: diagonal maior; d: diagonal menor", () => [(8 * 6) / 2, poli([4, 0], [0, 3], [-4, 0], [0, -3])]);
F("area-paralelogramo", "Área do paralelogramo", r`\(A = b \cdot h\)`, "b: base; h: altura relativa à base", () => [7 * 4, poli([0, 0], [7, 0], [10, 4], [3, 4])]);
F("area-circulo", "Área do círculo de raio r", r`\(A = \pi r^2\)`, "r: raio", () => [PI * 9, I((x) => 2 * sqrt(9 - x * x), -3, 3, 200000)]);
F("comprimento-circunferencia", "Comprimento da circunferência de raio r", r`\(C = 2\pi r\)`, "r: raio", () => [2 * PI * 3, 100000 * 2 * 3 * sin(PI / 100000)]);
F("area-setor", "Área do setor circular de ângulo θ em radianos", r`\(A = \dfrac{\theta r^2}{2}\)`, "r: raio; θ: ângulo central em radianos", () => [(A * 16) / 2, I(() => I((x) => x, 0, 4, 10), 0, A, 10)]);
F("comprimento-arco", "Comprimento do arco de ângulo θ em radianos", r`\(\ell = \theta \cdot r\)`, "r: raio; θ: ângulo central em radianos", () => [A * 4, I((t) => hypot(-4 * sin(t), 4 * cos(t)), 0, A)]);
F("area-coroa", "Área da coroa circular de raios R e r", r`\(A = \pi (R^2 - r^2)\)`, "R: raio maior; r: raio menor", () => [PI * (25 - 9), PI * 25 - PI * 9]);
F("area-hexagono", "Área do hexágono regular de lado L", r`\(A = \dfrac{3L^2\sqrt{3}}{2}\)`, "L: lado", () => [(3 * 4 * sqrt(3)) / 2, poli(...[0, 1, 2, 3, 4, 5].map((i) => [2 * cos((i * PI) / 3), 2 * sin((i * PI) / 3)]))]);
F("soma-angulos-internos", "Soma dos ângulos internos de um polígono de n lados", r`\(S_i = (n - 2) \cdot 180^\circ\)`, "n: número de lados", () => [(7 - 2) * 180, 7 * (180 - 360 / 7)]);
F("angulo-interno-regular", "Ângulo interno do polígono regular de n lados", r`\(a_i = \dfrac{(n - 2) \cdot 180^\circ}{n}\)`, "n: número de lados", () => [(6 * 180) / 8, 180 - 360 / 8]);
F("diagonais-poligono", "Número de diagonais de um polígono de n lados", r`\(d = \dfrac{n(n - 3)}{2}\)`, "n: número de lados", () => [(9 * 6) / 2, sub([...Array(9).keys()], 2).filter(([i, j]) => j - i !== 1 && j - i !== 8).length]);
F("distancia-pontos", "Distância entre dois pontos no plano", r`\(d = \sqrt{(x_2 - x_1)^2 + (y_2 - y_1)^2}\)`, "(x₁, y₁) e (x₂, y₂): os pontos", () => [sqrt((7 - 2) ** 2 + (15 - 3) ** 2), 13]);
F("ponto-medio", "Ponto médio do segmento AB", r`\(M = \left(\dfrac{x_A + x_B}{2}, \dfrac{y_A + y_B}{2}\right)\)`, "A e B: extremidades", () => [hypot((2 + 8) / 2 - 2, (1 + 9) / 2 - 1), hypot(6, 8) / 2]);
F("coeficiente-angular", "Coeficiente angular da reta por dois pontos", r`\(m = \dfrac{y_2 - y_1}{x_2 - x_1}\)`, "(x₁, y₁) e (x₂, y₂): pontos da reta", () => [(11 - 3) / (5 - 1), D((x) => 2 * x + 1, 3)]);
F("equacao-circunferencia", "Equação da circunferência de centro (a, b) e raio r", r`\((x - a)^2 + (y - b)^2 = r^2\)`, "(a, b): centro; r: raio", () => [(2 + 5 * cos(A) - 2) ** 2 + (3 + 5 * sin(A) - 3) ** 2, 25]);
F("distancia-ponto-reta", "Distância do ponto (x₀, y₀) à reta ax + by + c = 0", r`\(d = \dfrac{|a x_0 + b y_0 + c|}{\sqrt{a^2 + b^2}}\)`, "a, b, c: coeficientes da reta", () => [abs(3 * 1 + 4 * 2 - 36) / 5, Array.from({ length: 200001 }, (_, i) => { const x = -10 + i / 10000; return hypot(x - 1, (36 - 3 * x) / 4 - 2); }).reduce((m, d) => Math.min(m, d))]);

S("Geometria espacial");
F("volume-cubo", "Volume do cubo de aresta a", r`\(V = a^3\)`, "a: aresta", () => [27, I(() => 9, 0, 3)]);
F("diagonal-cubo", "Diagonal do cubo de aresta a", r`\(d = a\sqrt{3}\)`, "a: aresta", () => [3 * sqrt(3), hypot(3, 3, 3)]);
F("area-cubo", "Área total do cubo de aresta a", r`\(A = 6a^2\)`, "a: aresta", () => [6 * 9, soma(6, () => 3 * 3)]);
F("volume-paralelepipedo", "Volume do paralelepípedo reto-retângulo", r`\(V = a \cdot b \cdot c\)`, "a, b, c: as três dimensões", () => [2 * 3 * 4, I(() => 6, 0, 4)]);
F("diagonal-paralelepipedo", "Diagonal do paralelepípedo reto-retângulo", r`\(d = \sqrt{a^2 + b^2 + c^2}\)`, "a, b, c: as três dimensões", () => [sqrt(4 + 9 + 36), hypot(2, 3, 6)]);
F("volume-prisma", "Volume do prisma", r`\(V = A_b \cdot h\)`, "A_b: área da base; h: altura", () => [6 * 5, I(() => poli([0, 0], [4, 0], [0, 3]), 0, 5)]);
F("volume-cilindro", "Volume do cilindro de raio r e altura h", r`\(V = \pi r^2 h\)`, "r: raio; h: altura", () => [PI * 4 * 5, I(() => PI * 4, 0, 5)]);
F("area-lateral-cilindro", "Área lateral do cilindro", r`\(A_\ell = 2\pi r h\)`, "r: raio; h: altura", () => [2 * PI * 2 * 5, I(() => 2 * PI * 2, 0, 5)]);
F("volume-cone", "Volume do cone de raio r e altura h", r`\(V = \dfrac{\pi r^2 h}{3}\)`, "r: raio da base; h: altura", () => [(PI * 9 * 4) / 3, I((z) => PI * (3 * (1 - z / 4)) ** 2, 0, 4)]);
F("geratriz-cone", "Geratriz do cone reto", r`\(g = \sqrt{r^2 + h^2}\)`, "r: raio; h: altura", () => [5, hypot(3, 4)]);
F("area-lateral-cone", "Área lateral do cone reto", r`\(A_\ell = \pi r g\)`, "r: raio; g: geratriz", () => [PI * 3 * 5, I((s) => 2 * PI * 3 * (s / 5), 0, 5)]);
F("volume-piramide", "Volume da pirâmide", r`\(V = \dfrac{A_b \cdot h}{3}\)`, "A_b: área da base; h: altura", () => [(36 * 5) / 3, I((z) => (6 * (1 - z / 5)) ** 2, 0, 5)]);
F("volume-esfera", "Volume da esfera de raio r", r`\(V = \dfrac{4\pi r^3}{3}\)`, "r: raio", () => [(4 * PI * 27) / 3, I((z) => PI * (9 - z * z), -3, 3)]);
F("area-esfera", "Área da superfície da esfera de raio r", r`\(A = 4\pi r^2\)`, "r: raio", () => [4 * PI * 9, I((t) => 2 * PI * 3 * sin(t) * 3, 0, PI)]);
F("euler", "Relação de Euler para poliedros convexos", r`\(V - A + F = 2\)`, "V: vértices; A: arestas; F: faces", () => [8 - 12 + 6, 4 - 6 + 4]);

S("Trigonometria");
F("seno", "Seno de um ângulo agudo no triângulo retângulo", r`\(\sin\alpha = \dfrac{\text{cateto oposto}}{\text{hipotenusa}}\)`, "α: o ângulo agudo", () => [3 / 5, sin(atan(3 / 4))]);
F("cosseno", "Cosseno de um ângulo agudo no triângulo retângulo", r`\(\cos\alpha = \dfrac{\text{cateto adjacente}}{\text{hipotenusa}}\)`, "α: o ângulo agudo", () => [4 / 5, cos(atan(3 / 4))]);
F("tangente", "Tangente de um ângulo agudo no triângulo retângulo", r`\(\tan\alpha = \dfrac{\text{cateto oposto}}{\text{cateto adjacente}}\)`, "α: o ângulo agudo", () => [3 / 4, tan(atan(3 / 4))]);
F("tangente-razao", "Tangente escrita com seno e cosseno", r`\(\tan x = \dfrac{\sin x}{\cos x}\)`, "vale se cos x ≠ 0", () => [sin(A) / cos(A), tan(A)]);
F("fundamental", "Relação fundamental da trigonometria", r`\(\sin^2 x + \cos^2 x = 1\)`, "x: qualquer ângulo", () => [sin(A) ** 2 + cos(A) ** 2, 1]);
F("secante", "Relação entre secante e tangente", r`\(\sec^2 x = 1 + \tan^2 x\)`, "vale se cos x ≠ 0", () => [(1 / cos(A)) ** 2, 1 + tan(A) ** 2]);
F("cossecante", "Relação entre cossecante e cotangente", r`\(\csc^2 x = 1 + \cot^2 x\)`, "vale se sin x ≠ 0", () => [(1 / sin(A)) ** 2, 1 + (1 / tan(A)) ** 2]);
F("lei-senos", "Lei dos senos", r`\(\dfrac{a}{\sin A} = \dfrac{b}{\sin B} = \dfrac{c}{\sin C} = 2R\)`, "a, b, c: lados opostos a A, B, C; R: raio da circunferência circunscrita", () => { const R = 5; return [hypot(R * cos(2 * A) - R, R * sin(2 * A)) / sin(A), 2 * R]; });
F("lei-cossenos", "Lei dos cossenos", r`\(a^2 = b^2 + c^2 - 2bc\cos A\)`, "a: lado oposto ao ângulo A", () => [25 + 49 - 70 * cos(A), hypot(7 * cos(A) - 5, 7 * sin(A)) ** 2]);
F("seno-soma", "Seno da soma: sin(a + b)", r`\(\sin(a+b) = \sin a \cos b + \sin b \cos a\)`, "a, b: ângulos", () => [sin(A) * cos(B) + sin(B) * cos(A), sin(A + B)]);
F("seno-diferenca", "Seno da diferença: sin(a − b)", r`\(\sin(a-b) = \sin a \cos b - \sin b \cos a\)`, "a, b: ângulos", () => [sin(A) * cos(B) - sin(B) * cos(A), sin(A - B)]);
F("cosseno-soma", "Cosseno da soma: cos(a + b)", r`\(\cos(a+b) = \cos a \cos b - \sin a \sin b\)`, "a, b: ângulos", () => [cos(A) * cos(B) - sin(A) * sin(B), cos(A + B)]);
F("cosseno-diferenca", "Cosseno da diferença: cos(a − b)", r`\(\cos(a-b) = \cos a \cos b + \sin a \sin b\)`, "a, b: ângulos", () => [cos(A) * cos(B) + sin(A) * sin(B), cos(A - B)]);
F("tangente-soma", "Tangente da soma: tan(a + b)", r`\(\tan(a+b) = \dfrac{\tan a + \tan b}{1 - \tan a \tan b}\)`, "a, b: ângulos", () => [(tan(A) + tan(B)) / (1 - tan(A) * tan(B)), tan(A + B)]);
F("seno-dobro", "Seno do arco dobro: sin 2x", r`\(\sin 2x = 2 \sin x \cos x\)`, "x: ângulo", () => [2 * sin(A) * cos(A), sin(2 * A)]);
F("cosseno-dobro", "Cosseno do arco dobro: cos 2x", r`\(\cos 2x = \cos^2 x - \sin^2 x\)`, "x: ângulo", () => [cos(A) ** 2 - sin(A) ** 2, cos(2 * A)]);
F("radianos", "Conversão de graus para radianos", r`\(\theta_{rad} = \theta_{graus} \cdot \dfrac{\pi}{180}\)`, "180° equivalem a π radianos", () => [(60 * PI) / 180, atan(sqrt(3))]);
F("periodo-senoide", "Período de f(x) = sin(kx)", r`\(T = \dfrac{2\pi}{|k|}\)`, "k: coeficiente de x, diferente de zero", () => [sin(3 * (A + (2 * PI) / 3)), sin(3 * A)]);

S("Funções e álgebra");
F("bhaskara", "Raízes da equação ax² + bx + c = 0", r`\(x = \dfrac{-b \pm \sqrt{\Delta}}{2a}\)`, "Δ = b² − 4ac; a ≠ 0", () => { const x = (5 + sqrt(25 - 24)) / 2; return [x * x - 5 * x + 6, 0]; });
F("delta", "Discriminante da equação do 2º grau", r`\(\Delta = b^2 - 4ac\)`, "a, b, c: coeficientes", () => [25 - 24, (3 - 2) ** 2]);
F("soma-raizes", "Soma das raízes da equação do 2º grau", r`\(x_1 + x_2 = -\dfrac{b}{a}\)`, "a, b: coeficientes de ax² + bx + c = 0", () => [3 + 2, 5 / 1]);
F("produto-raizes", "Produto das raízes da equação do 2º grau", r`\(x_1 \cdot x_2 = \dfrac{c}{a}\)`, "a, c: coeficientes de ax² + bx + c = 0", () => [3 * 2, 6 / 1]);
F("vertice-x", "Abscissa do vértice da parábola", r`\(x_v = -\dfrac{b}{2a}\)`, "y = ax² + bx + c", () => [6 / 2, (() => { let m = 0; for (let x = -10; x <= 10; x += 0.001) if (x * x - 6 * x < m * m - 6 * m) m = x; return Math.round(m * 1000) / 1000; })()]);
F("vertice-y", "Ordenada do vértice da parábola", r`\(y_v = -\dfrac{\Delta}{4a}\)`, "Δ: discriminante; a: coeficiente de x²", () => [-(36 - 20) / 4, 3 * 3 - 6 * 3 + 5]);
F("forma-fatorada", "Forma fatorada da função do 2º grau", r`\(f(x) = a(x - x_1)(x - x_2)\)`, "x₁, x₂: raízes; a: coeficiente de x²", () => [2 * (7 - 1) * (7 - 4), 2 * 49 - 10 * 7 + 8]);
F("funcao-afim", "Forma da função do 1º grau", r`\(f(x) = ax + b\)`, "a: taxa de variação (a ≠ 0); b: valor inicial", () => [2 * 5 + 1 - (2 * 4 + 1), 2]);
F("zero-afim", "Zero da função f(x) = ax + b", r`\(x = -\dfrac{b}{a}\)`, "a ≠ 0", () => [3 * -(12 / 3) + 12, 0]);
F("quadrado-soma", "Quadrado da soma: (a + b)²", r`\((a+b)^2 = a^2 + 2ab + b^2\)`, "a, b: números quaisquer", () => [9 + 30 + 25, 8 ** 2]);
F("quadrado-diferenca", "Quadrado da diferença: (a − b)²", r`\((a-b)^2 = a^2 - 2ab + b^2\)`, "a, b: números quaisquer", () => [81 - 72 + 16, 5 ** 2]);
F("diferenca-quadrados", "Produto da soma pela diferença: a² − b²", r`\(a^2 - b^2 = (a+b)(a-b)\)`, "a, b: números quaisquer", () => [81 - 16, 13 * 5]);
F("cubo-soma", "Cubo da soma: (a + b)³", r`\((a+b)^3 = a^3 + 3a^2b + 3ab^2 + b^3\)`, "a, b: números quaisquer", () => [8 + 36 + 54 + 27, 5 ** 3]);
F("soma-cubos", "Fatoração da soma de cubos: a³ + b³", r`\(a^3 + b^3 = (a+b)(a^2 - ab + b^2)\)`, "a, b: números quaisquer", () => [8 + 27, 5 * (4 - 6 + 9)]);
F("diferenca-cubos", "Fatoração da diferença de cubos: a³ − b³", r`\(a^3 - b^3 = (a-b)(a^2 + ab + b^2)\)`, "a, b: números quaisquer", () => [125 - 8, 3 * (25 + 10 + 4)]);
F("juros-simples", "Juros simples", r`\(J = C \cdot i \cdot t\)`, "C: capital; i: taxa por período; t: número de períodos", () => [1000 * 0.02 * 5, soma(5, () => 1000 * 0.02)]);
F("juros-compostos", "Montante a juros compostos", r`\(M = C(1+i)^t\)`, "C: capital; i: taxa por período; t: número de períodos", () => [1000 * 1.02 ** 5, prod(5, () => 1.02) * 1000]);
F("media-aritmetica", "Média aritmética de n valores", r`\(\bar{x} = \dfrac{x_1 + x_2 + \dots + x_n}{n}\)`, "x₁ … xₙ: os valores", () => [(2 + 4 + 9) / 3, 5]);
F("media-ponderada", "Média ponderada", r`\(\bar{x} = \dfrac{p_1 x_1 + \dots + p_n x_n}{p_1 + \dots + p_n}\)`, "pᵢ: peso do valor xᵢ", () => [(1 * 4 + 3 * 8) / 4, (4 + 8 + 8 + 8) / 4]);
F("media-geometrica", "Média geométrica de dois números positivos", r`\(G = \sqrt{a \cdot b}\)`, "a, b: números positivos", () => [sqrt(4 * 9), 4 * sqrt(9 / 4)]);
F("media-harmonica", "Média harmônica de dois números positivos", r`\(H = \dfrac{2ab}{a + b}\)`, "a, b: números positivos", () => [(2 * 60 * 40) / 100, 240 / (120 / 60 + 120 / 40)]);

S("Logaritmo e exponencial");
F("definicao-log", "Definição de logaritmo", r`\(\log_b a = x \iff b^x = a\)`, "a > 0; b > 0 e b ≠ 1", () => [log(8) / log(2), 3]);
F("log-produto", "Logaritmo do produto", r`\(\log_b (xy) = \log_b x + \log_b y\)`, "x, y > 0", () => [log10(3 * 7), log10(3) + log10(7)]);
F("log-quociente", "Logaritmo do quociente", r`\(\log_b \dfrac{x}{y} = \log_b x - \log_b y\)`, "x, y > 0", () => [log10(3 / 7), log10(3) - log10(7)]);
F("log-potencia", "Logaritmo da potência", r`\(\log_b x^k = k \log_b x\)`, "x > 0", () => [log10(3 ** 4), 4 * log10(3)]);
F("mudanca-base", "Mudança de base do logaritmo", r`\(\log_b a = \dfrac{\log_c a}{\log_c b}\)`, "c: a nova base", () => [Math.log2(32) / Math.log2(4), 2.5]);
F("log-um", "Logaritmo de 1 em qualquer base", r`\(\log_b 1 = 0\)`, "b > 0 e b ≠ 1", () => [log(1) / log(7), 0]);
F("potencias-mesma-base-produto", "Produto de potências de mesma base", r`\(a^m \cdot a^n = a^{m+n}\)`, "a: a base", () => [2 ** 3 * 2 ** 4, 128]);
F("potencias-mesma-base-quociente", "Quociente de potências de mesma base", r`\(\dfrac{a^m}{a^n} = a^{m-n}\)`, "a ≠ 0", () => [2 ** 7 / 2 ** 3, 16]);
F("potencia-de-potencia", "Potência de uma potência", r`\((a^m)^n = a^{m \cdot n}\)`, "a: a base", () => [(2 ** 3) ** 2, 64]);
F("expoente-negativo", "Potência de expoente negativo", r`\(a^{-n} = \dfrac{1}{a^n}\)`, "a ≠ 0", () => [2 ** -3, 1 / (2 * 2 * 2)]);
F("expoente-fracionario", "Potência de expoente fracionário", r`\(a^{\frac{m}{n}} = \sqrt[n]{a^m}\)`, "a > 0; n: índice da raiz", () => [8 ** (2 / 3), Math.cbrt(64)]);

S("Progressões");
F("pa-termo-geral", "Termo geral da progressão aritmética", r`\(a_n = a_1 + (n-1)r\)`, "a₁: primeiro termo; r: razão; n: posição", () => [3 + 9 * 4, soma(9, () => 4) + 3]);
F("pa-soma", "Soma dos n primeiros termos da PA", r`\(S_n = \dfrac{(a_1 + a_n) n}{2}\)`, "a₁: primeiro termo; aₙ: último; n: quantidade", () => [((3 + 39) * 10) / 2, soma(10, (i) => 3 + (i - 1) * 4)]);
F("pa-termo-medio", "Termo central de três termos seguidos de uma PA", r`\(b = \dfrac{a + c}{2}\)`, "a, b, c: termos em PA", () => [(7 + 15) / 2, 7 + 4]);
F("pg-termo-geral", "Termo geral da progressão geométrica", r`\(a_n = a_1 q^{n-1}\)`, "a₁: primeiro termo; q: razão; n: posição", () => [3 * 2 ** 5, prod(5, () => 2) * 3]);
F("pg-soma-finita", "Soma dos n primeiros termos da PG", r`\(S_n = \dfrac{a_1 (q^n - 1)}{q - 1}\)`, "vale para q ≠ 1", () => [(3 * (2 ** 6 - 1)) / 1, soma(6, (i) => 3 * 2 ** (i - 1))]);
F("pg-soma-infinita", "Soma da PG infinita com |q| < 1", r`\(S = \dfrac{a_1}{1 - q}\)`, "a₁: primeiro termo; q: razão", () => [8 / (1 - 0.5), soma(80, (i) => 8 * 0.5 ** (i - 1))]);
F("pg-termo-medio", "Termo central de três termos seguidos de uma PG", r`\(b^2 = a \cdot c\)`, "a, b, c: termos em PG", () => [6 ** 2, 3 * 12]);

S("Combinatória e probabilidade");
F("fatorial", "Fatorial de n", r`\(n! = n (n-1) (n-2) \cdots 1\)`, "n natural; 0! = 1", () => [fat(5), perms([1, 2, 3, 4, 5]).length]);
F("permutacao", "Permutação simples de n elementos", r`\(P_n = n!\)`, "n: elementos distintos", () => [fat(4), perms([1, 2, 3, 4]).length]);
F("permutacao-repeticao", "Permutação com elementos repetidos", r`\(P = \dfrac{n!}{a! \, b! \cdots}\)`, "n: total; a, b: quantas vezes cada elemento se repete", () => [fat(5) / (fat(3) * fat(2)), new Set(perms([..."AAABB"]).map((p) => p.join(""))).size]);
F("permutacao-circular", "Permutação circular de n elementos", r`\((n-1)!\)`, "n: elementos em volta de uma mesa", () => [fat(4), new Set(perms([1, 2, 3, 4, 5]).map((p) => { const i = p.indexOf(1); return [...p.slice(i), ...p.slice(0, i)].join(""); })).size]);
F("arranjo", "Arranjo simples (a ordem importa)", r`\(A_{n,p} = \dfrac{n!}{(n-p)!}\)`, "n: total; p: escolhidos", () => [fat(6) / fat(4), perms([...Array(6).keys()]).map((p) => p.slice(0, 2).join()).filter((v, i, a) => a.indexOf(v) === i).length]);
F("combinacao", "Combinação simples (a ordem não importa)", r`\(C_{n,p} = \dfrac{n!}{p!(n-p)!}\)`, "n: total; p: escolhidos", () => [fat(6) / (fat(2) * fat(4)), sub([1, 2, 3, 4, 5, 6], 2).length]);
F("principio-multiplicativo", "Princípio fundamental da contagem em duas etapas", r`\(N = m \cdot n\)`, "m: opções da 1ª etapa; n: opções da 2ª", () => [3 * 4, [1, 2, 3].flatMap((a) => [1, 2, 3, 4].map((b) => [a, b])).length]);
F("probabilidade", "Probabilidade com casos igualmente prováveis", r`\(P(E) = \dfrac{n(E)}{n(\Omega)}\)`, "n(E): casos favoráveis; n(Ω): casos possíveis", () => [[1, 2, 3, 4, 5, 6].filter((x) => x % 2 === 0).length / 6, 0.5]);
F("complementar", "Probabilidade de o evento não acontecer", r`\(P(\bar{E}) = 1 - P(E)\)`, "Ē: evento complementar", () => [1 - 1 / 6, 5 / 6]);
F("uniao", "Probabilidade de A ou B", r`\(P(A \cup B) = P(A) + P(B) - P(A \cap B)\)`, "A ∩ B: os dois juntos", () => [3 / 6 + 3 / 6 - 2 / 6, new Set([2, 4, 6, 4, 5, 6]).size / 6]);
F("condicional", "Probabilidade condicional de A dado B", r`\(P(A|B) = \dfrac{P(A \cap B)}{P(B)}\)`, "P(B) > 0", () => [1 / 6 / (3 / 6), [2, 4, 6].filter((x) => x === 2).length / 3]);
F("independentes", "Probabilidade de A e B independentes", r`\(P(A \cap B) = P(A) \cdot P(B)\)`, "um evento não muda a chance do outro", () => [(1 / 2) * (1 / 6), [0, 1].flatMap((m) => [1, 2, 3, 4, 5, 6].map((d) => m === 0 && d === 6)).filter(Boolean).length / 12]);
F("binomial", "Probabilidade de k sucessos em n tentativas", r`\(P = C_{n,k} \, p^k (1-p)^{n-k}\)`, "p: chance de sucesso em cada tentativa", () => [(fat(4) / (fat(2) * fat(2))) * 0.5 ** 4, [...Array(16).keys()].filter((x) => x.toString(2).split("1").length - 1 === 2).length / 16]);
F("subconjuntos", "Número de subconjuntos de um conjunto de n elementos", r`\(2^n\)`, "n: elementos do conjunto", () => [2 ** 4, soma(5, (i) => sub([1, 2, 3, 4], i - 1).length)]);

S("Cinemática");
const mru = () => simular(2, 3, () => 0, 4)[0], muv = () => simular(1, 2, () => 3, 4);
F("velocidade-media", "Velocidade média", r`\(v_m = \dfrac{\Delta s}{\Delta t}\)`, "Δs: deslocamento; Δt: intervalo de tempo", () => [(mru() - 2) / 4, 3]);
F("aceleracao-media", "Aceleração média", r`\(a_m = \dfrac{\Delta v}{\Delta t}\)`, "Δv: variação da velocidade; Δt: intervalo de tempo", () => [(muv()[1] - 2) / 4, 3]);
F("mru", "Função horária da posição no movimento uniforme", r`\(s = s_0 + v t\)`, "s₀: posição inicial; v: velocidade; t: tempo", () => [2 + 3 * 4, mru()]);
F("muv-posicao", "Função horária da posição no movimento uniformemente variado", r`\(s = s_0 + v_0 t + \dfrac{a t^2}{2}\)`, "s₀, v₀: posição e velocidade iniciais; a: aceleração", () => [1 + 2 * 4 + (3 * 16) / 2, muv()[0]]);
F("muv-velocidade", "Função horária da velocidade no movimento uniformemente variado", r`\(v = v_0 + a t\)`, "v₀: velocidade inicial; a: aceleração", () => [2 + 3 * 4, muv()[1]]);
F("torricelli", "Equação de Torricelli", r`\(v^2 = v_0^2 + 2 a \Delta s\)`, "Δs: deslocamento; não usa o tempo", () => [4 + 2 * 3 * (muv()[0] - 1), muv()[1] ** 2]);
F("queda-livre-altura", "Altura percorrida em queda livre a partir do repouso", r`\(h = \dfrac{g t^2}{2}\)`, "g: gravidade; t: tempo", () => [(10 * 9) / 2, simular(0, 0, () => 10, 3)[0]]);
F("queda-livre-velocidade", "Velocidade em queda livre depois de cair uma altura h", r`\(v = \sqrt{2 g h}\)`, "g: gravidade; h: altura", () => [sqrt(2 * 10 * 45), simular(0, 0, () => 10, 3)[1]]);
F("altura-maxima", "Altura máxima no lançamento vertical para cima", r`\(H = \dfrac{v_0^2}{2g}\)`, "v₀: velocidade inicial; g: gravidade", () => [400 / 20, simular(0, 20, () => -10, 2)[0]]);
F("alcance", "Alcance do lançamento oblíquo em terreno plano", r`\(A = \dfrac{v_0^2 \sin 2\theta}{g}\)`, "v₀: velocidade inicial; θ: ângulo com o chão; sem resistência do ar", () => { const T = (2 * 20 * sin(A)) / 10; return [(400 * sin(2 * A)) / 10, simular(0, 20 * cos(A), () => 0, T)[0]]; });
F("frequencia-periodo", "Relação entre frequência e período", r`\(f = \dfrac{1}{T}\)`, "f: frequência; T: período", () => [1 / 0.25, 8 / (8 * 0.25)]);
F("velocidade-angular", "Velocidade angular no movimento circular uniforme", r`\(\omega = \dfrac{2\pi}{T}\)`, "T: período", () => [(2 * PI) / 4, D((t) => (PI / 2) * t, 1)]);
F("velocidade-linear-circular", "Relação entre velocidade linear e angular", r`\(v = \omega R\)`, "ω: velocidade angular; R: raio", () => [2 * 3, hypot(D((t) => 3 * cos(2 * t), 0.5), D((t) => 3 * sin(2 * t), 0.5))]);
F("aceleracao-centripeta", "Aceleração centrípeta", r`\(a_c = \dfrac{v^2}{R}\)`, "v: velocidade; R: raio da curva", () => [36 / 3, hypot(D((t) => D((u) => 3 * cos(2 * u), t, 1e-4), 0.5, 1e-4), D((t) => D((u) => 3 * sin(2 * u), t, 1e-4), 0.5, 1e-4))]);

S("Dinâmica e energia");
F("segunda-lei", "Segunda lei de Newton", r`\(F_R = m a\)`, "F_R: força resultante; m: massa; a: aceleração", () => [2 * 3, 2 * D((t) => simular(0, 0, () => 3, t)[1], 1)]);
F("peso", "Força peso", r`\(P = m g\)`, "m: massa; g: gravidade", () => [5 * 10, 50]);
F("atrito", "Força de atrito cinético", r`\(f_{at} = \mu_c N\)`, "μ_c: coeficiente de atrito cinético; N: força normal", () => [0.2 * 100, 20]);
F("plano-inclinado", "Componente do peso ao longo do plano inclinado", r`\(P_t = m g \sin\theta\)`, "θ: ângulo do plano com a horizontal", () => [50 * sin(A), 50 * cos(PI / 2 - A)]);
F("plano-inclinado-normal", "Componente do peso perpendicular ao plano inclinado", r`\(P_n = m g \cos\theta\)`, "θ: ângulo do plano com a horizontal", () => [50 * cos(A), sqrt(2500 - (50 * sin(A)) ** 2)]);
F("hooke", "Lei de Hooke (força elástica)", r`\(F = k x\)`, "k: constante da mola; x: deformação", () => [200 * 0.1, D((x) => (200 * x * x) / 2, 0.1)]);
F("trabalho", "Trabalho de uma força constante", r`\(\tau = F d \cos\theta\)`, "d: deslocamento; θ: ângulo entre a força e o deslocamento", () => [10 * 5 * cos(A), I(() => 10 * cos(A), 0, 5)]);
F("energia-cinetica", "Energia cinética", r`\(E_c = \dfrac{m v^2}{2}\)`, "m: massa; v: velocidade", () => [(2 * 36) / 2, I((v) => 2 * v, 0, 6)]);
F("energia-potencial-gravitacional", "Energia potencial gravitacional", r`\(E_{pg} = m g h\)`, "h: altura em relação ao nível de referência", () => [2 * 10 * 4, I(() => 20, 0, 4)]);
F("energia-potencial-elastica", "Energia potencial elástica", r`\(E_{pe} = \dfrac{k x^2}{2}\)`, "k: constante da mola; x: deformação", () => [(100 * 0.04) / 2, I((x) => 100 * x, 0, 0.2)]);
F("teorema-energia-cinetica", "Teorema da energia cinética", r`\(\tau_R = \Delta E_c\)`, "τ_R: trabalho da força resultante", () => { const [x, v] = simular(0, 2, () => 3, 4); return [2 * 3 * x, (2 * v * v) / 2 - 4]; });
F("potencia", "Potência média", r`\(P = \dfrac{\tau}{\Delta t}\)`, "τ: trabalho; Δt: tempo gasto", () => [600 / 12, I(() => 50, 0, 12) / 12]);
F("potencia-forca-velocidade", "Potência de uma força na direção da velocidade", r`\(P = F v\)`, "F: força; v: velocidade", () => [20 * 3, D((t) => 20 * (3 * t), 2)]);
F("quantidade-movimento", "Quantidade de movimento", r`\(Q = m v\)`, "m: massa; v: velocidade", () => [4 * 5, I(() => 4, 0, 5)]);
F("impulso", "Impulso de uma força constante", r`\(I = F \Delta t\)`, "F: força; Δt: tempo de ação", () => [8 * 3, I(() => 8, 0, 3)]);
F("teorema-impulso", "Teorema do impulso", r`\(I = \Delta Q\)`, "I: impulso resultante; Q: quantidade de movimento", () => { const [, v] = simular(0, 1, () => 4, 3); return [2 * 4 * 3, 2 * v - 2 * 1]; });
F("gravitacao", "Lei da gravitação universal", r`\(F = \dfrac{G M m}{d^2}\)`, "G: constante gravitacional; d: distância entre os centros", () => { const f = (d) => (6.674e-11 * 5.97e24) / d ** 2; return [f(2 * 6.37e6), f(6.37e6) / 4]; });
F("momento", "Momento (torque) de uma força em relação a um ponto", r`\(M = F d\)`, "d: distância do ponto à linha de ação da força", () => [10 * 3 * sin(A), abs(3 * cos(0) * (10 * sin(A)) - 0)]);

S("Hidrostática");
F("densidade", "Densidade de um corpo", r`\(d = \dfrac{m}{V}\)`, "m: massa; V: volume", () => [500 / 200, 2.5]);
F("pressao", "Pressão de uma força sobre uma área", r`\(p = \dfrac{F}{A}\)`, "F: força perpendicular à superfície; A: área", () => [200 / 4, I(() => 50, 0, 4) / 4]);
F("pressao-hidrostatica", "Pressão total a uma profundidade h num líquido", r`\(p = p_0 + d g h\)`, "p₀: pressão na superfície; d: densidade do líquido", () => [101325 + 1000 * 10 * 5, 101325 + I(() => 10000, 0, 5)]);
F("empuxo", "Empuxo (princípio de Arquimedes)", r`\(E = d_L V_d g\)`, "d_L: densidade do líquido; V_d: volume deslocado", () => { const p = (h) => 1000 * 10 * h; return [1000 * 0.008 * 10, (p(1.2) - p(1.0)) * 0.04]; });
F("pascal", "Prensa hidráulica (princípio de Pascal)", r`\(\dfrac{F_1}{A_1} = \dfrac{F_2}{A_2}\)`, "F: forças; A: áreas dos êmbolos", () => [100 / 2, 2500 / 50]);
F("vazao", "Vazão de um líquido num cano", r`\(Q = A v\)`, "A: área da seção; v: velocidade do líquido", () => [2 * 3, I(() => 2, 0, 3)]);

S("Térmica e óptica");
F("celsius-fahrenheit", "Conversão entre Celsius e Fahrenheit", r`\(\dfrac{C}{5} = \dfrac{F - 32}{9}\)`, "C: graus Celsius; F: graus Fahrenheit", () => [100 / 5, (212 - 32) / 9]);
F("celsius-kelvin", "Conversão de Celsius para Kelvin", r`\(K = C + 273{,}15\)`, "K: kelvin; C: graus Celsius", () => [-273.15 + 273.15, 0]);
F("calor-sensivel", "Calor sensível (muda a temperatura)", r`\(Q = m c \Delta T\)`, "c: calor específico; ΔT: variação de temperatura", () => [200 * 1 * 30, I(() => 200, 20, 50)]);
F("calor-latente", "Calor latente (muda o estado físico)", r`\(Q = m L\)`, "m: massa; L: calor latente", () => [50 * 80, I(() => 80, 0, 50)]);
F("capacidade-termica", "Capacidade térmica", r`\(C = m c\)`, "m: massa; c: calor específico", () => [200 * 0.5, (200 * 0.5 * 30) / 30]);
F("dilatacao-linear", "Dilatação linear", r`\(\Delta L = L_0 \alpha \Delta T\)`, "α: coeficiente de dilatação linear", () => [2 * 1e-5 * 100, D((t) => 2 * (1 + 1e-5 * t), 0, 1) * 100]);
F("dilatacao-coeficientes", "Relação entre os coeficientes de dilatação", r`\(\beta = 2\alpha \text{ e } \gamma = 3\alpha\)`, "α: linear; β: superficial; γ: volumétrico", () => { const a = 1e-6; return [3 * a, (1 + a) ** 3 - 1]; });
F("gas-ideal", "Equação dos gases ideais (Clapeyron)", r`\(p V = n R T\)`, "n: número de mols; R: constante dos gases; T: em kelvin", () => [101325 * 0.022414, 1 * 8.314462618 * 273.15], 1e-3);
F("lei-geral-gases", "Lei geral dos gases", r`\(\dfrac{p_1 V_1}{T_1} = \dfrac{p_2 V_2}{T_2}\)`, "temperaturas em kelvin; mesma quantidade de gás", () => { const p = (V, T) => (8.314 * T) / V; return [(p(2, 300) * 2) / 300, (p(5, 450) * 5) / 450]; });
F("primeira-lei", "Primeira lei da termodinâmica", r`\(Q = \tau + \Delta U\)`, "Q: calor recebido; τ: trabalho do gás; ΔU: variação da energia interna", () => { const n = 1, R = 8.314, p = 1e5, dT = 100; return [n * (5 / 2) * R * dT, p * ((n * R * dT) / p) + n * (3 / 2) * R * dT]; });
F("rendimento", "Rendimento de uma máquina térmica", r`\(\eta = 1 - \dfrac{Q_f}{Q_q}\)`, "Q_q: calor da fonte quente; Q_f: calor rejeitado", () => [1 - 600 / 1000, (1000 - 600) / 1000]);
F("carnot", "Rendimento do ciclo de Carnot", r`\(\eta = 1 - \dfrac{T_f}{T_q}\)`, "temperaturas em kelvin", () => { const Qq = 8.314 * 500 * log(2), Qf = 8.314 * 300 * log(2); return [1 - 300 / 500, (Qq - Qf) / Qq]; });
F("velocidade-onda", "Velocidade de uma onda", r`\(v = \lambda f\)`, "λ: comprimento de onda; f: frequência", () => [2 * 5, D((t) => (2 * 5 * t), 1)]);
F("indice-refracao", "Índice de refração de um meio", r`\(n = \dfrac{c}{v}\)`, "c: velocidade da luz no vácuo; v: no meio", () => [3e8 / 2e8, 1.5]);
F("snell", "Lei de Snell (refração)", r`\(n_1 \sin\theta_1 = n_2 \sin\theta_2\)`, "θ: ângulos medidos com a normal", () => { const tempo = (x) => hypot(x, 1) * 1 + hypot(2 - x, 1) * 1.5; let a = 0, b = 2; for (let i = 0; i < 100; i++) { const m = (a + b) / 2; if (D(tempo, m, 1e-6) > 0) b = m; else a = m; } return [a / hypot(a, 1), (1.5 * (2 - a)) / hypot(2 - a, 1)]; });
F("angulo-limite", "Ângulo limite de reflexão total", r`\(\sin L = \dfrac{n_{\text{menor}}}{n_{\text{maior}}}\)`, "n: índices de refração dos dois meios", () => { const L1 = Math.asin(1 / 1.5); return [1.5 * sin(L1), 1 * sin(PI / 2)]; });
F("gauss-espelhos", "Equação de Gauss para espelhos e lentes", r`\(\dfrac{1}{f} = \dfrac{1}{p} + \dfrac{1}{p'}\)`, "f: distância focal; p: do objeto; p′: da imagem", () => [1 / 10, 1 / 30 + 1 / 15]);
F("aumento", "Aumento linear transversal de espelhos e lentes", r`\(A = \dfrac{i}{o} = -\dfrac{p'}{p}\)`, "i: altura da imagem; o: do objeto", () => [-15 / 30, -(10 / (30 - 10))]);
F("vergencia", "Vergência de uma lente", r`\(V = \dfrac{1}{f}\)`, "f em metros; V em dioptrias", () => [1 / 0.5, 2]);

S("Eletricidade");
F("coulomb", "Lei de Coulomb", r`\(F = \dfrac{k |q_1 q_2|}{d^2}\)`, "k: constante eletrostática; q: cargas; d: distância", () => { const f = (d) => (9e9 * 2e-6 * 3e-6) / d ** 2; return [f(0.2), f(0.1) / 4]; });
F("campo-eletrico", "Campo elétrico de uma carga puntiforme", r`\(E = \dfrac{k |Q|}{d^2}\)`, "Q: carga que cria o campo; d: distância", () => { const q = 1e-9; return [(9e9 * 2e-6) / 0.09, (9e9 * 2e-6 * q) / 0.09 / q]; });
F("forca-campo", "Força sobre uma carga num campo elétrico", r`\(F = |q| E\)`, "q: carga; E: campo", () => [3e-6 * 2e4, 0.06]);
F("potencial", "Potencial elétrico de uma carga puntiforme", r`\(V = \dfrac{k Q}{d}\)`, "Q: carga (com sinal); d: distância", () => [(9e9 * 1e-6) / 0.3, I((x) => (9e9 * 1e-6) / (x * x), 0.3, 300, 200000) + (9e9 * 1e-6) / 300]);
F("trabalho-campo", "Trabalho da força elétrica entre dois pontos", r`\(\tau = q (V_A - V_B)\)`, "q: carga; V: potenciais de A e de B", () => [2e-6 * (100 - 40), I(() => 2e-6 * 60, 0, 1)]);
F("corrente", "Corrente elétrica", r`\(i = \dfrac{\Delta Q}{\Delta t}\)`, "ΔQ: carga que passa; Δt: tempo", () => [12 / 4, D((t) => 3 * t, 2)]);
F("ohm", "Primeira lei de Ohm", r`\(U = R i\)`, "U: tensão; R: resistência; i: corrente", () => [10 * 2, 20]);
F("segunda-ohm", "Segunda lei de Ohm", r`\(R = \rho \dfrac{L}{A}\)`, "ρ: resistividade; L: comprimento; A: área da seção", () => [(2e-8 * 10) / 1e-6, I(() => 2e-8 / 1e-6, 0, 10)]);
F("potencia-eletrica", "Potência elétrica", r`\(P = U i\)`, "U: tensão; i: corrente", () => [220 * 5, 1100]);
F("potencia-resistor", "Potência dissipada num resistor, a partir da corrente", r`\(P = R i^2\)`, "R: resistência; i: corrente", () => [10 * 9, 10 * 3 * 3]);
F("potencia-resistor-tensao", "Potência dissipada num resistor, a partir da tensão", r`\(P = \dfrac{U^2}{R}\)`, "U: tensão; R: resistência", () => [900 / 10, 30 * (30 / 10)]);
F("energia-eletrica", "Energia consumida por um aparelho", r`\(E = P \Delta t\)`, "P: potência; Δt: tempo ligado", () => [2 * 3, I(() => 2, 0, 3)]);
F("serie", "Resistência equivalente em série", r`\(R_{eq} = R_1 + R_2 + \dots + R_n\)`, "a corrente é a mesma em todos", () => [2 + 3 + 5, (2 * 1 + 3 * 1 + 5 * 1) / 1]);
F("paralelo", "Resistência equivalente em paralelo", r`\(\dfrac{1}{R_{eq}} = \dfrac{1}{R_1} + \dots + \dfrac{1}{R_n}\)`, "a tensão é a mesma em todos", () => [1 / (1 / 6 + 1 / 3), 12 / (12 / 6 + 12 / 3)]);
F("paralelo-dois", "Equivalente de dois resistores em paralelo", r`\(R_{eq} = \dfrac{R_1 R_2}{R_1 + R_2}\)`, "vale só para dois", () => [(6 * 3) / 9, 1 / (1 / 6 + 1 / 3)]);
F("gerador", "Equação do gerador real", r`\(U = \varepsilon - r i\)`, "ε: força eletromotriz; r: resistência interna", () => { const i = 12 / (1 + 5); return [12 - 1 * i, 5 * i]; });
F("receptor", "Equação do receptor", r`\(U = \varepsilon' + r' i\)`, "ε′: força contraeletromotriz; r′: resistência interna", () => { const i = (12 - 6) / 3; return [6 + 1 * i, 12 - 2 * i]; });
F("capacitancia", "Capacitância de um capacitor", r`\(C = \dfrac{Q}{U}\)`, "Q: carga armazenada; U: tensão", () => [6e-6 / 12, 5e-7]);
F("energia-capacitor", "Energia armazenada num capacitor", r`\(E = \dfrac{C U^2}{2}\)`, "C: capacitância; U: tensão", () => [(2e-6 * 100) / 2, I((u) => 2e-6 * u, 0, 10)]);
F("forca-magnetica-carga", "Força magnética sobre uma carga em movimento", r`\(F = |q| v B \sin\theta\)`, "B: campo magnético; θ: ângulo entre v e B", () => { const v = [3 * cos(A), 3 * sin(A)]; return [2 * 3 * 4 * sin(A), abs(2 * (v[0] * 0 - v[1] * 4))]; });
F("forca-magnetica-fio", "Força magnética sobre um fio com corrente", r`\(F = B i L \sin\theta\)`, "L: comprimento do fio no campo; θ: ângulo entre o fio e o campo", () => [0.5 * 2 * 3 * sin(A), I(() => 0.5 * 2 * sin(A), 0, 3)]);
F("fluxo-magnetico", "Fluxo magnético através de uma espira", r`\(\Phi = B A \cos\theta\)`, "θ: ângulo entre B e a normal ao plano da espira", () => [2 * 3 * cos(A), I(() => 2 * cos(A), 0, 3)]);
F("faraday", "Lei de Faraday (fem induzida média)", r`\(\varepsilon = -\dfrac{\Delta\Phi}{\Delta t}\)`, "ΔΦ: variação do fluxo; o sinal é a lei de Lenz", () => [-(8 - 2) / 3, -D((t) => 2 * t + 2, 1)]);

let falhas = 0;
for (const c of L) {
  const [a, b] = c.teste();
  if (!Number.isFinite(a) || !Number.isFinite(b) || abs(a - b) > 2e-3 * Math.max(abs(a), abs(b), 1e-9)) { falhas++; console.log("FALHA", c.k, a, b); }
}
const baralho = {
  id: "formulas", nome: "Fórmulas de exatas", resumo: "Matemática e física, com o que é cada letra.", area: "Matemática e Física",
  amostra: "area-circulo",
  fontes: [{ nome: "Fórmulas e exemplos do Ritfer", licenca: "feito para o Ritfer", em: "2026-12-23" }],
  cartoes: L.map(({ k, a, frente, verso, extra }) => ({ k, a, tipo: "basico", frente: brasil(frente), verso: brasil(verso), extra: brasil(extra) })),
};
writeFileSync(join(import.meta.dirname, "baralho.json"), JSON.stringify(baralho, null, 1) + "\n");
console.log(`${L.length} cartões, ${falhas} exemplos que não batem`);
process.exit(falhas ? 1 : 0);
