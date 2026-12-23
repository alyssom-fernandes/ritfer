// Ritfer: paridade com o Anki no criar cartão e no navegador (auditoria r11, 06-3 e 06-9).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Tudo passa pelos serviços do rslib, como no Anki do computador, e cada gravação é uma
// operação dele (entra no desfazer):
//
// - `novo_cartao_opcoes`: os tipos de nota da coleção (com os campos), os tipos padrão do
//   Anki que faltam (criados no primeiro uso, `get_stock_notetype_legacy`), os baralhos e o
//   tipo e o baralho que o Anki escolheria (`defaults_for_adding`; cada tipo lembra o último
//   baralho, `default_deck_for_notetype`, que vale ao trocar de tipo quando a preferência
//   "Ao adicionar, usar o baralho atual" está desligada).
// - `nota_adicionar`: `new_note`, `note_fields_check` (nota vazia, cloze sem lacuna,
//   duplicada) e `add_note`, que também grava o tipo atual e o último baralho do tipo.
// - Ações do navegador sobre vários cartões ou notas: `remove_notes` (excluir),
//   `set_deck` (mudar de baralho), `bury_or_suspend_cards` (suspender),
//   `restore_buried_and_suspended_cards` (reativar), `add_note_tags` e `remove_note_tags`.
//   Recebem `card_ids` ou `note_ids` (o navegador pode estar no modo de notas); a troca de
//   um pelo outro é uma busca do Anki (`cid:` / `nid:`).

use anki_proto::collection::OpChangesWithCount;
use anki_proto::decks::DeckId;
use anki_proto::notes::AddNoteRequest;
use anki_proto::notes::AddNoteResponse;
use anki_proto::notes::Note;
use anki_proto::notes::NoteId;
use anki_proto::notetypes::Notetype;
use anki_proto::notetypes::NotetypeId;

use super::cartoes::CARDS;
use super::cartoes::NOTES;
use super::cartoes::NOTETYPES;
use super::*;

const TAGS: &str = "BackendTagsService";

/// Os tipos padrão do Anki que o "Novo cartão" oferece (o `StockNotetype.Kind`), com o nome
/// em inglês, que é o das coleções antigas, sem `original_stock_kind`.
pub(crate) const ESTOQUE: [(i32, &str); 5] = [
    (0, "Basic"),
    (1, "Basic (and reversed card)"),
    (2, "Basic (optional reversed card)"),
    (3, "Basic (type in the answer)"),
    (4, "Cloze"),
];
/// `original_stock_kind` da oclusão de imagem: é um cloze, mas não serve de "Cloze".
pub(crate) const ORIGEM_OCLUSAO: i32 = 6;

pub(crate) fn ids(p: &Value, campo: &str) -> Option<Vec<i64>> {
    p[campo].as_array().map(|l| l.iter().filter_map(Value::as_i64).collect())
}

pub(crate) fn lista_ids(ids: &[i64]) -> String {
    ids.iter().map(i64::to_string).collect::<Vec<_>>().join(",")
}

/// As etiquetas de uma lista JSON, sem espaço dentro (o Anki separa uma da outra por ele).
pub(crate) fn etiquetas(lista: &Value) -> Vec<String> {
    lista
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(Value::as_str)
        .map(|t| t.trim().replace(' ', "_"))
        .filter(|t| !t.is_empty())
        .collect()
}

impl Nucleo {
    pub(crate) fn procurar(&self, metodo: &str, busca: String) -> Result<Vec<i64>> {
        let r: anki_proto::search::SearchResponse = self.ponte.chamar(
            SEARCH,
            metodo,
            &anki_proto::search::SearchRequest { search: busca, order: None },
        )?;
        Ok(r.ids)
    }

    /// Os cartões do pedido: `card_ids`, ou todos os cartões das `note_ids`.
    pub(crate) fn alvo_cartoes(&self, p: &Value) -> Result<Vec<i64>> {
        if let Some(c) = ids(p, "card_ids") {
            return Ok(c);
        }
        let n = ids(p, "note_ids").ok_or_else(|| anyhow!("falta card_ids ou note_ids"))?;
        if n.is_empty() {
            return Ok(n);
        }
        self.procurar("search_cards", format!("nid:{}", lista_ids(&n)))
    }

    /// As notas do pedido: `note_ids`, ou as notas dos `card_ids`.
    pub(crate) fn alvo_notas(&self, p: &Value) -> Result<Vec<i64>> {
        if let Some(n) = ids(p, "note_ids") {
            return Ok(n);
        }
        let c = ids(p, "card_ids").ok_or_else(|| anyhow!("falta card_ids ou note_ids"))?;
        if c.is_empty() {
            return Ok(c);
        }
        self.procurar("search_notes", format!("cid:{}", lista_ids(&c)))
    }

    /// O baralho do pedido: `deck_id`, ou `baralho` pelo nome (criado se não existir).
    pub(crate) fn alvo_baralho(&self, p: &Value) -> Result<i64> {
        if let Some(d) = p["deck_id"].as_i64() {
            return Ok(d);
        }
        let nome = p["baralho"].as_str().map(str::trim).unwrap_or("");
        if nome.is_empty() {
            bail!("escolha um baralho");
        }
        self.baralho_por_nome(nome)
    }

    /// O tipo do pedido: `tipo_id`, ou `estoque` (0 a 4, o `StockNotetype.Kind`), que cria antes o
    /// tipo padrão que a coleção não tem.
    pub(crate) fn alvo_tipo(&self, p: &Value) -> Result<i64> {
        match (p["tipo_id"].as_i64(), p["estoque"].as_i64()) {
            (Some(id), _) => Ok(id),
            (None, Some(kind)) if (0..=4).contains(&kind) => {
                let stock: anki_proto::generic::Json = self.ponte.chamar(
                    NOTETYPES,
                    "get_stock_notetype_legacy",
                    &anki_proto::notetypes::StockNotetype { kind: kind as i32 },
                )?;
                let r: anki_proto::collection::OpChangesWithId =
                    self.ponte.chamar(NOTETYPES, "add_notetype_legacy", &stock)?;
                Ok(r.id)
            }
            _ => bail!("falta o tipo de nota"),
        }
    }

    /// `{"m": "novo_cartao_opcoes"}`: o que o "Novo cartão" precisa para montar a tela.
    pub(crate) fn novo_cartao_opcoes(&self) -> Result<Value> {
        use anki_proto::notetypes::notetype::config::Kind;
        let pt = &self.ponte;
        let usos: anki_proto::notetypes::NotetypeUseCounts =
            pt.chamar(NOTETYPES, "get_notetype_names_and_counts", &Empty {})?;
        // o nome do tipo padrão na língua do núcleo (pt-BR), para reconhecer e para oferecer
        let mut padrao_nomes: Vec<(i32, String, Value)> = Vec::new();
        for (kind, ingles) in ESTOQUE {
            let j: anki_proto::generic::Json = pt.chamar(
                NOTETYPES,
                "get_stock_notetype_legacy",
                &anki_proto::notetypes::StockNotetype { kind },
            )?;
            let v: Value = serde_json::from_slice(&j.json)?;
            let nome = v["name"].as_str().unwrap_or(ingles).to_string();
            let campos: Vec<Value> = v["flds"]
                .as_array()
                .map(|l| l.iter().map(|f| f["name"].clone()).collect())
                .unwrap_or_default();
            padrao_nomes.push((kind, nome, json!(campos)));
        }
        let mut achados = [false; 5];
        let mut tipos = Vec::new();
        for uso in &usos.entries {
            let t: Notetype = pt.chamar(NOTETYPES, "get_notetype", &NotetypeId { ntid: uso.id })?;
            let config = t.config.clone().unwrap_or_default();
            let cloze = config.kind == Kind::Cloze as i32;
            let origem = config.original_stock_kind;
            let digitar = t.templates.iter().any(|m| {
                m.config.as_ref().is_some_and(|c| c.q_format.contains("{{type:"))
            });
            // qual tipo padrão este é: pela origem gravada (Anki 2.1.62+) ou pelo nome
            let estoque = if (1..=5).contains(&origem) {
                Some(origem - 1)
            } else if origem == ORIGEM_OCLUSAO {
                None
            } else {
                ESTOQUE
                    .iter()
                    .zip(&padrao_nomes)
                    .find(|((_, ingles), (_, nome, _))| t.name == *ingles || t.name == *nome)
                    .map(|((k, _), _)| *k)
            };
            if let Some(k) = estoque {
                achados[k as usize] = true;
            }
            // um cloze ou um "digitar" com outro nome também serve: não oferece o padrão de novo
            if cloze && origem != ORIGEM_OCLUSAO {
                achados[4] = true;
            }
            if digitar && !cloze && t.fields.len() == 2 {
                achados[3] = true;
            }
            let baralho: Option<DeckId> =
                pt.chamar(NOTES, "default_deck_for_notetype", &NotetypeId { ntid: t.id }).ok();
            tipos.push(json!({
                "id": t.id,
                "nome": t.name,
                "campos": t.fields.iter().map(|f| f.name.clone()).collect::<Vec<_>>(),
                "cloze": cloze,
                "oclusao": origem == ORIGEM_OCLUSAO,
                "estoque": estoque,
                "notas": uso.use_count,
                "baralho_id": baralho.map(|d| d.did).filter(|d| *d != 0),
            }));
        }
        let faltam: Vec<Value> = padrao_nomes
            .iter()
            .filter(|(k, _, _)| !achados[*k as usize])
            .map(|(k, nome, campos)| json!({ "estoque": k, "nome": nome, "campos": campos, "cloze": *k == 4 }))
            .collect();
        let nomes: anki_proto::decks::DeckNames = pt.chamar(
            DECKS,
            "get_deck_names",
            &anki_proto::decks::GetDeckNamesRequest { skip_empty_default: true, include_filtered: false },
        )?;
        let padrao: anki_proto::notes::DeckAndNotetype = pt.chamar(
            NOTES,
            "defaults_for_adding",
            &anki_proto::notes::DefaultsForAddingRequest { home_deck_of_current_review_card: 0 },
        )?;
        // a preferência do Anki "Ao adicionar, usar o baralho atual": desligada, o baralho
        // acompanha o tipo escolhido (aqt/addcards.py, on_notetype_change)
        let atual: anki_proto::generic::Bool = pt.chamar(
            CONFIG,
            "get_config_bool",
            &anki_proto::config::GetConfigBoolRequest {
                key: anki_proto::config::config_key::Bool::AddingDefaultsToCurrentDeck as i32,
            },
        )?;
        Ok(json!({
            "baralho_segue_tipo": !atual.val,
            "tipos": tipos,
            "faltam": faltam,
            "baralhos": nomes.entries.iter().map(|d| json!({ "id": d.id, "nome": d.name })).collect::<Vec<_>>(),
            "padrao": { "tipo_id": padrao.notetype_id, "deck_id": padrao.deck_id },
        }))
    }

    /// `{"m": "nota_adicionar", "tipo_id" | "estoque", "deck_id" | "baralho", "campos": [...],
    /// "etiquetas"?: [...]}`: cria a nota como o "Adicionar" do Anki. `estoque` (0 a 4, o
    /// `StockNotetype.Kind`) cria antes o tipo padrão que a coleção não tem.
    pub(crate) fn nota_adicionar(&self, p: &Value) -> Result<Value> {
        // o tipo e o baralho criados junto voltam no mesmo desfazer
        self.em_um_passo("Criar cartão", |n| n.adicionar_nota(p))
    }

    fn adicionar_nota(&self, p: &Value) -> Result<Value> {
        use anki_proto::notes::note_fields_check_response::State;
        let pt = &self.ponte;
        let ntid = self.alvo_tipo(p)?;
        let campos: Vec<String> = p["campos"]
            .as_array()
            .ok_or_else(|| anyhow!("falta campos"))?
            .iter()
            .map(|v| v.as_str().unwrap_or("").trim().to_string())
            .collect();
        let mut nota: Note = pt.chamar(NOTES, "new_note", &NotetypeId { ntid })?;
        if campos.len() > nota.fields.len() {
            bail!("o tipo tem {} campos e vieram {}", nota.fields.len(), campos.len());
        }
        for (i, c) in campos.into_iter().enumerate() {
            nota.fields[i] = c;
        }
        if p["etiquetas"].is_array() {
            nota.tags = etiquetas(&p["etiquetas"]);
        }
        let check: anki_proto::notes::NoteFieldsCheckResponse =
            pt.chamar(NOTES, "note_fields_check", &nota)?;
        let aviso = match State::try_from(check.state).unwrap_or(State::Normal) {
            State::Empty => bail!("o primeiro campo está vazio"),
            State::MissingCloze => bail!("falta a lacuna: selecione um trecho e toque em [...]"),
            State::Duplicate => Some("duplicada"),
            State::NotetypeNotCloze => Some("lacuna_sem_cloze"),
            State::FieldNotCloze => Some("lacuna_fora"),
            State::Normal => None,
        };
        let deck_id = self.alvo_baralho(p)?;
        let r: AddNoteResponse =
            pt.chamar(NOTES, "add_note", &AddNoteRequest { note: Some(nota), deck_id })?;
        let cartoes: anki_proto::cards::CardIds =
            pt.chamar(NOTES, "cards_of_note", &NoteId { nid: r.note_id })?;
        Ok(json!({
            "note_id": r.note_id,
            "tipo_id": ntid,
            "deck_id": deck_id,
            "cartoes": cartoes.cids.len(),
            "aviso": aviso,
        }))
    }

    /// `{"m": "notas_excluir", "card_ids" | "note_ids", "previa"?: true}`: exclui as notas (e
    /// todos os cartões delas, como o Excluir do navegador do Anki). Com `previa`, só conta.
    pub(crate) fn notas_excluir(&self, p: &Value) -> Result<Value> {
        let notas = self.alvo_notas(p)?;
        if notas.is_empty() {
            return Ok(json!({ "ok": true, "notas": 0, "cartoes": 0 }));
        }
        if p["previa"].as_bool() == Some(true) {
            let cartoes = self.procurar("search_cards", format!("nid:{}", lista_ids(&notas)))?;
            return Ok(json!({ "notas": notas.len(), "cartoes": cartoes.len() }));
        }
        let r: OpChangesWithCount = self.ponte.chamar(
            NOTES,
            "remove_notes",
            &anki_proto::notes::RemoveNotesRequest { note_ids: notas.clone(), card_ids: vec![] },
        )?;
        Ok(json!({ "ok": true, "notas": notas.len(), "cartoes": r.count }))
    }

    /// `{"m": "cartoes_baralho", "card_ids" | "note_ids", "deck_id" | "baralho"}`: muda os
    /// cartões de baralho (o "Mudar baralho" do Anki).
    pub(crate) fn cartoes_baralho(&self, p: &Value) -> Result<Value> {
        let cartoes = self.alvo_cartoes(p)?;
        let deck_id = self.alvo_baralho(p)?;
        if cartoes.is_empty() {
            return Ok(json!({ "ok": true, "cartoes": 0, "deck_id": deck_id }));
        }
        let r: OpChangesWithCount = self.ponte.chamar(
            CARDS,
            "set_deck",
            &anki_proto::cards::SetDeckRequest { card_ids: cartoes, deck_id },
        )?;
        Ok(json!({ "ok": true, "cartoes": r.count, "deck_id": deck_id }))
    }

    /// `{"m": "cartoes_suspender" | "cartoes_reativar", "card_ids" | "note_ids"}`.
    pub(crate) fn cartoes_suspender(&self, p: &Value, suspender: bool) -> Result<Value> {
        let cartoes = self.alvo_cartoes(p)?;
        if cartoes.is_empty() {
            return Ok(json!({ "ok": true, "cartoes": 0 }));
        }
        let n = cartoes.len();
        if suspender {
            use anki_proto::scheduler::bury_or_suspend_cards_request::Mode;
            let _: OpChangesWithCount = self.ponte.chamar(
                SCHED,
                "bury_or_suspend_cards",
                &anki_proto::scheduler::BuryOrSuspendCardsRequest {
                    card_ids: cartoes,
                    note_ids: vec![],
                    mode: Mode::Suspend as i32,
                },
            )?;
        } else {
            let _: OpChanges = self.ponte.chamar(
                SCHED,
                "restore_buried_and_suspended_cards",
                &anki_proto::cards::CardIds { cids: cartoes },
            )?;
        }
        Ok(json!({ "ok": true, "cartoes": n }))
    }

    /// `{"m": "notas_etiquetas", "card_ids" | "note_ids", "por"?: [...], "tirar"?: [...]}`:
    /// põe e tira etiquetas das notas, num passo só do desfazer.
    pub(crate) fn notas_etiquetas(&self, p: &Value) -> Result<Value> {
        let notas = self.alvo_notas(p)?;
        let (por, tirar) = (etiquetas(&p["por"]).join(" "), etiquetas(&p["tirar"]).join(" "));
        if notas.is_empty() || (por.is_empty() && tirar.is_empty()) {
            return Ok(json!({ "ok": true, "notas": 0 }));
        }
        let mudaram = self.em_um_passo("Mudar etiquetas", |n| {
            let mut mudaram = 0;
            for (metodo, tags) in [("add_note_tags", por), ("remove_note_tags", tirar)] {
                if tags.is_empty() {
                    continue;
                }
                let r: OpChangesWithCount = n.ponte.chamar(
                    TAGS,
                    metodo,
                    &anki_proto::tags::NoteIdsAndTagsRequest { note_ids: notas.clone(), tags },
                )?;
                mudaram += r.count;
            }
            Ok(mudaram)
        })?;
        Ok(json!({ "ok": true, "notas": notas.len(), "mudaram": mudaram }))
    }
}
