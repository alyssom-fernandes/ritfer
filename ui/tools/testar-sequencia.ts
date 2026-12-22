// Ritfer: testes da regra da sequência (ui/src/lib/sequencia.ts). Sem dependências:
//   node tools/testar-sequencia.ts      (em ui; o Node 24 lê TypeScript direto)
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { calcularSequencia, MAX_FOLGAS, proximosMarcos, tituloDe } from "../src/lib/sequencia.ts";

let falhas = 0, total = 0;
function igual(obtido: unknown, esperado: unknown, nome: string) {
  total++;
  if (JSON.stringify(obtido) !== JSON.stringify(esperado)) {
    falhas++;
    console.error(`FALHOU: ${nome}\n  esperado: ${JSON.stringify(esperado)}\n  obtido:   ${JSON.stringify(obtido)}`);
  }
}

const HOJE = 5000;
/** dias a partir de uma linha: "x" estudou, "." não estudou; o último caractere é hoje */
function dias(linha: string): Set<number> {
  const s = new Set<number>();
  [...linha].forEach((c, i) => { if (c === "x") s.add(HOJE - (linha.length - 1 - i)); });
  return s;
}
const seq = (linha: string, descanso?: (d: number) => boolean) => calcularSequencia({ hoje: HOJE, estudados: dias(linha), descanso });

{
  const s = seq(".");
  igual([s.dias, s.hojeFeito, s.recorde, s.total, s.estados.get(HOJE)], [0, false, 0, 0, "hoje"], "sem estudo nenhum");
}
{
  const s = seq("xxxxxxxxxx");
  igual([s.dias, s.folgas, s.recorde, s.total, s.hojeFeito], [10, 1, 10, 10, true], "dez dias seguidos guardam uma folga");
}
{
  const s = seq("xxxxxxxxxxxxxxxxxxxxx");
  igual([s.dias, s.folgas], [21, MAX_FOLGAS], "as folgas param em duas");
}
{
  const s = seq("xxxxxxx.x");
  igual([s.dias, s.folgas, s.guardados, s.estados.get(HOJE - 1)], [8, 0, 1, "folga"], "um dia sem estudo gasta a folga e a sequência segue");
}
{
  const s = seq("xxx.x");
  igual([s.dias, s.guardados, s.estados.get(HOJE - 1), s.espera, s.voltaEm], [4, 1, "volta", false, 30], "sem folga, voltar no dia seguinte guarda o dia");
}
{
  const s = seq("xxx.xxx.x");
  igual([s.dias, s.estados.get(HOJE - 1), s.recorde], [1, "parado", 6], "a volta vale uma vez a cada 30 dias");
}
{
  const s = seq("xxx..x");
  igual([s.dias, s.recorde, s.total, s.estados.get(HOJE - 2), s.estados.get(HOJE - 1)], [1, 3, 4, "parado", "parado"], "dois dias seguidos sem estudo recomeçam, o recorde fica");
}
{
  const s = seq("xxxxx.");
  igual([s.dias, s.hojeFeito, s.espera, s.estados.get(HOJE)], [5, false, false, "hoje"], "hoje sem estudo ainda não é falta");
}
{
  const s = seq("xxxxx..");
  igual([s.dias, s.espera, s.estados.get(HOJE - 1)], [5, true, "espera"], "ontem sem estudo espera a volta");
}
{
  // domingo (HOJE - 1) é descanso; os outros dias tiveram estudo
  const s = seq("xxxxxx.x", (d) => d === HOJE - 1);
  igual([s.dias, s.folgas, s.guardados, s.estados.get(HOJE - 1)], [7, 1, 0, "descanso"], "o descanso não conta nem quebra");
}
{
  // faltou anteontem, ontem foi descanso, hoje voltou: a volta atravessa o descanso
  const s = seq("xxx..x", (d) => d === HOJE - 1);
  igual([s.dias, s.estados.get(HOJE - 2), s.estados.get(HOJE - 1)], [4, "volta", "descanso"], "a volta espera o descanso passar");
}
{
  const s = seq("x".repeat(400));
  igual([s.dias, s.recorde, s.total], [400, 400, 400], "a sequência passa de 365 dias");
}
{
  const s = seq("x".repeat(30) + ".." + "x".repeat(7));
  const m = s.marcos.filter((x) => x.tipo === "sequencia").map((x) => [x.n, HOJE - x.dia]);
  igual(m, [[3, 36], [7, 32], [14, 25], [30, 9]], "marcos da sequência só na primeira vez");
}
{
  const linha = ("x".repeat(9) + "..").repeat(10) + "x".repeat(10);
  const s = seq(linha);
  const m = s.marcos.filter((x) => x.tipo === "total").map((x) => x.n);
  igual([m, s.total], [[100], 100], "marco de 100 dias estudados no total, com pausas no meio");
}
igual(proximosMarcos(47), [50, 100, 180], "os próximos marcos acima de 47");
igual(proximosMarcos(0), [7, 14, 30], "os primeiros marcos");
igual(tituloDe(0), { atual: null, proximo: { nome: "Faísca", dias: 3 } }, "sem título antes dos 3 dias");
igual(tituloDe(3).atual, "Faísca", "o primeiro título no 3º dia");
igual(tituloDe(200), { atual: "Farol", proximo: { nome: "Sol", dias: 365 } }, "o título do recorde de 200 e o próximo");
igual(tituloDe(1000), { atual: "Constelação", proximo: null }, "o último título, sem próximo");

console.log(falhas ? `${falhas} de ${total} testes falharam` : `${total} de ${total} testes passaram`);
process.exit(falhas ? 1 : 0);
