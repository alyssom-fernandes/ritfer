// Ritfer: a nota de idioma, com quatro cartões liberados aos poucos.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Uma frase gera quatro cartões no tipo de nota da língua ("Ritfer Idioma" é o do inglês, de antes
// das outras; "Ritfer Idioma (espanhol)" e assim por diante): reconhecer (a frase com a
// palavra em negrito → o significado), lacuna (a frase sem a palavra → a palavra), ouvir (só o
// áudio → a frase) e produzir (o sentido em português → a palavra e a frase). Só o primeiro
// nasce ativo; os outros nascem suspensos e a nota ganha a etiqueta `ritfer::liberar`.
// `liberar_irmaos` solta o próximo cartão de cada nota quando o anterior chega a 7 dias de
// intervalo; assim os irmãos entram em dias diferentes, cada um depois de o outro firmar.
// O agendamento continua sendo o do Anki: os cartões soltos entram como novos.
// No japonês, os campos guardam a leitura no formato do Anki (" 今日[きょう]は"): a frente mostra só os
// kanji e o verso põe a leitura em cima deles.

use std::collections::BTreeMap;

use anki_proto::notes::AddNoteRequest;
use anki_proto::notes::AddNoteResponse;
use anki_proto::notes::Note;
use anki_proto::notetypes::NotetypeId;
use anki_proto::scheduler::bury_or_suspend_cards_request::Mode;

use super::cartoes::NOTES;
use super::*;

const NOME_TIPO: &str = "Ritfer Idioma";
/// a língua, o nome dela em português e a marca da voz no `{{tts}}`
const LINGUAS: [(&str, &str, &str); 5] =
    [("en", "inglês", "en_US"), ("es", "espanhol", "es_MX"), ("fr", "francês", "fr_FR"), ("de", "alemão", "de_DE"), ("ja", "japonês", "ja_JP")];
const ETIQUETA: &str = "ritfer::liberar";
/// intervalo (dias) do cartão anterior para soltar o próximo
const DIAS_PARA_LIBERAR: i64 = 7;

const CAMPOS: [&str; 6] = ["Frase", "Lacuna", "Palavra", "Significado", "Português", "Áudio"];
/// `FR` e `VE` são a frase na frente e no verso; no japonês, sem e com a leitura
const MODELOS: [(&str, &str, &str); 4] = [
    (
        "1 Reconhecer",
        "<div class=frase>{{FR:Frase}}</div>{{Áudio}}",
        "<div class=frase>{{VE:Frase}}</div>{{Áudio}}<hr id=answer><div class=sig>{{Significado}}</div>",
    ),
    (
        "2 Lacuna",
        "<div class=frase>{{FR:Lacuna}}</div><div class=pista>{{Português}}</div>",
        "<div class=frase>{{VE:Frase}}</div>{{Áudio}}<hr id=answer><div class=sig>{{Significado}}</div>",
    ),
    (
        "3 Ouvir",
        "{{#Áudio}}{{Áudio}}{{/Áudio}}{{^Áudio}}{{tts VOZ:FR:Frase}}{{/Áudio}}<div class=pista>Ouça. O que a frase diz?</div>",
        "<div class=frase>{{VE:Frase}}</div><hr id=answer><div class=sig>{{Significado}}</div>",
    ),
    (
        "4 Produzir",
        "<div class=pista>Como se diz em NOME?</div><div class=frase>{{Português}}</div>",
        "{{FrontSide}}<hr id=answer><div class=frase>{{VE:Palavra}}</div><div class=exemplo>{{VE:Frase}}</div>{{Áudio}}",
    ),
];
const CSS: &str = ".card { font-family: system-ui, sans-serif; font-size: 22px; text-align: center; line-height: 1.5; }
.frase { font-size: 1.1em; }
.pista { opacity: .75; font-size: .85em; margin-top: .6em; }
.sig, .exemplo { font-size: .9em; }";

/// O nome do tipo de nota de uma língua. O do inglês não mudou: as notas antigas continuam nele.
fn nome_do_tipo(lingua: &str, nome: &str) -> String {
    if lingua == "en" { NOME_TIPO.into() } else { format!("{NOME_TIPO} ({nome})") }
}

/// Um modelo com a língua dele. No inglês o resultado é, letra por letra, o de antes, menos o verso
/// do reconhecer, que repete a frase em vez de citar a frente (é igual na tela).
fn modelo(html: &str, lingua: &str, nome: &str, voz: &str) -> String {
    let (frente, verso) = if lingua == "ja" { ("kanji:", "furigana:") } else { ("", "") };
    html.replace("FR:", frente).replace("VE:", verso).replace("VOZ", voz).replace("NOME", nome)
}

impl Nucleo {
    /// O id do tipo de nota da língua; cria a partir do Básico do Anki se ainda não existir.
    pub(crate) fn tipo_idioma(&self, lingua: &str) -> Result<i64> {
        let pt = &self.ponte;
        let Some((_, nome, voz)) = LINGUAS.iter().find(|l| l.0 == lingua) else { bail!("língua desconhecida: {lingua}") };
        let tipo = nome_do_tipo(lingua, nome);
        let achado = pt.consultar("select id from notetypes where name = ? limit 1", json!([tipo]))?;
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
        t["name"] = json!(tipo);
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
                    m["qfmt"] = json!(modelo(q, lingua, nome, voz));
                    m["afmt"] = json!(modelo(a, lingua, nome, voz));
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
    /// "portugues"?, "audio"?, "etiquetas"?, "lingua"?}`: cria a nota no tipo da língua ("en" quando
    /// não vem); só o cartão de reconhecer fica ativo, os outros esperam suspensos. `{note_id, deck_id, cartoes, esperando}`.
    pub(crate) fn nota_idioma_criar(&self, p: &Value) -> Result<Value> {
        let pt = &self.ponte;
        let baralho = texto(p, "baralho")?;
        let frase = texto(p, "frase")?;
        if frase.trim().is_empty() {
            bail!("a frase está vazia");
        }
        let mid = self.tipo_idioma(p["lingua"].as_str().unwrap_or("en"))?;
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
             where n.mid in (select id from notetypes where name = ?1 or name like ?1 || ' (%') and n.tags like ?2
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
    fn cada_lingua_tem_o_seu_tipo_e_o_japones_mostra_a_leitura_so_no_verso() {
        let pasta = std::env::temp_dir().join(format!("ritfer-teste-linguas-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&pasta);
        std::fs::create_dir_all(&pasta).unwrap();
        let mut n = Nucleo::novo(include_bytes!(env!("DESCRIPTORS_BIN"))).unwrap();
        n.abrir(&pasta.join("c.anki2")).unwrap();
        for (lingua, frase, palavra) in [("en", "I <b>need</b> help.", "need"), ("es", "Necesito <b>ayuda</b>.", "ayuda"), ("ja", " 今日[きょう]は <b> 雨[あめ]</b>です。", " 雨[あめ]")] {
            let r = n
                .nota_idioma_criar(&json!({ "lingua": lingua, "baralho": lingua, "frase": frase, "lacuna": "___", "palavra": palavra, "significado": "x", "portugues": "y" }))
                .unwrap();
            assert_eq!(r["cartoes"], 4, "{lingua}");
        }
        let nomes = n.ponte.consultar("select name from notetypes where name like 'Ritfer Idioma%' order by name", json!([])).unwrap();
        let nomes: Vec<&str> = nomes.iter().map(|l| l[0].as_str().unwrap()).collect();
        assert_eq!(nomes, ["Ritfer Idioma", "Ritfer Idioma (espanhol)", "Ritfer Idioma (japonês)"]);
        // os quatro cartões do japonês, desenhados pelo Anki
        let ids = n
            .ponte
            .consultar("select c.id from cards c join notes n on n.id = c.nid join notetypes t on t.id = n.mid where t.name like '%japon%' order by c.ord", json!([]))
            .unwrap();
        let lados: Vec<(String, String)> = ids
            .iter()
            .map(|l| {
                let r: RenderCardResponse = n
                    .ponte
                    .chamar(RENDER, "render_existing_card", &RenderExistingCardRequest { card_id: l[0].as_i64().unwrap(), browser: false, partial_render: false })
                    .unwrap();
                (juntar(&r.question_nodes), juntar(&r.answer_nodes))
            })
            .collect();
        assert!(lados[0].0.contains("今日は") && !lados[0].0.contains("きょう"), "a frente só tem os kanji: {}", lados[0].0);
        assert!(lados[0].1.contains("<ruby><rb>今日</rb><rt>きょう</rt></ruby>"), "o verso traz a leitura: {}", lados[0].1);
        assert!(lados[2].0.contains("[anki:tts lang=ja_JP") && !lados[2].0.contains("[きょう]"), "a voz lê sem os colchetes: {}", lados[2].0);
        assert!(lados[3].0.contains("Como se diz em japonês?"));
        assert!(lados[3].1.contains("<rt>あめ</rt>"));
        let _ = std::fs::remove_dir_all(&pasta);
    }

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
