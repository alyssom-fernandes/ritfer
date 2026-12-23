// Ritfer: conferir a coleção: banco, mídia e cartões vazios (onda 2, C1).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// O "Verificar banco de dados", o "Verificar mídia" e o "Cartões vazios" do Anki, pelos serviços
// dele. Antes de consertar o banco, um backup. Mídia só vai para a lixeira se uma verificação feita
// na hora disser que ninguém usa; esvaziar a lixeira é outro pedido.

use std::collections::HashSet;

use anki_proto::card_rendering::EmptyCardsReport;
use anki_proto::collection::CheckDatabaseResponse;
use anki_proto::collection::OpChangesWithCount;
use anki_proto::media::CheckMediaResponse;
use anki_proto::media::TrashMediaFilesRequest;

use super::cartoes::CARDS;
use super::paridade::ids;
use super::*;

const MEDIA: &str = "BackendMediaService";

impl Nucleo {
    /// `{"m": "verificar_banco"}`: `{ok, problemas, backup}`.
    pub(crate) fn verificar_banco(&mut self) -> Result<Value> {
        let backup = self
            .criar_backup("antes-de-verificar")
            .map_err(|e| anyhow!("o backup falhou, e nada foi verificado: {e:#}"))?;
        let r: CheckDatabaseResponse = self.ponte.chamar(COL, "check_database", &Empty {})?;
        Ok(json!({ "ok": true, "problemas": r.problems, "backup": backup["nome"] }))
    }

    fn conferir_midia(&self) -> Result<CheckMediaResponse> {
        self.ponte.chamar(MEDIA, "check_media", &Empty {})
    }

    /// `{"m": "verificar_midia"}`: `{faltando, notas_faltando, sem_uso, tem_lixeira}`.
    pub(crate) fn verificar_midia(&self) -> Result<Value> {
        let r = self.conferir_midia()?;
        Ok(json!({
            "faltando": r.missing,
            "notas_faltando": r.missing_media_notes,
            "sem_uso": r.unused,
            "tem_lixeira": r.have_trash,
        }))
    }

    /// `{"m": "midia_lixeira", "nomes"}`: `{ok, arquivos}`.
    pub(crate) fn midia_lixeira(&self, p: &Value) -> Result<Value> {
        let nomes = p["nomes"].as_array().ok_or_else(|| anyhow!("falta nomes"))?;
        let sem_uso: HashSet<String> = self.conferir_midia()?.unused.into_iter().collect();
        let fnames: Vec<String> =
            nomes.iter().filter_map(Value::as_str).filter(|n| sem_uso.contains(*n)).map(str::to_string).collect();
        let arquivos = fnames.len();
        if arquivos > 0 {
            let _: Empty = self.ponte.chamar(MEDIA, "trash_media_files", &TrashMediaFilesRequest { fnames })?;
        }
        Ok(json!({ "ok": true, "arquivos": arquivos }))
    }

    /// `{"m": "midia_lixeira_esvaziar"}` e `{"m": "midia_lixeira_restaurar"}`.
    pub(crate) fn lixeira(&self, metodo: &str) -> Result<Value> {
        let _: Empty = self.ponte.chamar(MEDIA, metodo, &Empty {})?;
        Ok(json!({ "ok": true }))
    }

    fn vazios(&self) -> Result<EmptyCardsReport> {
        self.ponte.chamar(RENDER, "get_empty_cards", &Empty {})
    }

    /// `{"m": "cartoes_vazios"}`: `{cartoes, notas: [{note_id, card_ids, apaga_nota, texto}]}`.
    pub(crate) fn cartoes_vazios(&self) -> Result<Value> {
        let r = self.vazios()?;
        let mut notas = Vec::new();
        for n in &r.notes {
            let campos = self.ponte.consultar("select flds from notes where id = ?", json!([n.note_id]))?;
            notas.push(json!({
                "note_id": n.note_id,
                "card_ids": n.card_ids,
                "apaga_nota": n.will_delete_note,
                "texto": campos.first().map(|l| relatorios::campo0(&l[0])).unwrap_or_default(),
            }));
        }
        Ok(json!({ "cartoes": r.notes.iter().map(|n| n.card_ids.len()).sum::<usize>(), "notas": notas }))
    }

    /// `{"m": "cartoes_vazios_excluir", "card_ids"}`: só os que continuam vazios agora.
    pub(crate) fn cartoes_vazios_excluir(&self, p: &Value) -> Result<Value> {
        let pedidos: HashSet<i64> = ids(p, "card_ids").ok_or_else(|| anyhow!("falta card_ids"))?.into_iter().collect();
        let card_ids: Vec<i64> =
            self.vazios()?.notes.into_iter().flat_map(|n| n.card_ids).filter(|c| pedidos.contains(c)).collect();
        if card_ids.is_empty() {
            return Ok(json!({ "ok": true, "cartoes": 0 }));
        }
        let r: OpChangesWithCount =
            self.ponte.chamar(CARDS, "remove_cards", &anki_proto::cards::RemoveCardsRequest { card_ids })?;
        Ok(json!({ "ok": true, "cartoes": r.count }))
    }
}
