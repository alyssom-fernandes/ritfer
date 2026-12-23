// Ritfer: a imagem com partes escondidas. Cada parte vira um cartão, pelo serviço do próprio Anki (Image Occlusion).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { nucleo } from "../nucleo";
import { escreverPartes, type Parte } from "../partes";
import { cartoesDaNota, type CartaoPrevia, type TipoPrevia } from "./previa";

const CAMPOS = ["Oclusão", "Imagem", "Cabeçalho", "Extra"];
const LADO = "{{#Cabeçalho}}<div>{{Cabeçalho}}</div>{{/Cabeçalho}}<div style=\"display:none\">{{cloze:Oclusão}}</div><div id=\"image-occlusion-container\">{{Imagem}}</div>";
export const TIPO_IMAGEM: TipoPrevia = { campos: CAMPOS, cloze: true, modelos: [{ nome: "Parte", frente: LADO, verso: `${LADO}{{#Extra}}<div>{{Extra}}</div>{{/Extra}}` }],
  css: ".card {\n    font-family: arial;\n    font-size: 20px;\n    text-align: center;\n    color: black;\n    background-color: white;\n}\n" };
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
/** Os cartões da imagem, para a prévia. `dados`: o endereço data: da imagem, que o quadro do cartão aceita. */
export const cartoesDaImagem = (dados: string, partes: Parte[], cabecalho: string, extra: string): CartaoPrevia[] =>
  cartoesDaNota(TIPO_IMAGEM, [escreverPartes(partes.map((p, i) => ({ ...p, n: i + 1 }))), `<img src="${dados}">`, esc(cabecalho), esc(extra)]);

export function emDados(b: Blob): Promise<string> {
  return new Promise((ok, erro) => { const l = new FileReader(); l.onload = () => ok(String(l.result)); l.onerror = () => erro(l.error); l.readAsDataURL(b); });
}
export async function criarDaImagem(o: { nome: string; dados: string; partes: Parte[]; cabecalho: string; extra: string; baralho: string; etiquetas: string[] }) {
  const nome = o.nome.replace(/[^\w.-]+/g, "-").replace(/^\.+/, "") || "imagem.png";
  const mascaras = o.partes.map((p) => ({ forma: p.forma as "rect" | "ellipse" | "polygon", left: p.left, top: p.top, width: p.width, height: p.height, pontos: p.pontos, nome: p.nome }));
  return nucleo.oclusaoCriar({ nome, dados: o.dados.replace(/^data:[^,]*,/, ""), mascaras, cabecalho: o.cabecalho, extra: o.extra, baralho: o.baralho, etiquetas: o.etiquetas });
}
