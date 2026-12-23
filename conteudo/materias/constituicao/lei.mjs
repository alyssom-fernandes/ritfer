// Ritfer: lê a página de uma lei (Câmara dos Deputados, texto atualizado) e separa artigo por artigo.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import {readFileSync} from "node:fs";
export const limpa=(t)=>t.replace(/\s*\((?=[^()]*(?:\([^()]*\))?[^()]*(?:Emenda|Vide|ADI|Lei nº|DOU|Medida Provisória|ADC|ADPF|Resolução))(?:[^()]|\([^()]*\))*\)/g,"").replace(/\s+/g," ").trim();
export function artigos(txt,fim){const L=readFileSync(txt,"utf8").split("\n");const A=new Map();let art=null,par="",inc="";for(let l of L){if(fim&&l.startsWith(fim))break;l=limpa(l);let m;
if(m=/^Art\. ?(\d+)(?:[º°o])?(?:-([A-Z]))?\.? (.*)/.exec(l)){art=(m[1]+(m[2]?"-"+m[2]:""));par="";inc="";if(!A.has(art))A.set(art,new Map());A.get(art).set("caput",m[3]);continue}
if(!art)continue;const d=A.get(art);
if(/^(TÍTULO|CAPÍTULO|Seção|SEÇÃO|Subseção|SUBSEÇÃO)\b/.test(l))continue;
if(m=/^§ ?(\d+)[º°o]?(?:-([A-Z]))?\.? (.*)/.exec(l)){par="§"+m[1]+(m[2]?"-"+m[2]:"");inc="";d.set(par,m[3]);continue}
if(m=/^Parágrafo único\.? ?(.*)/.exec(l)){par="pu";inc="";d.set(par,m[1]);continue}
if(m=/^([IVXL]+(?:-[A-Z])?) ?[-–—] ?(.*)/.exec(l)){inc=(par?par+".":"")+m[1];d.set(inc,m[2]);continue}
if(m=/^([a-z])\) ?(.*)/.exec(l)){d.set((inc||par||"caput")+"."+m[1],m[2]);continue}
}return A}
