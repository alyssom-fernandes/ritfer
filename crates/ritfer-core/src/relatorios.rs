// Ritfer: os relatórios (calculados do histórico de revisões, o revlog, e dos cartões).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Cada número sai com a quantidade de revisões em que se baseia, para a interface avisar
// quando a amostra é pequena. Só revisões de verdade entram nas taxas (o revlog do Anki
// guarda também reagendamentos manuais e cartões filtrados sem nota: ease 0, que saem).

use std::collections::BTreeMap;
use std::collections::HashMap;

use super::*;

impl Nucleo {
    /// `{"m": "relatorios"}`: retenção por período, por hora e por nota; tempo por dia;
    /// carga dos próximos 30 dias; cartões-problema; novos que passaram da primeira semana;
    /// cartões que chegaram a 21 dias ao longo do tempo.
    pub(crate) fn relatorios(&self) -> Result<Value> {
        let pt = &self.ponte;
        let hoje: SchedTimingTodayResponse = pt.chamar(SCHED, "sched_timing_today", &Empty {})?;
        let agora_ms = agora_s() * 1000;
        let dia_ms: i64 = 86_400_000;

        // revlog inteiro (id em ms, cid, ease 1..4, ivl, tipo 0 aprendizado 1 revisão 2 reaprendizado 3 filtrado, tempo)
        let rl = pt.consultar(
            "select id, cid, ease, ivl, type, time, cast(strftime('%H', id / 1000, 'unixepoch', 'localtime') as integer)
             from revlog where ease between 1 and 4 order by cid, id",
            json!([]),
        )?;

        // retenção real: revisões de cartões em revisão (type 1), acerto = ease > 1
        let periodos = [7i64, 30, 90, 365];
        let mut ret: Vec<Value> = Vec::new();
        for p in periodos {
            let desde = agora_ms - p * dia_ms;
            let (mut n, mut ok) = (0, 0);
            for l in &rl {
                if l[4].as_i64() == Some(1) && l[0].as_i64().unwrap_or(0) >= desde {
                    n += 1;
                    if l[2].as_i64().unwrap_or(1) > 1 { ok += 1; }
                }
            }
            ret.push(json!({ "dias": p, "revisoes": n, "acertos": ok }));
        }

        // por hora do dia (últimos 180 dias, revisões)
        let desde = agora_ms - 180 * dia_ms;
        let mut horas = vec![(0i64, 0i64); 24];
        // por nota (últimos 90 dias, todas as respostas)
        let mut notas = [0i64; 4];
        // tempo por dia (últimos 30 dias)
        let mut tempo: BTreeMap<i64, i64> = BTreeMap::new();
        for l in &rl {
            let id = l[0].as_i64().unwrap_or(0);
            let ease = l[2].as_i64().unwrap_or(1);
            if id >= desde && l[4].as_i64() == Some(1) {
                let h = l[6].as_i64().unwrap_or(0).clamp(0, 23) as usize;
                horas[h].0 += 1;
                if ease > 1 { horas[h].1 += 1; }
            }
            if id >= agora_ms - 90 * dia_ms {
                notas[(ease - 1).clamp(0, 3) as usize] += 1;
            }
            let dias_atras = (agora_ms - id) / dia_ms;
            if dias_atras < 30 {
                *tempo.entry(dias_atras).or_default() += l[5].as_i64().unwrap_or(0);
            }
        }

        // por cartão: novos que passaram da primeira semana sem "De novo" (entre os que
        // começaram há 8 a 120 dias), erro precoce (2+ "De novo" nas 4 primeiras revisões
        // depois de aprendido; os "De novo" do aprendizado são normais) e o dia em que o
        // cartão chegou a 21 dias de intervalo
        let mut por_cartao: HashMap<i64, Vec<(i64, i64, i64, i64)>> = HashMap::new();
        for l in &rl {
            por_cartao.entry(l[1].as_i64().unwrap_or(0)).or_default().push((
                l[0].as_i64().unwrap_or(0),
                l[2].as_i64().unwrap_or(1),
                l[3].as_i64().unwrap_or(0),
                l[4].as_i64().unwrap_or(0),
            ));
        }
        let (mut novos, mut sobreviveram) = (0, 0);
        let mut precoces: Vec<(i64, i64)> = Vec::new();
        let mut maduros_dia: BTreeMap<i64, i64> = BTreeMap::new();
        for (cid, revs) in &por_cartao {
            let inicio = revs[0].0;
            let idade = (agora_ms - inicio) / dia_ms;
            if (8..=120).contains(&idade) {
                novos += 1;
                if !revs.iter().any(|r| r.1 == 1 && r.0 - inicio <= 7 * dia_ms && r.0 > inicio) {
                    sobreviveram += 1;
                }
            }
            let erros = revs.iter().filter(|r| r.3 == 1).take(4).filter(|r| r.1 == 1).count() as i64;
            if erros >= 2 {
                precoces.push((*cid, erros));
            }
            if let Some(r) = revs.iter().find(|r| r.2 >= 21) {
                *maduros_dia.entry(r.0 / dia_ms).or_default() += 1;
            }
        }
        // empate se resolve pelo cartão: sem isto a lista trocava de ordem a cada visita ao Progresso
        precoces.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(&b.0)));

        // cartões-problema: muitos lapsos (sanguessugas) ou erro precoce, com a pergunta
        let leeches = pt.consultar(
            "select c.id, c.lapses, c.reps, n.flds, c.queue from cards c join notes n on n.id = c.nid
             where c.lapses >= 4 order by c.lapses desc, c.id limit 20",
            json!([]),
        )?;
        let mut problemas: Vec<Value> = leeches
            .iter()
            .map(|l| json!({ "card_id": l[0], "lapsos": l[1], "revisoes": l[2], "frente": campo0(&l[3]), "suspenso": l[4].as_i64() == Some(-1), "motivo": "lapsos" }))
            .collect();
        for (cid, erros) in precoces.iter().take(20) {
            if problemas.iter().any(|p| p["card_id"].as_i64() == Some(*cid)) {
                continue;
            }
            let l = pt.consultar(
                "select c.lapses, c.reps, n.flds, c.queue from cards c join notes n on n.id = c.nid where c.id = ?",
                json!([cid]),
            )?;
            if let Some(l) = l.first() {
                problemas.push(json!({ "card_id": cid, "lapsos": l[0], "revisoes": l[1], "frente": campo0(&l[2]), "suspenso": l[3].as_i64() == Some(-1), "motivo": "precoce", "erros_iniciais": erros }));
            }
        }

        // carga: revisões que vencem em cada um dos próximos 30 dias (0 = hoje, com o atraso)
        let carga_linhas = pt.consultar(
            "select max(0, due - ?1) as d, count() from cards where queue in (2, 3) and due < ?1 + 30 group by d order by d",
            json!([hoje.days_elapsed]),
        )?;
        let carga: Vec<Value> = carga_linhas.iter().map(|l| json!({ "dia": l[0], "cartoes": l[1] })).collect();

        let mut acumulado = 0;
        let maduros: Vec<Value> = maduros_dia
            .iter()
            .map(|(d, n)| {
                acumulado += n;
                json!({ "dia_ms": d * dia_ms, "total": acumulado })
            })
            .collect();

        Ok(json!({
            "retencao": ret,
            "por_hora": horas.iter().enumerate().map(|(h, (n, ok))| json!({ "hora": h, "revisoes": n, "acertos": ok })).collect::<Vec<_>>(),
            "por_nota": { "de_novo": notas[0], "dificil": notas[1], "bom": notas[2], "facil": notas[3] },
            "tempo_por_dia": tempo.iter().map(|(d, ms)| json!({ "dias_atras": d, "ms": ms })).collect::<Vec<_>>(),
            "novos_primeira_semana": { "novos": novos, "sem_erro": sobreviveram },
            "problemas": problemas,
            "carga": carga,
            "maduros": maduros,
            "total_revisoes": rl.len(),
        }))
    }
}

impl Nucleo {
    /// `{"m": "adiar_bloco", "dia", "quantos", "para"}`: tira `quantos` revisões do dia `dia`
    /// (0 = hoje) e as põe `para` dias depois (negativo = antes, nunca antes de hoje). Vão os
    /// cartões de intervalo maior, que aguentam melhor a mudança. Com desfazer (set_due_date).
    pub(crate) fn adiar_bloco(&self, p: &Value) -> Result<Value> {
        let pt = &self.ponte;
        let dia = p["dia"].as_i64().unwrap_or(0).max(0);
        let quantos = p["quantos"].as_i64().unwrap_or(0).clamp(0, 5000);
        let para = p["para"].as_i64().unwrap_or(1);
        let destino = (dia + para).max(0);
        if quantos == 0 || destino == dia {
            return Ok(json!({ "ok": true, "movidos": 0 }));
        }
        let hoje: SchedTimingTodayResponse = pt.chamar(SCHED, "sched_timing_today", &Empty {})?;
        let condicao = if dia == 0 { "due <= ?1" } else { "due = ?1" };
        let linhas = pt.consultar(
            &format!("select id from cards where queue = 2 and {condicao} order by ivl desc limit ?2"),
            json!([hoje.days_elapsed as i64 + dia, quantos]),
        )?;
        let ids: Vec<i64> = linhas.iter().filter_map(|l| l[0].as_i64()).collect();
        if !ids.is_empty() {
            let _: OpChanges = pt.chamar(
                SCHED,
                "set_due_date",
                &anki_proto::scheduler::SetDueDateRequest { card_ids: ids.clone(), days: destino.to_string(), config_key: None },
            )?;
        }
        Ok(json!({ "ok": true, "movidos": ids.len(), "para_dia": destino }))
    }

    /// `{"m": "novos_hoje", "delta", "deck_id"?}`: muda só o limite de novos de hoje do baralho
    /// (o atual, se não vier), como o "Aumentar o limite de hoje" do Estudo personalizado do
    /// Anki. Negativo segura os novos; o mesmo valor positivo devolve. As opções do baralho não
    /// mudam e, no dia seguinte, o limite volta ao normal sozinho.
    pub(crate) fn novos_hoje(&self, p: &Value) -> Result<Value> {
        let pt = &self.ponte;
        let delta = p["delta"].as_i64().unwrap_or(0).clamp(-9999, 9999) as i32;
        let did = match p["deck_id"].as_i64() {
            Some(d) => d,
            None => pt.chamar::<anki_proto::decks::Deck>(DECKS, "get_current_deck", &Empty {})?.id,
        };
        if delta != 0 {
            let _: Empty = pt.chamar(
                SCHED,
                "extend_limits",
                &anki_proto::scheduler::ExtendLimitsRequest { deck_id: did, new_delta: delta, review_delta: 0 },
            )?;
        }
        Ok(json!({ "ok": true, "deck_id": did, "delta": delta }))
    }

    /// `{"m": "calibracao", "busca"?}`: o quanto as previsões do FSRS batem com o que
    /// aconteceu, com os parâmetros do baralho atual: log loss e RMSE por faixas (o erro de
    /// calibração que o Anki mostra ao otimizar; menor é melhor).
    pub(crate) fn calibracao(&self, p: &Value) -> Result<Value> {
        let pt = &self.ponte;
        let deck: anki_proto::decks::Deck = pt.chamar(DECKS, "get_current_deck", &Empty {})?;
        let conf_id = match deck.kind {
            Some(anki_proto::decks::deck::Kind::Normal(n)) => n.config_id,
            _ => 1,
        };
        let conf: anki_proto::deck_config::DeckConfig =
            pt.chamar("BackendDeckConfigService", "get_deck_config", &anki_proto::deck_config::DeckConfigId { dcid: conf_id })?;
        let c = conf.config.unwrap_or_default();
        let params = if !c.fsrs_params_6.is_empty() { c.fsrs_params_6 } else { c.fsrs_params_5 };
        let otimizados = !params.is_empty();
        let busca = p["busca"].as_str().unwrap_or("").trim().to_string();
        let r: anki_proto::scheduler::EvaluateParamsResponse = pt.chamar(
            SCHED,
            "evaluate_params_legacy",
            &anki_proto::scheduler::EvaluateParamsLegacyRequest { params, search: busca, ignore_revlogs_before_ms: 0 },
        )?;
        Ok(json!({ "log_loss": r.log_loss, "rmse": r.rmse_bins, "otimizados": otimizados, "baralho": deck.name }))
    }
}

/// O primeiro campo de uma nota, sem HTML e sem som, curto.
pub(crate) fn campo0(flds: &Value) -> String {
    let bruto = flds.as_str().unwrap_or("").split('\u{1f}').next().unwrap_or("");
    let mut t = String::new();
    let mut dentro = false;
    for c in bruto.chars() {
        match c {
            '<' => dentro = true,
            '>' => dentro = false,
            _ if !dentro => t.push(c),
            _ => {}
        }
    }
    let t = t.replace("&nbsp;", " ");
    let t = match t.find("[sound:") {
        Some(i) => t[..i].to_string(),
        None => t,
    };
    t.trim().chars().take(120).collect()
}

#[cfg(test)]
mod testes {
    use super::*;

    /// Empate não troca a ordem: a lista dos que mais escapam saía diferente a cada visita ao Progresso.
    #[test]
    fn os_que_escapam_saem_sempre_na_mesma_ordem() {
        let pasta = std::env::temp_dir().join(format!("ritfer-teste-escapam-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&pasta);
        std::fs::create_dir_all(pasta.join("colecao")).unwrap();
        let mut n = Nucleo::novo(include_bytes!(env!("DESCRIPTORS_BIN"))).unwrap().com_pasta_dados(pasta.join("app"));
        n.abrir(&pasta.join("colecao").join("collection.anki2")).unwrap();
        for i in 0..12 {
            n.atender(&json!({ "m": "nota_criar", "baralho": "Ordem", "frente": format!("pergunta {i}"), "verso": "resposta" })).unwrap();
        }
        // três "De novo" logo nas primeiras revisões de cada um: todos empatados
        let agora = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis() as i64;
        let ids: Vec<i64> = n.ponte.consultar("select id from cards order by id", json!([])).unwrap().iter().map(|l| l[0].as_i64().unwrap()).collect();
        for (i, id) in ids.iter().enumerate() {
            for k in 0..3 {
                let quando = agora - 3 * 86_400_000 + i as i64 * 100 + k;
                n.ponte
                    .consultar("insert into revlog values (?1, ?2, -1, 1, 1, 1, 2500, 1000, 1)", json!([quando, id]))
                    .unwrap();
            }
        }
        for _ in 0..5 {
            let r = n.relatorios().unwrap();
            let ordem: Vec<i64> = r["problemas"].as_array().unwrap().iter().map(|p| p["card_id"].as_i64().unwrap()).collect();
            assert_eq!(ordem, ids);
        }
        let _ = std::fs::remove_dir_all(&pasta);
    }
}
