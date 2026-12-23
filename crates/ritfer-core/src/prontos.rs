// Ritfer: um baralho pronto entra na coleção de uma vez (docs/baralhos-prontos.md).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// As notas usam os tipos que a pessoa já tem (os padrão do Anki; o que faltar é criado), e por isso
// são cartões comuns: dá para editar, mover, apagar e levar para o Anki. Cada uma tem um guid fixo,
// "ritfer:<baralho>:<chave>", que diz o que a pessoa já tem quando pede o baralho de novo.

use std::collections::HashMap;
use std::collections::HashSet;

use anki_proto::collection::OpChangesWithId;
use anki_proto::notes::AddNoteRequest;
use anki_proto::notes::AddNotesRequest;
use anki_proto::notes::AddNotesResponse;
use anki_proto::notes::Note;
use anki_proto::notetypes::Notetype;
use anki_proto::notetypes::NotetypeId;
use anki_proto::notetypes::NotetypeUseCounts;
use anki_proto::notetypes::StockNotetype;

use super::cartoes::NOTES;
use super::cartoes::NOTETYPES;
use super::paridade::lista_ids;
use super::paridade::ESTOQUE;
use super::*;

impl Nucleo {
    /// `{"m": "baralho_pronto", "id", "nome", "cartoes": [...], "midia": {arquivo: {d (base64), c?
    /// (crédito)}}, "novos"? (por dia)}`: `{deck_id, criadas, cartoes, ja_tinha}`. Um passo só no desfazer;
    /// o que a pessoa já tem fica como ela deixou.
    pub(crate) fn baralho_pronto(&self, p: &Value) -> Result<Value> {
        let id = texto(p, "id")?;
        if id.is_empty() || !id.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-') {
            bail!("id de baralho inválido");
        }
        let nome = texto(p, "nome")?.trim().to_string();
        let lista = p["cartoes"].as_array().ok_or_else(|| anyhow!("falta cartoes"))?;
        let prefixo = format!("ritfer:{id}:");
        let tem: HashSet<String> = self
            .ponte
            .consultar("select guid from notes where guid like ?", json!([format!("{prefixo}%")]))?
            .iter()
            .filter_map(|l| l[0].as_str().map(String::from))
            .collect();
        let faltam: Vec<(&Value, String)> = lista
            .iter()
            .map(|c| Ok((c, format!("{prefixo}{}", c["k"].as_str().ok_or_else(|| anyhow!("cartão sem chave"))?))))
            .collect::<Result<Vec<_>>>()?
            .into_iter()
            .filter(|(_, g)| !tem.contains(g))
            .collect();

        // as imagens não entram no desfazer do Anki: vão antes, e só as dos cartões que faltam
        let mut imagens: HashMap<&str, String> = HashMap::new();
        for (c, _) in &faltam {
            let Some(arq) = c["imagem"].as_str() else { continue };
            if imagens.contains_key(arq) {
                continue;
            }
            let m = &p["midia"][arq];
            let dados = m["d"].as_str().ok_or_else(|| anyhow!("falta a imagem {arq}"))?;
            let r = self.midia_adicionar(&json!({ "nome": format!("ritfer-{id}-{arq}"), "dados": dados }))?;
            let nome = r["nome"].as_str().unwrap_or_default();
            // o crédito viaja com a imagem, para quem exportar o baralho
            let credito = m["c"].as_str().map(|c| format!(r#" title="{}""#, escapar(c))).unwrap_or_default();
            imagens.insert(arq, format!(r#"<img src="{}" alt="Imagem da pergunta"{credito}>"#, escapar(nome)));
        }

        self.em_um_passo("Baralho pronto", |n| {
            let pt = &n.ponte;
            let topo = n.baralho_por_nome(&nome)?;
            // um baralho dela com o mesmo nome continua com as opções dele
            let nasceu = n.contar(&format!("\"deck:{nome}\""))? == 0;
            let (mut baralhos, mut tipos) = (HashMap::from([(String::new(), topo)]), HashMap::new());
            let mut requests = Vec::with_capacity(faltam.len());
            for (c, guid) in &faltam {
                let assunto = c["a"].as_str().unwrap_or("").trim().to_string();
                let deck_id = match baralhos.get(&assunto) {
                    Some(d) => *d,
                    None => {
                        let d = n.baralho_por_nome(&format!("{nome}::{assunto}"))?;
                        baralhos.insert(assunto, d);
                        d
                    }
                };
                let tipo = c["tipo"].as_str().unwrap_or("basico");
                let kind = match tipo {
                    "basico" => 0,
                    "invertido" => 1,
                    "digitar" => 3,
                    "lacuna" => 4,
                    "imagem" => 5,
                    _ => bail!("tipo de cartão desconhecido: {tipo}"),
                };
                if !tipos.contains_key(&kind) {
                    let ntid = n.tipo_padrao(kind)?;
                    tipos.insert(kind, pt.chamar::<Note>(NOTES, "new_note", &NotetypeId { ntid })?);
                }
                let mut nota = tipos[&kind].clone();
                let t = |campo: &str| c[campo].as_str().unwrap_or("").to_string();
                let imagem = c["imagem"].as_str().and_then(|a| imagens.get(a)).cloned().unwrap_or_default();
                let campos = match kind {
                    4 => vec![t("texto"), t("extra")],
                    5 => vec![partes(&c["mascaras"])?, imagem, t("cabecalho"), t("extra")],
                    _ => {
                        let frente = if imagem.is_empty() { t("frente") } else { format!("{imagem}<br>{}", t("frente")) };
                        let extra = t("extra");
                        let verso = if extra.is_empty() { t("verso") } else { format!("{}<br><small>{extra}</small>", t("verso")) };
                        vec![frente, verso]
                    }
                };
                if campos.len() > nota.fields.len() {
                    bail!("o tipo de nota tem {} campos e o cartão pede {}", nota.fields.len(), campos.len());
                }
                for (campo, v) in nota.fields.iter_mut().zip(campos) {
                    *campo = v;
                }
                nota.guid = guid.clone();
                requests.push(AddNoteRequest { note: Some(nota), deck_id });
            }
            let ja_tinha = lista.len() - requests.len();
            if requests.is_empty() {
                return Ok(json!({ "ok": true, "deck_id": topo, "criadas": 0, "cartoes": 0, "ja_tinha": ja_tinha }));
            }
            let r: AddNotesResponse = pt.chamar(NOTES, "add_notes", &AddNotesRequest { requests })?;
            if nasceu {
                n.na_ordem_da_lista(topo, p["novos"].as_u64().map(|v| v.clamp(1, 9999) as u32))?;
            }
            let cartoes = n.contar(&format!("nid:{}", lista_ids(&r.nids)))?;
            Ok(json!({ "ok": true, "deck_id": topo, "criadas": r.nids.len(), "cartoes": cartoes, "ja_tinha": ja_tinha }))
        })
    }

    /// `{"m": "prontos_tem"}`: `{tem: {id: {notas, deck_id}}}`, os baralhos prontos que já estão na coleção e um
    /// baralho em que há cartões deles.
    pub(crate) fn prontos_tem(&self) -> Result<Value> {
        let linhas = self.ponte.consultar(
            "select substr(n.guid, 8, instr(substr(n.guid, 8), ':') - 1), count(distinct n.id), \
             min(case when c.odid != 0 then c.odid else c.did end) \
             from notes n join cards c on c.nid = n.id where n.guid like 'ritfer:%:%' group by 1",
            json!([]),
        )?;
        let tem: serde_json::Map<String, Value> = linhas
            .iter()
            .filter_map(|l| Some((l[0].as_str()?.to_string(), json!({ "notas": l[1], "deck_id": l[2] }))))
            .collect();
        Ok(json!({ "ok": true, "tem": tem }))
    }

    /// O tipo padrão do Anki (`StockNotetype.Kind`: 0 frente e verso, 1 com o invertido, 3 de digitar,
    /// 4 lacuna, 5 imagem) que a pessoa já tem, com os campos e os modelos de sempre; sem ele, cria um.
    fn tipo_padrao(&self, kind: i32) -> Result<i64> {
        let pt = &self.ponte;
        let stock: anki_proto::generic::Json = pt.chamar(NOTETYPES, "get_stock_notetype_legacy", &StockNotetype { kind })?;
        let padrao: Value = serde_json::from_slice(&stock.json)?;
        let tamanho = |v: &Value| v.as_array().map_or(0, |l| l.len());
        let (campos, modelos) = (if kind == 5 { 4 } else { 2 }, tamanho(&padrao["tmpls"]));
        let ingles = ESTOQUE.iter().find(|(k, _)| *k == kind).map_or("", |(_, n)| *n);
        let usos: NotetypeUseCounts = pt.chamar(NOTETYPES, "get_notetype_names_and_counts", &Empty {})?;
        for u in &usos.entries {
            let t: Notetype = pt.chamar(NOTETYPES, "get_notetype", &NotetypeId { ntid: u.id })?;
            // a origem gravada é o Kind mais um; coleção antiga não a tem, e vale o nome
            let origem = t.config.as_ref().map_or(0, |c| c.original_stock_kind);
            let dele = origem == kind + 1 || origem == 0 && (t.name == ingles || Some(t.name.as_str()) == padrao["name"].as_str());
            if dele && t.fields.len() >= campos && t.templates.len() == modelos {
                return Ok(t.id);
            }
        }
        Ok(pt.chamar::<OpChangesWithId>(NOTETYPES, "add_notetype_legacy", &stock)?.id)
    }
}

/// As partes escondidas no formato do editor do Anki: um retângulo por cartão, em frações da imagem. Todas
/// ficam cobertas, e só a perguntada se abre (`oi=1`). O nome de cada uma vai em `text`, que o Anki guarda e
/// não desenha num retângulo, e o Ritfer mostra na resposta.
fn partes(mascaras: &Value) -> Result<String> {
    let l = mascaras.as_array().filter(|l| !l.is_empty()).ok_or_else(|| anyhow!("imagem sem partes"))?;
    let n = |m: &Value, k: &str| m[k].as_f64().unwrap_or(0.0).clamp(0.0, 1.0);
    Ok(l.iter()
        .enumerate()
        .map(|(i, m)| {
            format!(
                "{{{{c{}::image-occlusion:rect:left={:.4}:top={:.4}:width={:.4}:height={:.4}:oi=1{}}}}}",
                i + 1,
                n(m, "x"),
                n(m, "y"),
                n(m, "w"),
                n(m, "h"),
                nome_da_parte(m["r"].as_str())
            )
        })
        .collect::<Vec<_>>()
        .join("<br>"))
}

/// `:text=…` com as barras e os dois-pontos escapados, como o editor do Anki grava; vazio, não vai nada.
pub(crate) fn nome_da_parte(nome: Option<&str>) -> String {
    let t = nome.unwrap_or("").replace(['{', '}', '<', '>', '\n'], " ");
    let t = t.trim();
    if t.is_empty() { String::new() } else { format!(":text={}", t.replace('\\', "\\\\").replace(':', "\\:")) }
}

fn escapar(t: &str) -> String {
    t.replace('&', "&amp;").replace('"', "&quot;").replace('<', "&lt;").replace('>', "&gt;")
}
