// Ritfer: criar um baralho vazio, as opções principais de um baralho e quando cada um volta.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// As opções passam pelo mesmo caminho da tela do Anki (`get_deck_configs_for_update` e
// `update_deck_configs`): é ele que recalcula a memória dos cartões quando a retenção muda. O
// Anki guarda cada valor na predefinição, que pode servir a vários baralhos, ou só no baralho;
// aqui se escreve onde o valor que vale já está.

use anyhow::anyhow;
use anyhow::bail;
use anki_proto::deck_config::deck_config::config::NewCardGatherPriority;
use anki_proto::deck_config::deck_config::Config;
use anki_proto::deck_config::deck_configs_for_update::current_deck::Limits;
use anki_proto::deck_config::DeckConfigsForUpdate;
use anki_proto::deck_config::UpdateDeckConfigsMode;
use anki_proto::deck_config::UpdateDeckConfigsRequest;
use anki_proto::decks::DeckId;
use serde_json::json;
use serde_json::Value;

use crate::texto;
use crate::Nucleo;
use crate::Result;
use crate::DECKS;

const SERVICO: &str = "BackendDeckConfigService";
/// a predefinição dos baralhos prontos
const PRONTOS: &str = "Baralhos prontos";

/// O Anki devolve também o último "somente hoje" de um dia que já passou, e gravá-lo de volta o
/// faria valer hoje. Só o de hoje fica (a tela de opções do Anki faz o mesmo).
fn so_os_de_hoje(mut l: Limits) -> Limits {
    l.new_today = l.new_today.filter(|_| l.new_today_active);
    l.review_today = l.review_today.filter(|_| l.review_today_active);
    l
}

impl Nucleo {
    /// `{"m": "baralho_criar", "nome"}`: `{id, existia}`. "::" separa os subbaralhos, como no Anki.
    pub(crate) fn baralho_criar(&self, p: &Value) -> Result<Value> {
        let nome = texto(p, "nome")?;
        let nome = nome.trim();
        if nome.is_empty() {
            bail!("falta o nome do baralho");
        }
        let existia = self
            .ponte
            .chamar::<DeckId>(DECKS, "get_deck_id_by_name", &anki_proto::generic::String { val: nome.into() })
            .is_ok_and(|d| d.did != 0);
        Ok(json!({ "id": self.baralho_por_nome(nome)?, "existia": existia }))
    }

    /// Daqui a quantos dias volta o próximo cartão de cada baralho (sem os filhos): `{"<id>": dias}`.
    /// Só os que voltam depois de hoje; um cartão emprestado a um filtrado conta no baralho dele.
    pub(crate) fn proximas_voltas(&self, dia_de_hoje: u32) -> Result<Value> {
        let linhas = self.ponte.consultar(
            "select case when odid then odid else did end as d, min(case when odid then odue else due end) - ?1 as dias
             from cards where queue in (2, 3) group by d having dias > 0",
            json!([dia_de_hoje]),
        )?;
        let mapa: serde_json::Map<String, Value> = linhas
            .into_iter()
            .filter_map(|l| Some((l.first()?.as_i64()?.to_string(), l.get(1)?.clone())))
            .collect();
        Ok(Value::Object(mapa))
    }

    fn opcoes_do_anki(&self, did: i64) -> Result<DeckConfigsForUpdate> {
        self.ponte.chamar(SERVICO, "get_deck_configs_for_update", &DeckId { did })
    }

    /// `{"m": "opcoes_ler", "deck_id"}`: novos e revisões por dia, a retenção desejada (nula sem o
    /// FSRS), a predefinição e a quantos baralhos ela serve.
    pub(crate) fn opcoes_ler(&self, p: &Value) -> Result<Value> {
        let did = p["deck_id"].as_i64().ok_or_else(|| anyhow!("falta deck_id"))?;
        let o = self.opcoes_do_anki(did)?;
        let atual = o.current_deck.as_ref().ok_or_else(|| anyhow!("baralho sem opções"))?;
        let limites = atual.limits.unwrap_or_default();
        let extra = o
            .all_config
            .iter()
            .find(|c| c.config.as_ref().is_some_and(|x| x.id == atual.config_id))
            .ok_or_else(|| anyhow!("predefinição não encontrada"))?;
        let config = extra.config.as_ref().ok_or_else(|| anyhow!("predefinição vazia"))?;
        let c = config.config.as_ref().ok_or_else(|| anyhow!("predefinição vazia"))?;
        Ok(json!({
            "nome": atual.name,
            "novos": limites.new.unwrap_or(c.new_per_day),
            "revisoes": limites.review.unwrap_or(c.reviews_per_day),
            "retencao": o.fsrs.then(|| (limites.desired_retention.unwrap_or(c.desired_retention) * 100.0).round() as i64),
            "predefinicao": config.name,
            "baralhos": extra.use_count,
            "dias_sem_otimizar": o.fsrs.then_some(o.days_since_last_fsrs_optimize),
        }))
    }

    /// `{"m": "dias_leves", "minimos": [..], "normais": [..]}`: nos dias leves (Easy Days) de todas
    /// as predefinições, põe os dias da semana de `minimos` como "mínimo" (quase nenhuma revisão) e
    /// devolve os de `normais` ao normal. 0 = segunda, como no Anki. Os outros dias ficam como a
    /// pessoa deixou. Vale para os próximos agendamentos; as datas já marcadas ficam
    /// (`fsrs_reschedule` desligado). Devolve `{predefinicoes: [{nome, dias}]}`.
    pub(crate) fn dias_leves(&self, p: &Value) -> Result<Value> {
        let dias = |campo: &str| -> Vec<usize> {
            p[campo]
                .as_array()
                .map(|a| a.iter().filter_map(|v| v.as_u64()).filter(|&v| v < 7).map(|v| v as usize).collect())
                .unwrap_or_default()
        };
        let (minimos, normais) = (dias("minimos"), dias("normais"));
        // o baralho padrão (id 1) sempre existe e é normal; o atual pode ser um filtrado (o do
        // plano, depois do estudo), e o Anki não lê opções de filtrado
        let alvo = 1;
        let o = self.opcoes_do_anki(alvo)?;
        let deck = o.current_deck.ok_or_else(|| anyhow!("baralho sem opções"))?;
        let mut configs: Vec<_> = o.all_config.into_iter().filter_map(|c| c.config).collect();
        for c in &mut configs {
            let Some(inner) = c.config.as_mut() else { continue };
            if inner.easy_days_percentages.len() != 7 {
                inner.easy_days_percentages = vec![1.0; 7];
            }
            for &d in &normais {
                inner.easy_days_percentages[d] = 1.0;
            }
            for &d in &minimos {
                inner.easy_days_percentages[d] = 0.0;
            }
        }
        // o Anki aplica ao baralho alvo a última predefinição da lista: a dele vai por último,
        // e nenhum baralho muda de predefinição
        configs.sort_by_key(|c| c.id == deck.config_id);
        let resumo: Vec<Value> = configs
            .iter()
            .map(|c| json!({ "nome": c.name, "dias": c.config.as_ref().map(|i| i.easy_days_percentages.clone()) }))
            .collect();
        let _: anki_proto::collection::OpChanges = self.ponte.chamar(
            SERVICO,
            "update_deck_configs",
            &UpdateDeckConfigsRequest {
                target_deck_id: alvo,
                configs,
                removed_config_ids: vec![],
                mode: 0,
                card_state_customizer: o.card_state_customizer,
                limits: Some(so_os_de_hoje(deck.limits.unwrap_or_default())),
                new_cards_ignore_review_limit: o.new_cards_ignore_review_limit,
                fsrs: o.fsrs,
                apply_all_parent_limits: o.apply_all_parent_limits,
                fsrs_reschedule: false,
                fsrs_health_check: o.fsrs_health_check,
            },
        )?;
        Ok(json!({ "predefinicoes": resumo }))
    }

    /// O baralho pronto segue a ordem da lista dele, do mais fácil ao mais raro. O padrão do Anki traz os
    /// novos assunto por assunto, em ordem de nome. É uma predefinição própria, cópia da que o baralho
    /// teria, para não mudar a dos outros; `novos` por dia vale só neste baralho.
    pub(crate) fn na_ordem_da_lista(&self, did: i64, novos: Option<u32>) -> Result<()> {
        let o = self.opcoes_do_anki(did)?;
        let atual = o.current_deck.ok_or_else(|| anyhow!("baralho sem opções"))?;
        let mut limites = so_os_de_hoje(atual.limits.unwrap_or_default());
        limites.new = novos.or(limites.new);
        let todas: Vec<_> = o.all_config.into_iter().filter_map(|c| c.config).collect();
        let mut config = match todas.iter().find(|c| c.name == PRONTOS) {
            Some(c) => c.clone(),
            None => {
                let c = todas.iter().find(|c| c.id == atual.config_id).ok_or_else(|| anyhow!("predefinição não encontrada"))?;
                anki_proto::deck_config::DeckConfig { id: 0, name: PRONTOS.into(), ..c.clone() }
            }
        };
        let c = config.config.as_mut().ok_or_else(|| anyhow!("predefinição vazia"))?;
        c.new_card_gather_priority = NewCardGatherPriority::LowestPosition as i32;
        let _: anki_proto::collection::OpChanges = self.ponte.chamar(
            SERVICO,
            "update_deck_configs",
            &UpdateDeckConfigsRequest {
                target_deck_id: did,
                configs: vec![config],
                removed_config_ids: vec![],
                mode: UpdateDeckConfigsMode::ApplyToChildren as i32,
                card_state_customizer: o.card_state_customizer,
                limits: Some(limites),
                new_cards_ignore_review_limit: o.new_cards_ignore_review_limit,
                fsrs: o.fsrs,
                apply_all_parent_limits: o.apply_all_parent_limits,
                fsrs_reschedule: false,
                fsrs_health_check: o.fsrs_health_check,
            },
        )?;
        Ok(())
    }

    /// Os limites do baralho e o normal da predefinição (novos, revisões por dia).
    pub(crate) fn limites_do_baralho(&self, did: i64) -> Result<(Limits, (u32, u32))> {
        let o = self.opcoes_do_anki(did)?;
        let atual = o.current_deck.ok_or_else(|| anyhow!("baralho sem opções"))?;
        let c = o
            .all_config
            .into_iter()
            .filter_map(|c| c.config)
            .find(|c| c.id == atual.config_id)
            .and_then(|c| c.config)
            .ok_or_else(|| anyhow!("predefinição não encontrada"))?;
        Ok((atual.limits.unwrap_or_default(), (c.new_per_day, c.reviews_per_day)))
    }

    /// Muda os limites do baralho e a predefinição dele com `mudar`, e grava o resto como está.
    pub(crate) fn gravar_opcoes(&self, did: i64, mudar: impl FnOnce(&mut Limits, &mut Config)) -> Result<()> {
        let o = self.opcoes_do_anki(did)?;
        let atual = o.current_deck.ok_or_else(|| anyhow!("baralho sem opções"))?;
        let mut limites = so_os_de_hoje(atual.limits.unwrap_or_default());
        let mut config = o
            .all_config
            .into_iter()
            .filter_map(|c| c.config)
            .find(|c| c.id == atual.config_id)
            .ok_or_else(|| anyhow!("predefinição não encontrada"))?;
        mudar(&mut limites, config.config.as_mut().ok_or_else(|| anyhow!("predefinição vazia"))?);
        let _: anki_proto::collection::OpChanges = self.ponte.chamar(
            SERVICO,
            "update_deck_configs",
            &UpdateDeckConfigsRequest {
                target_deck_id: did,
                configs: vec![config],
                removed_config_ids: vec![],
                mode: 0,
                card_state_customizer: o.card_state_customizer,
                limits: Some(limites),
                new_cards_ignore_review_limit: o.new_cards_ignore_review_limit,
                fsrs: o.fsrs,
                apply_all_parent_limits: o.apply_all_parent_limits,
                fsrs_reschedule: false,
                fsrs_health_check: o.fsrs_health_check,
            },
        )?;
        Ok(())
    }

    /// `{"m": "opcoes_gravar", "deck_id", "novos"?, "revisoes"?, "retencao"?}`: grava só o que veio.
    /// As datas já marcadas ficam (`fsrs_reschedule` desligado, o padrão do Anki). Dá para desfazer.
    pub(crate) fn opcoes_gravar(&self, p: &Value) -> Result<Value> {
        let did = p["deck_id"].as_i64().ok_or_else(|| anyhow!("falta deck_id"))?;
        self.gravar_opcoes(did, |limites, c| {
            let numero = |campo: &str, max: i64| p[campo].as_i64().map(|v| v.clamp(0, max) as u32);
            if let Some(v) = numero("novos", 9999) {
                if limites.new.is_some() { limites.new = Some(v) } else { c.new_per_day = v }
            }
            if let Some(v) = numero("revisoes", 9999) {
                if limites.review.is_some() { limites.review = Some(v) } else { c.reviews_per_day = v }
            }
            if let Some(v) = p["retencao"].as_i64() {
                // a faixa que o Anki aceita
                let v = v.clamp(70, 99) as f32 / 100.0;
                if limites.desired_retention.is_some() { limites.desired_retention = Some(v) } else { c.desired_retention = v }
            }
        })?;
        self.opcoes_ler(p)
    }
}
