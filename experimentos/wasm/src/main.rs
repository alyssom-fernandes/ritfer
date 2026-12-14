// Ritfer: experimento 0.5, núcleo (rslib + camada própria) em WebAssembly.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Compilado para wasm32-unknown-emscripten com -sPROXY_TO_PTHREAD: `main` roda
// numa pthread, e a thread principal do navegador fica livre para o sistema de
// arquivos e os sockets do emscripten (que o rslib usa via tokio na sincronização).
//
// A página conversa por uma fila: `ritfer_enviar(id, json)` põe o pedido na fila
// (retorna na hora), `main` atende pela ponte única do rslib
// (`Backend::run_service_method`) e guarda a resposta, que a página busca com
// `ritfer_receber(id)`. O formato JSON segue a decisão 4 do escopo: a interface
// nunca vê protobuf nem números de serviço.

use std::collections::HashMap;
use std::collections::VecDeque;
use std::ffi::c_char;
use std::ffi::CStr;
use std::ffi::CString;
use std::sync::Condvar;
use std::sync::LazyLock;
use std::sync::Mutex;
use std::time::Instant;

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
use anki_proto::collection::OpenCollectionRequest;
use anki_proto::generic::Empty;
use anki_proto::scheduler::card_answer::Rating;
use anki_proto::scheduler::CardAnswer;
use anki_proto::scheduler::GetQueuedCardsRequest;
use anki_proto::scheduler::QueuedCards;
use anki_proto::scheduler::SchedTimingTodayResponse;
use anki_proto::scheduler::SchedulingStates;
use anki_proto::sync::SyncAuth;
use anki_proto::sync::SyncCollectionRequest;
use anki_proto::sync::SyncCollectionResponse;
use anki_proto::sync::SyncLoginRequest;
use anyhow::anyhow;
use anyhow::bail;
use anyhow::Result;
use prost::Message;
use serde_json::json;
use serde_json::Value;

const DESCRIPTORS: &[u8] = include_bytes!(env!("DESCRIPTORS_BIN"));

// ---------------------------------------------------------------- fila

static PEDIDOS: LazyLock<(Mutex<VecDeque<(u32, String)>>, Condvar)> =
    LazyLock::new(|| (Mutex::new(VecDeque::new()), Condvar::new()));
static RESPOSTAS: LazyLock<Mutex<HashMap<u32, String>>> = LazyLock::new(Default::default);

/// Põe um pedido JSON na fila. Chamado pela página; não bloqueia.
#[no_mangle]
pub unsafe extern "C" fn ritfer_enviar(id: u32, json: *const c_char) {
    let texto = unsafe { CStr::from_ptr(json) }.to_string_lossy().into_owned();
    let (fila, sinal) = &*PEDIDOS;
    fila.lock().unwrap().push_back((id, texto));
    sinal.notify_one();
}

/// Resposta do pedido `id`, ou nulo se ainda não ficou pronta. Liberar com `ritfer_liberar`.
#[no_mangle]
pub extern "C" fn ritfer_receber(id: u32) -> *mut c_char {
    match RESPOSTAS.lock().unwrap().remove(&id) {
        Some(texto) => CString::new(texto).unwrap_or_default().into_raw(),
        None => std::ptr::null_mut(),
    }
}

#[no_mangle]
pub unsafe extern "C" fn ritfer_liberar(texto: *mut c_char) {
    if !texto.is_null() {
        drop(unsafe { CString::from_raw(texto) });
    }
}

fn main() {
    let ponte = match Ponte::nova() {
        Ok(p) => p,
        Err(e) => {
            eprintln!("ritfer: falha ao iniciar o rslib: {e:#}");
            return;
        }
    };
    println!("ritfer: núcleo pronto");
    let mut estado = Estado::default();
    loop {
        let (id, texto) = {
            let (fila, sinal) = &*PEDIDOS;
            let mut fila = fila.lock().unwrap();
            loop {
                if let Some(p) = fila.pop_front() {
                    break p;
                }
                fila = sinal.wait(fila).unwrap();
            }
        };
        let inicio = Instant::now();
        let resposta = match serde_json::from_str::<Value>(&texto)
            .map_err(anyhow::Error::from)
            .and_then(|pedido| atender(&ponte, &mut estado, &pedido))
        {
            Ok(mut v) => {
                v["ms"] = json!(inicio.elapsed().as_millis() as u64);
                v
            }
            Err(e) => json!({ "erro": format!("{e:#}") }),
        };
        RESPOSTAS.lock().unwrap().insert(id, resposta.to_string());
    }
}

// ---------------------------------------------------------------- ponte

/// A ponte única: um backend do rslib e a tabela nome -> (serviço, método),
/// lida dos descritores do protobuf (padrão do Cardly, server/src/rpc.rs).
struct Ponte {
    backend: Backend,
    metodos: HashMap<(String, String), (u32, u32)>,
}

impl Ponte {
    fn nova() -> Result<Self> {
        let pool = prost_reflect::DescriptorPool::decode(DESCRIPTORS)?;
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
        let backend = init_backend(&BackendInit::default().encode_to_vec())
            .map_err(|e| anyhow!("init_backend: {e}"))?;
        Ok(Self { backend, metodos })
    }

    fn chamar<O: Message + Default>(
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
                bail!("{servico}.{metodo}: {}", erro.message)
            }
        }
    }
}

const SCHED: &str = "BackendSchedulerService";
const COL: &str = "BackendCollectionService";
const SYNC: &str = "BackendSyncService";
const RENDER: &str = "BackendCardRenderingService";

#[derive(Default)]
struct Estado {
    auth: Option<SyncAuth>,
}

fn texto(v: &Value, campo: &str) -> Result<String> {
    v[campo]
        .as_str()
        .map(str::to_string)
        .ok_or_else(|| anyhow!("falta o campo {campo}"))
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

fn atender(ponte: &Ponte, estado: &mut Estado, pedido: &Value) -> Result<Value> {
    match pedido["m"].as_str().unwrap_or("") {
        "abrir" => {
            let caminho = texto(pedido, "caminho")?;
            let base = caminho.trim_end_matches(".anki2");
            let _: Empty = ponte.chamar(
                COL,
                "open_collection",
                &OpenCollectionRequest {
                    collection_path: caminho.clone(),
                    media_folder_path: format!("{base}.media"),
                    media_db_path: format!("{base}.media.db2"),
                },
            )?;
            let hoje: SchedTimingTodayResponse =
                ponte.chamar(SCHED, "sched_timing_today", &Empty {})?;
            Ok(json!({ "ok": true, "dia_do_anki": hoje.days_elapsed }))
        }
        "fechar" => {
            let _: Empty = ponte.chamar(
                COL,
                "close_collection",
                &CloseCollectionRequest {
                    downgrade_to_schema11: false,
                },
            )?;
            Ok(json!({ "ok": true }))
        }
        "fila" => {
            let fila: QueuedCards = ponte.chamar(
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
            let Some(card) = fila.cards.first().and_then(|c| c.card.as_ref()) else {
                return Ok(json!({ "card_id": null, "contagens": contagens }));
            };
            let r: RenderCardResponse = ponte.chamar(
                RENDER,
                "render_existing_card",
                &RenderExistingCardRequest {
                    card_id: card.id,
                    browser: false,
                    partial_render: false,
                },
            )?;
            Ok(json!({
                "card_id": card.id,
                "contagens": contagens,
                "frente": juntar(&r.question_nodes),
                "verso": juntar(&r.answer_nodes),
                "css": r.css,
            }))
        }
        "responder" => {
            let card_id = pedido["card_id"]
                .as_i64()
                .ok_or_else(|| anyhow!("falta card_id"))?;
            let estados: SchedulingStates =
                ponte.chamar(SCHED, "get_scheduling_states", &CardId { cid: card_id })?;
            let (nota, novo) = match pedido["nota"].as_u64() {
                Some(1) => (Rating::Again, estados.again),
                Some(2) => (Rating::Hard, estados.hard),
                Some(3) => (Rating::Good, estados.good),
                Some(4) => (Rating::Easy, estados.easy),
                n => bail!("nota inválida: {n:?}"),
            };
            let _: anki_proto::collection::OpChanges = ponte.chamar(
                SCHED,
                "answer_card",
                &CardAnswer {
                    card_id,
                    current_state: estados.current,
                    new_state: novo,
                    rating: nota as i32,
                    answered_at_millis: pedido["agora_ms"].as_i64().unwrap_or(0),
                    milliseconds_taken: pedido["tempo_ms"].as_u64().unwrap_or(0) as u32,
                },
            )?;
            Ok(json!({ "ok": true }))
        }
        "entrar" => {
            let auth: SyncAuth = ponte.chamar(
                SYNC,
                "sync_login",
                &SyncLoginRequest {
                    username: texto(pedido, "usuario")?,
                    password: texto(pedido, "senha")?,
                    endpoint: Some(texto(pedido, "endpoint")?),
                },
            )?;
            estado.auth = Some(auth);
            Ok(json!({ "ok": true }))
        }
        "sincronizar" => {
            let auth = estado
                .auth
                .clone()
                .ok_or_else(|| anyhow!("faça \"entrar\" antes"))?;
            let r: SyncCollectionResponse = ponte.chamar(
                SYNC,
                "sync_collection",
                &SyncCollectionRequest {
                    auth: Some(auth),
                    sync_media: false,
                },
            )?;
            let pedido = match r.required() {
                anki_proto::sync::sync_collection_response::ChangesRequired::NoChanges => {
                    "normal-feita"
                }
                anki_proto::sync::sync_collection_response::ChangesRequired::NormalSync => {
                    "normal"
                }
                anki_proto::sync::sync_collection_response::ChangesRequired::FullSync => {
                    "completa"
                }
                anki_proto::sync::sync_collection_response::ChangesRequired::FullDownload => {
                    "completa-recebe"
                }
                anki_proto::sync::sync_collection_response::ChangesRequired::FullUpload => {
                    "completa-envia"
                }
            };
            Ok(json!({ "ok": true, "resultado": pedido, "mensagem": r.server_message }))
        }
        outro => bail!("pedido desconhecido: {outro:?}"),
    }
}
