// Ritfer: oráculo da fase 0.4, lado Rust.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Reproduz um `roteiro.json` (gerado por `oraculo/gerar_roteiro.py`) numa cópia
// da coleção, usando o rslib do Anki 26.11 sem Qt e sem Python. Toda chamada ao
// núcleo passa pela ponte única: `Backend::run_service_method(serviço, método,
// bytes protobuf)`. Os números de serviço e de método são lidos dos descritores
// do protobuf gerados no build do `anki_proto` (padrão do Cardly, server/src/rpc.rs),
// não ficam fixos no código.
//
// Uso: ritfer-oraculo COLECAO.anki2 ROTEIRO.json

use std::collections::HashMap;
use std::path::Path;
use std::path::PathBuf;

use anki::backend::init_backend;
use anki::backend::Backend;
use anki_proto::backend::BackendError;
use anki_proto::backend::BackendInit;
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
use anyhow::anyhow;
use anyhow::bail;
use anyhow::Context;
use anyhow::Result;
use prost::Message;
use serde::Deserialize;

/// Descritores do protobuf da versão do Anki fixada (gravados pelo build do anki_proto).
const DESCRIPTORS: &[u8] = include_bytes!(env!("DESCRIPTORS_BIN"));

/// A ponte única: um backend do rslib e a tabela nome -> (serviço, método).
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

    /// Chama `servico.metodo` (nomes do .proto: "BackendSchedulerService", "answer_card").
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

#[derive(Deserialize)]
struct Roteiro {
    dia_do_anki: u32,
    passos: Vec<Passo>,
}

#[derive(Deserialize)]
struct Passo {
    card_id: i64,
    nota: u8,
    answered_at_millis: i64,
    milliseconds_taken: u32,
    #[serde(default)]
    origem: Option<String>,
}

const SCHED: &str = "BackendSchedulerService";
const COL: &str = "BackendCollectionService";

fn caminhos_de_midia(colecao: &Path) -> (PathBuf, PathBuf) {
    // mesma regra do Anki (pylib: media_paths_from_col_path)
    let base = colecao.with_extension("");
    let base = base.to_string_lossy();
    (
        PathBuf::from(format!("{base}.media")),
        PathBuf::from(format!("{base}.media.db2")),
    )
}

fn main() -> Result<()> {
    let args: Vec<String> = std::env::args().collect();
    if args.len() != 3 {
        bail!("uso: ritfer-oraculo COLECAO.anki2 ROTEIRO.json");
    }
    let colecao = PathBuf::from(&args[1]);
    let roteiro: Roteiro = serde_json::from_str(
        &std::fs::read_to_string(&args[2]).with_context(|| format!("lendo {}", args[2]))?,
    )?;

    let ponte = Ponte::nova()?;
    let (midia, midia_db) = caminhos_de_midia(&colecao);
    let _: Empty = ponte.chamar(
        COL,
        "open_collection",
        &OpenCollectionRequest {
            collection_path: colecao.to_string_lossy().into(),
            media_folder_path: midia.to_string_lossy().into(),
            media_db_path: midia_db.to_string_lossy().into(),
        },
    )?;

    let resultado = reproduzir(&ponte, &roteiro);

    let _: Empty = ponte.chamar(
        COL,
        "close_collection",
        &CloseCollectionRequest {
            downgrade_to_schema11: false,
        },
    )?;
    let fora_de_ordem = resultado?;
    println!(
        "{} respostas reproduzidas pelo rslib (Rust); fila em outra ordem em {} passos",
        roteiro.passos.len(),
        fora_de_ordem
    );
    Ok(())
}

fn reproduzir(ponte: &Ponte, roteiro: &Roteiro) -> Result<usize> {
    let hoje: SchedTimingTodayResponse = ponte.chamar(SCHED, "sched_timing_today", &Empty {})?;
    if hoje.days_elapsed != roteiro.dia_do_anki {
        bail!(
            "dia do Anki mudou: {} -> {}; gere o roteiro de novo",
            roteiro.dia_do_anki,
            hoje.days_elapsed
        );
    }

    let mut fora_de_ordem = 0;
    for passo in &roteiro.passos {
        if passo.origem.as_deref().unwrap_or("fila") == "fila" {
            let fila: QueuedCards = ponte.chamar(
                SCHED,
                "get_queued_cards",
                &GetQueuedCardsRequest {
                    fetch_limit: 1,
                    intraday_learning_only: false,
                },
            )?;
            let topo = fila
                .cards
                .first()
                .and_then(|c| c.card.as_ref())
                .map(|c| c.id);
            if topo != Some(passo.card_id) {
                fora_de_ordem += 1;
            }
        }

        let estados: SchedulingStates = ponte.chamar(
            SCHED,
            "get_scheduling_states",
            &CardId {
                cid: passo.card_id,
            },
        )?;
        let (nota, novo) = match passo.nota {
            1 => (Rating::Again, estados.again),
            2 => (Rating::Hard, estados.hard),
            3 => (Rating::Good, estados.good),
            4 => (Rating::Easy, estados.easy),
            n => bail!("nota inválida no roteiro: {n}"),
        };
        let resposta = CardAnswer {
            card_id: passo.card_id,
            current_state: estados.current,
            new_state: novo,
            rating: nota as i32,
            answered_at_millis: passo.answered_at_millis,
            milliseconds_taken: passo.milliseconds_taken,
        };
        let _: anki_proto::collection::OpChanges =
            ponte.chamar(SCHED, "answer_card", &resposta)?;
    }
    Ok(fora_de_ordem)
}
