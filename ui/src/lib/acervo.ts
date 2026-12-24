// Ritfer: de onde vêm os arquivos grandes (/pacotes/ das línguas e /baralhos/ prontos). No navegador, do próprio
// endereço do app. No app do Windows eles não cabem dentro do programa: ficam na pasta `acervo`, ao lado dele, e a
// casca os entrega pelo protocolo `acervo` (casca/tauri/src/main.rs).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
const RAIZ = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window ? "http://acervo.localhost" : "";
/** o endereço para buscar; a chave no cache do aparelho continua sendo o caminho */
export const doAcervo = (caminho: string) => (/^\/(pacotes|baralhos)\//.test(caminho) ? RAIZ + caminho : caminho);
