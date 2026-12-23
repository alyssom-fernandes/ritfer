// Ritfer: gerir baralhos e o limite de hoje, exportar e criar várias notas (onda 2, C1).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Tudo pelos serviços do rslib, como no Anki do computador: `rename_deck`, `reparent_decks`,
// `remove_decks`, `export_anki_package`, `export_note_csv`, `update_deck_configs` (o "Somente
// hoje" das opções), `add_notes` e `find_and_replace`.

use anki_proto::cards::CardIds;
use anki_proto::collection::OpChangesWithCount;
use anki_proto::decks::Deck;
use anki_proto::decks::DeckIds;
use anki_proto::decks::DeckNames;
use anki_proto::generic::UInt32;
use anki_proto::import_export::export_limit::Limit;
use anki_proto::import_export::ExportAnkiPackageOptions;
use anki_proto::import_export::ExportAnkiPackageRequest;
use anki_proto::import_export::ExportLimit;
use anki_proto::import_export::ExportNoteCsvRequest;
use anki_proto::notes::note_fields_check_response::State;
use anki_proto::notes::AddNoteRequest;
use anki_proto::notes::AddNotesRequest;
use anki_proto::notes::AddNotesResponse;
use anki_proto::notes::Note;
use anki_proto::notes::NoteFieldsCheckResponse;
use anki_proto::notetypes::NotetypeId;
use base64::Engine;

use super::cartoes::NOTES;
use super::paridade::ids;
use super::paridade::lista_ids;
use super::*;

/// O tamanho de cada parte de `exportado_ler`, antes do base64.
const PARTE: usize = 3 * 1024 * 1024;

impl Nucleo {
    fn baralho(&self, did: i64) -> Result<Deck> {
        self.ponte.chamar(DECKS, "get_deck", &DeckId { did })
    }

    /// `{"m": "baralho_renomear", "deck_id", "nome"}`: troca o último pedaço do nome.
    pub(crate) fn baralho_renomear(&self, p: &Value) -> Result<Value> {
        let did = p["deck_id"].as_i64().ok_or_else(|| anyhow!("falta deck_id"))?;
        let nome = texto(p, "nome")?;
        let nome = nome.trim();
        if nome.is_empty() {
            bail!("escreva um nome");
        }
        if nome.contains("::") {
            bail!("o nome não pode ter \u{201c}::\u{201d}");
        }
        let atual = self.baralho(did)?.name;
        let novo = match atual.rsplit_once("::") {
            Some((pais, _)) => format!("{pais}::{nome}"),
            None => nome.to_string(),
        };
        if novo != atual {
            let _: OpChanges = self.ponte.chamar(
                DECKS,
                "rename_deck",
                &anki_proto::decks::RenameDeckRequest { deck_id: did, new_name: novo },
            )?;
        }
        Ok(json!({ "ok": true, "nome": self.baralho(did)?.name }))
    }

    /// `{"m": "baralho_mover", "deck_ids", "pai_id" (nulo = no topo)}`.
    pub(crate) fn baralho_mover(&self, p: &Value) -> Result<Value> {
        let deck_ids = ids(p, "deck_ids").ok_or_else(|| anyhow!("falta deck_ids"))?;
        let pai = p["pai_id"].as_i64().unwrap_or(0);
        if pai != 0 {
            let alvo = self.baralho(pai)?;
            if matches!(alvo.kind, Some(anki_proto::decks::deck::Kind::Filtered(_))) {
                bail!("este baralho é temporário e não guarda outros");
            }
            // o Anki pula em silêncio; dizer é melhor
            for did in &deck_ids {
                let nome = self.baralho(*did)?.name;
                if *did == pai || alvo.name.starts_with(&format!("{nome}::")) {
                    bail!("um baralho não cabe dentro dele mesmo");
                }
            }
        }
        let r: OpChangesWithCount = self.em_um_passo("Mover baralho", |n| {
            n.ponte.chamar(
                DECKS,
                "reparent_decks",
                &anki_proto::decks::ReparentDecksRequest { deck_ids, new_parent: pai },
            )
        })?;
        Ok(json!({ "ok": true, "baralhos": r.count }))
    }

    /// `{"m": "baralho_excluir", "deck_ids", "previa"?}`: os baralhos, os de dentro e os cartões.
    pub(crate) fn baralho_excluir(&self, p: &Value) -> Result<Value> {
        let pedidos = ids(p, "deck_ids").ok_or_else(|| anyhow!("falta deck_ids"))?;
        let mut todos = std::collections::BTreeSet::new();
        for did in &pedidos {
            let nomes: DeckNames = self.ponte.chamar(DECKS, "get_deck_and_child_names", &DeckId { did: *did })?;
            todos.extend(nomes.entries.iter().map(|d| d.id));
        }
        if todos.contains(&1) {
            bail!("o baralho padrão não pode ser excluído");
        }
        let mut cartoes = 0;
        for did in &todos {
            if !matches!(self.baralho(*did)?.kind, Some(anki_proto::decks::deck::Kind::Filtered(_))) {
                // os cartões emprestados a um filtrado também são deste baralho, mas o Anki só exclui
                // os que estão nele agora; os outros voltam para "Padrão"
                cartoes += self.contar(&format!("did:{did}"))?;
            }
        }
        if p["previa"].as_bool() != Some(true) && !todos.is_empty() {
            let r: OpChangesWithCount = self.ponte.chamar(DECKS, "remove_decks", &DeckIds { dids: pedidos })?;
            cartoes = r.count as usize;
        }
        Ok(json!({ "ok": true, "cartoes": cartoes, "baralhos": todos.len() }))
    }

    // ------------------------------------------------------------ exportar

    /// `{"m": "exportar", "baralho"?, "busca"?, "formato": "apkg" | "txt", "agendamento"?,
    /// "midia"?}`: o arquivo na pasta temporária do sistema (`/tmp` no WebAssembly).
    pub(crate) fn exportar(&mut self, p: &Value) -> Result<Value> {
        let formato = texto(p, "formato")?;
        let baralho = p["baralho"].as_i64();
        let busca = p["busca"].as_str().map(str::trim).filter(|b| !b.is_empty());
        let nome_baralho = match baralho {
            Some(did) => Some(self.baralho(did)?.name),
            None => None,
        };
        let no_baralho = match &nome_baralho {
            Some(nome) => self.busca_do_baralho(nome)?,
            None => String::new(),
        };
        let filtro = match busca {
            Some(b) => format!("{no_baralho} ({b})").trim().to_string(),
            None => no_baralho,
        };
        let cids = self.procurar("search_cards", filtro)?;
        if cids.is_empty() {
            bail!("não há cartões para exportar");
        }
        let cartoes = cids.len();
        let limite = ExportLimit {
            limit: Some(match (baralho, busca) {
                (Some(did), None) => Limit::DeckId(did),
                (None, None) => Limit::WholeCollection(Empty {}),
                _ => Limit::CardIds(CardIds { cids }),
            }),
        };
        for velho in std::mem::take(&mut self.exportados) {
            let _ = std::fs::remove_file(std::env::temp_dir().join(velho));
        }
        let pasta = std::env::temp_dir();
        std::fs::create_dir_all(&pasta)?;
        let base = nome_de_arquivo(nome_baralho.as_deref().and_then(|n| n.rsplit("::").next()).unwrap_or("Ritfer"));
        let base = format!("{base}-{}", dados::carimbo());
        let mut nome = format!("{base}.{formato}");
        let mut n = 2;
        while pasta.join(&nome).exists() {
            nome = format!("{base}-{n}.{formato}");
            n += 1;
        }
        let destino = pasta.join(&nome);
        let out_path = destino.to_string_lossy().to_string();
        let _: UInt32 = match formato.as_str() {
            "apkg" => {
                let agendamento = p["agendamento"].as_bool().unwrap_or(false);
                self.ponte.chamar(
                    IMPEXP,
                    "export_anki_package",
                    &ExportAnkiPackageRequest {
                        out_path,
                        options: Some(ExportAnkiPackageOptions {
                            with_scheduling: agendamento,
                            with_deck_configs: agendamento,
                            with_media: p["midia"].as_bool().unwrap_or(true),
                            legacy: false,
                        }),
                        limit: Some(limite),
                    },
                )?
            }
            "txt" => self.ponte.chamar(
                IMPEXP,
                "export_note_csv",
                &ExportNoteCsvRequest {
                    out_path,
                    with_html: false,
                    with_tags: true,
                    with_deck: true,
                    with_notetype: false,
                    with_guid: false,
                    limit: Some(limite),
                },
            )?,
            f => bail!("formato desconhecido: {f}"),
        };
        self.exportados.push(nome.clone());
        let bytes = std::fs::metadata(&destino)?.len();
        Ok(json!({ "caminho": destino.to_string_lossy(), "nome": nome, "bytes": bytes, "cartoes": cartoes }))
    }

    /// A busca do Anki para um baralho e os de dentro, com o nome escapado por ele.
    fn busca_do_baralho(&self, nome: &str) -> Result<String> {
        let r: anki_proto::generic::String = self.ponte.chamar(
            SEARCH,
            "build_search_string",
            &anki_proto::search::SearchNode {
                filter: Some(anki_proto::search::search_node::Filter::Deck(nome.into())),
            },
        )?;
        Ok(r.val)
    }

    /// Só os arquivos que `exportar` fez, e pelo nome: a interface não lê o resto do disco.
    fn caminho_exportado(&self, p: &Value) -> Result<PathBuf> {
        let nome = texto(p, "nome")?;
        if !self.exportados.contains(&nome) {
            bail!("arquivo exportado não encontrado");
        }
        Ok(std::env::temp_dir().join(nome))
    }

    /// `{"m": "exportado_ler", "nome", "inicio"}`: a parte do arquivo que começa ali, em base64.
    pub(crate) fn exportado_ler(&self, p: &Value) -> Result<Value> {
        use std::io::Read;
        use std::io::Seek;
        let mut f = std::fs::File::open(self.caminho_exportado(p)?)?;
        f.seek(std::io::SeekFrom::Start(p["inicio"].as_u64().unwrap_or(0)))?;
        let mut parte = Vec::new();
        f.take(PARTE as u64).read_to_end(&mut parte)?;
        Ok(json!({ "dados": base64::engine::general_purpose::STANDARD.encode(parte) }))
    }

    pub(crate) fn exportado_apagar(&mut self, p: &Value) -> Result<Value> {
        let caminho = self.caminho_exportado(p)?;
        let _ = std::fs::remove_file(caminho);
        let nome = texto(p, "nome")?;
        self.exportados.retain(|n| *n != nome);
        Ok(json!({ "ok": true }))
    }

    // ------------------------------------------------------------ limite de hoje

    /// `{"m": "liberar_hoje", "deck_id", "oque": "novos" | "revisoes"}`: solta, só por hoje, o que o limite
    /// do dia segurou no baralho e em todos os assuntos dentro dele, num passo só do desfazer. No Anki o
    /// limite do assunto e o do baralho de cima valem juntos, e mexer num só não solta tudo.
    /// `{ok, soltos, segurados}`.
    pub(crate) fn liberar_hoje(&self, p: &Value) -> Result<Value> {
        let did = p["deck_id"].as_i64().ok_or_else(|| anyhow!("falta deck_id"))?;
        let novos = p["oque"] != "revisoes";
        let presos = |no: &DeckTreeNode| {
            let (n, r) = segurados(no);
            if novos { n } else { r }
        };
        fn descer<'a>(no: &'a DeckTreeNode, todos: &mut Vec<&'a DeckTreeNode>) {
            todos.push(no);
            no.children.iter().for_each(|f| descer(f, todos));
        }
        let arvore: DeckTreeNode = self.ponte.chamar(DECKS, "deck_tree", &DeckTreeRequest { now: agora_s() })?;
        let no = achar_no(&arvore, did).ok_or_else(|| anyhow!("baralho não encontrado"))?;
        let antes = presos(no);
        let mut dentro = Vec::new();
        descer(no, &mut dentro);
        // quanto cada um sobe: os assuntos, o que cada um prendeu; os de cima, o que se soltou aqui
        let mut sobe: Vec<(i64, u32)> = dentro.iter().filter(|x| !x.filtered).map(|x| (x.deck_id, presos(x))).collect();
        let mut todos = Vec::new();
        descer(&arvore, &mut todos);
        sobe.extend(todos.iter().filter(|x| x.deck_id != 0 && x.deck_id != did && achar_no(x, did).is_some()).map(|x| (x.deck_id, antes)));
        if antes > 0 {
            self.em_um_passo("Liberar hoje", |n| {
                for (id, mais) in sobe.iter().filter(|(_, mais)| *mais > 0) {
                    let (limites, normal) = n.limites_do_baralho(*id)?;
                    let hoje = if novos {
                        limites.new_today.filter(|_| limites.new_today_active).unwrap_or(limites.new.unwrap_or(normal.0))
                    } else {
                        limites.review_today.filter(|_| limites.review_today_active).unwrap_or(limites.review.unwrap_or(normal.1))
                    };
                    let novo = Some((hoje + mais).min(9999));
                    n.gravar_opcoes(*id, |l, _| if novos { l.new_today = novo } else { l.review_today = novo })?;
                }
                Ok(())
            })?;
        }
        let arvore: DeckTreeNode = self.ponte.chamar(DECKS, "deck_tree", &DeckTreeRequest { now: agora_s() })?;
        let depois = achar_no(&arvore, did).map(&presos).unwrap_or_default();
        Ok(json!({ "ok": true, "soltos": antes.saturating_sub(depois), "segurados": depois }))
    }

    /// `{"m": "limite_hoje", "deck_id", "novos"?, "revisoes"?}`: o "Somente hoje" das opções do
    /// Anki. Nulo volta ao limite normal; o que não vier fica como está.
    pub(crate) fn limite_hoje(&self, p: &Value) -> Result<Value> {
        let did = p["deck_id"].as_i64().ok_or_else(|| anyhow!("falta deck_id"))?;
        if matches!(self.baralho(did)?.kind, Some(anki_proto::decks::deck::Kind::Filtered(_))) {
            bail!("este baralho é temporário e não tem limite");
        }
        if p.get("novos").is_some() || p.get("revisoes").is_some() {
            self.em_um_passo("Mudar o limite de hoje", |n| {
                n.gravar_opcoes(did, |limites, _| {
                    let valor = |v: &Value| v.as_i64().map(|x| x.clamp(0, 9999) as u32);
                    if let Some(v) = p.get("novos") {
                        limites.new_today = valor(v);
                    }
                    if let Some(v) = p.get("revisoes") {
                        limites.review_today = valor(v);
                    }
                })
            })?;
        }
        let (limites, normal) = self.limites_do_baralho(did)?;
        let novos_so_hoje = limites.new_today.filter(|_| limites.new_today_active);
        let revisoes_so_hoje = limites.review_today.filter(|_| limites.review_today_active);
        let arvore: DeckTreeNode = self.ponte.chamar(DECKS, "deck_tree", &DeckTreeRequest { now: agora_s() })?;
        let (novos, revisoes) = achar_no(&arvore, did).map(segurados).unwrap_or_default();
        Ok(json!({
            "ok": true,
            "novos": novos_so_hoje.unwrap_or(limites.new.unwrap_or(normal.0)),
            "revisoes": revisoes_so_hoje.unwrap_or(limites.review.unwrap_or(normal.1)),
            "novos_so_hoje": novos_so_hoje.is_some(),
            "revisoes_so_hoje": revisoes_so_hoje.is_some(),
            "novos_segurados": novos,
            "revisoes_seguradas": revisoes,
        }))
    }

    // ------------------------------------------------------------ várias notas

    /// `{"m": "notas_criar", "deck_id" | "baralho", "tipo_id" | "estoque", "notas": [{campos,
    /// etiquetas?}], "pular_repetidas"?}`: um passo só no desfazer.
    pub(crate) fn notas_criar(&self, p: &Value) -> Result<Value> {
        let lista = p["notas"].as_array().ok_or_else(|| anyhow!("falta notas"))?;
        let pular = p["pular_repetidas"].as_bool().unwrap_or(false);
        self.em_um_passo("Criar cartões", |n| {
            let pt = &n.ponte;
            let ntid = n.alvo_tipo(p)?;
            let vazia: Note = pt.chamar(NOTES, "new_note", &NotetypeId { ntid })?;
            let (mut prontas, mut recusadas, mut repetidas) = (Vec::new(), Vec::new(), Vec::new());
            let mut nesta_leva = std::collections::HashSet::new();
            for (i, item) in lista.iter().enumerate() {
                let mut nota = vazia.clone();
                let campos = item["campos"].as_array().ok_or_else(|| anyhow!("falta campos"))?;
                if campos.len() > nota.fields.len() {
                    bail!("o tipo tem {} campos e vieram {}", nota.fields.len(), campos.len());
                }
                for (campo, v) in nota.fields.iter_mut().zip(campos) {
                    *campo = v.as_str().unwrap_or("").trim().to_string();
                }
                nota.tags = paridade::etiquetas(&item["etiquetas"]);
                let r: NoteFieldsCheckResponse = pt.chamar(NOTES, "note_fields_check", &nota)?;
                let estado = State::try_from(r.state).unwrap_or(State::Normal);
                if matches!(estado, State::Empty | State::MissingCloze) {
                    recusadas.push(i);
                    continue;
                }
                // o Anki compara com o que já está na coleção; as duas iguais desta leva, aqui
                let igual = !nesta_leva.insert(n.texto_para_comparar(&nota.fields[0])?);
                if igual || estado == State::Duplicate {
                    repetidas.push(i);
                    if pular {
                        continue;
                    }
                }
                prontas.push(nota);
            }
            if prontas.is_empty() {
                return Ok(json!({
                    "ok": true, "criadas": 0, "cartoes": 0, "note_ids": [], "tipo_id": ntid,
                    "deck_id": p["deck_id"].as_i64().unwrap_or(0), "recusadas": recusadas, "repetidas": repetidas,
                }));
            }
            let deck_id = n.alvo_baralho(p)?;
            // cada nota nova precisa de um guid próprio: a cópia de `new_note` traria o mesmo
            let requests = prontas
                .into_iter()
                .map(|mut nota| {
                    nota.guid = pt.chamar::<Note>(NOTES, "new_note", &NotetypeId { ntid })?.guid;
                    Ok(AddNoteRequest { note: Some(nota), deck_id })
                })
                .collect::<Result<Vec<_>>>()?;
            let r: AddNotesResponse = pt.chamar(NOTES, "add_notes", &AddNotesRequest { requests })?;
            let cartoes = n.contar(&format!("nid:{}", lista_ids(&r.nids)))?;
            Ok(json!({
                "ok": true,
                "criadas": r.nids.len(),
                "cartoes": cartoes,
                "note_ids": r.nids,
                "deck_id": deck_id,
                "tipo_id": ntid,
                "recusadas": recusadas,
                "repetidas": repetidas,
            }))
        })
    }

    /// O primeiro campo como o Anki compara duas notas: sem HTML, com o nome dos arquivos.
    fn texto_para_comparar(&self, campo: &str) -> Result<String> {
        use anki_proto::card_rendering::strip_html_request::Mode;
        let r: anki_proto::generic::String = self.ponte.chamar(
            RENDER,
            "strip_html",
            &anki_proto::card_rendering::StripHtmlRequest {
                text: campo.into(),
                mode: Mode::PreserveMediaFilenames as i32,
            },
        )?;
        Ok(r.val.trim().to_string())
    }

    /// `{"m": "nota_repetida", "tipo_id", "campo"}`: `{ids}` das notas do tipo com esse primeiro campo.
    pub(crate) fn nota_repetida(&self, p: &Value) -> Result<Value> {
        let tipo = p["tipo_id"].as_i64().ok_or_else(|| anyhow!("falta tipo_id"))?;
        let campo = self.texto_para_comparar(&texto(p, "campo")?)?;
        if campo.is_empty() {
            return Ok(json!({ "ids": [] }));
        }
        let busca: anki_proto::generic::String = self.ponte.chamar(
            SEARCH,
            "build_search_string",
            &anki_proto::search::SearchNode {
                filter: Some(anki_proto::search::search_node::Filter::Dupe(
                    anki_proto::search::search_node::Dupe { notetype_id: tipo, first_field: campo },
                )),
            },
        )?;
        Ok(json!({ "ids": self.procurar("search_notes", busca.val)? }))
    }

    /// `{"m": "substituir", "card_ids" | "note_ids" (sem os dois: a coleção toda), "procurar",
    /// "trocar", "regex"?, "maiusculas"?, "campo"?}`.
    pub(crate) fn substituir(&self, p: &Value) -> Result<Value> {
        let procurar = texto(p, "procurar")?;
        if procurar.is_empty() {
            bail!("escreva o que procurar");
        }
        let nids = if p["card_ids"].is_array() || p["note_ids"].is_array() {
            let n = self.alvo_notas(p)?;
            // para o Anki, a lista vazia é a coleção inteira
            if n.is_empty() {
                return Ok(json!({ "ok": true, "notas": 0 }));
            }
            n
        } else {
            vec![]
        };
        let r: OpChangesWithCount = self.ponte.chamar(
            SEARCH,
            "find_and_replace",
            &anki_proto::search::FindAndReplaceRequest {
                nids,
                search: procurar,
                replacement: p["trocar"].as_str().unwrap_or("").into(),
                regex: p["regex"].as_bool().unwrap_or(false),
                match_case: p["maiusculas"].as_bool().unwrap_or(false),
                field_name: p["campo"].as_str().unwrap_or("").into(),
            },
        )?;
        Ok(json!({ "ok": true, "notas": r.count }))
    }
}

pub(crate) fn achar_no(no: &DeckTreeNode, did: i64) -> Option<&DeckTreeNode> {
    if no.deck_id == did {
        return Some(no);
    }
    no.children.iter().find_map(|f| achar_no(f, did))
}

/// (novos, revisões) que existem no baralho e nos de dentro e que o limite do dia deixou de fora.
/// O `*_uncapped` da árvore é só do próprio baralho; a contagem limitada já soma os filhos.
pub(crate) fn segurados(no: &DeckTreeNode) -> (u32, u32) {
    fn somar(no: &DeckTreeNode) -> (u32, u32, u32) {
        no.children.iter().map(somar).fold(
            (no.new_uncapped, no.review_uncapped + no.interday_learning_uncapped, no.intraday_learning),
            |a, b| (a.0 + b.0, a.1 + b.1, a.2 + b.2),
        )
    }
    let (novos, revisoes, na_hora) = somar(no);
    // `learn_count` junta o aprendizado de horas (sem limite) e o de dias (dentro do de revisões)
    let feitas = no.review_count + no.learn_count.saturating_sub(na_hora);
    (novos.saturating_sub(no.new_count), revisoes.saturating_sub(feitas))
}

/// Um nome de arquivo que todo sistema aceita (e que o PWA reconhece em `/tmp`): letras sem
/// acento, números e hífen.
fn nome_de_arquivo(nome: &str) -> String {
    let mut s = String::new();
    for c in nome.chars().map(sem_acento) {
        if c.is_ascii_alphanumeric() {
            s.push(c);
        } else if !s.is_empty() && !s.ends_with('-') {
            s.push('-');
        }
    }
    let s: String = s.trim_matches('-').chars().take(60).collect();
    if s.is_empty() { "Ritfer".into() } else { s }
}

pub(crate) fn sem_acento(c: char) -> char {
    match c {
        'á' | 'à' | 'â' | 'ã' | 'ä' => 'a',
        'é' | 'è' | 'ê' | 'ë' => 'e',
        'í' | 'ì' | 'î' | 'ï' => 'i',
        'ó' | 'ò' | 'ô' | 'õ' | 'ö' => 'o',
        'ú' | 'ù' | 'û' | 'ü' => 'u',
        'ç' => 'c',
        'ñ' => 'n',
        'Á' | 'À' | 'Â' | 'Ã' | 'Ä' => 'A',
        'É' | 'È' | 'Ê' | 'Ë' => 'E',
        'Í' | 'Ì' | 'Î' | 'Ï' => 'I',
        'Ó' | 'Ò' | 'Ô' | 'Õ' | 'Ö' => 'O',
        'Ú' | 'Ù' | 'Û' | 'Ü' => 'U',
        'Ç' => 'C',
        'Ñ' => 'N',
        _ => c,
    }
}

#[cfg(test)]
mod testes {
    #[test]
    fn nomes_de_arquivo() {
        assert_eq!(super::nome_de_arquivo("Fisiologia do coração / 2ª prova"), "Fisiologia-do-coracao-2-prova");
        assert_eq!(super::nome_de_arquivo("日本語"), "Ritfer");
    }
}
