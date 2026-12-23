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
//
// O filtrado é achado pelo id guardado em "ritfer:recuperacao", e só vale se ainda for um
// filtrado: "Recuperação" é palavra comum, e um baralho comum com esse nome nunca é
// reconstruído nem apagado (01-B2). Se o nome estiver ocupado, o Anki cria "Recuperação+".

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

use crate::agora_ms;
use crate::Nucleo;
use crate::Result;
use crate::DECKS;

pub const NOME_RECUPERACAO: &str = "Recuperação";
const CHAVE: &str = "ritfer:recuperacao";
const BUSCA: &str = "is:due -is:suspended -is:buried -deck:filtered";

/// Soma os emprestados `e` (origem, novos, aprendizado, revisão, total) no baralho de origem e em
/// quem está acima dele. Devolve se a origem está nesta lista.
fn somar_na_origem(lista: &mut [Value], e: &[Value]) -> bool {
    for b in lista {
        let aqui = b["id"] == e[0] || b["filhos"].as_array_mut().is_some_and(|f| somar_na_origem(f, e));
        if aqui {
            for (campo, v) in ["novos", "aprendizado", "revisao", "total"].iter().zip(&e[1..]) {
                b[*campo] = json!(b[*campo].as_i64().unwrap_or(0) + v.as_i64().unwrap_or(0));
            }
            return true;
        }
    }
    false
}

impl Nucleo {
    /// O id do baralho, se ele existir e for filtrado; senão 0.
    pub(crate) fn se_filtrado(&self, did: i64) -> i64 {
        if did == 0 {
            return 0;
        }
        let r: Result<anki_proto::decks::Deck> = self.ponte.chamar(DECKS, "get_deck", &DeckId { did });
        match r {
            Ok(d) if matches!(d.kind, Some(anki_proto::decks::deck::Kind::Filtered(_))) => d.id,
            _ => 0,
        }
    }

    /// O filtrado do plano: pelo id guardado; nas coleções de antes da chave, pelo nome.
    fn id_recuperacao(&self) -> i64 {
        let guardado = self.ler_config(CHAVE).ok().and_then(|v| v["did"].as_i64()).unwrap_or(0);
        let did = self.se_filtrado(guardado);
        if did != 0 {
            return did;
        }
        let r: Result<DeckId> = self.ponte.chamar(
            DECKS,
            "get_deck_id_by_name",
            &generic::String { val: NOME_RECUPERACAO.into() },
        );
        self.se_filtrado(r.map(|d| d.did).unwrap_or(0))
    }

    pub(crate) fn contar_no(&self, did: i64) -> Result<usize> {
        if did == 0 {
            return Ok(0);
        }
        self.contar(&format!("did:{did}"))
    }

    /// Monta o filtrado com até `cota` cartões e o torna o baralho atual.
    pub(crate) fn plano_aplicar(&mut self, p: &Value) -> Result<Value> {
        self.em_um_passo("Montar o plano", |n| n.montar_plano(p))
    }

    fn montar_plano(&self, p: &Value) -> Result<Value> {
        let cota = p["cota"].as_u64().unwrap_or(0).min(9999) as u32;
        let fora = self.contar(BUSCA)?;
        let existente = self.id_recuperacao();
        if fora == 0 && self.contar_no(existente)? == 0 {
            self.plano_encerrar()?;
            return Ok(json!({ "encerrado": true, "motivo": "acúmulo zerado" }));
        }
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
        if r.id != existente {
            self.gravar_config(CHAVE, &json!({ "did": r.id, "mtime": agora_ms() }))?;
        }
        let _: OpChanges = self.ponte.chamar(DECKS, "set_current_deck", &DeckId { did: r.id })?;
        let nome = self
            .ponte
            .chamar::<anki_proto::decks::Deck>(DECKS, "get_deck", &DeckId { did: r.id })
            .map(|d| d.name)
            .unwrap_or_else(|_| NOME_RECUPERACAO.into());
        let no_filtrado = self.contar_no(r.id)?;
        let em_outros = self.contar("is:due -is:suspended -is:buried deck:filtered")?.saturating_sub(no_filtrado);
        Ok(json!({
            "deck_id": r.id,
            "nome": nome,
            "cartoes": no_filtrado,
            "em_outros_filtrados": em_outros,
        }))
    }

    /// Apaga o filtrado (os cartões voltam aos baralhos de origem, como no Anki). Um
    /// baralho comum com o mesmo nome nunca é apagado.
    pub(crate) fn plano_encerrar(&self) -> Result<Value> {
        let did = self.id_recuperacao();
        if did == 0 {
            return Ok(json!({ "ok": true, "havia": false }));
        }
        let _: OpChangesWithCount = self.em_um_passo("Encerrar o plano", |n| {
            n.ponte.chamar(DECKS, "remove_decks", &DeckIds { dids: vec![did] })
        })?;
        Ok(json!({ "ok": true, "havia": true }))
    }

    /// A lista de baralhos sem o filtrado do plano nem a fatia da revisão final: eles são um meio, não
    /// um baralho da pessoa. Os cartões emprestados a eles voltam a contar no baralho de origem e nos
    /// pais dele (H10).
    pub(crate) fn sem_o_plano(&self, mut lista: Vec<Value>) -> Result<Vec<Value>> {
        for did in [self.id_recuperacao(), self.fatia_da_prova()] {
            if did != 0 {
                self.devolver_a_conta(did, &mut lista)?;
            }
        }
        Ok(lista)
    }

    fn devolver_a_conta(&self, did: i64, lista: &mut Vec<Value>) -> Result<()> {
        lista.retain(|b| b["id"].as_i64() != Some(did));
        let hoje: anki_proto::scheduler::SchedTimingTodayResponse =
            self.ponte.chamar(crate::SCHED, "sched_timing_today", &generic::Empty {})?;
        // o mesmo corte da árvore do Anki: o aprendizado que vence dentro do "aprender antes"
        let corte = agora_ms() / 1000 + self.ler_config("collapseTime")?.as_i64().unwrap_or(1200);
        // na prévia (sem reagendar), a data de verdade está em `odue`; no plano, o vencido já é a fila
        let emprestados = self.ponte.consultar(
            "select odid, sum(queue = 0), sum((queue = 1 and due < ?2) or (queue = 3 and due <= ?1)),
                    sum((queue = 2 and due <= ?1 and (odue = 0 or odue <= ?1)) or (queue = 4 and odue <= ?1)), count()
             from cards where did = ?3 and odid != 0 group by odid",
            json!([hoje.days_elapsed, corte, did]),
        )?;
        for e in &emprestados {
            somar_na_origem(lista, e);
        }
        Ok(())
    }
}
