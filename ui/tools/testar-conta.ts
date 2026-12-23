// Ritfer: testes da conta do dia (ui/src/lib/conta.ts), da lista colada (lista.ts) e das partes de
// um cartão de imagem (partes.ts).
// Sem dependências:  node tools/testar-conta.ts   (em ui; o Node 24 lê TypeScript direto)
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { avisaNovosDemais, contaDoDia, mediaPorDia, type Entrada } from "../src/lib/conta.ts";
import { sequenciaQueAcabou } from "../src/lib/sequencia.ts";
import { lerLista } from "../src/lib/lista.ts";
import { ehImagemComPartes, escreverPartes, lerPartes, mover, proximoNumero, redimensionar } from "../src/lib/partes.ts";

let falhas = 0, total = 0;
function igual(obtido: unknown, esperado: unknown, nome: string) {
  total++;
  if (JSON.stringify(obtido) === JSON.stringify(esperado)) return;
  falhas++;
  console.error(`FALHOU: ${nome}\n  esperado: ${JSON.stringify(esperado)}\n  obtido:   ${JSON.stringify(obtido)}`);
}
const b = (id: number, nome: string, novos: number, aprendizado: number, revisao: number, novos_segurados = 0, revisoes_seguradas = 0) =>
  ({ id, nome, novos, aprendizado, revisao, novos_segurados, revisoes_seguradas });
const base: Entrada = { baralhos: [], atrasados: 0, vencidas: 0, feitasHoje: 0, msHoje: 0, mediaMs: 9000, mediaPorDia: 0, plano: null, diaAnki: 100 };
const prazo = (dias: number, inicio_dia = 100) => ({ modo: "prazo" as const, dias, minutos: 15, inicio_dia });

// 5 atrasados no segundo dia: são 5 para hoje, sem plano e sem oferta
let c = contaDoDia({ ...base, baralhos: [b(1, "Inglês", 0, 0, 5)], atrasados: 5, vencidas: 5, mediaPorDia: 6 });
igual([c.total, c.oferecePlano, c.plano, c.feito], [5, false, null, false], "5 atrasados: tudo hoje, sem oferecer plano");

// 79 atrasados, 30 por dia: tudo hoje, e a oferta
const p79: Entrada = { ...base, baralhos: [b(1, "Inglês", 20, 0, 79)], atrasados: 79, vencidas: 79, mediaPorDia: 30 };
c = contaDoDia(p79);
igual([c.total, c.rever, c.novos, c.oferecePlano], [99, 79, 20, true], "79 atrasados, média 30: 99 hoje, com a oferta");
igual(contaDoDia({ ...p79, mediaPorDia: 40 }).oferecePlano, false, "79 atrasados para quem faz 40 por dia: sem oferta");
igual(contaDoDia({ ...p79, atrasados: 40, vencidas: 40, mediaPorDia: 0 }).oferecePlano, false, "40 atrasados: ainda não");
igual(contaDoDia({ ...p79, atrasados: 41, vencidas: 41, mediaPorDia: 0 }).oferecePlano, true, "41 sem histórico: oferece");
// com o plano de 14 dias: 6 por dia, mais o que vence hoje
c = contaDoDia({ ...p79, vencidas: 82, plano: prazo(14) });
igual([c.rever, c.plano!.fatia, c.plano!.diasRestantes, c.oferecePlano], [9, 6, 14, false], "plano: 3 de hoje mais 6 dos 79");
// no meio do dia a cota não encolhe nem cresce, venham os cartões em que ordem vierem
c = contaDoDia({ ...p79, vencidas: 77, atrasados: 74, plano: prazo(14), atrasadosNoComeco: 79, vencidasNoComeco: 82 });
igual(c.rever, 4, "plano: 5 dos 9 feitos, faltam 4");
c = contaDoDia({ ...p79, baralhos: [b(1, "Inglês", 0, 0, 73)], vencidas: 73, atrasados: 70, plano: prazo(14), atrasadosNoComeco: 79, vencidasNoComeco: 82 });
igual([c.rever, c.feito], [0, true], "plano: cota feita só com atrasados fecha o dia");
c = contaDoDia({ ...p79, baralhos: [b(1, "Inglês", 0, 51, 73)], vencidas: 73, atrasados: 70, plano: prazo(14), atrasadosNoComeco: 79, vencidasNoComeco: 82 });
igual([c.total, c.feito], [51, false], "plano com a cota feita e 51 aprendendo: ainda não está feito");
// a data não foge: um dia depois faltam 13; passado o prazo, é tudo hoje
igual(contaDoDia({ ...p79, plano: prazo(14, 99) }).plano!.diasRestantes, 13, "plano: no segundo dia faltam 13");
igual(contaDoDia({ ...p79, plano: prazo(14, 60) }).rever, 79, "plano vencido: o que sobrou é para hoje");
igual(contaDoDia({ ...p79, plano: { modo: "tudo", dias: 14, minutos: 15 } }).total, 99, "plano desligado: tudo hoje");
// por tempo: 15 min a 9 s são 100 respostas; 3 vencem hoje, sobram 97 para os 79
c = contaDoDia({ ...p79, vencidas: 82, msHoje: 300_000, plano: { modo: "tempo", dias: 14, minutos: 15 } });
igual([c.plano!.faltaMs, c.plano!.falta, c.plano!.diasRestantes], [600_000, 67, 1], "plano por tempo: faltam 10 min");
igual(contaDoDia({ ...p79, vencidas: 279, plano: { modo: "tempo", dias: 14, minutos: 15 } }).plano!.diasRestantes, null, "plano por tempo que não vence nem o dia: sem data");

// 400 atrasados depois de três meses parado: a média é a de antes da parada
const antes = Array.from({ length: 40 }, (_, i) => ({ dias_atras: 90 + i, revisoes: i < 30 ? 50 : 500 }));
igual(mediaPorDia(antes), 50, "média dos últimos 30 dias de estudo, mesmo antigos");
igual(mediaPorDia([{ dias_atras: 0, revisoes: 900 }]), 0, "hoje não entra na média");
const p400: Entrada = { ...base, baralhos: [b(1, "Tudo", 0, 0, 200, 0, 200)], atrasados: 400, vencidas: 400, mediaPorDia: mediaPorDia(antes) };
c = contaDoDia(p400);
igual([c.total, c.revisoesSeguradas, c.oferecePlano], [200, 200, true], "400 atrasados: 200 hoje, 200 segurados pelo limite, com a oferta");
c = contaDoDia({ ...p400, plano: prazo(14) });
igual([c.rever, c.revisoesSeguradas], [29, 0], "400 em 14 dias: 29 hoje, e o resto não é limite");

// 50 novos em dois baralhos, limite de 20 em cada
c = contaDoDia({ ...base, baralhos: [b(1, "Direito", 20, 0, 0, 6), b(2, "Anatomia", 20, 0, 0, 4)] });
igual([c.total, c.novosSegurados, c.baralhos.map((x) => `${x.n} em ${x.nome}`)], [40, 10, ["20 em Direito", "20 em Anatomia"]], "50 novos, limite 20: 40 hoje, 10 esperam, os dois baralhos");
c = contaDoDia({ ...base, baralhos: [b(1, "Direito", 26, 0, 0), b(2, "Anatomia", 24, 0, 0)] });
igual([c.total, c.novosSegurados], [50, 0], "limite liberado: 50, nada esperando");

// 2 aprendendo e mais nada
c = contaDoDia({ ...base, baralhos: [b(1, "Direito", 0, 2, 0)], feitasHoje: 30 });
igual([c.total, c.aprendendo, c.feito], [2, 2, false], "2 aprendendo: o dia não está feito");
// tudo feito
c = contaDoDia({ ...base, baralhos: [b(1, "Direito", 0, 0, 0)], feitasHoje: 30 });
igual([c.total, c.minutos, c.feito], [0, 0, true], "tudo feito");

// o conselho dos novos
igual(avisaNovosDemais({ novos7: 50, antigos7: 0, diasComEstudo: 1, atrasados: 0, mediaPorDia: 0 }), false, "50 novos no primeiro dia: sem bronca");
igual(avisaNovosDemais({ novos7: 90, antigos7: 40, diasComEstudo: 20, atrasados: 60, mediaPorDia: 30 }), true, "novos demais e revisões acumulando: avisa");

// a lista colada
igual(lerLista("fêmur\tcoxa\ntíbia\tcanela\n"), [["fêmur", "coxa"], ["tíbia", "canela"]], "lista com tabulação");
igual(lerLista("Quem julga? ; STF\r\n\r\nQuem sanciona?; Presidente"), [["Quem julga?", "STF"], ["Quem sanciona?", "Presidente"]], "lista com ponto e vírgula");
igual(lerLista("casa - house\nguarda-chuva - umbrella"), [["casa", "house"], ["guarda-chuva", "umbrella"]], "lista com traço: o hífen da palavra não separa");
igual(lerLista("casa – house\nsol — sun"), [["casa", "house"], ["sol", "sun"]], "lista com travessão");
igual(lerLista("A Constituição é a lei maior; as outras a seguem.\nEla tem 250 artigos."), null, "um parágrafo não é lista");
igual(lerLista("uma linha\tsó"), null, "uma linha não é lista");
igual(lerLista("um\tdois\textra\ntrês\tquatro"), [["um", "dois\textra"], ["três", "quatro"]], "o que vem depois do primeiro separador fica na resposta");
igual(lerLista("- maçã\n- pera"), null, "tópicos não são pergunta e resposta");

// as partes de uma imagem, no formato do Anki
const campo = "{{c1::image-occlusion:rect:left=0.1812:top=0.0871:width=0.2:height=0.05:oi=1}}<br>{{c2::image-occlusion:ellipse:left=0.5:top=0.5:rx=0.1:ry=0.05:angle=12:oi=1}}<br>{{c3::image-occlusion:polygon:left=0.1:top=0.7:points=0.1,0.7 0.3,0.7 0.2,0.9:oi=1}}";
const pt = lerPartes(campo)!;
igual(ehImagemComPartes(campo), true, "reconhece o campo de partes");
igual(pt.map((p) => [p.forma, p.n]), [["rect", 1], ["ellipse", 2], ["polygon", 3]], "lê as três formas");
igual(escreverPartes(pt), campo, "escreve de volta igual, com o ângulo");
igual(lerPartes(`${campo}<br>uma anotação`), null, "o que não conhece não se perde: recusa");
igual(escreverPartes([mover(pt[0], 5, 0)]).includes("left=0.8:top=0.0871"), true, "mover não sai da imagem");
igual(redimensionar(pt[0], 2, 0.5812, 0.2871).width.toFixed(2), "0.40", "redimensionar pelo canto");
igual(mover(pt[2], 0.1, 0).pontos!.map((p) => p[0].toFixed(1)), ["0.2", "0.4", "0.3"], "o polígono anda inteiro");
const comNome = escreverPartes([{ ...pt[0], nome: "Aorta: arco \\ ramo" }]);
igual(comNome.endsWith(":oi=1:text=Aorta\\: arco \\\\ ramo}}"), true, "o nome da parte vai escapado, como no editor do Anki");
igual(lerPartes(comNome)![0].nome, "Aorta: arco \\ ramo", "e volta como foi escrito");
igual(lerPartes(comNome)![0].resto, [["oi", "1"]], "sem ficar também no que não se conhece");
igual(lerPartes("{{c0::image-occlusion:text:left=0.1:top=0.1:text=oi}}")![0].nome, undefined, "o texto solto do Anki não é nome de parte");
igual(proximoNumero([pt[0]], [1, 2, 3]), 4, "parte nova não herda o histórico de uma apagada");

// a sequência que acabou, dita na volta
const seguidos = (n: number, ate: number) => new Set(Array.from({ length: n }, (_, i) => ate - i));
igual(sequenciaQueAcabou({ hoje: 505, estudados: seguidos(102, 500) }), { dias: 102, ultimo: 500 }, "102 dias e quatro parados: diz quantos foram");
igual(sequenciaQueAcabou({ hoje: 503, estudados: seguidos(102, 500) }), null, "com folgas, dois dias parados não acabam com ela");
igual(sequenciaQueAcabou({ hoje: 505, estudados: new Set([...seguidos(102, 500), 505]) }), { dias: 102, ultimo: 500 }, "vale também depois de estudar na volta");
igual(sequenciaQueAcabou({ hoje: 510, estudados: seguidos(4, 500) }), null, "quatro dias: nada a dizer");
igual(sequenciaQueAcabou({ hoje: 510, estudados: new Set() }), null, "sem estudo nenhum");

console.log(`${total - falhas} de ${total} casos ok`);
process.exitCode = falhas ? 1 : 0;
