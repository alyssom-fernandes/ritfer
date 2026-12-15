// Ritfer: áudio gerado por voz (texto para fala) guardado no cartão, como o AwesomeTTS.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// O núcleo não fala com o Google: quem chama a API é a casca (Tauri) ou o navegador, e
// quem conta os caracteres e aplica a trava mensal é a interface (ui/src/lib/vozGoogle.ts).
// Aqui fica só o que mexe na coleção:
// - `tts_tipos`: os tipos de nota com os campos e quantas notas cada um tem;
// - `tts_candidatos`: o valor bruto do campo escolhido em cada nota da busca;
// - `midia_adicionar`: grava um arquivo na pasta de mídia (add_media_file do Anki, que
//   renomeia se já existir um arquivo diferente com o mesmo nome);
// - `tts_anexar`: põe `[sound:arquivo]` no fim do campo (ou troca os que já existiam),
//   pelo update_notes do Anki, com passo no desfazer.
// O áudio fica na mídia da coleção: toca offline, sincroniza e toca no próprio Anki.

use anki_proto::media::AddMediaFileRequest;
use anki_proto::notes::Note;
use anki_proto::notes::NoteId;
use anki_proto::notes::UpdateNotesRequest;

use super::cartoes::NOTES;
use super::*;

const MEDIA: &str = "BackendMediaService";

/// Tira as marcas `[sound:...]` de um campo.
fn sem_som(campo: &str) -> String {
    let mut saida = String::with_capacity(campo.len());
    let mut resto = campo;
    while let Some(i) = resto.find("[sound:") {
        saida.push_str(&resto[..i]);
        match resto[i..].find(']') {
            Some(f) => resto = &resto[i + f + 1..],
            None => {
                resto = "";
            }
        }
    }
    saida.push_str(resto);
    saida.trim_end().to_string()
}

fn base64(texto: &str) -> Result<Vec<u8>> {
    use base64::Engine;
    Ok(base64::engine::general_purpose::STANDARD.decode(texto.trim())?)
}

impl Nucleo {
    /// `{"m": "tts_tipos"}`: `[{id, nome, campos: [..], notas}]`, os mais usados primeiro.
    pub(crate) fn tts_tipos(&self) -> Result<Value> {
        let pt = &self.ponte;
        let tipos = pt.consultar(
            "select t.id, t.name, (select count() from notes n where n.mid = t.id) as q
             from notetypes t order by q desc, t.name",
            json!([]),
        )?;
        let campos = pt.consultar("select ntid, name from fields order by ntid, ord", json!([]))?;
        let lista: Vec<Value> = tipos
            .iter()
            .map(|t| {
                let nomes: Vec<Value> =
                    campos.iter().filter(|c| c[0] == t[0]).map(|c| c[1].clone()).collect();
                json!({ "id": t[0], "nome": t[1], "campos": nomes, "notas": t[2] })
            })
            .collect();
        Ok(json!({ "tipos": lista }))
    }

    /// `{"m": "tts_candidatos", "tipo", "campo", "busca"?}`: as notas do tipo que entram
    /// na busca do Anki (vazia = a coleção toda), com o valor bruto do campo e se ele já tem
    /// áudio. A interface limpa o texto (HTML, lacunas) do mesmo jeito que conta os caracteres.
    pub(crate) fn tts_candidatos(&self, p: &Value) -> Result<Value> {
        let pt = &self.ponte;
        let tipo = p["tipo"].as_i64().ok_or_else(|| anyhow!("falta tipo"))?;
        let campo = p["campo"].as_u64().ok_or_else(|| anyhow!("falta campo"))? as usize;
        let busca = p["busca"].as_str().unwrap_or("").trim();
        let filtro = format!("mid:{tipo}{}", if busca.is_empty() { String::new() } else { format!(" ({busca})") });
        let r: anki_proto::search::SearchResponse = pt.chamar(
            SEARCH,
            "search_notes",
            &anki_proto::search::SearchRequest { search: filtro, order: None },
        )?;
        let ids: std::collections::HashSet<i64> = r.ids.iter().copied().collect();
        let linhas = pt.consultar("select id, flds from notes where mid = ? order by id", json!([tipo]))?;
        let notas: Vec<Value> = linhas
            .iter()
            .filter(|l| l[0].as_i64().is_some_and(|id| ids.contains(&id)))
            .map(|l| {
                let valor = l[1].as_str().unwrap_or("").split('\u{1f}').nth(campo).unwrap_or("");
                json!({ "note_id": l[0], "valor": valor, "tem_som": valor.contains("[sound:") })
            })
            .collect();
        Ok(json!({ "notas": notas }))
    }

    /// `{"m": "midia_adicionar", "nome", "dados"}` (dados em base64): o nome final do arquivo.
    pub(crate) fn midia_adicionar(&self, p: &Value) -> Result<Value> {
        let nome = texto(p, "nome")?;
        if nome.contains(['/', '\\']) || nome.starts_with('.') {
            bail!("nome de arquivo inválido: {nome}");
        }
        let dados = base64(&texto(p, "dados")?)?;
        if dados.is_empty() {
            bail!("o arquivo veio vazio");
        }
        let r: anki_proto::generic::String = self.ponte.chamar(
            MEDIA,
            "add_media_file",
            &AddMediaFileRequest { desired_name: nome, data: dados },
        )?;
        Ok(json!({ "nome": r.val }))
    }

    /// `{"m": "tts_anexar", "note_id", "campo", "som", "trocar"?}`: põe `[sound:som]` no fim
    /// do campo. Com `trocar`, tira antes os `[sound:...]` que o campo já tinha (os arquivos
    /// continuam na mídia; o Anki os aponta em Ferramentas > Verificar mídia).
    pub(crate) fn tts_anexar(&self, p: &Value) -> Result<Value> {
        let pt = &self.ponte;
        let nid = p["note_id"].as_i64().ok_or_else(|| anyhow!("falta note_id"))?;
        let campo = p["campo"].as_u64().ok_or_else(|| anyhow!("falta campo"))? as usize;
        let som = texto(p, "som")?;
        let mut nota: Note = pt.chamar(NOTES, "get_note", &NoteId { nid })?;
        let valor = nota.fields.get(campo).ok_or_else(|| anyhow!("a nota não tem o campo {campo}"))?;
        let marca = format!("[sound:{som}]");
        if valor.contains(&marca) {
            return Ok(json!({ "ok": true, "mudou": false }));
        }
        let base = if p["trocar"].as_bool().unwrap_or(false) { sem_som(valor) } else { valor.trim_end().to_string() };
        nota.fields[campo] = if base.is_empty() { marca } else { format!("{base} {marca}") };
        let _: OpChanges =
            pt.chamar(NOTES, "update_notes", &UpdateNotesRequest { notes: vec![nota], skip_undo_entry: false })?;
        Ok(json!({ "ok": true, "mudou": true }))
    }
}

#[cfg(test)]
mod testes {
    use super::sem_som;

    #[test]
    fn tira_as_marcas_de_som() {
        assert_eq!(sem_som("Hello [sound:a.mp3]"), "Hello");
        assert_eq!(sem_som("[sound:a.mp3]Hi [sound:b.mp3] there"), "Hi  there");
        assert_eq!(sem_som("sem som"), "sem som");
        assert_eq!(sem_som("quebrado [sound:a"), "quebrado");
    }
}
