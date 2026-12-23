// Ritfer: a tabela de cartões: linhas, ações em lote e a ficha de um cartão (onda 2, C1).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// As linhas leem o banco uma vez para todos os ids e montam a frente e o verso como o navegador
// do Anki (`render_existing_card` com `browser`, que respeita o modelo próprio dele). Não usam
// `browser_row_for_id`: ele depende do modo de notas e das colunas ligadas na coleção.

use std::collections::HashMap;

use anki_proto::cards::CardId;
use anki_proto::cards::CardIds;
use anki_proto::collection::OpChangesWithCount;
use anki_proto::notetypes::Notetype;
use anki_proto::notetypes::NotetypeId;
use anki_proto::stats::revlog_entry::ReviewKind;
use anki_proto::stats::CardStatsResponse;

use super::cartoes::CARDS;
use super::cartoes::NOTETYPES;
use super::paridade::ids;
use super::paridade::lista_ids;
use super::paridade::ORIGEM_OCLUSAO;
use super::*;

const MAX_LINHAS: usize = 500;

/// A dificuldade do FSRS (1 a 10) como o Anki mostra, de 0 a 100.
fn dificuldade(d: f64) -> f64 {
    ((d - 1.0) / 9.0 * 1000.0).round() / 10.0
}

fn em_dias(n: i64) -> String {
    match n {
        0 => "hoje".into(),
        1 => "amanhã".into(),
        -1 => "ontem".into(),
        n if n > 0 => format!("em {n} dias"),
        n => format!("há {} dias", -n),
    }
}

impl Nucleo {
    fn linha_de_texto(&self, html: &str) -> Result<String> {
        let r: anki_proto::generic::String = self.ponte.chamar(
            RENDER,
            "html_to_text_line",
            &anki_proto::card_rendering::HtmlToTextLineRequest { text: html.into(), preserve_media_filenames: true },
        )?;
        Ok(r.val)
    }

    /// `{"m": "linhas", "ids", "por": "cartao" | "nota"}`: `{linhas}`, na ordem dos ids.
    pub(crate) fn linhas(&self, p: &Value) -> Result<Value> {
        let pt = &self.ponte;
        let pedidos = ids(p, "ids").ok_or_else(|| anyhow!("falta ids"))?;
        if pedidos.len() > MAX_LINHAS {
            bail!("até {MAX_LINHAS} linhas por vez");
        }
        let cids: Vec<i64> = if p["por"].as_str() == Some("nota") {
            let r = pt.consultar(
                &format!("select nid, id from cards where nid in ({}) order by nid, ord desc", lista_ids(&pedidos)),
                json!([]),
            )?;
            // a última de cada nota nesta ordem é a de menor `ord`
            let primeiro: HashMap<i64, i64> = r.iter().filter_map(|l| Some((l[0].as_i64()?, l[1].as_i64()?))).collect();
            pedidos.iter().filter_map(|n| primeiro.get(n).copied()).collect()
        } else {
            pedidos
        };
        let achados = pt.consultar(
            &format!(
                "select c.id, c.nid, c.did, c.ord, c.mod, c.type, c.queue, case when c.odue != 0 then c.odue else c.due end,
                        c.ivl, c.factor, c.reps, c.lapses, c.flags, c.data, n.mid, n.tags
                 from cards c join notes n on n.id = c.nid where c.id in ({})",
                lista_ids(&cids)
            ),
            json!([]),
        )?;
        let por_id: HashMap<i64, &Vec<Value>> = achados.iter().filter_map(|l| Some((l[0].as_i64()?, l))).collect();
        let nomes: anki_proto::decks::DeckNames = pt.chamar(
            DECKS,
            "get_deck_names",
            &anki_proto::decks::GetDeckNamesRequest { skip_empty_default: false, include_filtered: true },
        )?;
        let baralhos: HashMap<i64, String> = nomes.entries.into_iter().map(|d| (d.id, d.name)).collect();
        let hoje: SchedTimingTodayResponse = pt.chamar(SCHED, "sched_timing_today", &Empty {})?;
        let fsrs = self.ler_config("fsrs")?.as_bool().unwrap_or(false);
        let mut tipos: HashMap<i64, Notetype> = HashMap::new();
        let mut linhas = Vec::with_capacity(cids.len());
        for l in cids.iter().filter_map(|id| por_id.get(id)) {
            let n = |i: usize| l[i].as_i64().unwrap_or(0);
            let (id, nid, did, ord, tipo_id) = (n(0), n(1), n(2), n(3), n(14));
            if let std::collections::hash_map::Entry::Vacant(e) = tipos.entry(tipo_id) {
                e.insert(pt.chamar(NOTETYPES, "get_notetype", &NotetypeId { ntid: tipo_id })?);
            }
            let tipo = &tipos[&tipo_id];
            let config = tipo.config.clone().unwrap_or_default();
            // num tipo de lacuna, todos os cartões usam o único modelo
            let modelo = tipo.templates.get(ord as usize).or(tipo.templates.first());
            let (frente, verso) = match self.lados_do_navegador(id) {
                Ok(x) => x,
                // um modelo quebrado não derruba a tabela: a linha diz o motivo, como no Anki
                Err(e) => (format!("{e:#}"), String::new()),
            };
            let oclusao = config.original_stock_kind == ORIGEM_OCLUSAO;
            // numa imagem com partes, a resposta é o nome da que se abre
            let parte = if oclusao { self.parte_aberta(id)? } else { String::new() };
            let (estado, fila, due) = (n(5), n(6), n(7));
            let nome_do_estado = ["novo", "aprendendo", "revisao", "reaprendendo"].get(estado as usize).copied().unwrap_or("revisao");
            // aprendizado em minutos: `due` é a hora; nos outros, o dia do Anki
            let em_horas = due > 1_000_000_000;
            let dias = if em_horas { (due - hoje.next_day_at).div_euclid(86_400) + 1 } else { due - hoje.days_elapsed as i64 };
            let novo = estado == 0;
            let memoria: Value = l[13].as_str().and_then(|d| serde_json::from_str(d).ok()).unwrap_or(Value::Null);
            let etiquetas: Vec<&str> = l[15].as_str().unwrap_or("").split_whitespace().collect();
            linhas.push(json!({
                "id": id,
                "note_id": nid,
                "deck_id": did,
                "tipo_id": tipo_id,
                "frente": frente,
                "verso": verso,
                "baralho": baralhos.get(&did).cloned().unwrap_or_default(),
                "tipo": tipo.name,
                "modelo": modelo.map(|m| m.name.clone()).unwrap_or_default(),
                "ord": ord,
                "oclusao": oclusao,
                "parte": parte,
                "estado": nome_do_estado,
                "suspenso": fila == -1,
                "adiado": fila == -2 || fila == -3,
                "marcado": etiquetas.iter().any(|t| t.eq_ignore_ascii_case("marked")),
                "bandeira": n(12) & 7,
                "vencimento": if novo { format!("novo, nº {due}") } else { em_dias(if em_horas { dias.max(0) } else { dias }) },
                "vence_ms": match (novo, em_horas) {
                    (true, _) => Value::Null,
                    (_, true) => json!(due * 1000),
                    _ => json!((hoje.next_day_at + (dias - 1) * 86_400) * 1000),
                },
                // negativo = segundos (coleções antigas, no aprendizado)
                "intervalo": if novo { 0 } else { n(8).max(0) },
                "facilidade": (!novo && n(9) > 0).then(|| n(9) as f64 / 10.0),
                "dificuldade": memoria["d"].as_f64().filter(|_| fsrs && !novo).map(dificuldade),
                "lapsos": n(11),
                "revisoes": n(10),
                "criado_ms": nid,
                "modificado_ms": n(4) * 1000,
                "etiquetas": etiquetas,
            }));
        }
        Ok(json!({ "linhas": linhas }))
    }

    /// O nome da parte que o verso de uma imagem com partes abre (`data-text`); num grupo, um de cada.
    fn parte_aberta(&self, card_id: i64) -> Result<String> {
        let r: RenderCardResponse = self.ponte.chamar(
            RENDER,
            "render_existing_card",
            &RenderExistingCardRequest { card_id, browser: false, partial_render: false },
        )?;
        let verso = juntar(&r.answer_nodes);
        let mut nomes: Vec<&str> = Vec::new();
        for aberta in verso.split(r#"<div class="cloze-highlight""#).skip(1) {
            let atributos = aberta.split('>').next().unwrap_or("");
            let nome = atributos.split("data-text=\"").nth(1).and_then(|t| t.split('"').next()).unwrap_or("");
            if !nome.is_empty() && !nomes.contains(&nome) {
                nomes.push(nome);
            }
        }
        self.linha_de_texto(&nomes.join(", "))
    }

    /// A frente e o verso em uma linha de texto, como na tabela do Anki: o verso sem a pergunta
    /// que o `{{FrontSide}}` repete.
    fn lados_do_navegador(&self, card_id: i64) -> Result<(String, String)> {
        let r: RenderCardResponse = self.ponte.chamar(
            RENDER,
            "render_existing_card",
            &RenderExistingCardRequest { card_id, browser: true, partial_render: false },
        )?;
        let (frente, verso) = (juntar(&r.question_nodes), juntar(&r.answer_nodes));
        let so_verso = verso.strip_prefix(frente.as_str()).unwrap_or(&verso);
        Ok((self.linha_de_texto(&frente)?, self.linha_de_texto(so_verso)?))
    }

    /// `{"m": "lote", "card_ids", "acao", ...}`: `{ok, cartoes}`. Uma operação do Anki cada.
    pub(crate) fn lote(&self, p: &Value) -> Result<Value> {
        use anki_proto::scheduler::bury_or_suspend_cards_request::Mode;
        let pt = &self.ponte;
        let card_ids = self.alvo_cartoes(p)?;
        let total = card_ids.len();
        if total == 0 {
            return Ok(json!({ "ok": true, "cartoes": 0 }));
        }
        let acao = texto(p, "acao")?;
        let cartoes = match acao.as_str() {
            "enterrar" | "suspender" => {
                let mode = if acao == "enterrar" { Mode::BuryUser } else { Mode::Suspend } as i32;
                let r: OpChangesWithCount = pt.chamar(
                    SCHED,
                    "bury_or_suspend_cards",
                    &anki_proto::scheduler::BuryOrSuspendCardsRequest { card_ids, note_ids: vec![], mode },
                )?;
                r.count as usize
            }
            "reativar" => {
                let _: OpChanges = pt.chamar(SCHED, "restore_buried_and_suspended_cards", &CardIds { cids: card_ids })?;
                total
            }
            "bandeira" => {
                let flag = p["bandeira"].as_u64().filter(|b| *b <= 7).ok_or_else(|| anyhow!("bandeira de 0 a 7"))? as u32;
                let r: OpChangesWithCount =
                    pt.chamar(CARDS, "set_flag", &anki_proto::cards::SetFlagRequest { card_ids, flag })?;
                r.count as usize
            }
            "vencimento" => {
                let days = texto(p, "dias")?.trim().to_string();
                if !dias_validos(&days) {
                    bail!("escreva os dias assim: 3, 1-7 ou 5!");
                }
                let _: OpChanges = pt.chamar(
                    SCHED,
                    "set_due_date",
                    &anki_proto::scheduler::SetDueDateRequest { card_ids, days, config_key: None },
                )?;
                total
            }
            "zerar" => {
                let _: OpChanges = pt.chamar(
                    SCHED,
                    "schedule_cards_as_new",
                    &anki_proto::scheduler::ScheduleCardsAsNewRequest {
                        card_ids,
                        log: true,
                        restore_position: p["posicao"].as_bool().unwrap_or(false),
                        reset_counts: p["contagens"].as_bool().unwrap_or(false),
                        context: None,
                    },
                )?;
                total
            }
            outra => bail!("ação desconhecida: {outra}"),
        };
        Ok(json!({ "ok": true, "cartoes": cartoes }))
    }

    /// `{"m": "cartao_info", "card_id"}`: as "Informações do cartão" do Anki (`card_stats`). Ao mostrar um
    /// cartão sem o horário da última revisão, o Anki grava o que acha no histórico; sem histórico, grava 1970,
    /// e o próximo intervalo com o FSRS sai como se o cartão estivesse parado desde lá. Olhar não muda nada.
    pub(crate) fn cartao_info(&self, p: &Value) -> Result<Value> {
        let cid = p["card_id"].as_i64().ok_or_else(|| anyhow!("falta card_id"))?;
        let card: anki_proto::cards::Card = self.ponte.chamar(CARDS, "get_card", &CardId { cid })?;
        let ver = |p: &Ponte| p.chamar::<CardStatsResponse>("BackendStatsService", "card_stats", &CardId { cid });
        let r = if card.last_review_time_secs.is_some() { ver(&self.ponte)? } else { self.ponte.sem_gravar(ver)? };
        let revisado = card.last_review_time_secs.is_some_and(|s| s > 0) || r.latest_review.is_some();
        let ms = |s: Option<i64>| s.map(|s| s * 1000);
        let mut revlog: Vec<_> = r.revlog.iter().collect();
        revlog.sort_by_key(|e| std::cmp::Reverse(e.time));
        // com o FSRS, o Anki guarda a dificuldade (100 a 1100) no lugar da facilidade
        let facilidade = |e: u32| (e > 1100).then(|| e as f64 / 10.0);
        let historico: Vec<Value> = revlog
            .into_iter()
            .map(|e| {
                json!({
                    "quando_ms": e.time * 1000,
                    "tipo": match e.review_kind() {
                        ReviewKind::Learning => "aprender",
                        ReviewKind::Review => "revisar",
                        ReviewKind::Relearning => "reaprender",
                        ReviewKind::Filtered => "filtrado",
                        ReviewKind::Manual => "manual",
                        ReviewKind::Rescheduled => "reagendado",
                    },
                    "nota": e.button_chosen,
                    "intervalo_s": e.interval,
                    "facilidade": facilidade(e.ease),
                    "tempo_s": e.taken_secs,
                })
            })
            .collect();
        let fsrs = r.memory_state.filter(|_| r.fsrs_enabled).map(|m| {
            json!({
                "estabilidade": m.stability,
                "dificuldade": dificuldade(m.difficulty as f64),
                "lembranca": r.fsrs_retrievability.filter(|_| revisado).map(|x| (x as f64 * 1000.0).round() / 10.0),
            })
        });
        Ok(json!({
            "id": r.card_id,
            "note_id": r.note_id,
            "baralho": r.deck,
            "baralho_origem": r.original_deck,
            "tipo": r.notetype,
            "modelo": r.card_type,
            "predefinicao": r.preset,
            "criado_ms": r.added * 1000,
            "primeira_ms": ms(r.first_review),
            "ultima_ms": ms(r.latest_review),
            "vence_ms": ms(r.due_date.filter(|_| card.queue >= 0)),
            "posicao": r.due_position,
            "intervalo_dias": r.interval,
            "facilidade": (r.ease > 0).then(|| r.ease as f64 / 10.0),
            "revisoes": r.reviews,
            "lapsos": r.lapses,
            "media_s": r.average_secs,
            "total_s": r.total_secs,
            "fsrs": fsrs,
            "historico": historico,
        }))
    }
}

/// "3", "1-7" ou qualquer um dos dois com "!" no fim. Conferido aqui porque um erro do rslib
/// limpa a pilha do desfazer.
fn dias_validos(d: &str) -> bool {
    let d = d.strip_suffix('!').unwrap_or(d);
    let numero = |s: &str| !s.is_empty() && s.len() <= 5 && s.bytes().all(|b| b.is_ascii_digit());
    match d.split_once('-') {
        Some((a, b)) => numero(a) && numero(b),
        None => numero(d),
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn dias_como_o_anki_aceita() {
        for bom in ["0", "3", "1-7", "5!", "1-7!"] {
            assert!(dias_validos(bom), "{bom}");
        }
        for ruim in ["", "!", "-1", "3-", "x", "1.5"] {
            assert!(!dias_validos(ruim), "{ruim}");
        }
    }

    #[test]
    fn vencimento_em_palavras() {
        assert_eq!([0, 1, -1, 3, -2].map(em_dias), ["hoje", "amanhã", "ontem", "em 3 dias", "há 2 dias"]);
    }
}
