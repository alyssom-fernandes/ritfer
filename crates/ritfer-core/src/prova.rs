// Ritfer: a prova com data (pedido de 22/12/2026, seção 8).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Até a reta final nada muda no estudo: o agendamento do Anki segue, e a tela só diz quantos
// cartões novos por dia faltam para ver tudo a tempo. Nos últimos dias, tudo o que a pessoa já
// viu passa por uma revisão geral, uma fatia por dia, num baralho filtrado com o reagendamento
// DESLIGADO (a prévia do Anki): o FSRS ignora essas respostas e nenhuma data muda.
//
// O filtrado só existe durante a sessão. Ele nasce ao começar a fatia do dia e some ao sair dela,
// ao escolher outro baralho, ao abrir a coleção e antes de sincronizar, para que nenhum cartão
// fique emprestado (emprestado, ele não apareceria no estudo comum). O que já foi respondido nesta
// reta não volta na fatia seguinte: quem diz é o histórico (`rated:N`), e não uma lista nossa.

use anki_proto::collection::OpChangesWithCount;
use anki_proto::collection::OpChangesWithId;
use anki_proto::decks::deck::filtered::search_term::Order;
use anki_proto::decks::deck::filtered::SearchTerm;
use anki_proto::decks::DeckId;
use anki_proto::decks::DeckIds;
use anki_proto::decks::DeckTreeNode;
use anki_proto::decks::DeckTreeRequest;
use anki_proto::decks::FilteredDeckForUpdate;
use anki_proto::generic::Empty;
use anki_proto::scheduler::SchedTimingTodayResponse;
use anyhow::anyhow;
use anyhow::bail;
use serde_json::json;
use serde_json::Value;

use crate::agora_ms;
use crate::agora_s;
use crate::desfazer::GUARDAR_PROVA;
use crate::desfazer::MONTAR_PROVA;
use crate::gestao::achar_no;
use crate::Nucleo;
use crate::Result;
use crate::DECKS;
use crate::SCHED;

const NOME: &str = "Revisão final";
const CHAVE: &str = "ritfer:prova-fatia";
/// Um cartão é "firme" quando volta depois de 21 dias ou mais (o "maduro" do Anki).
const FIRME: i64 = 21;

fn juntar_ids(no: &DeckTreeNode, ids: &mut Vec<i64>) {
    if !no.filtered {
        ids.push(no.deck_id);
    }
    for f in &no.children {
        juntar_ids(f, ids);
    }
}

fn lista(ids: &[i64]) -> String {
    ids.iter().map(i64::to_string).collect::<Vec<_>>().join(",")
}

impl Nucleo {
    /// O baralho e os que estão dentro dele, sem os filtrados.
    fn baralhos_da_prova(&self, p: &Value) -> Result<Vec<i64>> {
        let did = p["deck_id"].as_i64().ok_or_else(|| anyhow!("falta deck_id"))?;
        let arvore: DeckTreeNode = self.ponte.chamar(DECKS, "deck_tree", &DeckTreeRequest { now: agora_s() })?;
        let no = achar_no(&arvore, did).ok_or_else(|| anyhow!("este baralho não existe mais"))?;
        let mut ids = Vec::new();
        juntar_ids(no, &mut ids);
        if ids.is_empty() {
            bail!("um baralho temporário não tem prova");
        }
        Ok(ids)
    }

    /// O filtrado da revisão final, se houver um montado; senão 0.
    pub(crate) fn fatia_da_prova(&self) -> i64 {
        let guardado = self.ler_config(CHAVE).ok().and_then(|v| v["did"].as_i64()).unwrap_or(0);
        self.se_filtrado(guardado)
    }

    /// `{"m": "prova_contas", "deck_id", "dias", "desde"}`: o que já dá para contar da matéria.
    /// `dias` = quantos faltam para a prova; `desde` = há quantos dias a reta final começou,
    /// contando hoje (0 = ainda não começou). `agenda[k]` = revisões já marcadas para daqui a k dias
    /// (as atrasadas ficam no 0). Suspensos não entram em conta nenhuma, só em `suspensos`.
    pub(crate) fn prova_contas(&self, p: &Value) -> Result<Value> {
        let onde = lista(&self.baralhos_da_prova(p)?);
        let hoje: SchedTimingTodayResponse = self.ponte.chamar(SCHED, "sched_timing_today", &Empty {})?;
        let casa = format!("(case when odid then odid else did end) in ({onde})");
        let conta = self.ponte.consultar(
            &format!(
                "select sum(queue != -1), sum(queue = -1), sum(type = 0 and queue != -1), sum(type in (1, 3) and queue != -1),
                        sum(type = 2 and ivl >= {FIRME} and queue != -1)
                 from cards where {casa}"
            ),
            json!([]),
        )?;
        let n = |k: usize| conta.first().and_then(|l| l.get(k)).and_then(Value::as_i64).unwrap_or(0);
        let (total, suspensos, novos, aprendendo, firmes) = (n(0), n(1), n(2), n(3), n(4));
        let dias = p["dias"].as_i64().unwrap_or(0).clamp(0, 3650);
        let mut agenda = vec![0i64; dias as usize + 1];
        for l in self.ponte.consultar(
            &format!(
                "select max(0, (case when odid then odue else due end) - ?1) as d, count()
                 from cards where type = 2 and queue != -1 and {casa} group by d having d <= ?2"
            ),
            json!([hoje.days_elapsed, dias]),
        )? {
            if let (Some(d), Some(q)) = (l.first().and_then(Value::as_i64), l.get(1).and_then(Value::as_i64)) {
                agenda[d as usize] = q;
            }
        }
        let desde = p["desde"].as_i64().unwrap_or(0).max(0);
        let revistos = if desde == 0 { 0 } else { self.revistos_na_reta(&casa, &hoje, desde)? };
        // os de hoje: revistos nesta reta e que até ontem ainda faltavam. Com eles a tela sabe se a
        // parte do dia já foi feita, sem guardar nada
        let ate_ontem = if desde == 0 { 0 } else { self.revistos_antes_de_hoje(&casa, &hoje, desde)? };
        let vistos = total - novos;
        Ok(json!({
            "total": total, "suspensos": suspensos, "novos": novos, "vistos": vistos, "aprendendo": aprendendo,
            "firmes": firmes, "agenda": agenda, "revistos": revistos, "hoje": revistos - ate_ontem,
            "faltam": (vistos - revistos).max(0),
        }))
    }

    /// Os já vistos que tiveram resposta desde o começo da reta final (o mesmo corte de `rated:N`).
    fn revistos_na_reta(&self, casa: &str, hoje: &SchedTimingTodayResponse, desde: i64) -> Result<i64> {
        self.com_resposta_entre(casa, hoje.next_day_at - 86_400 * desde, hoje.next_day_at)
    }

    fn revistos_antes_de_hoje(&self, casa: &str, hoje: &SchedTimingTodayResponse, desde: i64) -> Result<i64> {
        self.com_resposta_entre(casa, hoje.next_day_at - 86_400 * desde, hoje.next_day_at - 86_400)
    }

    fn com_resposta_entre(&self, casa: &str, de: i64, ate: i64) -> Result<i64> {
        let l = self.ponte.consultar(
            &format!(
                "select count() from cards where type != 0 and queue != -1 and {casa}
                 and id in (select cid from revlog where id > ?1 and id <= ?2 and ease > 0)"
            ),
            json!([de * 1000, ate * 1000]),
        )?;
        Ok(l.first().and_then(|l| l.first()).and_then(Value::as_i64).unwrap_or(0))
    }

    /// `{"m": "prova_montar", "deck_id", "desde", "cota"}`: junta a fatia de hoje e a torna o baralho
    /// atual. Entram os já vistos que ainda não tiveram resposta nesta reta, a começar pelos que a
    /// pessoa tem menos chance de lembrar; os que vencem hoje ficam por último, porque o estudo de
    /// sempre já os mostra e eles passariam duas vezes no mesmo dia. `{cartoes: 0}` = não falta nenhum.
    pub(crate) fn prova_montar(&mut self, p: &Value) -> Result<Value> {
        let ids = self.baralhos_da_prova(p)?;
        self.prova_guardar()?;
        let desde = p["desde"].as_i64().unwrap_or(1).max(1);
        let cota = p["cota"].as_u64().unwrap_or(0).clamp(1, 9999) as u32;
        let de = ids.iter().map(|d| format!("did:{d}")).collect::<Vec<_>>().join(" or ");
        let busca = format!("({de}) -is:new -is:learn -rated:{desde}");
        let (adiantados, de_hoje) = (format!("{busca} -is:due"), format!("{busca} is:due"));
        let livres = |n: &Self, b: &str| n.contar(&format!("{b} -is:suspended -is:buried -deck:filtered"));
        let (fora, dentro) = (livres(self, &adiantados)? as u32, livres(self, &de_hoje)? as u32);
        let termo = |search: String, limit: u32| SearchTerm { search, limit, order: Order::RetrievabilityAscending as i32 };
        let mut termos = Vec::new();
        if fora > 0 {
            termos.push(termo(adiantados, cota));
        }
        if dentro > 0 && fora < cota {
            termos.push(termo(de_hoje, cota - fora));
        }
        if termos.is_empty() {
            return Ok(json!({ "cartoes": 0 }));
        }
        let did = self.por_cima(|n| {
            n.em_um_passo(MONTAR_PROVA, |n| {
                let mut f: FilteredDeckForUpdate =
                    n.ponte.chamar(DECKS, "get_or_create_filtered_deck", &DeckId { did: 0 })?;
                f.name = NOME.into();
                f.allow_empty = true;
                let mut cfg = f.config.unwrap_or_default();
                cfg.reschedule = false;
                // "De novo" volta em um minuto e "Difícil" em dez; "Bom" e "Fácil" devolvem o cartão
                (cfg.preview_again_secs, cfg.preview_hard_secs, cfg.preview_good_secs) = (60, 600, 0);
                cfg.search_terms = termos;
                f.config = Some(cfg);
                let r: OpChangesWithId = n.ponte.chamar(DECKS, "add_or_update_filtered_deck", &f)?;
                n.gravar_config(CHAVE, &json!({ "did": r.id, "mtime": agora_ms() }))?;
                let _: anki_proto::collection::OpChanges =
                    n.ponte.chamar(DECKS, "set_current_deck", &DeckId { did: r.id })?;
                Ok(r.id)
            })
        })?;
        Ok(json!({ "deck_id": did, "cartoes": self.contar_no(did)? }))
    }

    /// `{"m": "prova_guardar"}`: desfaz a fatia, e o que sobrou nela volta para casa com a data que
    /// tinha. Sem fatia, não faz nada.
    pub(crate) fn prova_guardar(&mut self) -> Result<Value> {
        let did = self.fatia_da_prova();
        if did == 0 {
            return Ok(json!({ "ok": true, "havia": false }));
        }
        self.por_cima(|n| {
            n.em_um_passo(GUARDAR_PROVA, |n| {
                let _: OpChangesWithCount = n.ponte.chamar(DECKS, "remove_decks", &DeckIds { dids: vec![did] })?;
                Ok(())
            })
        })?;
        Ok(json!({ "ok": true, "havia": true }))
    }

    /// `{"m": "prova_ritmo", "deck_id", "novos"}`: os novos por dia só deste baralho, sem mexer na
    /// predefinição, que pode servir a outros. Nulo tira o limite próprio. Devolve o que valia antes
    /// (`antes`, nulo = não havia limite próprio), para a tela pôr de volta quando a prova passar.
    pub(crate) fn prova_ritmo(&self, p: &Value) -> Result<Value> {
        let did = p["deck_id"].as_i64().ok_or_else(|| anyhow!("falta deck_id"))?;
        let (limites, normal) = self.limites_do_baralho(did)?;
        if let Some(v) = p.get("novos") {
            let novo = v.as_i64().map(|v| v.clamp(0, 9999) as u32);
            self.em_um_passo("Mudar os novos por dia", |n| n.gravar_opcoes(did, |l, _| l.new = novo))?;
        }
        let agora = self.limites_do_baralho(did)?.0.new.unwrap_or(normal.0);
        Ok(json!({ "antes": limites.new, "novos": agora }))
    }
}
