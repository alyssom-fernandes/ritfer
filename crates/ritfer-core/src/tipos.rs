// Ritfer: ler, gravar e trocar o tipo de nota (onda 2, C1).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Pelo mesmo caminho do editor do Anki: o JSON do tipo (`get_notetype_legacy`,
// `update_notetype_legacy`), que guarda tudo o que o Ritfer não mostra. O `ord` de cada campo e
// modelo diz de onde ele veio: é por ele que o Anki leva o conteúdo das notas e os cartões ao
// lugar novo, e que acerta os modelos quando um campo muda de nome.
//
// Mudar a estrutura (criar, tirar ou reordenar campo ou modelo, ou o campo da ordem) e trocar o
// tipo das notas marcam o esquema: a próxima sincronização tem de ser completa. Isso só acontece
// com `aceita_completa`.

use anki_proto::collection::OpChangesWithId;
use anki_proto::generic::Json;
use anki_proto::notes::Note;
use anki_proto::notes::NoteId;
use anki_proto::notes::NoteIds;
use anki_proto::notetypes::notetype::config::Kind;
use anki_proto::notetypes::ChangeNotetypeInfo;
use anki_proto::notetypes::GetChangeNotetypeInfoRequest;
use anki_proto::notetypes::Notetype;
use anki_proto::notetypes::NotetypeNames;
use anki_proto::notetypes::NotetypeId;
use anki_proto::notetypes::UpdateNotetypeLegacyRequest;

use super::cartoes::NOTES;
use super::cartoes::NOTETYPES;
use super::paridade::ids;
use super::paridade::lista_ids;
use super::paridade::ORIGEM_OCLUSAO;
use super::*;

fn id_do_tipo(p: &Value) -> Result<i64> {
    p["tipo_id"].as_i64().ok_or_else(|| anyhow!("falta tipo_id"))
}

impl Nucleo {
    fn tipo(&self, ntid: i64) -> Result<Notetype> {
        self.ponte.chamar(NOTETYPES, "get_notetype", &NotetypeId { ntid })
    }

    fn tipo_json(&self, ntid: i64) -> Result<Value> {
        let j: Json = self.ponte.chamar(NOTETYPES, "get_notetype_legacy", &NotetypeId { ntid })?;
        Ok(serde_json::from_slice(&j.json)?)
    }

    /// `{"m": "tipos_ler"}`: `{tipos: [{id, nome, cloze, oclusao, notas, cartoes, campos}]}`, em ordem de
    /// nome. `campos` e os modelos vêm só em número: a lista não precisa do resto.
    pub(crate) fn tipos_ler(&self) -> Result<Value> {
        let linhas = self.ponte.consultar(
            "select n.mid, count(distinct n.id), count(c.id) from notes n left join cards c on c.nid = n.id group by n.mid",
            json!([]),
        )?;
        let usos: HashMap<i64, (Value, Value)> =
            linhas.into_iter().filter_map(|l| Some((l[0].as_i64()?, (l[1].clone(), l[2].clone())))).collect();
        let nomes: NotetypeNames = self.ponte.chamar(NOTETYPES, "get_notetype_names", &Empty {})?;
        let mut tipos = Vec::new();
        for e in nomes.entries {
            let t = self.tipo(e.id)?;
            let config = t.config.unwrap_or_default();
            let (notas, cartoes) = usos.get(&e.id).cloned().unwrap_or((json!(0), json!(0)));
            tipos.push(json!({
                "id": e.id,
                "nome": t.name,
                "cloze": config.kind == Kind::Cloze as i32,
                "oclusao": config.original_stock_kind == ORIGEM_OCLUSAO,
                "notas": notas,
                "cartoes": cartoes,
                "campos": t.fields.len(),
                "modelos": t.templates.len(),
            }));
        }
        Ok(json!({ "tipos": tipos }))
    }

    /// `{"m": "tipo_ler", "tipo_id"}`. `exemplos`: até 20 notas deste tipo, para a prévia mostrar um cartão
    /// de verdade.
    pub(crate) fn tipo_ler(&self, p: &Value) -> Result<Value> {
        let t = self.tipo(id_do_tipo(p)?)?;
        let notas = self.ponte.consultar("select count() from notes where mid = ?", json!([t.id]))?;
        let cartoes = self.ponte.consultar("select count() from cards where nid in (select id from notes where mid = ?)", json!([t.id]))?;
        let exemplos = self.ponte.consultar("select id from notes where mid = ? order by id limit 20", json!([t.id]))?;
        let config = t.config.unwrap_or_default();
        let campos: Vec<Value> = t.fields.iter().enumerate().map(|(i, f)| json!({ "ord": i, "nome": f.name })).collect();
        let modelos: Vec<Value> = t
            .templates
            .iter()
            .enumerate()
            .map(|(i, m)| {
                let c = m.config.clone().unwrap_or_default();
                json!({ "ord": i, "nome": m.name, "frente": c.q_format, "verso": c.a_format })
            })
            .collect();
        Ok(json!({
            "id": t.id,
            "nome": t.name,
            "cloze": config.kind == Kind::Cloze as i32,
            "oclusao": config.original_stock_kind == ORIGEM_OCLUSAO,
            "css": config.css,
            "notas": notas.first().map(|l| l[0].clone()).unwrap_or(json!(0)),
            "cartoes": cartoes.first().map(|l| l[0].clone()).unwrap_or(json!(0)),
            "exemplos": exemplos.iter().map(|l| l[0].clone()).collect::<Vec<_>>(),
            "campo_ordem": config.sort_field_idx,
            "campos": campos,
            "modelos": modelos,
        }))
    }

    /// `{"m": "tipo_gravar", "tipo_id", "nome"?, "css"?, "campo_ordem"?, "campos"?, "modelos"?,
    /// "aceita_completa"}`: `{ok, pede_completa, tipo?}`.
    pub(crate) fn tipo_gravar(&self, p: &Value) -> Result<Value> {
        let ntid = id_do_tipo(p)?;
        let mut t = self.tipo_json(ntid)?;
        let antes = t.clone();
        let mut estrutura = false;
        if let Some(nome) = p["nome"].as_str().map(str::trim) {
            if nome.is_empty() {
                bail!("escreva um nome");
            }
            t["name"] = json!(nome);
        }
        if let Some(css) = p["css"].as_str() {
            t["css"] = json!(css);
        }
        if let Some(lista) = p["campos"].as_array() {
            let (novos, mudou) = remontar(&antes["flds"], lista, |_, _| Ok(()))?;
            for (i, velho) in antes["flds"].as_array().into_iter().flatten().enumerate() {
                let fica = novos.iter().any(|f| f["ord"].as_u64() == Some(i as u64));
                if !fica && velho["preventDeletion"].as_bool() == Some(true) {
                    bail!("o campo \u{201c}{}\u{201d} não pode sair deste tipo", velho["name"].as_str().unwrap_or(""));
                }
            }
            // para o rslib, o campo da ordem é o `ord` antigo: ele mesmo acha o lugar novo ao gravar. Se
            // o campo saiu, vale o primeiro dos que ficaram
            if !novos.iter().any(|f| f["ord"] == antes["sortf"]) {
                t["sortf"] = novos.iter().map(|f| f["ord"].clone()).find(|o| !o.is_null()).unwrap_or(json!(0));
            }
            t["flds"] = json!(novos);
            estrutura |= mudou;
        }
        if let Some(lista) = p["modelos"].as_array() {
            let (novos, mudou) = remontar(&antes["tmpls"], lista, |alvo, m| {
                alvo["qfmt"] = json!(texto(m, "frente")?);
                alvo["afmt"] = json!(texto(m, "verso")?);
                if alvo["ord"].is_null() {
                    for so_do_velho in ["bqfmt", "bafmt"] {
                        alvo[so_do_velho] = json!("");
                    }
                    alvo["did"] = Value::Null;
                }
                Ok(())
            })?;
            if mudou && antes["type"].as_i64() == Some(1) {
                bail!("um tipo de lacuna tem um modelo só");
            }
            t["tmpls"] = json!(novos);
            estrutura |= mudou;
        }
        if let Some(i) = p["campo_ordem"].as_u64() {
            // a posição pedida é a da lista nova; o rslib quer o `ord` de antes
            let ord = t["flds"].get(i as usize).map(|f| f["ord"].clone()).ok_or_else(|| anyhow!("campo da ordem inválido"))?;
            if ord.is_null() {
                bail!("grave o campo novo antes de ordenar por ele");
            }
            estrutura |= t["sortf"] != ord;
            t["sortf"] = ord;
        }
        if t == antes {
            return Ok(json!({ "ok": true, "pede_completa": false, "tipo": self.tipo_ler(p)? }));
        }
        if estrutura && p["aceita_completa"].as_bool() != Some(true) {
            return Ok(json!({ "ok": false, "pede_completa": true }));
        }
        let _: OpChanges = self.ponte.chamar(
            NOTETYPES,
            "update_notetype_legacy",
            &UpdateNotetypeLegacyRequest { json: serde_json::to_vec(&t)?, skip_checks: false },
        )?;
        Ok(json!({ "ok": true, "pede_completa": estrutura, "tipo": self.tipo_ler(p)? }))
    }

    /// `{"m": "tipo_copiar", "tipo_id", "nome"}`: um tipo novo, igual a este. `{ok, tipo}`. Tipo novo não
    /// muda a estrutura do que existe: a sincronização continua normal.
    pub(crate) fn tipo_copiar(&self, p: &Value) -> Result<Value> {
        let mut t = self.tipo_json(id_do_tipo(p)?)?;
        let nome = texto(p, "nome")?.trim().to_string();
        if nome.is_empty() {
            bail!("escreva um nome");
        }
        t["id"] = json!(0);
        t["name"] = json!(nome);
        let r: OpChangesWithId =
            self.ponte.chamar(NOTETYPES, "add_notetype_legacy", &Json { json: serde_json::to_vec(&t)? })?;
        Ok(json!({ "ok": true, "tipo": self.tipo_ler(&json!({ "tipo_id": r.id }))? }))
    }

    /// `{"m": "tipo_excluir", "tipo_id", "aceita_completa"}`: `{ok, pede_completa}`. No Anki, as notas do
    /// tipo vão junto; aqui só sai um tipo que nenhuma nota usa.
    pub(crate) fn tipo_excluir(&self, p: &Value) -> Result<Value> {
        let ntid = id_do_tipo(p)?;
        let tem = self.ponte.consultar("select count() from notes where mid = ?", json!([ntid]))?;
        if tem.first().and_then(|l| l[0].as_i64()).unwrap_or(0) > 0 {
            bail!("ainda há cartões deste tipo");
        }
        if p["aceita_completa"].as_bool() != Some(true) {
            return Ok(json!({ "ok": false, "pede_completa": true }));
        }
        let _: OpChanges = self.ponte.chamar(NOTETYPES, "remove_notetype", &NotetypeId { ntid })?;
        Ok(json!({ "ok": true, "pede_completa": true }))
    }

    /// `{"m": "tipo_previa", "tipo_id", "ord", "frente", "verso", "css", "note_id"?}`.
    pub(crate) fn tipo_previa(&self, p: &Value) -> Result<Value> {
        let pt = &self.ponte;
        let ntid = id_do_tipo(p)?;
        let t = self.tipo_json(ntid)?;
        let ord = p["ord"].as_u64().unwrap_or(0) as usize;
        let modelos = t["tmpls"].as_array().ok_or_else(|| anyhow!("tipo sem modelos"))?;
        let cloze = t["type"].as_i64() == Some(1);
        // um modelo que ainda não existe se parece com o último
        let mut modelo = modelos.get(ord).or(modelos.last()).cloned().ok_or_else(|| anyhow!("tipo sem modelos"))?;
        modelo["qfmt"] = json!(texto(p, "frente")?);
        modelo["afmt"] = json!(texto(p, "verso")?);
        let mut card_ord = ord as u32;
        let nota: Note = match p["note_id"].as_i64() {
            Some(nid) => {
                let nota: Note = pt.chamar(NOTES, "get_note", &NoteId { nid })?;
                if nota.notetype_id != ntid {
                    bail!("o cartão é de outro tipo");
                }
                if cloze {
                    let r = pt.consultar("select min(ord) from cards where nid = ?", json!([nid]))?;
                    card_ord = r.first().and_then(|l| l[0].as_u64()).unwrap_or(0) as u32;
                }
                nota
            }
            None => {
                let mut nota: Note = pt.chamar(NOTES, "new_note", &NotetypeId { ntid })?;
                let nomes = t["flds"].as_array().cloned().unwrap_or_default();
                for (i, (campo, f)) in nota.fields.iter_mut().zip(&nomes).enumerate() {
                    let nome = f["name"].as_str().unwrap_or("");
                    *campo = if cloze && i == 0 { format!("{{{{c1::{nome}}}}}") } else { nome.to_string() };
                }
                if cloze {
                    card_ord = 0;
                }
                nota
            }
        };
        let r: RenderCardResponse = pt.chamar(
            RENDER,
            "render_uncommitted_card_legacy",
            &anki_proto::card_rendering::RenderUncommittedCardLegacyRequest {
                note: Some(nota),
                card_ord,
                template: serde_json::to_vec(&modelo)?,
                fill_empty: true,
                partial_render: false,
            },
        )?;
        Ok(json!({
            "frente": juntar(&r.question_nodes),
            "verso": juntar(&r.answer_nodes),
            "css": p["css"].as_str().or(t["css"].as_str()).unwrap_or(""),
        }))
    }

    fn info_da_troca(&self, p: &Value) -> Result<(Vec<i64>, i64, i64, ChangeNotetypeInfo)> {
        let notas = match ids(p, "note_ids").filter(|n| !n.is_empty()) {
            Some(notas) => notas,
            None => {
                let cartoes = ids(p, "card_ids").filter(|n| !n.is_empty()).ok_or_else(|| anyhow!("falta note_ids"))?;
                let sql = format!("select distinct nid from cards where id in ({})", lista_ids(&cartoes));
                self.ponte.consultar(&sql, json!([]))?.iter().filter_map(|l| l[0].as_i64()).collect()
            }
        };
        let para = p["para"].as_i64().ok_or_else(|| anyhow!("falta para"))?;
        let de: NotetypeId = self
            .ponte
            .chamar(NOTES, "get_single_notetype_of_notes", &NoteIds { note_ids: notas.clone() })
            .map_err(|_| anyhow!("escolha cartões de um tipo só"))?;
        let info = self.ponte.chamar(
            NOTETYPES,
            "get_change_notetype_info",
            &GetChangeNotetypeInfoRequest { old_notetype_id: de.ntid, new_notetype_id: para },
        )?;
        Ok((notas, de.ntid, para, info))
    }

    /// `{"m": "tipo_troca_ler", "note_ids" | "card_ids", "para"}`: o mapa que o Anki sugere.
    pub(crate) fn tipo_troca_ler(&self, p: &Value) -> Result<Value> {
        let (_, de, para, info) = self.info_da_troca(p)?;
        let mapa = info.input.unwrap_or_default();
        Ok(json!({
            "de": { "id": de, "nome": info.old_notetype_name, "campos": info.old_field_names, "modelos": info.old_template_names },
            "para": { "id": para, "nome": self.tipo(para)?.name, "campos": info.new_field_names, "modelos": info.new_template_names },
            "campos": mapa.new_fields,
            // num tipo de lacuna não há o que mapear: os cartões seguem as lacunas
            "modelos": if mapa.is_cloze { vec![] } else { mapa.new_templates },
        }))
    }

    /// `{"m": "tipo_trocar", "note_ids" | "card_ids", "para", "campos", "modelos"}`: `{ok, notas}`.
    pub(crate) fn tipo_trocar(&self, p: &Value) -> Result<Value> {
        let (notas, de, para, info) = self.info_da_troca(p)?;
        if de == para {
            return Ok(json!({ "ok": true, "notas": 0 }));
        }
        let mut pedido = info.input.ok_or_else(|| anyhow!("troca sem mapa"))?;
        let mapa = |campo: &str, novos: usize, velhos: usize| -> Result<Vec<i32>> {
            let l: Vec<i32> = p[campo]
                .as_array()
                .ok_or_else(|| anyhow!("falta {campo}"))?
                .iter()
                .map(|v| v.as_i64().unwrap_or(-1) as i32)
                .collect();
            if l.len() != novos || l.iter().any(|v| *v < -1 || *v >= velhos as i32) {
                bail!("mapa de {campo} inválido");
            }
            Ok(l)
        };
        pedido.new_fields = mapa("campos", info.new_field_names.len(), info.old_field_names.len())?;
        if !pedido.is_cloze {
            pedido.new_templates = mapa("modelos", info.new_template_names.len(), info.old_template_names.len())?;
        }
        let n = notas.len();
        pedido.note_ids = notas;
        let _: OpChanges = self.ponte.chamar(NOTETYPES, "change_notetype", &pedido)?;
        Ok(json!({ "ok": true, "notas": n }))
    }
}

/// A lista nova de campos ou modelos, na ordem pedida, a partir da de hoje: quem tem `ord` leva
/// tudo o que o antigo tinha; quem não tem nasce com a aparência do primeiro. Diz também se a
/// estrutura mudou (alguém entrou, saiu ou trocou de lugar).
fn remontar(
    hoje: &Value,
    pedida: &[Value],
    acertar: impl Fn(&mut Value, &Value) -> Result<()>,
) -> Result<(Vec<Value>, bool)> {
    let hoje = hoje.as_array().ok_or_else(|| anyhow!("tipo sem campos ou modelos"))?;
    if pedida.is_empty() {
        bail!("precisa sobrar ao menos um");
    }
    let mut usados = std::collections::HashSet::new();
    let mut nomes = std::collections::HashSet::new();
    let mut nova = Vec::new();
    for item in pedida {
        let nome = texto(item, "nome")?.trim().to_string();
        if nome.is_empty() {
            bail!("escreva um nome");
        }
        if !nomes.insert(nome.to_lowercase()) {
            bail!("há dois com o nome \u{201c}{nome}\u{201d}");
        }
        let mut v = match item["ord"].as_u64() {
            Some(i) => {
                if !usados.insert(i) {
                    bail!("posição repetida: {i}");
                }
                let mut v = hoje.get(i as usize).cloned().ok_or_else(|| anyhow!("posição desconhecida: {i}"))?;
                v["ord"] = json!(i);
                v
            }
            None => {
                let mut v = hoje.first().cloned().ok_or_else(|| anyhow!("tipo vazio"))?;
                if let Some(o) = v.as_object_mut() {
                    for so_do_velho in ["id", "tag", "preventDeletion", "description"] {
                        o.remove(so_do_velho);
                    }
                }
                v["ord"] = Value::Null;
                v
            }
        };
        v["name"] = json!(nome);
        acertar(&mut v, item)?;
        nova.push(v);
    }
    let igual = nova.len() == hoje.len() && nova.iter().enumerate().all(|(i, v)| v["ord"].as_u64() == Some(i as u64));
    Ok((nova, !igual))
}
