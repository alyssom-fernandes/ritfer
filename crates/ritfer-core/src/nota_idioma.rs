// Ritfer: a nota de idioma, com quatro cartões liberados aos poucos.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Uma frase gera quatro cartões no tipo de nota "Ritfer Idioma": reconhecer (a frase com a
// palavra em negrito → o significado), lacuna (a frase sem a palavra → a palavra), ouvir (só o
// áudio → a frase) e produzir (o sentido em português → a palavra e a frase). Só o primeiro
// nasce ativo; os outros nascem suspensos e a nota ganha a etiqueta `ritfer::liberar`.
// `liberar_irmaos` solta o próximo cartão de cada nota quando o anterior chega a 7 dias de
// intervalo; assim os irmãos entram em dias diferentes, cada um depois de o outro firmar.
// O agendamento continua sendo o do Anki: os cartões soltos entram como novos.

use std::collections::BTreeMap;

use anki_proto::notes::AddNoteRequest;
use anki_proto::notes::AddNoteResponse;
use anki_proto::notes::Note;
use anki_proto::notetypes::NotetypeId;
use anki_proto::scheduler::bury_or_suspend_cards_request::Mode;

use super::cartoes::NOTES;
use super::*;

pub(crate) const NOME_TIPO: &str = "Ritfer Idioma";
const ETIQUETA: &str = "ritfer::liberar";
/// intervalo (dias) do cartão anterior para soltar o próximo
const DIAS_PARA_LIBERAR: i64 = 7;

const CAMPOS: [&str; 6] = ["Frase", "Lacuna", "Palavra", "Significado", "Português", "Áudio"];
const MODELOS: [(&str, &str, &str); 4] = [
    (
        "1 Reconhecer",
        "<div class=frase>{{Frase}}</div>{{Áudio}}",
        "{{FrontSide}}<hr id=answer><div class=sig>{{Significado}}</div>",
    ),
    (
        "2 Lacuna",
        "<div class=frase>{{Lacuna}}</div><div class=pista>{{Português}}</div>",
        "<div class=frase>{{Frase}}</div>{{Áudio}}<hr id=answer><div class=sig>{{Significado}}</div>",
    ),
    (
        "3 Ouvir",
        "{{#Áudio}}{{Áudio}}{{/Áudio}}{{^Áudio}}{{tts en_US:Frase}}{{/Áudio}}<div class=pista>Ouça. O que a frase diz?</div>",
        "<div class=frase>{{Frase}}</div><hr id=answer><div class=sig>{{Significado}}</div>",
    ),
    (
        "4 Produzir",
        "<div class=pista>Como se diz em inglês?</div><div class=frase>{{Português}}</div>",
        "{{FrontSide}}<hr id=answer><div class=frase>{{Palavra}}</div><div class=exemplo>{{Frase}}</div>{{Áudio}}",
    ),
];
const CSS: &str = ".card { font-family: system-ui, sans-serif; font-size: 22px; text-align: center; line-height: 1.5; }
.frase { font-size: 1.1em; }
.pista { opacity: .75; font-size: .85em; margin-top: .6em; }
.sig, .exemplo { font-size: .9em; }";

impl Nucleo {
    /// O id do tipo "Ritfer Idioma"; cria a partir do Básico do Anki se ainda não existir.
    pub(crate) fn tipo_idioma(&self) -> Result<i64> {
        let pt = &self.ponte;
        let achado = pt.consultar("select id from notetypes where name = ? limit 1", json!([NOME_TIPO]))?;
        if let Some(id) = achado.first().and_then(|l| l[0].as_i64()) {
            return Ok(id);
        }
        let stock: anki_proto::generic::Json = pt.chamar(
            "BackendNotetypesService",
            "get_stock_notetype_legacy",
            &anki_proto::notetypes::StockNotetype { kind: 0 },
        )?;
        let mut t: Value = serde_json::from_slice(&stock.json)?;
        let fld0 = t["flds"][0].clone();
        let tmpl0 = t["tmpls"][0].clone();
        t["name"] = json!(NOME_TIPO);
        t["flds"] = Value::Array(
            CAMPOS
                .iter()
                .enumerate()
                .map(|(i, n)| {
                    let mut f = fld0.clone();
                    f["name"] = json!(n);
                    f["ord"] = json!(i);
                    f
                })
                .collect(),
        );
        t["tmpls"] = Value::Array(
            MODELOS
                .iter()
                .enumerate()
                .map(|(i, (n, q, a))| {
                    let mut m = tmpl0.clone();
                    m["name"] = json!(n);
                    m["ord"] = json!(i);
                    m["qfmt"] = json!(q);
                    m["afmt"] = json!(a);
                    m
                })
                .collect(),
        );
        t["css"] = json!(CSS);
        t["sortf"] = json!(0);
        let r: anki_proto::collection::OpChangesWithId = pt.chamar(
            "BackendNotetypesService",
            "add_notetype_legacy",
            &anki_proto::generic::Json { json: serde_json::to_vec(&t)? },
        )?;
        Ok(r.id)
    }

    /// `{"m": "nota_idioma_criar", "baralho", "frase", "lacuna", "palavra", "significado",
    /// "portugues"?, "audio"?, "etiquetas"?}`: cria a nota de idioma; só o cartão de reconhecer
    /// fica ativo, os outros esperam suspensos. `{note_id, deck_id, cartoes, esperando}`.
    pub(crate) fn nota_idioma_criar(&self, p: &Value) -> Result<Value> {
        let pt = &self.ponte;
        let baralho = texto(p, "baralho")?;
        let frase = texto(p, "frase")?;
        if frase.trim().is_empty() {
            bail!("a frase está vazia");
        }
        let mid = self.tipo_idioma()?;
        let deck_id = self.baralho_por_nome(baralho.trim())?;
        let mut nota: Note = pt.chamar(NOTES, "new_note", &NotetypeId { ntid: mid })?;
        if nota.fields.len() < CAMPOS.len() {
            bail!("o tipo {NOME_TIPO} foi mudado e perdeu campos");
        }
        let campo = |k: &str| p[k].as_str().unwrap_or("").to_string();
        nota.fields[0] = frase;
        nota.fields[1] = campo("lacuna");
        nota.fields[2] = campo("palavra");
        nota.fields[3] = campo("significado");
        nota.fields[4] = campo("portugues");
        nota.fields[5] = campo("audio");
        let mut tags: Vec<String> = p["etiquetas"]
            .as_array()
            .map(|a| a.iter().filter_map(|t| t.as_str()).map(|t| t.replace(' ', "_")).collect())
            .unwrap_or_default();
        tags.push(ETIQUETA.into());
        nota.tags = tags;
        let r: AddNoteResponse = pt.chamar(NOTES, "add_note", &AddNoteRequest { note: Some(nota), deck_id })?;
        let cartoes = pt.consultar("select id, ord from cards where nid = ? order by ord", json!([r.note_id]))?;
        let esperando: Vec<i64> = cartoes.iter().filter(|c| c[1].as_i64().unwrap_or(0) > 0).filter_map(|c| c[0].as_i64()).collect();
        if !esperando.is_empty() {
            let _: anki_proto::collection::OpChangesWithCount = pt.chamar(
                SCHED,
                "bury_or_suspend_cards",
                &anki_proto::scheduler::BuryOrSuspendCardsRequest { card_ids: esperando.clone(), note_ids: vec![], mode: Mode::Suspend as i32 },
            )?;
        }
        Ok(json!({ "note_id": r.note_id, "deck_id": deck_id, "cartoes": cartoes.len(), "esperando": esperando.len() }))
    }

    /// `{"m": "liberar_irmaos"}`: em cada nota com `ritfer::liberar`, solta o próximo cartão
    /// suspenso quando o anterior (na ordem reconhecer → lacuna → ouvir → produzir) já tem
    /// 7 dias de intervalo. Sem mais nenhum esperando, a etiqueta sai. `{liberados, notas}`.
    pub(crate) fn liberar_irmaos(&self) -> Result<Value> {
        let pt = &self.ponte;
        let linhas = pt.consultar(
            "select c.nid, c.id, c.ord, c.ivl, c.queue from cards c join notes n on n.id = c.nid
             where n.mid = (select id from notetypes where name = ?1) and n.tags like ?2
             order by c.nid, c.ord",
            json!([NOME_TIPO, format!("% {ETIQUETA} %")]),
        )?;
        let mut por_nota: BTreeMap<i64, Vec<(i64, i64, i64)>> = BTreeMap::new();
        for l in &linhas {
            por_nota.entry(l[0].as_i64().unwrap_or(0)).or_default().push((
                l[1].as_i64().unwrap_or(0),
                l[3].as_i64().unwrap_or(0),
                l[4].as_i64().unwrap_or(0),
            ));
        }
        let mut soltar: Vec<i64> = Vec::new();
        let mut prontas: Vec<i64> = Vec::new();
        for (nid, cartoes) in &por_nota {
            // o primeiro que ainda espera (suspenso) depois de um cartão já ativo
            match cartoes.iter().position(|c| c.2 == -1) {
                None => prontas.push(*nid),
                Some(0) => {} // o de reconhecer foi suspenso pela pessoa: nada a fazer
                Some(i) => {
                    let anterior = cartoes[i - 1];
                    if anterior.1 >= DIAS_PARA_LIBERAR {
                        soltar.push(cartoes[i].0);
                        if i + 1 == cartoes.len() {
                            prontas.push(*nid);
                        }
                    }
                }
            }
        }
        if !soltar.is_empty() {
            let _: OpChanges = pt.chamar(SCHED, "restore_buried_and_suspended_cards", &anki_proto::cards::CardIds { cids: soltar.clone() })?;
        }
        if !prontas.is_empty() {
            let _: anki_proto::collection::OpChangesWithCount = pt.chamar(
                "BackendTagsService",
                "remove_note_tags",
                &anki_proto::tags::NoteIdsAndTagsRequest { note_ids: prontas.clone(), tags: ETIQUETA.into() },
            )?;
        }
        Ok(json!({ "liberados": soltar.len(), "notas": por_nota.len(), "completas": prontas.len() }))
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn nasce_com_um_ativo_e_solta_o_proximo_aos_7_dias() {
        let pasta = std::env::temp_dir().join(format!("ritfer-teste-idioma-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&pasta);
        std::fs::create_dir_all(&pasta).unwrap();
        let mut n = Nucleo::novo(include_bytes!(env!("DESCRIPTORS_BIN"))).unwrap();
        n.abrir(&pasta.join("c.anki2")).unwrap();
        let r = n
            .nota_idioma_criar(&json!({
                "baralho": "Teste", "frase": "I <b>need</b> help.", "lacuna": "I ___ help.", "palavra": "need",
                "significado": "precisar", "portugues": "precisar", "audio": "",
            }))
            .unwrap();
        assert_eq!(r["cartoes"], 4);
        assert_eq!(r["esperando"], 3);
        let filas = |n: &Nucleo| -> Vec<i64> {
            n.ponte.consultar("select queue from cards order by ord", json!([])).unwrap().iter().map(|l| l[0].as_i64().unwrap()).collect()
        };
        assert_eq!(filas(&n), vec![0, -1, -1, -1]);
        // antes dos 7 dias, nada sai
        assert_eq!(n.liberar_irmaos().unwrap()["liberados"], 0);
        // o de reconhecer chega a 10 dias: sai a lacuna (como novo), e só ela
        n.ponte.consultar("update cards set ivl = 10, type = 2, queue = 2 where ord = 0", json!([])).unwrap();
        assert_eq!(n.liberar_irmaos().unwrap()["liberados"], 1);
        assert_eq!(filas(&n), vec![2, 0, -1, -1]);
        n.ponte.consultar("update cards set ivl = 10, type = 2, queue = 2 where ord < 3", json!([])).unwrap();
        n.liberar_irmaos().unwrap();
        n.liberar_irmaos().unwrap();
        assert_eq!(filas(&n), vec![2, 2, 2, 0]);
        // tudo solto: a etiqueta sai
        let tags = n.ponte.consultar("select tags from notes", json!([])).unwrap();
        assert!(!tags[0][0].as_str().unwrap().contains(ETIQUETA));
        let _ = std::fs::remove_dir_all(&pasta);
    }
}
