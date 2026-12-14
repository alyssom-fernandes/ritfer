// Ritfer: camada de aplicação.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Duas peças, usadas por todas as cascas (Tauri, WebAssembly e o oráculo):
//
// - `Ponte`: a ponte única para o rslib do Anki, `Backend::run_service_method(serviço,
//   método, bytes protobuf)`. Os números de serviço e de método saem dos descritores do
//   protobuf da versão fixada (padrão do Cardly, server/src/rpc.rs), não ficam no código.
// - `Nucleo`: o contrato de aplicação em JSON (escopo, decisão 4). A interface manda
//   `{"m": "fila"}` e recebe JSON; nunca vê protobuf nem números de serviço. Quando o
//   Anki mudar os serviços, só este arquivo muda.
//
// O rslib não é modificado: tudo aqui usa a superfície pública dele.

use std::collections::HashMap;
use std::time::Instant;
use std::time::SystemTime;
use std::time::UNIX_EPOCH;

use anki::backend::init_backend;
use anki::backend::Backend;
use anki_proto::backend::BackendError;
use anki_proto::backend::BackendInit;
use anki_proto::card_rendering::rendered_template_node::Value as NoValor;
use anki_proto::card_rendering::RenderCardResponse;
use anki_proto::card_rendering::RenderExistingCardRequest;
use anki_proto::card_rendering::RenderedTemplateNode;
use anki_proto::cards::CardId;
use anki_proto::collection::CloseCollectionRequest;
use anki_proto::collection::OpChanges;
use anki_proto::collection::OpChangesAfterUndo;
use anki_proto::collection::OpenCollectionRequest;
use anki_proto::collection::UndoStatus;
use anki_proto::decks::DeckId;
use anki_proto::decks::DeckTreeNode;
use anki_proto::decks::DeckTreeRequest;
use anki_proto::generic::Empty;
use anki_proto::generic::StringList;
use anki_proto::scheduler::card_answer::Rating;
use anki_proto::scheduler::CardAnswer;
use anki_proto::scheduler::GetQueuedCardsRequest;
use anki_proto::scheduler::QueuedCards;
use anki_proto::scheduler::SchedTimingTodayResponse;
use anki_proto::scheduler::SchedulingStates;
use anki_proto::sync::sync_collection_response::ChangesRequired;
use anki_proto::sync::sync_status_response::Required;
use anki_proto::sync::SyncAuth;
use anki_proto::sync::SyncCollectionRequest;
use anki_proto::sync::SyncCollectionResponse;
use anki_proto::sync::SyncLoginRequest;
use anki_proto::sync::SyncStatusResponse;
pub use anyhow::Result;
use anyhow::anyhow;
use anyhow::bail;
use prost::Message;
use serde_json::json;
use serde_json::Value;

// ---------------------------------------------------------------- ponte

/// A ponte única: um backend do rslib e a tabela nome -> (serviço, método).
pub struct Ponte {
    backend: Backend,
    metodos: HashMap<(String, String), (u32, u32)>,
}

impl Ponte {
    /// `descritores`: o `anki_descriptors.bin` gravado pelo build do `anki_proto`.
    pub fn nova(descritores: &[u8]) -> Result<Self> {
        let pool = prost_reflect::DescriptorPool::decode(descritores)?;
        let (_, servicos) = anki_proto_gen::get_services(&pool);
        let mut metodos = HashMap::new();
        for servico in &servicos {
            for metodo in servico.all_methods() {
                metodos.insert(
                    (servico.name.clone(), metodo.name.clone()),
                    (servico.index as u32, metodo.index as u32),
                );
            }
        }
        // rótulos ("10 min", "4 dias") e mensagens do rslib em português, pelas traduções do Anki
        let init = BackendInit {
            preferred_langs: vec!["pt-BR".into()],
            ..Default::default()
        };
        let backend = init_backend(&init.encode_to_vec()).map_err(|e| anyhow!("init_backend: {e}"))?;
        Ok(Self { backend, metodos })
    }

    /// Chama `servico.metodo` (nomes do .proto: "BackendSchedulerService", "answer_card").
    pub fn chamar<O: Message + Default>(
        &self,
        servico: &str,
        metodo: &str,
        entrada: &impl Message,
    ) -> Result<O> {
        let &(s, m) = self
            .metodos
            .get(&(servico.to_string(), metodo.to_string()))
            .ok_or_else(|| anyhow!("método desconhecido: {servico}.{metodo}"))?;
        match self
            .backend
            .run_service_method(s, m, &entrada.encode_to_vec())
        {
            Ok(saida) => Ok(O::decode(saida.as_slice())?),
            Err(erro) => {
                let erro = BackendError::decode(erro.as_slice())?;
                bail!("{}", erro.message)
            }
        }
    }

    /// Consulta SQL só de leitura, pelo comando de banco público do rslib (padrão do Amgi).
    pub fn consultar(&self, sql: &str, args: Value) -> Result<Vec<Vec<Value>>> {
        let pedido = json!({ "kind": "query", "sql": sql, "args": args, "first_row_only": false });
        match self.backend.run_db_command_bytes(pedido.to_string().as_bytes()) {
            Ok(saida) => Ok(serde_json::from_slice(&saida)?),
            Err(erro) => {
                let erro = BackendError::decode(erro.as_slice())?;
                bail!("{}", erro.message)
            }
        }
    }
}

const SCHED: &str = "BackendSchedulerService";
const COL: &str = "BackendCollectionService";
const DECKS: &str = "BackendDecksService";
const SYNC: &str = "BackendSyncService";
const RENDER: &str = "BackendCardRenderingService";
const SEARCH: &str = "BackendSearchService";
const CONFIG: &str = "BackendConfigService";

// ---------------------------------------------------------------- contrato

/// O contrato de aplicação: recebe um pedido JSON, devolve uma resposta JSON.
pub struct Nucleo {
    ponte: Ponte,
    auth: Option<SyncAuth>,
}

impl Nucleo {
    pub fn novo(descritores: &[u8]) -> Result<Self> {
        Ok(Self {
            ponte: Ponte::nova(descritores)?,
            auth: None,
        })
    }

    pub fn ponte(&self) -> &Ponte {
        &self.ponte
    }

    /// Atende um pedido em texto JSON. Erros viram `{"erro": "..."}`; nunca entra em pânico.
    pub fn atender_texto(&mut self, pedido: &str) -> String {
        let inicio = Instant::now();
        let resposta = match serde_json::from_str::<Value>(pedido) {
            Ok(p) => self.atender(&p),
            Err(e) => Err(e.into()),
        };
        let mut v = match resposta {
            Ok(v) => v,
            Err(e) => json!({ "erro": format!("{e:#}") }),
        };
        if let Some(obj) = v.as_object_mut() {
            obj.insert("ms".into(), json!(inicio.elapsed().as_millis() as u64));
        }
        v.to_string()
    }

    pub fn atender(&mut self, p: &Value) -> Result<Value> {
        let pt = &self.ponte;
        match p["m"].as_str().unwrap_or("") {
            "abrir" => {
                let caminho = texto(p, "caminho")?;
                let base = caminho.trim_end_matches(".anki2");
                let _: Empty = pt.chamar(
                    COL,
                    "open_collection",
                    &OpenCollectionRequest {
                        collection_path: caminho.clone(),
                        media_folder_path: format!("{base}.media"),
                        media_db_path: format!("{base}.media.db2"),
                    },
                )?;
                let hoje: SchedTimingTodayResponse =
                    pt.chamar(SCHED, "sched_timing_today", &Empty {})?;
                Ok(json!({ "ok": true, "dia_do_anki": hoje.days_elapsed }))
            }
            "fechar" => {
                let _: Empty = pt.chamar(
                    COL,
                    "close_collection",
                    &CloseCollectionRequest {
                        downgrade_to_schema11: false,
                    },
                )?;
                Ok(json!({ "ok": true }))
            }
            "baralhos" => {
                let arvore: DeckTreeNode =
                    pt.chamar(DECKS, "deck_tree", &DeckTreeRequest { now: agora_s() })?;
                let atual: anki_proto::decks::Deck =
                    pt.chamar(DECKS, "get_current_deck", &Empty {})?;
                Ok(json!({
                    "atual": atual.id,
                    "baralhos": arvore.children.iter().map(no_baralho).collect::<Vec<_>>(),
                }))
            }
            "escolher_baralho" => {
                let did = p["deck_id"].as_i64().ok_or_else(|| anyhow!("falta deck_id"))?;
                let _: OpChanges = pt.chamar(DECKS, "set_current_deck", &DeckId { did })?;
                Ok(json!({ "ok": true }))
            }
            "fila" => self.fila(),
            "responder" => {
                let card_id = p["card_id"].as_i64().ok_or_else(|| anyhow!("falta card_id"))?;
                let estados: SchedulingStates =
                    pt.chamar(SCHED, "get_scheduling_states", &CardId { cid: card_id })?;
                let (nota, novo) = match p["nota"].as_u64() {
                    Some(1) => (Rating::Again, estados.again),
                    Some(2) => (Rating::Hard, estados.hard),
                    Some(3) => (Rating::Good, estados.good),
                    Some(4) => (Rating::Easy, estados.easy),
                    n => bail!("nota inválida: {n:?}"),
                };
                let _: OpChanges = pt.chamar(
                    SCHED,
                    "answer_card",
                    &CardAnswer {
                        card_id,
                        current_state: estados.current,
                        new_state: novo,
                        rating: nota as i32,
                        answered_at_millis: p["agora_ms"].as_i64().unwrap_or_else(agora_ms),
                        milliseconds_taken: p["tempo_ms"].as_u64().unwrap_or(0).min(600_000)
                            as u32,
                    },
                )?;
                Ok(json!({ "ok": true }))
            }
            "desfazer" => {
                let status: UndoStatus = pt.chamar(COL, "get_undo_status", &Empty {})?;
                if status.undo.is_empty() {
                    return Ok(json!({ "ok": false, "motivo": "nada para desfazer" }));
                }
                let r: OpChangesAfterUndo = pt.chamar(COL, "undo", &Empty {})?;
                Ok(json!({ "ok": true, "desfeito": r.operation }))
            }
            "historico" => {
                // revisões por dia do Anki (0 = hoje), para o mapa de calor e a sequência
                let dias = p["dias"].as_i64().unwrap_or(365).clamp(1, 3650);
                let hoje: SchedTimingTodayResponse =
                    pt.chamar(SCHED, "sched_timing_today", &Empty {})?;
                let fim_ms = hoje.next_day_at * 1000;
                let linhas = pt.consultar(
                    "select (?1 - id) / 86400000 as d, count(), sum(time) from revlog \
                     where id >= ?1 - ?2 * 86400000 and ease > 0 group by d order by d",
                    json!([fim_ms, dias]),
                )?;
                let por_dia: Vec<Value> = linhas
                    .into_iter()
                    .map(|l| json!({ "dias_atras": l[0], "revisoes": l[1], "ms": l[2] }))
                    .collect();
                Ok(json!({ "dia_do_anki": hoje.days_elapsed, "dias": por_dia }))
            }
            "resumo" => {
                // o que o planejador de atraso precisa (escopo 17.2): acúmulo real,
                // dias sem estudar e o tempo médio por resposta, medido no revlog
                let vencidos: anki_proto::search::SearchResponse = pt.chamar(
                    SEARCH,
                    "search_cards",
                    &anki_proto::search::SearchRequest {
                        search: "is:due -is:suspended -is:buried".into(),
                        order: None,
                    },
                )?;
                let hoje: SchedTimingTodayResponse =
                    pt.chamar(SCHED, "sched_timing_today", &Empty {})?;
                let fim_ms = hoje.next_day_at * 1000;
                let ultimo = pt.consultar(
                    "select (?1 - max(id)) / 86400000 from revlog where ease > 0",
                    json!([fim_ms]),
                )?;
                let media = pt.consultar(
                    "select avg(time), count() from (select time from revlog \
                     where ease > 0 order by id desc limit 1000)",
                    json!([]),
                )?;
                let total = pt.consultar("select count() from cards", json!([]))?;
                Ok(json!({
                    "vencidos": vencidos.ids.len(),
                    "dias_sem_estudar": ultimo.first().and_then(|l| l.first()).cloned().unwrap_or(Value::Null),
                    "media_ms_resposta": media.first().and_then(|l| l.first()).cloned().unwrap_or(Value::Null),
                    "respostas_na_media": media.first().and_then(|l| l.get(1)).cloned().unwrap_or(Value::Null),
                    "cartoes": total.first().and_then(|l| l.first()).cloned().unwrap_or(Value::Null),
                    "dia_do_anki": hoje.days_elapsed,
                    "proximo_dia_ms": fim_ms,
                }))
            }
            "config_ler" => {
                let chave = chave_ritfer(p)?;
                let r: Result<anki_proto::generic::Json> = pt.chamar(
                    CONFIG,
                    "get_config_json",
                    &anki_proto::generic::String { val: chave },
                );
                Ok(match r {
                    Ok(j) => json!({ "valor": serde_json::from_slice::<Value>(&j.json)? }),
                    Err(_) => json!({ "valor": null }),
                })
            }
            "config_gravar" => {
                // estado próprio do app na tabela config da coleção (escopo 17.9);
                // só chaves "ritfer:*", com a data da mudança para a junção por chave (17.13)
                let chave = chave_ritfer(p)?;
                let mut valor = p["valor"].clone();
                if let Some(obj) = valor.as_object_mut() {
                    obj.insert("mtime".into(), json!(agora_ms()));
                }
                let _: Empty = pt.chamar(
                    CONFIG,
                    "set_config_json_no_undo",
                    &anki_proto::config::SetConfigJsonRequest {
                        key: chave,
                        value_json: serde_json::to_vec(&valor)?,
                        undoable: false,
                    },
                )?;
                Ok(json!({ "ok": true, "valor": valor }))
            }
            "entrar" => {
                let auth: SyncAuth = pt.chamar(
                    SYNC,
                    "sync_login",
                    &SyncLoginRequest {
                        username: texto(p, "usuario")?,
                        password: texto(p, "senha")?,
                        endpoint: p["endpoint"].as_str().map(str::to_string),
                    },
                )?;
                self.auth = Some(auth);
                Ok(json!({ "ok": true }))
            }
            "estado_sync" => {
                let auth = self.auth.clone().ok_or_else(|| anyhow!("faça \"entrar\" antes"))?;
                let r: SyncStatusResponse = pt.chamar(SYNC, "sync_status", &auth)?;
                let estado = match r.required() {
                    Required::NoChanges => "em_dia",
                    Required::NormalSync => "normal",
                    Required::FullSync => "completa",
                };
                Ok(json!({ "estado": estado }))
            }
            "sincronizar" => {
                let auth = self.auth.clone().ok_or_else(|| anyhow!("faça \"entrar\" antes"))?;
                let r: SyncCollectionResponse = pt.chamar(
                    SYNC,
                    "sync_collection",
                    &SyncCollectionRequest {
                        auth: Some(auth),
                        sync_media: false,
                    },
                )?;
                // Sincronização completa nunca acontece sozinha (escopo, seção 7): a
                // interface mostra os dois lados e só depois pede o sentido.
                let resultado = match r.required() {
                    ChangesRequired::NoChanges | ChangesRequired::NormalSync => "feita",
                    ChangesRequired::FullSync => "pede_completa",
                    ChangesRequired::FullDownload => "pede_receber_tudo",
                    ChangesRequired::FullUpload => "pede_enviar_tudo",
                };
                Ok(json!({ "resultado": resultado, "mensagem": r.server_message }))
            }
            outro => bail!("pedido desconhecido: {outro:?}"),
        }
    }

    fn fila(&self) -> Result<Value> {
        let pt = &self.ponte;
        let fila: QueuedCards = pt.chamar(
            SCHED,
            "get_queued_cards",
            &GetQueuedCardsRequest {
                fetch_limit: 1,
                intraday_learning_only: false,
            },
        )?;
        let contagens = json!({
            "novos": fila.new_count,
            "aprendizado": fila.learning_count,
            "revisao": fila.review_count,
        });
        let Some(qc) = fila.cards.first() else {
            return Ok(json!({ "cartao": null, "contagens": contagens }));
        };
        let Some(card) = qc.card.as_ref() else {
            bail!("fila sem cartão");
        };
        let r: RenderCardResponse = pt.chamar(
            RENDER,
            "render_existing_card",
            &RenderExistingCardRequest {
                card_id: card.id,
                browser: false,
                partial_render: false,
            },
        )?;
        let rotulos: StringList = match &qc.states {
            Some(estados) => pt.chamar(SCHED, "describe_next_states", estados)?,
            None => StringList::default(),
        };
        let fila_nome = match qc.queue {
            0 => "novo",
            1 => "aprendizado",
            _ => "revisao",
        };
        Ok(json!({
            "cartao": {
                "id": card.id,
                "fila": fila_nome,
                "frente": juntar(&r.question_nodes),
                "verso": juntar(&r.answer_nodes),
                "css": r.css,
                "rotulos": rotulos.vals.iter().map(|r| rotulo_curto(r)).collect::<Vec<_>>(),
            },
            "contagens": contagens,
        }))
    }
}

/// Reescreve o rótulo do Anki em pt-BR ("<10 min(s)", "1,8 mês(es)", "1,9 a", com marcas
/// de isolamento U+2068/U+2069 em volta dos números) na forma natural ("<10 min",
/// "1,8 mês", "10,5 meses", "1,9 ano"). Se o formato não for reconhecido, devolve o
/// texto do Anki sem as marcas.
pub fn rotulo_curto(original: &str) -> String {
    let limpo: String = original.chars().filter(|c| !matches!(c, '\u{2068}' | '\u{2069}')).collect();
    let t = limpo.trim();
    let (menor, resto) = match t.strip_prefix('<') {
        Some(r) => ("<", r.trim_start()),
        None => ("", t),
    };
    let fim_numero = resto
        .find(|c: char| !(c.is_ascii_digit() || c == ','))
        .unwrap_or(resto.len());
    let (numero, unidade) = resto.split_at(fim_numero);
    if numero.is_empty() {
        return t.to_string();
    }
    let valor: f64 = numero.replace(',', ".").parse().unwrap_or(0.0);
    let plural = valor >= 2.0;
    let unidade = match unidade.trim() {
        "s" | "seg" | "seg(s)" => "s",
        "m" | "min" | "min(s)" => "min",
        "h" | "hora(s)" => "h",
        "d" | "dia(s)" => if plural { "dias" } else { "dia" },
        "mês(es)" | "mês" | "mes" | "mo" => if plural { "meses" } else { "mês" },
        "a" | "ano(s)" | "y" => if plural { "anos" } else { "ano" },
        _ => return t.to_string(),
    };
    format!("{menor}{numero}\u{a0}{unidade}")
}

#[cfg(test)]
mod testes {
    use super::rotulo_curto;

    #[test]
    fn rotulos_naturais() {
        assert_eq!(rotulo_curto("<\u{2068}10\u{2069} min(s)"), "<10\u{a0}min");
        assert_eq!(rotulo_curto("\u{2068}1,8\u{2069} mês(es)"), "1,8\u{a0}mês");
        assert_eq!(rotulo_curto("\u{2068}10,5\u{2069} mês(es)"), "10,5\u{a0}meses");
        assert_eq!(rotulo_curto("\u{2068}1,9\u{2069} a"), "1,9\u{a0}ano");
        assert_eq!(rotulo_curto("\u{2068}10\u{2069} dia(s)"), "10\u{a0}dias");
        assert_eq!(rotulo_curto("algo novo"), "algo novo");
    }
}

fn no_baralho(n: &DeckTreeNode) -> Value {
    json!({
        "id": n.deck_id,
        "nome": n.name,
        "novos": n.new_count,
        "aprendizado": n.learn_count,
        "revisao": n.review_count,
        "total": n.total_including_children,
        "filtrado": n.filtered,
        "recolhido": n.collapsed,
        "filhos": n.children.iter().map(no_baralho).collect::<Vec<_>>(),
    })
}

fn juntar(nos: &[RenderedTemplateNode]) -> String {
    // como o Cardly (web/src/lib/renderCard.ts, nodesToHtml)
    nos.iter()
        .filter_map(|n| match &n.value {
            Some(NoValor::Text(t)) => Some(t.clone()),
            Some(NoValor::Replacement(r)) => Some(r.current_text.clone()),
            None => None,
        })
        .collect()
}

fn chave_ritfer(p: &Value) -> Result<String> {
    let chave = texto(p, "chave")?;
    if !chave.starts_with("ritfer:") {
        bail!("só chaves \"ritfer:*\" podem ser lidas ou gravadas pela interface");
    }
    Ok(chave)
}

fn texto(v: &Value, campo: &str) -> Result<String> {
    v[campo]
        .as_str()
        .map(str::to_string)
        .ok_or_else(|| anyhow!("falta o campo {campo}"))
}

fn agora_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn agora_s() -> i64 {
    agora_ms() / 1000
}
