// Ritfer: planejador de atraso (escopo 6 e 17.2).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Todo dia o plano monta (ou reconstrói) um baralho filtrado "Recuperação" com a
// cota do dia, em ordem de menor chance de lembrar, com reagendamento ligado. É o
// método do manual do Anki ("Catching Up"). O planejador não mexe no preset dos
// baralhos, que o Anki do computador também usa: o que o Anki enxerga é o baralho
// filtrado, o baralho atual (curDeck) e as chaves "ritfer:*" (ver o teste
// oraculo/plano_limpo.py). Cartões que já estão noutro filtrado ficam de fora
// (17.13), e a tela avisa quantos são. Quando o acúmulo zera, o filtrado some.

use anki_proto::collection::OpChanges;
use anki_proto::collection::OpChangesWithCount;
use anki_proto::collection::OpChangesWithId;
use anki_proto::decks::deck::filtered::search_term::Order;
use anki_proto::decks::deck::filtered::SearchTerm;
use anki_proto::decks::DeckId;
use anki_proto::decks::DeckIds;
use anki_proto::decks::FilteredDeckForUpdate;
use anki_proto::generic;
use serde_json::json;
use serde_json::Value;

use crate::Nucleo;
use crate::Result;
use crate::DECKS;

pub const NOME_RECUPERACAO: &str = "Recuperação";
const BUSCA: &str = "is:due -is:suspended -is:buried -deck:filtered";

impl Nucleo {
    fn id_recuperacao(&self) -> i64 {
        let r: Result<DeckId> = self.ponte.chamar(
            DECKS,
            "get_deck_id_by_name",
            &generic::String { val: NOME_RECUPERACAO.into() },
        );
        r.map(|d| d.did).unwrap_or(0)
    }

    /// Monta o filtrado com até `cota` cartões e o torna o baralho atual.
    pub(crate) fn plano_aplicar(&mut self, p: &Value) -> Result<Value> {
        let cota = p["cota"].as_u64().unwrap_or(0).min(9999) as u32;
        let fora = self.contar(BUSCA)?;
        if fora == 0 && self.contar(&format!("\"deck:{NOME_RECUPERACAO}\""))? == 0 {
            self.plano_encerrar()?;
            return Ok(json!({ "encerrado": true, "motivo": "acúmulo zerado" }));
        }
        let existente = self.id_recuperacao();
        let mut f: FilteredDeckForUpdate = self.ponte.chamar(
            DECKS,
            "get_or_create_filtered_deck",
            &DeckId { did: existente },
        )?;
        f.name = NOME_RECUPERACAO.into();
        f.allow_empty = true;
        let mut cfg = f.config.unwrap_or_default();
        cfg.reschedule = true;
        cfg.search_terms = vec![SearchTerm {
            search: BUSCA.into(),
            limit: cota.max(1),
            order: Order::RetrievabilityAscending as i32,
        }];
        f.config = Some(cfg);
        let r: OpChangesWithId = self.ponte.chamar(DECKS, "add_or_update_filtered_deck", &f)?;
        let _: OpChanges = self.ponte.chamar(DECKS, "set_current_deck", &DeckId { did: r.id })?;
        let no_filtrado = self.contar(&format!("\"deck:{NOME_RECUPERACAO}\""))?;
        let em_outros = self.contar("is:due -is:suspended -is:buried deck:filtered")? - no_filtrado;
        Ok(json!({
            "deck_id": r.id,
            "nome": NOME_RECUPERACAO,
            "cartoes": no_filtrado,
            "em_outros_filtrados": em_outros,
        }))
    }

    /// Apaga o filtrado (os cartões voltam aos baralhos de origem, como no Anki).
    pub(crate) fn plano_encerrar(&mut self) -> Result<Value> {
        let did = self.id_recuperacao();
        if did == 0 {
            return Ok(json!({ "ok": true, "havia": false }));
        }
        let _: OpChangesWithCount =
            self.ponte.chamar(DECKS, "remove_decks", &DeckIds { dids: vec![did] })?;
        Ok(json!({ "ok": true, "havia": true }))
    }
}
