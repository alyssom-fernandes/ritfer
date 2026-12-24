// Ritfer: node conteudo/ferramentas/inteiras-ja.teste.mjs
// Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later
import { inteirasDe } from "./inteiras-ja.mjs";
let ruins = 0;
const casos = { "思っ": "思う", "行っ": "行く", "待っ": "待つ", "帰っ": "帰る", "続け": "続ける", "読ん": "読む", "呼ん": "呼ぶ", "死ん": "死ぬ", "聞い": "聞く", "良かっ": "良い", "長く": "長い", "言わ": "言う", "使え": "使う", "行こ": "行く", "残し": "残す", "作ら": "作る" };
for (const [w, d] of Object.entries(casos)) if (!inteirasDe(w).includes(d)) { ruins++; console.log(`ERRADO ${w}: ${inteirasDe(w)}`); }
// palavra que falta continua faltando: nada disto existe
for (const w of ["twitter", "スマ"]) if (inteirasDe(w).some((x) => x === w)) { ruins++; console.log("ERRADO " + w); }
console.log(ruins ? `${ruins} erradas` : `${Object.keys(casos).length + 2} casos certos`);
process.exit(ruins ? 1 : 0);
