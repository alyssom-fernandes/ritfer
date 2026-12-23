// Ritfer: ouvir a fala de um item, em qualquer língua. Toca a gravação do pacote; sem ela, a voz do
// aparelho na mesma língua, nunca em outra. Se não der, a casca do exercício diz por quê (semSom).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { falarEm, tocarArquivo } from "../pratica/audio";
import { semSom } from "../pratica/semSom.svelte";
import { lingua } from "./atual.svelte";
import type { IdLingua } from "./linguas";
import { urlDaFala } from "./som";

/** Toca e resolve quando termina; falso só quando não deu para ouvir de jeito nenhum. */
export async function ouvirFala(chave: string | undefined, texto: string, velocidade = 1, l: IdLingua = lingua.id): Promise<boolean> {
  const url = await urlDaFala(l, chave);
  if ((url && (await tocarArquivo(url, velocidade))) || (await falarEm(l, texto, velocidade))) return true;
  // com chave e sem arquivo, o lote de áudio não chegou; sem chave, só a voz do aparelho serviria
  await semSom.falhou(url, () => ouvirFala(chave, texto, velocidade, l), chave ? (navigator.onLine === false ? "rede" : "arquivo") : "voz");
  return false;
}
