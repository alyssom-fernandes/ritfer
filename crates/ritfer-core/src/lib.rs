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
use std::path::Path;
use std::path::PathBuf;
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
use anki_proto::sync::SyncAuth;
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
    /// só os serviços `Backend*`, pelo nome do método: para as telas do Anki (telas_anki.rs)
    por_nome: HashMap<String, (u32, u32)>,
}

impl Ponte {
    /// `descritores`: o `anki_descriptors.bin` gravado pelo build do `anki_proto`.
    pub fn nova(descritores: &[u8]) -> Result<Self> {
        let pool = prost_reflect::DescriptorPool::decode(descritores)?;
        let (_, servicos) = anki_proto_gen::get_services(&pool);
        let mut metodos = HashMap::new();
        let mut por_nome = HashMap::new();
        for servico in &servicos {
            for metodo in servico.all_methods() {
                metodos.insert(
                    (servico.name.clone(), metodo.name.clone()),
                    (servico.index as u32, metodo.index as u32),
                );
                if servico.name.starts_with("Backend") {
                    por_nome.insert(metodo.name.clone(), (servico.index as u32, metodo.index as u32));
                }
            }
        }
        // rótulos ("10 min", "4 dias") e mensagens do rslib em português, pelas traduções do Anki
        let init = BackendInit {
            preferred_langs: vec!["pt-BR".into()],
            ..Default::default()
        };
        let backend = init_backend(&init.encode_to_vec()).map_err(|e| anyhow!("init_backend: {e}"))?;
        Ok(Self { backend, metodos, por_nome })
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

    /// Consulta SQL só de leitura, pelo comando de banco público do rslib (padrão do Amgi). Para o rslib,
    /// tudo o que não começa com `select` mexe na coleção: ele apaga o desfazer e a fila do estudo. Por
    /// isso uma consulta com `with` vai dentro de um `select`.
    pub fn consultar(&self, sql: &str, args: Value) -> Result<Vec<Vec<Value>>> {
        let com_with = sql.split_whitespace().next().is_some_and(|p| p.eq_ignore_ascii_case("with"));
        let sql = if com_with { &format!("select * from ({sql})") } else { sql };
        let saida = self.banco(json!({ "kind": "query", "sql": sql, "args": args, "first_row_only": false }))?;
        Ok(serde_json::from_slice(&saida)?)
    }

    fn banco(&self, pedido: Value) -> Result<Vec<u8>> {
        self.backend.run_db_command_bytes(pedido.to_string().as_bytes()).or_else(|erro| {
            let erro = BackendError::decode(erro.as_slice())?;
            bail!("{}", erro.message)
        })
    }

    /// Roda um comando do Anki que só devia ler, e desfaz o que ele gravar no caminho. O voltar atrás do
    /// rslib só limpa dois caches de leitura: o desfazer e a fila do estudo continuam.
    pub fn sem_gravar<T>(&self, ler: impl FnOnce(&Self) -> Result<T>) -> Result<T> {
        self.banco(json!({ "kind": "begin" }))?;
        let lido = ler(self);
        self.banco(json!({ "kind": "rollback" }))?;
        lido
    }
}

const SCHED: &str = "BackendSchedulerService";
const COL: &str = "BackendCollectionService";
const DECKS: &str = "BackendDecksService";
const SYNC: &str = "BackendSyncService";
const RENDER: &str = "BackendCardRenderingService";
const SEARCH: &str = "BackendSearchService";
const CONFIG: &str = "BackendConfigService";
const IMPEXP: &str = "BackendImportExportService";

// ---------------------------------------------------------------- contrato

mod cartoes;
mod dados;
mod plano;
mod prontos;
mod prova;
mod saude;
mod sync;
mod tts;
mod idioma;
mod relatorios;
mod nota_idioma;
mod opcoes;
mod telas_anki;
// pacote P da rodada 3: criar cartão de qualquer tipo e ações do navegador
mod paridade;
// pacote I da rodada 3: importar .apkg e CSV
mod importar;
// onda 2, pacote C1: baralhos, tabela de cartões, manutenção, tipos de nota, planilha e o desfazer
mod desfazer;
mod gestao;
mod manutencao;
mod planilha;
mod tabela;
mod tipos;
pub use telas_anki::arquivo_da_tela;
pub use telas_anki::tipo_da_tela;
pub use telas_anki::METODOS_TELAS;

/// O contrato de aplicação: recebe um pedido JSON, devolve uma resposta JSON.
///
/// A casca (Tauri, wasm, servidor de desenvolvimento) cria o `Nucleo`, diz onde
/// ficam os dados do app (`com_pasta_dados`) e abre a coleção pelos métodos Rust
/// (`abrir`, `importar_colpkg`). A interface só manda JSON e nunca passa caminho
/// de arquivo, a não ser que a casca permita (`permitir_caminhos`, só para os
/// testes e o experimento wasm).
pub struct Nucleo {
    ponte: Ponte,
    auth: Option<SyncAuth>,
    servidor: Option<Value>,
    server_media_usn: Option<i32>,
    colecao: Option<PathBuf>,
    /// o caminho do último `abrir`, mesmo que tenha falhado: a restauração de um backup
    /// sem coleção aberta (a tela de falha) precisa saber onde a coleção fica
    colecao_esperada: Option<PathBuf>,
    pasta_dados: Option<PathBuf>,
    permitir_caminhos: bool,
    /// quantos backups guardar e o teto de bytes somados (dados.rs); cada casca escolhe
    manter_backups: usize,
    teto_backups: Option<u64>,
    /// pasta própria dos backups, fora da pasta de dados (pacote N da rodada 3: no PWA, fora do
    /// IndexedDB que vai para a memória na abertura); sem ela, `<pasta de dados>/backups`
    pasta_backups: Option<PathBuf>,
    /// a sincronização de mídia roda em segundo plano no rslib, e o erro dela só aparece uma
    /// vez em `media_sync_status`: o núcleo guarda o último para a tela (sync.rs)
    midia_iniciada: bool,
    midia_erro: Option<Value>,
    /// para cada escolha de baralho na pilha do desfazer, a ação que estava embaixo (desfazer.rs)
    sob_escolha: Vec<Option<(String, u32)>>,
    /// os arquivos que `exportar` deixou na pasta temporária (gestao.rs)
    exportados: Vec<String>,
    /// a prática de língua deste aparelho, que veio junto do pedido: o backup que o pedido fizer
    /// guarda uma cópia ao lado do .colpkg (dados.rs)
    pratica: Option<String>,
}

impl Nucleo {
    pub fn novo(descritores: &[u8]) -> Result<Self> {
        Ok(Self {
            ponte: Ponte::nova(descritores)?,
            auth: None,
            servidor: None,
            server_media_usn: None,
            colecao: None,
            colecao_esperada: None,
            pasta_dados: None,
            permitir_caminhos: false,
            manter_backups: dados::MANTER_PADRAO,
            teto_backups: None,
            pasta_backups: None,
            midia_iniciada: false,
            midia_erro: None,
            sob_escolha: Vec::new(),
            exportados: Vec::new(),
            pratica: None,
        })
    }

    /// Quantos backups guardar e, se houver, o teto de bytes de todos somados. O mais novo
    /// fica sempre, mesmo maior que o teto. Padrão: 30, sem teto (o app do computador).
    pub fn com_limite_backups(mut self, quantos: usize, teto_bytes: Option<u64>) -> Self {
        self.manter_backups = quantos.max(1);
        self.teto_backups = teto_bytes;
        self
    }

    /// Pasta dos dados do app neste aparelho: backups, histórico de sincronização e
    /// o login do servidor. Lê o login gravado, se houver.
    pub fn com_pasta_dados(mut self, pasta: impl Into<PathBuf>) -> Self {
        let pasta = pasta.into();
        let _ = std::fs::create_dir_all(&pasta);
        self.pasta_dados = Some(pasta);
        self.carregar_login();
        self
    }

    /// Deixa a interface mandar `abrir` com caminho (testes e experimento wasm).
    pub fn permitir_caminhos(mut self, sim: bool) -> Self {
        self.permitir_caminhos = sim;
        self
    }

    pub fn ponte(&self) -> &Ponte {
        &self.ponte
    }

    pub fn colecao(&self) -> Option<&Path> {
        self.colecao.as_deref()
    }

    /// Abre a coleção (o arquivo collection.anki2; a mídia fica ao lado).
    pub fn abrir(&mut self, caminho: &Path) -> Result<Value> {
        self.colecao_esperada = Some(caminho.to_path_buf());
        let (midia, midia_db) = caminhos_de_midia(caminho);
        // como o Anki do computador: a pasta de mídia existe sempre (o backup exige)
        std::fs::create_dir_all(&midia)?;
        let _: Empty = self.ponte.chamar(
            COL,
            "open_collection",
            &OpenCollectionRequest {
                collection_path: caminho.to_string_lossy().into(),
                media_folder_path: midia.to_string_lossy().into(),
                media_db_path: midia_db.to_string_lossy().into(),
            },
        )?;
        self.colecao = Some(caminho.to_path_buf());
        // o app fechou no meio da revisão final: os cartões voltam para casa
        self.prova_guardar()?;
        let hoje: SchedTimingTodayResponse =
            self.ponte.chamar(SCHED, "sched_timing_today", &Empty {})?;
        Ok(json!({ "ok": true, "dia_do_anki": hoje.days_elapsed }))
    }

    /// Fecha a coleção, se estiver aberta. O caminho fica guardado para reabrir.
    pub fn fechar(&mut self) -> Result<()> {
        // sem coleção aberta não há o que fechar (primeira abertura, importação inicial);
        // a mensagem de erro do Anki muda com o idioma, então não dá para depender dela
        if !self.aberta() {
            return Ok(());
        }
        let r: Result<Empty> = self.ponte.chamar(
            COL,
            "close_collection",
            &CloseCollectionRequest {
                downgrade_to_schema11: false,
            },
        );
        match r {
            Ok(_) => Ok(()),
            Err(e) if e.to_string().to_lowercase().replace(' ', "").contains("notopen") => Ok(()),
            Err(e) => Err(e),
        }
    }

    pub fn aberta(&self) -> bool {
        let r: Result<SchedTimingTodayResponse> =
            self.ponte.chamar(SCHED, "sched_timing_today", &Empty {});
        r.is_ok()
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
        self.pratica = p["pratica"].as_str().map(str::to_string);
        let pt = &self.ponte;
        match p["m"].as_str().unwrap_or("") {
            "estado" => Ok(json!({
                "aberta": self.aberta(),
                "servidor": self.servidor.clone(),
                "pode_importar": self.colecao.is_some() || self.pasta_dados.is_some(),
            })),
            "abrir" => {
                if !self.permitir_caminhos {
                    bail!("a interface não abre coleções por caminho");
                }
                let caminho = PathBuf::from(texto(p, "caminho")?);
                self.abrir(&caminho)
            }
            "fechar" => {
                self.fechar()?;
                Ok(json!({ "ok": true }))
            }
            "importar" => {
                // só no PWA (wasm), onde os caminhos são do sistema de arquivos virtual da página
                if !self.permitir_caminhos {
                    bail!("a interface não importa por caminho");
                }
                let origem = PathBuf::from(texto(p, "origem")?);
                let destino = match p["destino"].as_str() {
                    Some(d) => PathBuf::from(d),
                    None => self.colecao.clone().ok_or_else(|| anyhow!("falta o destino"))?,
                };
                self.importar_colpkg_em(&origem, &destino)
            }
            "baralhos" => {
                let arvore: DeckTreeNode =
                    pt.chamar(DECKS, "deck_tree", &DeckTreeRequest { now: agora_s() })?;
                let atual: anki_proto::decks::Deck =
                    pt.chamar(DECKS, "get_current_deck", &Empty {})?;
                let hoje: SchedTimingTodayResponse = pt.chamar(SCHED, "sched_timing_today", &Empty {})?;
                Ok(json!({
                    "atual": atual.id,
                    "voltas": self.proximas_voltas(hoje.days_elapsed)?,
                    "baralhos": self.sem_o_plano(arvore.children.iter().map(no_baralho).collect())?,
                }))
            }
            // criar baralho e as opções principais dele (opcoes.rs)
            "baralho_criar" => self.baralho_criar(p),
            "opcoes_ler" => self.opcoes_ler(p),
            "opcoes_gravar" => self.opcoes_gravar(p),
            "dias_leves" => self.dias_leves(p),
            "escolher_baralho" => {
                let did = p["deck_id"].as_i64().ok_or_else(|| anyhow!("falta deck_id"))?;
                self.escolher_baralho(did)?;
                Ok(json!({ "ok": true }))
            }
            "fila" => self.fila(),
            // resposta digitada (cartoes.rs)
            "comparar" => self.comparar(p),
            // edição da nota (cartoes.rs); entra no desfazer do Anki
            "nota_ler" => self.nota_ler(p),
            "nota_gravar" => self.nota_gravar(p),
            // busca com a sintaxe do Anki (cartoes.rs)
            "buscar" => self.buscar(p),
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
                // daqui em diante a resposta está gravada: nada mais pode virar erro, ou a tela diria
                // que ela não foi (e a pessoa responderia de novo)
                // quando o cartão volta, lido do próprio cartão (para o leitor de tela dizer a data)
                let mut r = json!({ "ok": true, "volta_ms": self.quando_volta(card_id).unwrap_or(Value::Null) });
                // o próximo cartão na mesma viagem: a tela não espera outra ida ao núcleo (D4)
                if p["proximo"].as_bool() == Some(true) {
                    match self.fila() {
                        Ok(f) => r["proximo"] = f,
                        Err(e) => {
                            r["proximo"] = Value::Null;
                            r["proximo_erro"] = json!(format!("{e:#}"));
                        }
                    }
                }
                Ok(r)
            }
            // ações de emergência no estudo: as duas entram no desfazer do Anki
            "adiar" | "suspender" => {
                use anki_proto::scheduler::bury_or_suspend_cards_request::Mode;
                // com note_id, a nota inteira (o "=" e o "!" do Anki)
                let nota = p["note_id"].as_i64();
                let id = p["card_id"].as_i64();
                if nota.is_none() && id.is_none() {
                    bail!("falta card_id");
                }
                let modo = if p["m"] == "adiar" { Mode::BuryUser } else { Mode::Suspend };
                let r: anki_proto::collection::OpChangesWithCount = pt.chamar(
                    SCHED,
                    "bury_or_suspend_cards",
                    &anki_proto::scheduler::BuryOrSuspendCardsRequest {
                        card_ids: if nota.is_some() { vec![] } else { id.into_iter().collect() },
                        note_ids: nota.into_iter().collect(),
                        mode: modo as i32,
                    },
                )?;
                Ok(json!({ "ok": true, "cartoes": r.count }))
            }
            // qualquer ação, com o nome dela (desfazer.rs)
            "desfazer" => self.desfazer(p["passo"].as_u64().map(|n| n as u32)),
            "desfazer_estado" => self.desfazer_estado(),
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
            "resumo" => self.resumo(),
            "config_ler" => {
                let chave = chave_ritfer(p)?;
                Ok(json!({ "valor": self.ler_config(&chave)? }))
            }
            "config_gravar" => {
                // estado próprio do app na tabela config da coleção (escopo 17.9);
                // só chaves "ritfer:*", com a data da mudança para a junção por chave (17.13)
                let chave = chave_ritfer(p)?;
                let mut valor = p["valor"].clone();
                if let Some(obj) = valor.as_object_mut() {
                    obj.insert("mtime".into(), json!(agora_ms()));
                }
                self.gravar_config(&chave, &valor)?;
                Ok(json!({ "ok": true, "valor": valor }))
            }
            // sincronização (sync.rs)
            "entrar" => self.entrar(p),
            "sair" => self.sair(),
            "estado_sync" => self.estado_sync(),
            "sincronizar" => self.sincronizar(),
            "sincronizar_completa" => self.sincronizar_completa(p),
            "estado_midia" => self.estado_midia(),
            "historico_sync" => self.ler_historico_sync(),
            // backups (dados.rs)
            "backup_criar" => self.criar_backup("manual"),
            "backups" => self.listar_backups(),
            "backup_restaurar" => self.restaurar_backup(&texto(p, "nome")?),
            "backup_apagar" => self.apagar_backup(&texto(p, "nome")?),
            "backup_pratica_ler" => self.ler_pratica_do_backup(&texto(p, "nome")?),
            // "Levar para o Anki": um .colpkg fora da pasta de backups, que a casca entrega e apaga
            "exportar_anki" => self.exportar_anki(),
            // a coleção que não abriu e ficou guardada de lado (dados.rs; rodada 3, pacote N)
            "guardadas" => self.listar_guardadas(),
            "guardada_apagar" => self.apagar_guardada(&texto(p, "carimbo")?),
            // cartões suspensos ou adiados de volta à fila; entram no desfazer do Anki
            "reativar" => {
                let ids: Vec<i64> = p["card_ids"]
                    .as_array()
                    .ok_or_else(|| anyhow!("falta card_ids"))?
                    .iter()
                    .filter_map(Value::as_i64)
                    .collect();
                if ids.is_empty() {
                    return Ok(json!({ "ok": true, "cartoes": 0 }));
                }
                let n = ids.len();
                let _: OpChanges = pt.chamar(
                    SCHED,
                    "restore_buried_and_suspended_cards",
                    &anki_proto::cards::CardIds { cids: ids },
                )?;
                Ok(json!({ "ok": true, "cartoes": n }))
            }
            "desenterrar_baralho" => {
                use anki_proto::scheduler::unbury_deck_request::Mode;
                let deck_id = match p["deck_id"].as_i64() {
                    Some(d) => d,
                    None => {
                        let atual: anki_proto::decks::Deck =
                            pt.chamar(DECKS, "get_current_deck", &Empty {})?;
                        atual.id
                    }
                };
                // "usuario": só os adiados à mão; "agendador": só os irmãos; padrão: todos
                let modo = match p["modo"].as_str() {
                    Some("usuario") => Mode::UserOnly,
                    Some("agendador") => Mode::SchedOnly,
                    _ => Mode::All,
                };
                let _: OpChanges = pt.chamar(
                    SCHED,
                    "unbury_deck",
                    &anki_proto::scheduler::UnburyDeckRequest { deck_id, mode: modo as i32 },
                )?;
                Ok(json!({ "ok": true, "deck_id": deck_id }))
            }
            // planejador (plano.rs) e saúde (saude.rs)
            "plano_aplicar" => self.plano_aplicar(p),
            "plano_encerrar" => self.plano_encerrar(),
            "plano_novos" => self.plano_novos(p),
            // a prova com data (prova.rs): as contas, a fatia do dia da revisão final e os novos por dia
            "prova_contas" => self.prova_contas(p),
            "prova_montar" => self.prova_montar(p),
            "prova_guardar" => self.prova_guardar(),
            "prova_ritmo" => self.prova_ritmo(p),
            "saude" => self.saude(),
            "tts_tipos" => self.tts_tipos(),
            "tts_candidatos" => self.tts_candidatos(p),
            "midia_adicionar" => self.midia_adicionar(p),
            "tts_anexar" => self.tts_anexar(p),
            // estudo de idioma (idioma.rs)
            "notas_estudo" => self.notas_estudo(p),
            "nota_criar" => self.nota_criar(p),
            "marcas_ler" => self.marcas_ler(),
            "marcas_gravar" => self.marcas_gravar(p),
            "fila_escuta" => self.fila_escuta(p),
            "bandeira" => self.bandeira(p),
            "relatorios" => self.relatorios(),
            "ordenar_novos" => self.ordenar_novos(p),
            "adiar_bloco" => self.adiar_bloco(p),
            "novos_hoje" => self.novos_hoje(p),
            "nota_idioma_criar" => self.nota_idioma_criar(p),
            "liberar_irmaos" => self.liberar_irmaos(),
            "calibracao" => self.calibracao(p),
            "oclusao_criar" => self.oclusao_criar(p),
            "baralho_pronto" => self.baralho_pronto(p),
            "prontos_tem" => self.prontos_tem(),
            "tela_anki" => self.tela_anki_json(p),
            // pacote P da rodada 3 (paridade.rs): criar cartão de qualquer tipo de nota e ações
            // do navegador em vários cartões; todas entram no desfazer do Anki
            "novo_cartao_opcoes" => self.novo_cartao_opcoes(),
            "nota_adicionar" => self.nota_adicionar(p),
            "notas_excluir" => self.notas_excluir(p),
            "cartoes_baralho" => self.cartoes_baralho(p),
            "cartoes_suspender" => self.cartoes_suspender(p, true),
            "cartoes_reativar" => self.cartoes_suspender(p, false),
            "notas_etiquetas" => self.notas_etiquetas(p),
            // fim do bloco do pacote P
            // importar .apkg e CSV para dentro da coleção (importar.rs; rodada 3, pacote I)
            "importar_parte" => self.importar_parte(p),
            "importar_descartar" => self.importar_descartar(p),
            "importar_apkg" => self.importar_apkg(p),
            "csv_metadados" => self.csv_metadados(p),
            "importar_csv" => self.importar_csv(p),
            // onda 2, pacote C1
            "csv_preparar" => self.csv_preparar(p),
            "baralho_renomear" => self.baralho_renomear(p),
            "baralho_mover" => self.baralho_mover(p),
            "baralho_excluir" => self.baralho_excluir(p),
            "exportar" => self.exportar(p),
            "exportado_ler" => self.exportado_ler(p),
            "exportado_apagar" => self.exportado_apagar(p),
            "limite_hoje" => self.limite_hoje(p),
            "liberar_hoje" => self.liberar_hoje(p),
            "notas_criar" => self.notas_criar(p),
            "nota_repetida" => self.nota_repetida(p),
            "substituir" => self.substituir(p),
            "linhas" => self.linhas(p),
            "lote" => self.lote(p),
            "cartao_info" => self.cartao_info(p),
            "verificar_banco" => self.verificar_banco(),
            "verificar_midia" => self.verificar_midia(),
            "midia_lixeira" => self.midia_lixeira(p),
            "midia_lixeira_esvaziar" => self.lixeira("empty_trash"),
            "midia_lixeira_restaurar" => self.lixeira("restore_trash"),
            "cartoes_vazios" => self.cartoes_vazios(),
            "cartoes_vazios_excluir" => self.cartoes_vazios_excluir(p),
            "tipos_ler" => self.tipos_ler(),
            "tipo_ler" => self.tipo_ler(p),
            "tipo_gravar" => self.tipo_gravar(p),
            "tipo_copiar" => self.tipo_copiar(p),
            "tipo_excluir" => self.tipo_excluir(p),
            "tipo_previa" => self.tipo_previa(p),
            "tipo_troca_ler" => self.tipo_troca_ler(p),
            "tipo_trocar" => self.tipo_trocar(p),
            outro => bail!("pedido desconhecido: {outro:?}"),
        }
    }

    fn resumo(&self) -> Result<Value> {
        // o que o planejador de atraso precisa (escopo 17.2): acúmulo real,
        // dias sem estudar e o tempo médio por resposta, medido no revlog
        let pt = &self.ponte;
        let vencidos = self.contar("is:due -is:suspended -is:buried")?;
        let em_filtrados = self.contar("is:due -is:suspended -is:buried deck:filtered")?;
        let hoje: SchedTimingTodayResponse = pt.chamar(SCHED, "sched_timing_today", &Empty {})?;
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
        let arvore: DeckTreeNode = pt.chamar(DECKS, "deck_tree", &DeckTreeRequest { now: agora_s() })?;
        let (novos, revisoes) = arvore.children.iter().map(gestao::segurados).fold((0, 0), |a, b| (a.0 + b.0, a.1 + b.1));
        let primeira = |l: &Vec<Vec<Value>>, i: usize| {
            l.first().and_then(|x| x.get(i)).cloned().unwrap_or(Value::Null)
        };
        Ok(json!({
            "vencidos": vencidos,
            "vencidos_em_filtrados": em_filtrados,
            "dias_sem_estudar": primeira(&ultimo, 0),
            "media_ms_resposta": primeira(&media, 0),
            "respostas_na_media": primeira(&media, 1),
            "cartoes": primeira(&total, 0),
            "dia_do_anki": hoje.days_elapsed,
            "proximo_dia_ms": fim_ms,
            "novos_segurados": novos,
            "revisoes_seguradas": revisoes,
        }))
    }

    /// Quando o cartão volta, em ms desde 1970: o começo do dia do Anki para revisões
    /// (fila 2 e 3, `due` em dias) e a hora exata no aprendizado (fila 1, `due` em segundos).
    fn quando_volta(&self, card_id: i64) -> Result<Value> {
        let pt = &self.ponte;
        let card: anki_proto::cards::Card = pt.chamar(cartoes::CARDS, "get_card", &CardId { cid: card_id })?;
        Ok(match card.queue {
            1 => json!(card.due as i64 * 1000),
            2 | 3 => {
                let hoje: SchedTimingTodayResponse = pt.chamar(SCHED, "sched_timing_today", &Empty {})?;
                let dias = card.due as i64 - hoje.days_elapsed as i64;
                json!((hoje.next_day_at + (dias - 1) * 86_400) * 1000)
            }
            _ => Value::Null,
        })
    }

    /// Quantos cartões uma busca do Anki encontra.
    fn contar(&self, busca: &str) -> Result<usize> {
        let r: anki_proto::search::SearchResponse = self.ponte.chamar(
            SEARCH,
            "search_cards",
            &anki_proto::search::SearchRequest {
                search: busca.into(),
                order: None,
            },
        )?;
        Ok(r.ids.len())
    }

    fn ler_config(&self, chave: &str) -> Result<Value> {
        let r: Result<anki_proto::generic::Json> = self.ponte.chamar(
            CONFIG,
            "get_config_json",
            &anki_proto::generic::String { val: chave.into() },
        );
        Ok(match r {
            Ok(j) => serde_json::from_slice::<Value>(&j.json)?,
            Err(_) => Value::Null,
        })
    }

    /// Uma preferência do app não é uma ação da pessoa: fica fora do desfazer e não mexe nele. O
    /// `set_config_json_no_undo` do rslib, apesar do nome, limpa a pilha e a fila do estudo (D11);
    /// este, com `undoable: false`, só não entra nela.
    fn gravar_config(&self, chave: &str, valor: &Value) -> Result<()> {
        let _: OpChanges = self.ponte.chamar(
            CONFIG,
            "set_config_json",
            &anki_proto::config::SetConfigJsonRequest {
                key: chave.into(),
                value_json: serde_json::to_vec(valor)?,
                undoable: false,
            },
        )?;
        Ok(())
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
        let (frente, verso, digitar) =
            self.lados_com_digitar(card, juntar(&r.question_nodes), juntar(&r.answer_nodes))?;
        let fila_nome = match qc.queue {
            0 => "novo",
            1 => "aprendizado",
            _ => "revisao",
        };
        let op = self.opcoes_do_cartao(card);
        Ok(json!({
            "cartao": {
                "id": card.id,
                "note_id": card.note_id,
                // de que baralho ele é (num filtrado, o de origem): a voz e a correção seguem a língua dele
                "baralho": if card.original_deck_id != 0 { card.original_deck_id } else { card.deck_id },
                // qual modelo do tipo de nota (0 = o primeiro): o Anki põe `card{ord+1}` no body
                "ord": card.template_idx,
                // as opções de áudio da predefinição do baralho, como o Anki lê (cards.py, autoplay e replay_question_audio_on_answer_side)
                "audio": { "tocar_sozinho": !op.disable_autoplay, "repetir_pergunta": !op.skip_question_when_replaying_answer },
                // cronômetro e avanço automático, da mesma predefinição (reviewer.py, timer e auto_advance)
                "tempo": tempo_do_cartao(&op),
                "bandeira": card.flags & 7,
                "lapsos": card.lapses,
                "fila": fila_nome,
                "frente": frente,
                "verso": verso,
                "digitar": digitar,
                "css": r.css,
                "rotulos": rotulos.vals.iter().map(|r| rotulo_curto(r)).collect::<Vec<_>>(),
            },
            "contagens": contagens,
            // a fatia da revisão final: as respostas não mudam as datas (prova.rs)
            "prova": card.deck_id == self.fatia_da_prova() && card.original_deck_id != 0,
        }))
    }

    /// As opções da predefinição do baralho do cartão (áudio, cronômetro, avanço automático); num
    /// filtrado, as do baralho de origem, como no Anki. Se a leitura falhar, vale o padrão do
    /// Anki (áudio ligado, sem cronômetro): o estudo não pode parar por isso.
    fn opcoes_do_cartao(&self, card: &anki_proto::cards::Card) -> anki_proto::deck_config::deck_config::Config {
        let did = if card.original_deck_id != 0 { card.original_deck_id } else { card.deck_id };
        let ler = || -> Result<anki_proto::deck_config::deck_config::Config> {
            let deck: anki_proto::decks::Deck = self.ponte.chamar(DECKS, "get_deck", &DeckId { did })?;
            let dcid = match deck.kind {
                Some(anki_proto::decks::deck::Kind::Normal(n)) => n.config_id,
                _ => 1,
            };
            let conf: anki_proto::deck_config::DeckConfig = self.ponte.chamar(
                "BackendDeckConfigService",
                "get_deck_config",
                &anki_proto::deck_config::DeckConfigId { dcid },
            )?;
            Ok(conf.config.unwrap_or_default())
        };
        ler().unwrap_or_default()
    }
}

/// O cronômetro e o avanço automático do Anki, com o nome do que acontece no fim de cada tempo.
/// Zero segundo quer dizer que aquele lado espera a pessoa.
fn tempo_do_cartao(c: &anki_proto::deck_config::deck_config::Config) -> Value {
    use anki_proto::deck_config::deck_config::config::{AnswerAction, QuestionAction};
    let na_pergunta = match QuestionAction::try_from(c.question_action) {
        Ok(QuestionAction::ShowReminder) => "aviso",
        _ => "resposta",
    };
    let na_resposta = match AnswerAction::try_from(c.answer_action) {
        Ok(AnswerAction::AnswerAgain) => "1",
        Ok(AnswerAction::AnswerHard) => "2",
        Ok(AnswerAction::AnswerGood) => "3",
        Ok(AnswerAction::ShowReminder) => "aviso",
        _ => "adiar",
    };
    json!({
        "mostrar": c.show_timer,
        "parar_na_resposta": c.stop_timer_on_answer,
        "teto_s": c.cap_answer_time_to_secs,
        "pergunta_s": c.seconds_to_show_question,
        "resposta_s": c.seconds_to_show_answer,
        "na_pergunta": na_pergunta,
        "na_resposta": na_resposta,
        "espera_audio": c.wait_for_audio,
    })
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
    let (novos_segurados, revisoes_seguradas) = gestao::segurados(n);
    json!({
        "id": n.deck_id,
        "nome": n.name,
        "novos": n.new_count,
        "aprendizado": n.learn_count,
        "revisao": n.review_count,
        "total": n.total_including_children,
        "novos_segurados": novos_segurados,
        "revisoes_seguradas": revisoes_seguradas,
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

/// A mídia fica ao lado da coleção, como no Anki: collection.media e collection.media.db2.
pub fn caminhos_de_midia(colecao: &Path) -> (PathBuf, PathBuf) {
    let base = colecao.with_extension("");
    let base = base.to_string_lossy();
    (
        PathBuf::from(format!("{base}.media")),
        PathBuf::from(format!("{base}.media.db2")),
    )
}

fn agora_s() -> i64 {
    agora_ms() / 1000
}
