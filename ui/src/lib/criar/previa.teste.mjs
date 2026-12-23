// Ritfer: a prévia do cartão que ainda não existe.   node ui/src/lib/criar/previa.teste.mjs
// Com o núcleo de teste no ar, compara também com o que ele desenha:  RITFER=http://127.0.0.1:27801 node …
// (só leitura: usa notas que já existem lá)
// Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later
import "../../../tools/ts-no-node.mjs";
const { cartoesDaNota, lacunas, numerosDeLacuna, tipoPadrao } = await import("./previa.ts");
let falhas = 0, feitos = 0;
const igual = (tem, quer, oque) => { feitos++; if (JSON.stringify(tem) !== JSON.stringify(quer)) { falhas++; console.log(`FALHOU ${oque}\n   tem   ${JSON.stringify(tem)}\n   quer  ${JSON.stringify(quer)}`); } };
const curto = (t) => t.replace(/\s+/g, " ").trim();
const fv = (l) => l.map((c) => [curto(c.frente), curto(c.verso)]);

const basico = tipoPadrao(0, ["Frente", "Verso"]);
igual(fv(cartoesDaNota(basico, ["fêmur", "osso da coxa"])), [["fêmur", "fêmur <hr id=answer> osso da coxa"]], "frente e verso");
igual(cartoesDaNota(basico, ["", ""]).length, 1, "vazio ainda mostra um cartão");
igual(fv(cartoesDaNota(tipoPadrao(1, ["Frente", "Verso"]), ["a", "b"])).map((x) => x[0]), ["a", "b"], "com o invertido, dois");
igual(cartoesDaNota(tipoPadrao(1, ["Frente", "Verso"]), ["a", ""]).length, 1, "sem verso, o invertido não nasce");
const opcional = tipoPadrao(2, ["Frente", "Verso", "Inverter"]);
igual([cartoesDaNota(opcional, ["a", "b", ""]).length, cartoesDaNota(opcional, ["a", "b", "y"]).length], [1, 2], "invertido opcional");
const digita = cartoesDaNota(tipoPadrao(3, ["Frente", "Verso"]), ["Capital do Peru?", "<b>Lima</b>"])[0];
igual([digita.digitar, curto(digita.frente), curto(digita.verso)], [true, "Capital do Peru?", 'Capital do Peru? <hr id=answer> <code id="typeans">Lima</code>'], "digitar a resposta");
const lac = tipoPadrao(4, ["Texto", "Extra"]);
const duas = cartoesDaNota(lac, ["Entre {{c1::1831}} e {{c2::1840::ano}}", "Regência"]);
igual(duas.map((c) => c.ord), [1, 2], "uma lacuna, um cartão");
igual(curto(duas[0].frente), 'Entre <span class="cloze" data-ordinal="1">[...]</span> e <span class="cloze-inactive" data-ordinal="2">1840</span>', "a outra lacuna fica à vista");
igual(/\[ano\]/.test(duas[1].frente), true, "a dica no lugar das reticências");
igual(curto(duas[0].verso).endsWith("Regência"), true, "o extra no verso");
igual(numerosDeLacuna("{{c1::a {{c2::b}} c}} {{c1::d}}"), [1, 2], "lacuna dentro de lacuna");
igual(lacunas("x {{c1::y", () => "?"), "x {{c1::y", "lacuna sem fim fica como está");
const proprio = { campos: ["Frase", "Pista"], cloze: false, css: "", modelos: [{ nome: "1", frente: "{{Frase}}{{^Pista}}<i>sem pista</i>{{/Pista}}{{#Pista}}{{hint:Pista}}{{/Pista}}", verso: "{{text:Frase}}" }] };
igual(fv(cartoesDaNota(proprio, ["<b>oi</b>", ""])), [["<b>oi</b><i>sem pista</i>", "oi"]], "condição e filtro de texto");
igual(/<details>/.test(cartoesDaNota(proprio, ["oi", "olá"])[0].frente), true, "dica que abre");
const parte = cartoesDaNota({ ...lac, modelos: [{ nome: "p", frente: "{{cloze:Texto}}", verso: "{{cloze:Texto}}" }] }, ["{{c1::image-occlusion:rect:left=.1:top=.2:width=.3:height=.1:oi=1}}"])[0];
igual([/class="cloze"/.test(parte.frente), /data-occludeinactive="1"/.test(parte.frente), /cloze-highlight/.test(parte.verso)], [true, true, true], "parte de imagem");

if (process.env.RITFER) {
  const pedir = async (p) => (await fetch(`${process.env.RITFER}/ritfer`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(p) })).json();
  const { tipos } = await pedir({ m: "novo_cartao_opcoes" });
  let comparadas = 0;
  for (const t of tipos.filter((x) => x.notas && !x.oclusao)) {
    const tipo = await pedir({ m: "tipo_ler", tipo_id: t.id });
    const previa = { campos: tipo.campos.map((c) => c.nome), cloze: tipo.cloze, css: tipo.css, modelos: tipo.modelos };
    const achados = await pedir({ m: "buscar", busca: `mid:${t.id}`, limite: 12 });
    for (const c of achados.itens ?? []) {
      const nota = await pedir({ m: "nota_ler", card_id: c.id });
      if (!nota.campos) continue;
      const ordem = c.ord ?? 0, modelo = tipo.modelos[tipo.cloze ? 0 : ordem];
      const r = await pedir({ m: "tipo_previa", tipo_id: t.id, ord: ordem, frente: modelo.frente, verso: modelo.verso, css: tipo.css, note_id: nota.note_id });
      if (!r?.frente) continue;
      const valores = nota.campos.map((x) => (typeof x === "string" ? x : x.valor)), meu = cartoesDaNota(previa, valores).find((x) => (tipo.cloze ? x.ord === ordem + 1 : x.ord === ordem)) ?? cartoesDaNota(previa, valores)[0];
      // o editor de tipos do núcleo escreve "(Campo)" no lugar do campo vazio, e guarda a resposta da lacuna num atributo que não se vê
      const visto = (h) => curto(tipo.campos.reduce((t, k, i) => (valores[i] ? t : t.replaceAll(`(${k.nome})`, "")), h.replace(/ data-cloze="[^"]*"/g, "").replace(/\[\[type:[^\]]*\]\]/g, "")));
      // o lugar da resposta digitada sai do núcleo como [[type:Campo]], e é o app que o troca; aqui a prévia já o trocou
      const semDigitada = (h) => curto(h.replace(/<code id="typeans">[\s\S]*?<\/code>/g, ""));
      igual(semDigitada(meu.frente), visto(r.frente), `${t.nome}: frente igual à do núcleo`);
      igual(semDigitada(meu.verso), visto(r.verso), `${t.nome}: verso igual ao do núcleo`);
      comparadas++;
    }
  }
  console.log(`${comparadas} notas comparadas com o núcleo`);
}
console.log(falhas ? `${falhas} de ${feitos} falharam` : `${feitos} itens ok`);
process.exitCode = falhas ? 1 : 0;
