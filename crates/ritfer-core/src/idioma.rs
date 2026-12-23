// Ritfer: o que o estudo de idioma precisa do núcleo.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// - `notas_estudo`: cada nota com os campos e o estado dos cartões (intervalo, revisões,
//   lapsos, fila). A interface tira daí as palavras-alvo (o negrito) e calcula, em cada
//   aparelho, quais palavras a pessoa já domina (ui/src/lib/conhecidas.ts).
// - `nota_criar`: a fábrica de cartões cria uma nota no tipo Básico, no baralho escolhido
//   (criado se não existir), com passo no desfazer.
// - `marcas_ler` / `marcas_gravar`: o arquivo deste aparelho na pasta de mídia,
//   `_ritfer-<aparelho>.jsonl`. O "_" no começo faz o Anki nunca tratá-lo como mídia sem
//   uso (rslib/src/media/check.rs), e a sincronização de mídia o leva aos outros aparelhos.
//   Cada aparelho só escreve o seu; a leitura junta todos.

use anki_proto::decks::DeckId;
use anki_proto::notes::AddNoteRequest;
use anki_proto::notes::AddNoteResponse;
use anki_proto::notes::Note;
use anki_proto::notetypes::NotetypeId;

use super::cartoes::NOTES;
use super::*;

/// Nome seguro para o identificador do aparelho (vira parte do nome do arquivo).
fn aparelho_valido(a: &str) -> Result<String> {
    let limpo: String = a.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-').take(40).collect();
    if limpo.len() < 4 {
        bail!("identificador de aparelho inválido");
    }
    Ok(limpo)
}

impl Nucleo {
    fn pasta_midia(&self) -> Result<PathBuf> {
        let col = self.colecao.as_ref().ok_or_else(|| anyhow!("nenhuma coleção aberta"))?;
        Ok(caminhos_de_midia(col).0)
    }

    /// `{"m": "notas_estudo", "busca"?, "note_ids"?}`: `{tipos: [{id, nome, campos}], notas: [{note_id,
    /// mid, campos, cartoes: [{ivl, reps, lapsos, fila, tipo}]}]}`.
    pub(crate) fn notas_estudo(&self, p: &Value) -> Result<Value> {
        let pt = &self.ponte;
        let busca = p["busca"].as_str().unwrap_or("").trim();
        let filtro: Option<std::collections::HashSet<i64>> = if busca.is_empty() {
            None
        } else {
            let r: anki_proto::search::SearchResponse = pt.chamar(
                SEARCH,
                "search_notes",
                &anki_proto::search::SearchRequest { search: busca.into(), order: None },
            )?;
            Some(r.ids.into_iter().collect())
        };
        // só as notas pedidas saem do banco: ler a coleção inteira para uma palavra custa segundos (D10)
        let filtro = match (filtro, super::paridade::ids(p, "note_ids")) {
            (None, pedidas) => pedidas,
            (Some(f), None) => Some(f.into_iter().collect()),
            (Some(f), Some(pedidas)) => Some(pedidas.into_iter().filter(|n| f.contains(n)).collect::<Vec<i64>>()),
        };
        let onde = filtro.map(|f| format!("where n.id in ({})", super::paridade::lista_ids(&f))).unwrap_or_default();
        let linhas = pt.consultar(
            &format!(
                "select n.id, n.mid, n.flds, c.ivl, c.reps, c.lapses, c.queue, c.type, c.id, c.due,
                        case when c.odid > 0 then c.odid else c.did end
                 from notes n join cards c on c.nid = n.id {onde} order by n.id"
            ),
            json!([]),
        )?;
        let mut notas: Vec<Value> = Vec::new();
        for l in &linhas {
            let nid = l[0].as_i64().unwrap_or(0);
            let cartao = json!({ "ivl": l[3], "reps": l[4], "lapsos": l[5], "fila": l[6], "tipo": l[7], "id": l[8], "due": l[9], "baralho": l[10] });
            match notas.last_mut() {
                Some(n) if n["note_id"].as_i64() == Some(nid) => n["cartoes"].as_array_mut().unwrap().push(cartao),
                _ => {
                    let campos: Vec<&str> = l[2].as_str().unwrap_or("").split('\u{1f}').collect();
                    notas.push(json!({ "note_id": nid, "mid": l[1], "campos": campos, "cartoes": [cartao] }));
                }
            }
        }
        let tipos = pt.consultar("select id, name from notetypes", json!([]))?;
        let campos = pt.consultar("select ntid, name from fields order by ntid, ord", json!([]))?;
        let tipos: Vec<Value> = tipos
            .iter()
            .map(|t| {
                let nomes: Vec<Value> = campos.iter().filter(|c| c[0] == t[0]).map(|c| c[1].clone()).collect();
                json!({ "id": t[0], "nome": t[1], "campos": nomes })
            })
            .collect();
        Ok(json!({ "tipos": tipos, "notas": notas }))
    }

    /// O id do tipo de nota básico (Basic/Básico), ou de outro tipo comum de dois campos.
    fn tipo_basico(&self) -> Result<i64> {
        let pt = &self.ponte;
        let por_nome = pt.consultar(
            "select id from notetypes where name in ('Basic', 'Básico', 'Basico') order by id limit 1",
            json!([]),
        )?;
        if let Some(id) = por_nome.first().and_then(|l| l[0].as_i64()) {
            return Ok(id);
        }
        let dois = pt.consultar(
            "select ntid from fields group by ntid having count() = 2 order by ntid limit 1",
            json!([]),
        )?;
        dois.first().and_then(|l| l[0].as_i64()).ok_or_else(|| anyhow!("a coleção não tem um tipo de nota com dois campos (Básico)"))
    }

    /// O id de um tipo de nota com resposta digitada ({{type:}}) e dois campos; sem nenhum,
    /// cria o "Basic (type in the answer)" padrão do Anki. É o tipo da produção guiada.
    fn tipo_digitar(&self) -> Result<i64> {
        let pt = &self.ponte;
        let achados = pt.consultar(
            "select t.ntid from templates t
             where cast(t.config as text) like '%{{type:%'
               and (select count() from fields f where f.ntid = t.ntid) = 2
             order by t.ntid limit 1",
            json!([]),
        )?;
        if let Some(id) = achados.first().and_then(|l| l[0].as_i64()) {
            return Ok(id);
        }
        let stock: anki_proto::generic::Json = pt.chamar(
            "BackendNotetypesService",
            "get_stock_notetype_legacy",
            &anki_proto::notetypes::StockNotetype { kind: 3 },
        )?;
        let r: anki_proto::collection::OpChangesWithId =
            pt.chamar("BackendNotetypesService", "add_notetype_legacy", &stock)?;
        Ok(r.id)
    }

    /// O id do baralho com esse nome; cria um baralho normal se não existir.
    pub(crate) fn baralho_por_nome(&self, nome: &str) -> Result<i64> {
        let pt = &self.ponte;
        if let Ok(d) = pt.chamar::<DeckId>(DECKS, "get_deck_id_by_name", &anki_proto::generic::String { val: nome.into() }) {
            if d.did != 0 {
                return Ok(d.did);
            }
        }
        let mut deck: anki_proto::decks::Deck = pt.chamar(DECKS, "new_deck", &Empty {})?;
        deck.name = nome.into();
        let r: anki_proto::collection::OpChangesWithId = pt.chamar(DECKS, "add_deck", &deck)?;
        Ok(r.id)
    }

    /// `{"m": "nota_criar", "baralho", "frente", "verso", "etiquetas"?, "tipo"?}`: `{note_id,
    /// deck_id}`. `tipo: "digitar"` usa um tipo com resposta digitada (produção guiada).
    pub(crate) fn nota_criar(&self, p: &Value) -> Result<Value> {
        // o baralho e o tipo criados junto voltam no mesmo desfazer
        self.em_um_passo("Criar cartão", |n| n.criar_nota(p))
    }

    fn criar_nota(&self, p: &Value) -> Result<Value> {
        let pt = &self.ponte;
        let baralho = texto(p, "baralho")?;
        let frente = texto(p, "frente")?;
        let verso = p["verso"].as_str().unwrap_or("").to_string();
        if frente.trim().is_empty() {
            bail!("a frente do cartão está vazia");
        }
        let mid = if p["tipo"].as_str() == Some("digitar") { self.tipo_digitar()? } else { self.tipo_basico()? };
        let deck_id = self.baralho_por_nome(baralho.trim())?;
        let mut nota: Note = pt.chamar(NOTES, "new_note", &NotetypeId { ntid: mid })?;
        if nota.fields.len() < 2 {
            bail!("o tipo de nota básico tem menos de dois campos");
        }
        nota.fields[0] = frente;
        nota.fields[1] = verso;
        if let Some(tags) = p["etiquetas"].as_array() {
            nota.tags = tags.iter().filter_map(|t| t.as_str()).map(|t| t.replace(' ', "_")).collect();
        }
        let r: AddNoteResponse = pt.chamar(NOTES, "add_note", &AddNoteRequest { note: Some(nota), deck_id })?;
        Ok(json!({ "note_id": r.note_id, "deck_id": deck_id }))
    }

    /// `{"m": "fila_escuta", "modo"?: "vencidos"|"revisados"|"hoje"|"busca", "busca"?, "limite"?}`: cartões para a
    /// escuta mãos-livres, já renderizados (`{cartoes: [{id, frente, verso, baralho}]}`). "vencidos" são
    /// as revisões e o aprendizado de hoje; "revisados", cartões já estudados ao acaso (para
    /// ouvir quando não há nada vencido); "hoje", os respondidos hoje; "busca", os de uma busca
    /// do Anki (o Consultar). Nada aqui responde cartão: a escuta não é revisão.
    pub(crate) fn fila_escuta(&self, p: &Value) -> Result<Value> {
        let pt = &self.ponte;
        let limite = p["limite"].as_u64().unwrap_or(60).min(300) as i64;
        let modo = p["modo"].as_str().unwrap_or("vencidos");
        let hoje: SchedTimingTodayResponse = pt.chamar(SCHED, "sched_timing_today", &Empty {})?;
        let linhas = if modo == "revisados" {
            pt.consultar("select id from cards where queue = 2 order by random() limit ?", json!([limite]))?
        } else if modo == "hoje" {
            // os cartões respondidos hoje (do corte do dia do Anki até agora), na ordem da sessão
            let inicio_ms = (hoje.next_day_at - 86_400) * 1000;
            pt.consultar(
                "select cid from revlog where id >= ?1 group by cid order by min(id) limit ?2",
                json!([inicio_ms, limite]),
            )?
        } else if modo == "busca" {
            // "Consultar": os cartões de uma busca do Anki (por exemplo um baralho), para rever
            // sem responder; a ordem é a da busca
            let busca = p["busca"].as_str().unwrap_or("").trim();
            let r: anki_proto::search::SearchResponse = pt.chamar(
                SEARCH,
                "search_cards",
                &anki_proto::search::SearchRequest { search: busca.into(), order: None },
            )?;
            r.ids.into_iter().take(limite as usize).map(|id| vec![json!(id)]).collect()
        } else {
            pt.consultar(
                "select id from cards where (queue in (2, 3) and due <= ?1) or (queue = 1 and due <= ?2)
                 order by queue, due limit ?3",
                json!([hoje.days_elapsed, agora_s() + 20 * 60, limite]),
            )?
        };
        // o baralho de cada um diz em que língua ele se ouve
        let ids: Vec<String> = linhas.iter().filter_map(|l| l[0].as_i64()).map(|id| id.to_string()).collect();
        let onde: std::collections::HashMap<i64, i64> = pt
            .consultar(&format!("select id, case when odid > 0 then odid else did end from cards where id in ({})", ids.join(",")), json!([]))?
            .iter()
            .filter_map(|l| Some((l[0].as_i64()?, l[1].as_i64()?)))
            .collect();
        let mut cartoes = Vec::new();
        for l in linhas {
            let Some(id) = l[0].as_i64() else { continue };
            let r: RenderCardResponse = pt.chamar(
                RENDER,
                "render_existing_card",
                &RenderExistingCardRequest { card_id: id, browser: false, partial_render: false },
            )?;
            cartoes.push(json!({ "id": id, "frente": juntar(&r.question_nodes), "verso": juntar(&r.answer_nodes), "css": r.css, "baralho": onde.get(&id) }));
        }
        Ok(json!({ "cartoes": cartoes }))
    }

    /// `{"m": "bandeira", "card_ids": [..], "bandeira": 0..7}`: põe a bandeira do Anki (1 =
    /// vermelha) nos cartões; a escuta marca assim os que a pessoa disse que esqueceu.
    pub(crate) fn bandeira(&self, p: &Value) -> Result<Value> {
        let ids: Vec<i64> = p["card_ids"].as_array().ok_or_else(|| anyhow!("falta card_ids"))?.iter().filter_map(|v| v.as_i64()).collect();
        let flag = p["bandeira"].as_u64().unwrap_or(1).min(7) as u32;
        let _: anki_proto::collection::OpChangesWithCount = self.ponte.chamar(
            "BackendCardsService",
            "set_flag",
            &anki_proto::cards::SetFlagRequest { card_ids: ids, flag },
        )?;
        Ok(json!({ "ok": true }))
    }

    /// `{"m": "ordenar_novos", "card_ids": [..]}`: põe os cartões novos nessa ordem (o
    /// "Reposicionar" do Anki, empurrando os outros novos para depois), com desfazer.
    pub(crate) fn ordenar_novos(&self, p: &Value) -> Result<Value> {
        let ids: Vec<i64> = p["card_ids"].as_array().ok_or_else(|| anyhow!("falta card_ids"))?.iter().filter_map(|v| v.as_i64()).collect();
        if ids.is_empty() {
            return Ok(json!({ "ok": true, "mudou": 0 }));
        }
        let r: anki_proto::collection::OpChangesWithCount = self.ponte.chamar(
            SCHED,
            "sort_cards",
            &anki_proto::scheduler::SortCardsRequest { card_ids: ids, starting_from: 0, step_size: 1, randomize: false, shift_existing: true },
        )?;
        Ok(json!({ "ok": true, "mudou": r.count }))
    }

    /// `{"m": "oclusao_criar", "nome", "dados" (base64), "mascaras": [{left, top, width,
    /// height, nome?}] (frações de 0 a 1; o nome aparece na resposta), "cabecalho"?, "extra"?, "baralho", "etiquetas"?}`: uma nota
    /// de oclusão de imagem do Anki (o tipo "Image Occlusion" é criado se não existir), uma
    /// máscara por cartão. A imagem passa por um arquivo temporário ao lado da coleção, porque
    /// o serviço do Anki lê a imagem de um caminho.
    pub(crate) fn oclusao_criar(&self, p: &Value) -> Result<Value> {
        let nome = texto(p, "nome")?;
        // ":" também: no Windows, "C:x.png" faria o join trocar o caminho inteiro (05-8)
        if nome.contains(['/', '\\', ':']) || nome.starts_with('.') || nome.len() > 120 {
            bail!("nome de imagem inválido");
        }
        let dados = {
            use base64::Engine;
            base64::engine::general_purpose::STANDARD.decode(texto(p, "dados")?.trim())?
        };
        let mascaras = p["mascaras"].as_array().ok_or_else(|| anyhow!("falta mascaras"))?;
        if mascaras.is_empty() {
            bail!("desenhe ao menos uma máscara");
        }
        // as três formas do editor do Anki, no formato que ele grava (frações da imagem):
        // rect: left, top, width, height; ellipse: left, top (o canto da caixa) e os raios
        // rx, ry; polygon: left, top (o canto da caixa) e os pontos "x,y x,y ..."
        let num = |m: &Value, k: &str| m[k].as_f64().unwrap_or(0.0).clamp(0.0, 1.0);
        let oclusoes: Vec<String> = mascaras
            .iter()
            .enumerate()
            .map(|(i, m)| {
                let forma = match m["forma"].as_str().unwrap_or("rect") {
                    "ellipse" => format!(
                        "ellipse:left={:.4}:top={:.4}:rx={:.4}:ry={:.4}",
                        num(m, "left"), num(m, "top"), num(m, "width") / 2.0, num(m, "height") / 2.0
                    ),
                    "polygon" => {
                        let pontos: Vec<String> = m["pontos"]
                            .as_array()
                            .map(|v| v.as_slice())
                            .unwrap_or(&[])
                            .iter()
                            .map(|p| {
                                let c = |j: usize| p[j].as_f64().unwrap_or(0.0).clamp(0.0, 1.0);
                                format!("{:.4},{:.4}", c(0), c(1))
                            })
                            .collect();
                        format!("polygon:left={:.4}:top={:.4}:points={}", num(m, "left"), num(m, "top"), pontos.join(" "))
                    }
                    _ => format!(
                        "rect:left={:.4}:top={:.4}:width={:.4}:height={:.4}",
                        num(m, "left"), num(m, "top"), num(m, "width"), num(m, "height")
                    ),
                };
                format!("{{{{c{}::image-occlusion:{forma}:oi=1{}}}}}", i + 1, crate::prontos::nome_da_parte(m["nome"].as_str()))
            })
            .collect();
        if mascaras.iter().any(|m| m["forma"].as_str() == Some("polygon") && m["pontos"].as_array().is_none_or(|v| v.len() < 3)) {
            bail!("um polígono precisa de ao menos três pontos");
        }
        let baralho = texto(p, "baralho")?;
        let col = self.colecao.as_ref().ok_or_else(|| anyhow!("nenhuma coleção aberta"))?;
        let pasta_tmp = col.parent().unwrap_or(Path::new(".")).join("ritfer-tmp");
        std::fs::create_dir_all(&pasta_tmp)?;
        let tmp = pasta_tmp.join(&nome);
        std::fs::write(&tmp, &dados)?;
        let etiquetas: Vec<String> = p["etiquetas"].as_array().map(|v| v.iter().filter_map(|t| t.as_str().map(String::from)).collect()).unwrap_or_default();
        // o Anki põe a nota no baralho atual: ele muda só durante a criação e volta ao que a pessoa
        // estava estudando, tudo no mesmo passo do desfazer
        let r = self.em_um_passo("Criar cartões de imagem", |n| {
            let pt = &n.ponte;
            let atual = pt.chamar::<anki_proto::decks::Deck>(DECKS, "get_current_deck", &Empty {})?.id;
            let deck_id = n.baralho_por_nome(baralho.trim())?;
            let _: OpChanges = pt.chamar(DECKS, "set_current_deck", &DeckId { did: deck_id })?;
            let r: Result<OpChanges> = pt.chamar(
                "BackendImageOcclusionService",
                "add_image_occlusion_note",
                &anki_proto::image_occlusion::AddImageOcclusionNoteRequest {
                    image_path: tmp.to_string_lossy().into(),
                    occlusions: oclusoes.join("\n"),
                    header: p["cabecalho"].as_str().unwrap_or("").into(),
                    back_extra: p["extra"].as_str().unwrap_or("").into(),
                    tags: etiquetas,
                    notetype_id: 0,
                },
            );
            let volta: Result<OpChanges> = pt.chamar(DECKS, "set_current_deck", &DeckId { did: atual });
            let _ = r?;
            let _ = volta?;
            Ok(deck_id)
        });
        let _ = std::fs::remove_file(&tmp);
        let deck_id = r?;
        Ok(json!({ "ok": true, "cartoes": mascaras.len(), "deck_id": deck_id }))
    }

    /// `{"m": "marcas_ler"}`: as linhas de todos os `_ritfer-*.jsonl` da pasta de mídia,
    /// já interpretadas (`{linhas: [{..., aparelho}]}`); linha que não é JSON é ignorada.
    pub(crate) fn marcas_ler(&self) -> Result<Value> {
        let pasta = self.pasta_midia()?;
        let mut linhas = Vec::new();
        if let Ok(dir) = std::fs::read_dir(&pasta) {
            for e in dir.flatten() {
                let nome = e.file_name().to_string_lossy().to_string();
                let Some(aparelho) = nome.strip_prefix("_ritfer-").and_then(|s| s.strip_suffix(".jsonl")) else {
                    continue;
                };
                let texto = std::fs::read_to_string(e.path()).unwrap_or_default();
                for l in texto.lines() {
                    if let Ok(mut v) = serde_json::from_str::<Value>(l) {
                        if v.is_object() {
                            v["aparelho"] = json!(aparelho);
                            linhas.push(v);
                        }
                    }
                }
            }
        }
        Ok(json!({ "linhas": linhas }))
    }

    /// `{"m": "marcas_gravar", "aparelho", "linhas": [{...}]}`: acrescenta as linhas ao
    /// arquivo deste aparelho (nunca apaga o que já estava).
    ///
    /// O arquivo novo é montado fora da pasta de mídia e entra nela por renomeação: o Anki só
    /// procura mudanças na mídia quando o mtime **da pasta** muda, e acrescentar a um arquivo
    /// que já existe não muda (01-M4). Montar fora evita que a sincronização de mídia, que
    /// roda em segundo plano, veja um temporário pela metade.
    pub(crate) fn marcas_gravar(&self, p: &Value) -> Result<Value> {
        let aparelho = aparelho_valido(&texto(p, "aparelho")?)?;
        let linhas = p["linhas"].as_array().ok_or_else(|| anyhow!("falta linhas"))?;
        let pasta = self.pasta_midia()?;
        let nome = format!("_ritfer-{aparelho}.jsonl");
        let caminho = pasta.join(&nome);
        let mut conteudo = match std::fs::read(&caminho) {
            Ok(c) => c,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Vec::new(),
            Err(e) => return Err(e.into()),
        };
        if !conteudo.is_empty() && !conteudo.ends_with(b"\n") {
            conteudo.push(b'\n');
        }
        for l in linhas {
            if l.is_object() {
                conteudo.extend_from_slice(serde_json::to_string(l)?.as_bytes());
                conteudo.push(b'\n');
            }
        }
        let col = self.colecao.as_ref().ok_or_else(|| anyhow!("nenhuma coleção aberta"))?;
        let pasta_tmp = col.parent().unwrap_or(Path::new(".")).join("ritfer-tmp");
        std::fs::create_dir_all(&pasta_tmp)?;
        let tmp = pasta_tmp.join(&nome);
        std::fs::write(&tmp, &conteudo)?;
        if let Err(e) = std::fs::rename(&tmp, &caminho) {
            let _ = std::fs::remove_file(&tmp);
            return Err(e.into());
        }
        Ok(json!({ "ok": true, "gravadas": linhas.len() }))
    }
}

#[cfg(test)]
mod testes {
    use super::aparelho_valido;

    #[test]
    fn aparelho_so_com_letras_numeros_e_hifen() {
        assert_eq!(aparelho_valido("pc-de-casa-01").unwrap(), "pc-de-casa-01");
        assert_eq!(aparelho_valido("../../x/abcd").unwrap(), "xabcd");
        assert!(aparelho_valido("a/b").is_err());
    }
}
