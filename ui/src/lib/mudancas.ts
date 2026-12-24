// Ritfer: o que é só leitura no contrato do núcleo, e quantas mudanças a coleção e a prática já tiveram desde que o
// app abriu. Quem guarda uma tela pronta (o Hoje, o Progresso) compara o número e sabe se ela ainda vale; o PWA
// (lib/wasm.ts) usa a mesma lista para saber o que precisa ir para o IndexedDB.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

/** Os pedidos que só leem. O que não está aqui conta como mudança, por garantia. */
export const SO_LEEM = new Set([
  "estado", "baralhos", "fila", "historico", "resumo", "config_ler", "saude",
  "backups", "historico_sync", "estado_sync", "estado_midia", "notas_estudo", "marcas_ler", "fila_escuta", "relatorios",
  "buscar", "comparar", "nota_ler", "calibracao", "tts_tipos", "tts_candidatos", "guardadas",
  // partes de importação vão para /tmp, fora do IndexedDB; metadados e opções só leem
  "importar_parte", "importar_descartar", "csv_metadados", "novo_cartao_opcoes", "opcoes_ler",
  // consultas, e exportações, que vão para /tmp
  "desfazer_estado", "linhas", "cartao_info", "nota_repetida", "csv_preparar", "exportar", "exportado_ler", "exportado_apagar",
  "verificar_midia", "cartoes_vazios", "tipo_ler", "tipo_previa", "tipo_troca_ler", "backup_pratica_ler",
  "tipos_ler", "prontos_tem", "prova_contas", "plano_novos",
]);

/** As leituras que várias telas pedem ao mesmo tempo: iguais e ainda sem resposta, viram uma só (lib/nucleo.ts). */
export const REPARTE = new Set(["resumo", "historico", "baralhos", "config_ler", "buscar", "relatorios", "notas_estudo", "marcas_ler", "opcoes_ler", "prova_contas", "tipos_ler"]);

export const colecao = {
  /** cresce no começo e no fim de cada mudança: uma leitura feita no meio dela também não vale */
  mudancas: 0,
  /** o último baralho escolhido nesta abertura */
  atual: null as number | null,
};
