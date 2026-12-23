// Ritfer: importar um baralho compartilhado (.apkg) ou uma planilha (CSV) para dentro da
// coleção, sem trocá-la (auditoria r11, 06-4; rodada 3, pacote I).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Tudo passa pelo importador do rslib, o mesmo do Anki do computador: `import_anki_package`,
// `get_csv_metadata` e `import_csv`. Nada de SQL.
//
// O arquivo chega em partes, em base64, pelo próprio contrato JSON (`importar_parte`): assim o
// mesmo caminho serve ao PWA, ao app do Windows e ao servidor de desenvolvimento, e a interface
// nunca passa caminho de arquivo. Ele fica na pasta temporária do sistema (no WebAssembly, `/tmp`,
// fora do IndexedDB: um baralho de 200 MB não vai para a memória a cada abertura) com o prefixo
// `ritfer-importar-`, e sai de lá depois de importado ou quando a interface desiste.
//
// Antes de importar, um backup (`antes-de-importar`). Se o backup falhar, não importa: é a
// única garantia de voltar atrás de um baralho que trouxe o que não devia.

use anki_proto::decks::DeckNames;
use anki_proto::decks::GetDeckNamesRequest;
use anki_proto::import_export::csv_metadata;
use anki_proto::import_export::import_response::Log;
use anki_proto::import_export::import_response::Note as NotaLog;
use anki_proto::import_export::CsvMetadata;
use anki_proto::import_export::CsvMetadataRequest;
use anki_proto::import_export::ImportAnkiPackageOptions;
use anki_proto::import_export::ImportAnkiPackageRequest;
use anki_proto::import_export::ImportCsvRequest;
use anki_proto::import_export::ImportResponse;
use anki_proto::notetypes::NotetypeId;
use anki_proto::notetypes::NotetypeNames;
use base64::Engine;

use super::*;

const PREFIXO: &str = "ritfer-importar-";
/// Maior arquivo aceito. Um baralho compartilhado com áudio passa de 100 MB; acima de 1 GB o
/// iPhone não teria memória para o arquivo e a importação ao mesmo tempo.
const TETO_BYTES: u64 = 1 << 30;
/// Notas de exemplo por grupo no resumo (o resto só conta).
const EXEMPLOS: usize = 5;

const DELIMITADORES: [&str; 6] = ["tab", "barra", "ponto-e-virgula", "dois-pontos", "virgula", "espaco"];

impl Nucleo {
    /// `{"m": "importar_parte", "nome", "inicio", "dados" (base64)}`: grava um pedaço do
    /// arquivo escolhido. `inicio` é a posição em bytes; 0 começa um arquivo novo. Devolve o
    /// total gravado até agora.
    pub(crate) fn importar_parte(&mut self, p: &Value) -> Result<Value> {
        use std::io::Write;
        let caminho = caminho_temporario(&texto(p, "nome")?)?;
        let inicio = p["inicio"].as_u64().ok_or_else(|| anyhow!("falta inicio"))?;
        let dados = base64::engine::general_purpose::STANDARD.decode(texto(p, "dados")?.trim())?;
        let mut arquivo = if inicio == 0 {
            limpar_esquecidos();
            std::fs::File::create(&caminho)?
        } else {
            // as partes vêm em ordem; uma fora de ordem (repetida ou perdida) estragaria o arquivo
            let tamanho = std::fs::metadata(&caminho).map(|m| m.len()).unwrap_or(0);
            if tamanho != inicio {
                bail!("parte fora de ordem: o arquivo tem {tamanho} bytes e a parte começa em {inicio}");
            }
            std::fs::OpenOptions::new().append(true).open(&caminho)?
        };
        if inicio + dados.len() as u64 > TETO_BYTES {
            drop(arquivo);
            let _ = std::fs::remove_file(&caminho);
            bail!("arquivo grande demais (o limite é 1 GB)");
        }
        arquivo.write_all(&dados)?;
        Ok(json!({ "bytes": inicio + dados.len() as u64 }))
    }

    /// `{"m": "importar_descartar", "nome"}`: a interface desistiu; o temporário sai.
    pub(crate) fn importar_descartar(&mut self, p: &Value) -> Result<Value> {
        apagar_planilha(&texto(p, "nome")?)?;
        Ok(json!({ "ok": true }))
    }

    /// `{"m": "importar_apkg", "nome", "agendamento"?}`: junta um .apkg à coleção. As opções
    /// são as do Anki desta coleção (`get_import_anki_package_presets`); `agendamento` troca só
    /// "trazer o histórico de estudo" (num baralho compartilhado, o padrão é não trazer).
    pub(crate) fn importar_apkg(&mut self, p: &Value) -> Result<Value> {
        let nome = texto(p, "nome")?;
        let caminho = caminho_temporario(&nome)?;
        if !caminho.is_file() {
            bail!("o arquivo não chegou ao app; escolha de novo");
        }
        let mut opcoes: ImportAnkiPackageOptions =
            self.ponte.chamar(IMPEXP, "get_import_anki_package_presets", &Empty {})?;
        if let Some(sim) = p["agendamento"].as_bool() {
            opcoes.with_scheduling = sim;
        }
        let backup = self.backup_antes_de_importar()?;
        let r: ImportResponse = self.ponte.chamar(
            IMPEXP,
            "import_anki_package",
            &ImportAnkiPackageRequest {
                package_path: caminho.to_string_lossy().into(),
                options: Some(opcoes),
            },
        )?;
        let _ = std::fs::remove_file(&caminho);
        Ok(resumo(r.log.unwrap_or_default(), backup))
    }

    /// `{"m": "csv_metadados", "nome", "delimitador"?, "tipo_id"?, "baralho_id"?, "html"?}`:
    /// o que o Anki leu do arquivo (separador, colunas, as 5 primeiras linhas, o mapeamento
    /// sugerido) e, para a tela escolher, os tipos de nota com os campos e os baralhos.
    pub(crate) fn csv_metadados(&mut self, p: &Value) -> Result<Value> {
        let caminho = caminho_temporario(&texto(p, "nome")?)?;
        let meta = self.ler_metadados_csv(&caminho, p)?;
        let pt = &self.ponte;
        let nomes: NotetypeNames = pt.chamar(cartoes::NOTETYPES, "get_notetype_names", &Empty {})?;
        let mut tipos = Vec::new();
        for t in nomes.entries {
            let campos: StringList = pt.chamar(cartoes::NOTETYPES, "get_field_names", &NotetypeId { ntid: t.id })?;
            tipos.push(json!({ "id": t.id, "nome": t.name, "campos": campos.vals }));
        }
        let baralhos: DeckNames = pt.chamar(
            DECKS,
            "get_deck_names",
            // o Padrão vazio também: é nele que o Anki põe a planilha quando nada foi escolhido
            &GetDeckNamesRequest { skip_empty_default: false, include_filtered: false },
        )?;
        let mut v = metadados_json(&meta);
        self.completar_metadados(&caminho, &meta, &mut v)?;
        v["tipos"] = json!(tipos);
        v["baralhos"] = json!(baralhos
            .entries
            .iter()
            .map(|b| json!({ "id": b.id, "nome": b.name }))
            .collect::<Vec<_>>());
        Ok(v)
    }

    /// `{"m": "importar_csv", "nome", "delimitador", "html", "tipo_id" | "coluna_tipo",
    /// "campos" (a coluna de cada campo, 1 = a primeira, 0 = nenhuma), "baralho_id" |
    /// "baralho_nome" | "coluna_baralho", "coluna_etiquetas", "etiquetas", "duplicadas"
    /// ("atualizar" | "manter" | "duplicar"), "alcance" ("tipo" | "tipo_e_baralho")}`.
    ///
    /// Os metadados são lidos de novo do arquivo, com as escolhas da tela por cima: o que a
    /// tela não mostra (rótulos das colunas, coluna de guid) fica como o Anki leu.
    pub(crate) fn importar_csv(&mut self, p: &Value) -> Result<Value> {
        let caminho = caminho_temporario(&texto(p, "nome")?)?;
        let mut meta = self.ler_metadados_csv(&caminho, p)?;
        if let Some(coluna) = p["coluna_tipo"].as_u64().filter(|c| *c > 0) {
            meta.notetype = Some(csv_metadata::Notetype::NotetypeColumn(coluna as u32));
        } else if let Some(campos) = p["campos"].as_array() {
            let Some(csv_metadata::Notetype::GlobalNotetype(global)) = meta.notetype.as_mut() else {
                bail!("falta o tipo de nota");
            };
            let colunas: Vec<u32> = campos.iter().map(|c| c.as_u64().unwrap_or(0) as u32).collect();
            if colunas.len() != global.field_columns.len() {
                bail!("o tipo de nota tem {} campos e vieram {}", global.field_columns.len(), colunas.len());
            }
            if colunas.iter().all(|c| *c == 0) {
                bail!("escolha a coluna de pelo menos um campo");
            }
            global.field_columns = colunas;
        }
        if let Some(nome) = p["baralho_nome"].as_str().map(str::trim).filter(|n| !n.is_empty()) {
            meta.deck = Some(csv_metadata::Deck::DeckName(nome.to_string()));
        } else if let Some(coluna) = p["coluna_baralho"].as_u64().filter(|c| *c > 0) {
            meta.deck = Some(csv_metadata::Deck::DeckColumn(coluna as u32));
        }
        if let Some(coluna) = p["coluna_etiquetas"].as_u64() {
            meta.tags_column = coluna as u32;
        }
        if let Some(etiquetas) = p["etiquetas"].as_array() {
            meta.global_tags = etiquetas
                .iter()
                .filter_map(Value::as_str)
                .flat_map(str::split_whitespace)
                .map(str::to_string)
                .collect();
        }
        meta.dupe_resolution = match p["duplicadas"].as_str() {
            Some("manter") => csv_metadata::DupeResolution::Preserve,
            Some("duplicar") => csv_metadata::DupeResolution::Duplicate,
            Some("atualizar") => csv_metadata::DupeResolution::Update,
            _ => meta.dupe_resolution(),
        } as i32;
        meta.match_scope = match p["alcance"].as_str() {
            Some("tipo_e_baralho") => csv_metadata::MatchScope::NotetypeAndDeck,
            Some("tipo") => csv_metadata::MatchScope::Notetype,
            _ => meta.match_scope(),
        } as i32;
        meta.preview.clear();
        let backup = self.backup_antes_de_importar()?;
        let r: ImportResponse = self.ponte.chamar(
            IMPEXP,
            "import_csv",
            &ImportCsvRequest { path: caminho.to_string_lossy().into(), metadata: Some(meta) },
        )?;
        apagar_planilha(&texto(p, "nome")?)?;
        Ok(resumo(r.log.unwrap_or_default(), backup))
    }

    /// O que o rslib leu do arquivo, com as escolhas do Ritfer (planilha.rs): sem tipo no pedido
    /// nem no arquivo, o de frente e verso, nunca o último usado.
    pub(crate) fn ler_metadados_csv(&self, caminho: &Path, p: &Value) -> Result<CsvMetadata> {
        if !caminho.is_file() {
            bail!("o arquivo não chegou ao app; escolha de novo");
        }
        let delimitador = match p["delimitador"].as_str() {
            Some(d) => Some(
                DELIMITADORES
                    .iter()
                    .position(|x| *x == d)
                    .ok_or_else(|| anyhow!("separador desconhecido: {d}"))? as i32,
            ),
            None => None,
        };
        let tipo_id = match p["tipo_id"].as_i64() {
            None if !Self::planilha_diz_o_tipo(caminho) => self.tipo_frente_e_verso()?,
            dito => dito,
        };
        let mut meta: CsvMetadata = self.ponte.chamar(
            IMPEXP,
            "get_csv_metadata",
            &CsvMetadataRequest {
                path: caminho.to_string_lossy().into(),
                delimiter: delimitador,
                notetype_id: tipo_id,
                deck_id: p["baralho_id"].as_i64(),
                is_html: p["html"].as_bool(),
            },
        )?;
        self.acertar_metadados(caminho, &mut meta)?;
        Ok(meta)
    }

    fn backup_antes_de_importar(&mut self) -> Result<Value> {
        if !self.aberta() {
            bail!("nenhuma coleção aberta");
        }
        self.criar_backup("antes-de-importar")
            .map(|b| b["nome"].clone())
            .map_err(|e| anyhow!("o backup antes de importar falhou, e nada foi importado: {e:#}"))
    }
}

/// O caminho do temporário a partir do nome do arquivo que a pessoa escolheu: só o nome, com
/// letras, números, ponto, hífen e sublinhado (o resto vira `_`), na pasta temporária.
pub(crate) fn caminho_temporario(nome: &str) -> Result<PathBuf> {
    let limpo: String = nome
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_') { c } else { '_' })
        .collect();
    let limpo = limpo.trim_start_matches('.');
    let extensao = limpo.rsplit('.').next().unwrap_or("").to_ascii_lowercase();
    if limpo.is_empty() || !limpo.contains('.') || !matches!(extensao.as_str(), "apkg" | "csv" | "tsv" | "txt") {
        bail!("só arquivos .apkg, .csv, .tsv ou .txt");
    }
    // nomes longos (o iPhone aceita 255) cortados pelo começo: a extensão fica
    let corte = limpo.len().saturating_sub(100);
    let pasta = std::env::temp_dir();
    std::fs::create_dir_all(&pasta)?;
    Ok(pasta.join(format!("{PREFIXO}{}", &limpo[corte..])))
}

const PREPARADA: &str = "preparada-";

/// O nome da planilha que a pessoa escolheu, a partir dele mesmo ou do da preparada.
pub(crate) fn nome_original(nome: &str) -> &str {
    nome.strip_prefix(PREPARADA).unwrap_or(nome)
}

/// O nome do arquivo que `csv_preparar` escreve ao lado do original. Só o fim do nome vale quando
/// ele é longo (`caminho_temporario`): o prefixo tem de caber.
pub(crate) fn nome_preparado(original: &str) -> String {
    let letras: Vec<char> = original.chars().collect();
    let fim: String = letras[letras.len().saturating_sub(100 - PREPARADA.len())..].iter().collect();
    format!("{PREPARADA}{fim}")
}

/// A planilha escolhida e a preparada, se houver.
fn apagar_planilha(nome: &str) -> Result<()> {
    let original = nome_original(nome);
    let _ = std::fs::remove_file(caminho_temporario(nome)?);
    let _ = std::fs::remove_file(caminho_temporario(original)?);
    let _ = std::fs::remove_file(caminho_temporario(&nome_preparado(original))?);
    Ok(())
}

/// Temporários de importações largadas no meio (o app fechado antes do fim) com mais de um dia.
fn limpar_esquecidos() {
    let Ok(lista) = std::fs::read_dir(std::env::temp_dir()) else { return };
    let dia = std::time::Duration::from_secs(86_400);
    for e in lista.flatten() {
        let velho = e
            .metadata()
            .and_then(|m| m.modified())
            .ok()
            .and_then(|t| t.elapsed().ok())
            .is_some_and(|idade| idade > dia);
        if velho && e.file_name().to_string_lossy().starts_with(PREFIXO) {
            let _ = std::fs::remove_file(e.path());
        }
    }
}

fn metadados_json(m: &CsvMetadata) -> Value {
    let tipo = match &m.notetype {
        Some(csv_metadata::Notetype::GlobalNotetype(g)) => json!({ "id": g.id, "campos": g.field_columns }),
        Some(csv_metadata::Notetype::NotetypeColumn(c)) => json!({ "coluna": c }),
        None => Value::Null,
    };
    let baralho = match &m.deck {
        Some(csv_metadata::Deck::DeckId(id)) => json!({ "id": id }),
        Some(csv_metadata::Deck::DeckColumn(c)) => json!({ "coluna": c }),
        Some(csv_metadata::Deck::DeckName(n)) => json!({ "nome": n }),
        None => Value::Null,
    };
    json!({
        "delimitador": DELIMITADORES.get(m.delimiter as usize).copied().unwrap_or("virgula"),
        "html": m.is_html,
        "colunas": m.column_labels,
        "previa": m.preview.iter().map(|l| &l.vals).collect::<Vec<_>>(),
        "tipo": tipo,
        "baralho": baralho,
        "coluna_etiquetas": m.tags_column,
        "coluna_guid": m.guid_column,
        "etiquetas": m.global_tags,
        "duplicadas": match m.dupe_resolution() {
            csv_metadata::DupeResolution::Preserve => "manter",
            csv_metadata::DupeResolution::Duplicate => "duplicar",
            csv_metadata::DupeResolution::Update => "atualizar",
        },
        "alcance": match m.match_scope() {
            csv_metadata::MatchScope::NotetypeAndDeck => "tipo_e_baralho",
            csv_metadata::MatchScope::Notetype => "tipo",
        },
    })
}

/// O que entrou: notas novas, atualizadas e ignoradas (iguais às que já havia, em conflito,
/// sem tipo de nota, sem baralho ou com o primeiro campo vazio), e até 5 de exemplo em
/// cada grupo (o primeiro campo, para a pessoa reconhecer).
fn resumo(log: Log, backup: Value) -> Value {
    let exemplos = |notas: &[&NotaLog]| -> Vec<String> {
        notas.iter().take(EXEMPLOS).map(|n| n.fields.first().cloned().unwrap_or_default()).collect()
    };
    // no CSV, `first_field_match` muda de sentido com a escolha para as notas que já existem
    // (rslib, text/import.rs): com "criar outra", entraram; com "atualizar", atualizaram a nota
    // de mesmo primeiro campo; com "manter", ficaram de fora
    let mesmo_campo: Vec<&NotaLog> = log.first_field_match.iter().collect();
    let (mut novas, mut atualizadas, mut mantidas): (Vec<&NotaLog>, Vec<&NotaLog>, usize) =
        (log.new.iter().collect(), log.updated.iter().collect(), 0);
    match log.dupe_resolution() {
        csv_metadata::DupeResolution::Duplicate => novas.extend(mesmo_campo),
        csv_metadata::DupeResolution::Update => atualizadas.extend(mesmo_campo),
        csv_metadata::DupeResolution::Preserve => mantidas = mesmo_campo.len(),
    }
    let motivos = json!({
        "iguais": log.duplicate.len(),
        "conflito": log.conflicting.len(),
        "mesmo_primeiro_campo": mantidas,
        "sem_tipo": log.missing_notetype.len(),
        "sem_baralho": log.missing_deck.len(),
        "primeiro_campo_vazio": log.empty_first_field.len(),
    });
    let ignoradas = log.duplicate.len()
        + log.conflicting.len()
        + mantidas
        + log.missing_notetype.len()
        + log.missing_deck.len()
        + log.empty_first_field.len();
    json!({
        "ok": true,
        "novas": novas.len(),
        "atualizadas": atualizadas.len(),
        "ignoradas": ignoradas,
        "motivos": motivos,
        "encontradas": log.found_notes,
        "exemplos": {
            "novas": exemplos(&novas),
            "atualizadas": exemplos(&atualizadas),
        },
        "backup": backup,
    })
}
