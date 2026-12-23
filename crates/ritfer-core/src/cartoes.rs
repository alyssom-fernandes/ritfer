// Ritfer: o cartão fora da fila: resposta digitada, edição da nota e busca.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Edição: `nota_ler` e `nota_gravar` usam o `get_note` e o `update_notes` do Anki;
// a gravação entra no desfazer dele, como no editor do Anki do computador.
//
// Busca: a sintaxe do Anki (`search_cards`), com as linhas da tabela do navegador
// do Anki (`browser_row_for_id`). Se a coleção estiver no modo de notas do navegador,
// a busca é por notas, porque é assim que o rslib lê o id da linha.
//
// Resposta digitada, como o Anki do computador (qt/aqt/reviewer.py,
// typeAnsQuestionFilter e typeAnsAnswerFilter): o rslib entrega `{{type:Campo}}`
// como a marca `[[type:Campo]]` no HTML. A interface mostra o campo de texto fora
// do iframe do cartão (o cartão não roda script); no verso, a marca vira o HTML de
// `compare_answer`.

use anki_proto::card_rendering::CompareAnswerRequest;
use anki_proto::card_rendering::ExtractClozeForTypingRequest;
use anki_proto::cards::Card;
use anki_proto::notes::Note;
use anki_proto::notes::NoteId;
use anki_proto::notes::UpdateNotesRequest;
use anki_proto::notetypes::Notetype;
use anki_proto::notetypes::NotetypeId;

use super::*;

pub(crate) const CARDS: &str = "BackendCardsService";
pub(crate) const NOTES: &str = "BackendNotesService";
pub(crate) const NOTETYPES: &str = "BackendNotetypesService";

const MARCA: &str = "[[type:";

/// O que a marca `[[type:...]]` da pergunta pede.
pub(crate) enum Digitar {
    /// O cartão não pede resposta digitada.
    Nenhum,
    /// A marca aponta para um campo que não existe: o aviso fica no lugar dela.
    Aviso(String),
    /// O campo existe e está vazio: o Anki tira a marca e não pede nada.
    Vazio,
    Campo {
        campo: String,
        esperado: String,
        combinar: bool,
        ignorar_caixa: bool,
        fonte: String,
        tamanho: u32,
    },
}

/// A primeira marca: (início, fim, o que vem depois de "type:").
fn achar_marca(html: &str) -> Option<(usize, usize, &str)> {
    let i = html.find(MARCA)?;
    let resto = &html[i + MARCA.len()..];
    let f = resto.find("]]")?;
    Some((i, i + MARCA.len() + f + 2, &resto[..f]))
}

/// Troca todas as marcas `[[type:...]]` por `por` (o `re.sub` do Anki).
pub(crate) fn trocar_marcas(html: &str, por: &str) -> String {
    let mut saida = String::with_capacity(html.len());
    let mut resto = html;
    while let Some((i, f, _)) = achar_marca(resto) {
        saida.push_str(&resto[..i]);
        saida.push_str(por);
        resto = &resto[f..];
    }
    saida.push_str(resto);
    saida
}

impl Nucleo {
    /// Lê a marca da pergunta e acha o campo, com os modificadores do Anki
    /// (`cloze:` estreita para a lacuna do cartão, `nc:` não junta acentos, `ci:` ignora maiúsculas).
    pub(crate) fn digitar(&self, card: &Card, pergunta: &str) -> Result<Digitar> {
        let Some((_, _, padrao)) = achar_marca(pergunta) else {
            return Ok(Digitar::Nenhum);
        };
        let (modificadores, campo) = match padrao.rfind(':') {
            Some(i) => (&padrao[..i], &padrao[i + 1..]),
            None => ("", padrao),
        };
        let (mut cloze, mut combinar, mut ignorar_caixa) = (false, true, false);
        for m in modificadores.split(':') {
            match m {
                "cloze" => cloze = true,
                "nc" => combinar = false,
                "ci" => ignorar_caixa = true,
                _ => {}
            }
        }
        let pt = &self.ponte;
        let nota: Note = pt.chamar(NOTES, "get_note", &NoteId { nid: card.note_id })?;
        let tipo: Notetype =
            pt.chamar(NOTETYPES, "get_notetype", &NotetypeId { ntid: nota.notetype_id })?;
        let Some((i, f)) = tipo.fields.iter().enumerate().find(|(_, f)| f.name == campo) else {
            return Ok(Digitar::Aviso(if cloze {
                "Esta lacuna está vazia. No Anki do computador, use Ferramentas > Cartões vazios.".into()
            } else {
                format!("A resposta digitada pede o campo \u{201c}{campo}\u{201d}, que não existe nesta nota.")
            }));
        };
        let mut esperado = nota.fields.get(i).cloned().unwrap_or_default();
        if cloze {
            let r: anki_proto::generic::String = pt.chamar(
                RENDER,
                "extract_cloze_for_typing",
                &ExtractClozeForTypingRequest {
                    text: esperado,
                    ordinal: card.template_idx + 1,
                },
            )?;
            esperado = r.val;
        }
        if esperado.is_empty() {
            return Ok(Digitar::Vazio);
        }
        let config = f.config.clone().unwrap_or_default();
        Ok(Digitar::Campo {
            campo: campo.to_string(),
            esperado,
            combinar,
            ignorar_caixa,
            fonte: config.font_name,
            tamanho: config.font_size,
        })
    }

    /// Frente e verso para a fila: na frente a marca sai (o campo fica fora do
    /// cartão); no verso ela fica até a interface pedir `comparar`.
    pub(crate) fn lados_com_digitar(
        &self,
        card: &Card,
        frente: String,
        verso: String,
    ) -> Result<(String, String, Value)> {
        Ok(match self.digitar(card, &frente)? {
            Digitar::Nenhum => (frente, trocar_marcas(&verso, ""), Value::Null),
            Digitar::Vazio => (trocar_marcas(&frente, ""), trocar_marcas(&verso, ""), Value::Null),
            Digitar::Aviso(a) => {
                let aviso = format!("<p class=\"ritfer-aviso\">{}</p>", escapar(&a));
                (trocar_marcas(&frente, &aviso), trocar_marcas(&verso, &aviso), Value::Null)
            }
            Digitar::Campo { campo, fonte, tamanho, .. } => (
                trocar_marcas(&frente, ""),
                verso,
                json!({ "campo": campo, "fonte": fonte, "tamanho": tamanho }),
            ),
        })
    }

    /// `{"m": "comparar", "card_id", "digitado"}`: o verso com a comparação do Anki
    /// no lugar da marca, e se a resposta digitada bateu.
    pub(crate) fn comparar(&self, p: &Value) -> Result<Value> {
        let cid = p["card_id"].as_i64().ok_or_else(|| anyhow!("falta card_id"))?;
        let digitado = p["digitado"].as_str().unwrap_or("");
        let pt = &self.ponte;
        let card: Card = pt.chamar(CARDS, "get_card", &CardId { cid })?;
        let r: RenderCardResponse = pt.chamar(
            RENDER,
            "render_existing_card",
            &RenderExistingCardRequest {
                card_id: cid,
                browser: false,
                partial_render: false,
            },
        )?;
        let frente = juntar(&r.question_nodes);
        let verso = juntar(&r.answer_nodes);
        let Digitar::Campo { esperado, combinar, ignorar_caixa, fonte, tamanho, .. } =
            self.digitar(&card, &frente)?
        else {
            let (_, verso, _) = self.lados_com_digitar(&card, frente, verso)?;
            return Ok(json!({ "verso": verso, "certo": Value::Null }));
        };
        let comparacao: anki_proto::generic::String = pt.chamar(
            RENDER,
            "compare_answer",
            &CompareAnswerRequest {
                expected: esperado,
                provided: digitado.into(),
                combining: combinar,
                ignore_case: ignorar_caixa,
            },
        )?;
        let html = comparacao.val;
        let certo = !digitado.is_empty()
            && html.contains("typeGood")
            && !html.contains("typeBad")
            && !html.contains("typeMissed");
        // como o Anki: com {{FrontSide}}, a linha da resposta vem antes da comparação
        // (só quando o verso tem a marca; sem ela, a linha fica onde está)
        let sem_linha = if achar_marca(&verso).is_some() {
            verso.replace("<hr id=answer>", "")
        } else {
            verso.clone()
        };
        let tinha_linha = sem_linha.len() != verso.len();
        let fonte: String = fonte.chars().filter(|c| !matches!(c, '\'' | '"' | '<' | '>' | ';')).collect();
        let tamanho = if tamanho > 0 { format!("font-size:{tamanho}px;") } else { String::new() };
        let bloco = format!(
            "{}<div class=\"ritfer-digitado\" style=\"font-family:'{fonte}';{tamanho}\">{html}</div>",
            if tinha_linha { "<hr id=answer>" } else { "" }
        );
        Ok(json!({ "verso": trocar_marcas(&sem_linha, &bloco), "certo": certo }))
    }
}

impl Nucleo {
    fn id_da_nota(&self, p: &Value) -> Result<i64> {
        if let Some(nid) = p["note_id"].as_i64() {
            return Ok(nid);
        }
        let cid = p["card_id"].as_i64().ok_or_else(|| anyhow!("falta card_id ou note_id"))?;
        let card: Card = self.ponte.chamar(CARDS, "get_card", &CardId { cid })?;
        Ok(card.note_id)
    }

    /// `{"m": "nota_ler", "card_id" | "note_id"}`: campos (nome e HTML), etiquetas,
    /// o tipo da nota e quantos cartões ela tem.
    pub(crate) fn nota_ler(&self, p: &Value) -> Result<Value> {
        let pt = &self.ponte;
        let nid = self.id_da_nota(p)?;
        let nota: Note = pt.chamar(NOTES, "get_note", &NoteId { nid })?;
        let tipo: Notetype =
            pt.chamar(NOTETYPES, "get_notetype", &NotetypeId { ntid: nota.notetype_id })?;
        let cartoes = pt.consultar("select count() from cards where nid = ?", json!([nid]))?;
        let campos: Vec<Value> = tipo
            .fields
            .iter()
            .zip(nota.fields.iter())
            .map(|(f, v)| json!({ "nome": f.name, "valor": v }))
            .collect();
        Ok(json!({
            "note_id": nid,
            "tipo": tipo.name,
            "tipo_id": nota.notetype_id,
            "campos": campos,
            "etiquetas": nota.tags,
            "cartoes": cartoes.first().and_then(|l| l.first()).cloned().unwrap_or(json!(1)),
        }))
    }

    /// `{"m": "nota_gravar", "note_id", "campos": [...], "etiquetas"?: [...]}`. Sem mudança
    /// não grava nada (e não cria passo no desfazer).
    pub(crate) fn nota_gravar(&self, p: &Value) -> Result<Value> {
        let pt = &self.ponte;
        let nid = p["note_id"].as_i64().ok_or_else(|| anyhow!("falta note_id"))?;
        let mut nota: Note = pt.chamar(NOTES, "get_note", &NoteId { nid })?;
        let campos: Vec<String> = p["campos"]
            .as_array()
            .ok_or_else(|| anyhow!("falta campos"))?
            .iter()
            .map(|v| v.as_str().unwrap_or("").to_string())
            .collect();
        if campos.len() != nota.fields.len() {
            bail!("a nota tem {} campos e vieram {}", nota.fields.len(), campos.len());
        }
        let etiquetas: Vec<String> = match p["etiquetas"].as_array() {
            Some(l) => l.iter().filter_map(|v| v.as_str()).map(str::to_string).collect(),
            None => nota.tags.clone(),
        };
        if campos == nota.fields && etiquetas == nota.tags {
            return Ok(json!({ "ok": true, "mudou": false }));
        }
        nota.fields = campos;
        nota.tags = etiquetas;
        let _: OpChanges = pt.chamar(
            NOTES,
            "update_notes",
            &UpdateNotesRequest {
                notes: vec![nota],
                skip_undo_entry: false,
            },
        )?;
        Ok(json!({ "ok": true, "mudou": true }))
    }
}

impl Nucleo {
    /// `{"m": "buscar", "busca", "limite"?, "inicio"?, "so_ids"?, "coluna"?, "inversa"?}`: quantos achou e as
    /// linhas (pergunta, resposta, baralho, quando vence) a partir de `inicio` (a paginação do
    /// navegador), das mais novas para as mais antigas ou pela `coluna` pedida. Com `so_ids`, só os ids de todos os
    /// resultados, sem montar linhas (o "Selecionar todos").
    pub(crate) fn buscar(&self, p: &Value) -> Result<Value> {
        use anki_proto::search::sort_order::Builtin;
        use anki_proto::search::sort_order::Value as Ordem;
        use anki_proto::search::BrowserRow;
        let pt = &self.ponte;
        let busca = p["busca"].as_str().unwrap_or("").trim();
        let limite = p["limite"].as_u64().unwrap_or(100).clamp(1, 500) as usize;
        let por_notas = self.ler_config("browserTableShowNotesMode")?.as_bool().unwrap_or(false);
        // as 4 primeiras aparecem sempre; as outras, quando a busca pede "Mais colunas"
        let colunas = ["question", "answer", "deck", "cardDue", "cardLapses", "cardReps", "cardIvl", "retrievability"];
        let _: Empty = pt.chamar(
            SEARCH,
            "set_active_browser_columns",
            &StringList { vals: colunas.iter().map(|c| c.to_string()).collect() },
        )?;
        let inversa = p["inversa"].as_bool().unwrap_or(false);
        let (coluna, reverse) = match p["coluna"].as_str() {
            None => ("noteCrt", !inversa),
            Some(c) => (coluna_do_anki(c)?, inversa),
        };
        let mut r: anki_proto::search::SearchResponse = pt.chamar(
            SEARCH,
            if por_notas { "search_notes" } else { "search_cards" },
            &anki_proto::search::SearchRequest {
                search: busca.into(),
                order: Some(anki_proto::search::SortOrder {
                    value: Some(Ordem::Builtin(Builtin { column: coluna.into(), reverse })),
                }),
            },
        )?;
        if p["coluna"].as_str() == Some("verso") {
            self.ordenar_pelo_verso(&mut r.ids, por_notas, inversa)?;
        }
        let por = if por_notas { "nota" } else { "cartao" };
        if p["so_ids"].as_bool() == Some(true) {
            return Ok(json!({ "total": r.ids.len(), "por": por, "ids": r.ids }));
        }
        let inicio = p["inicio"].as_u64().unwrap_or(0) as usize;
        let mut itens = Vec::new();
        for &id in r.ids.iter().skip(inicio).take(limite) {
            let linha: BrowserRow =
                pt.chamar(SEARCH, "browser_row_for_id", &anki_proto::generic::Int64 { val: id })?;
            let celula = |i: usize| linha.cells.get(i).map(|c| c.text.clone()).unwrap_or_default();
            let estado = match linha.color {
                2 => "suspenso",
                10 => "adiado",
                1 => "marcado",
                _ => "",
            };
            itens.push(json!({
                "id": id,
                "pergunta": celula(0),
                "resposta": celula(1),
                "baralho": celula(2),
                "vence": celula(3),
                "lapsos": celula(4),
                "revisoes": celula(5),
                "intervalo": celula(6),
                "recuperabilidade": celula(7),
                "estado": estado,
                "bandeira": if (3..=9).contains(&linha.color) { linha.color - 2 } else { 0 },
            }));
        }
        // a cor da linha diz uma coisa só, e a bandeira esconde que o cartão está suspenso
        if !por_notas && !itens.is_empty() {
            let ids: Vec<String> = itens.iter().map(|i| i["id"].to_string()).collect();
            let fora = pt.consultar(&format!("select id, queue from cards where queue < 0 and id in ({})", ids.join(",")), json!([]))?;
            for l in &fora {
                if let Some(i) = itens.iter_mut().find(|i| i["id"] == l[0]) {
                    i["estado"] = json!(if l[1] == -1 { "suspenso" } else { "adiado" });
                }
            }
        }
        Ok(json!({
            "total": r.ids.len(),
            "por": por,
            "inicio": inicio,
            "itens": itens,
        }))
    }
}

/// O nome da coluna no navegador do Anki (`browser_table::Column`). A frente é o campo da ordem do
/// tipo; o verso, que o Anki não ordena, é posto em ordem aqui.
fn coluna_do_anki(coluna: &str) -> Result<&'static str> {
    Ok(match coluna {
        "criado" => "noteCrt",
        "modificado" => "cardMod",
        "nota_modificada" => "noteMod",
        "frente" | "verso" | "primeiro_campo" => "noteFld",
        "baralho" => "deck",
        "tipo" => "note",
        "modelo" => "template",
        "vencimento" => "cardDue",
        "intervalo" => "cardIvl",
        "facilidade" => "cardEase",
        "dificuldade" => "difficulty",
        "estabilidade" => "stability",
        "lembranca" => "retrievability",
        "lapsos" => "cardLapses",
        "revisoes" => "cardReps",
        "etiquetas" => "noteTags",
        "posicao" => "originalPosition",
        c => bail!("coluna desconhecida: {c}"),
    })
}

impl Nucleo {
    /// Pelo segundo campo da nota, sem HTML nem caixa. Empates ficam na ordem da frente.
    fn ordenar_pelo_verso(&self, ids: &mut [i64], por_notas: bool, inversa: bool) -> Result<()> {
        let consulta = if por_notas {
            "select id, flds from notes"
        } else {
            "select c.id, n.flds from cards c join notes n on n.id = c.nid"
        };
        let pedidos: std::collections::HashSet<i64> = ids.iter().copied().collect();
        let chaves: std::collections::HashMap<i64, String> = self
            .ponte
            .consultar(consulta, json!([]))?
            .into_iter()
            .filter_map(|l| {
                let id = l[0].as_i64().filter(|i| pedidos.contains(i))?;
                let resto = l[1].as_str()?.split_once('\u{1f}').map_or("", |(_, r)| r);
                Some((id, relatorios::campo0(&json!(resto)).to_lowercase()))
            })
            .collect();
        ids.sort_by(|a, b| {
            let o = chaves.get(a).cmp(&chaves.get(b));
            if inversa { o.reverse() } else { o }
        });
        Ok(())
    }
}

fn escapar(t: &str) -> String {
    t.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;")
}

#[cfg(test)]
mod testes {
    use super::trocar_marcas;

    #[test]
    fn troca_todas_as_marcas() {
        assert_eq!(trocar_marcas("a [[type:Back]] b [[type:nc:Back]]", "X"), "a X b X");
        assert_eq!(trocar_marcas("sem marca", "X"), "sem marca");
        assert_eq!(trocar_marcas("[[type:aberta", "X"), "[[type:aberta");
    }
}
