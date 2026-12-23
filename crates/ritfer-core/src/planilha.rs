// Ritfer: a planilha antes de importar: que coluna vai para que campo, e o arquivo preparado sem a
// linha dos títulos e com colunas juntas (onda 2, I1 e I2).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// O Anki escolhe o último tipo usado (que podia ser o de imagem ou o de lacuna) e faz de etiqueta
// a primeira coluna que sobra. Aqui o tipo é sempre o de frente e verso, a coluna que sobra não
// vai a lugar nenhum sem a pessoa dizer, e a tela sabe qual é. O que o arquivo declara
// (`#notetype:`, `#tags column:`) continua valendo.
//
// Quem importa é o rslib: a preparação só escreve outro arquivo, com os mesmos avisos `#` do
// original acertados para as colunas novas.

use std::collections::HashSet;

use anki_proto::import_export::csv_metadata;
use anki_proto::import_export::CsvMetadata;
use anki_proto::notetypes::notetype::config::Kind;
use anki_proto::notetypes::Notetype;
use anki_proto::notetypes::NotetypeId;
use anki_proto::notetypes::NotetypeNames;

use super::cartoes::NOTETYPES;
use super::gestao::sem_acento;
use super::*;

/// Na ordem do `Delimiter` do protobuf: o caractere e o nome que o `#separator:` aceita.
const SEPARADORES: [(char, &str); 6] =
    [('\t', "tab"), ('|', "pipe"), (';', "semicolon"), (':', "colon"), (',', "comma"), (' ', "space")];

/// Os títulos que as pessoas dão à frente e ao verso, já sem acento e em minúsculas.
const FRENTE: [&str; 12] = [
    "frente", "front", "termo", "term", "pergunta", "question", "palavra", "word", "conceito", "estrutura", "expressao", "nome",
];
const VERSO: [&str; 13] = [
    "verso", "back", "definicao", "definition", "resposta", "answer", "traducao", "translation", "significado", "meaning",
    "descricao", "explicacao", "conteudo",
];
const OUTROS: [&str; 14] = [
    "etiquetas", "tags", "etiqueta", "tag", "exemplo", "example", "observacao", "observacoes", "notas", "nota", "funcao",
    "localizacao", "onde fica", "categoria",
];

fn simples(t: &str) -> String {
    t.trim().to_lowercase().chars().map(sem_acento).collect()
}

fn familia(nome: &str) -> String {
    let n = simples(nome);
    if FRENTE.contains(&n.as_str()) {
        "frente".into()
    } else if VERSO.contains(&n.as_str()) {
        "verso".into()
    } else {
        n
    }
}

/// A coluna (1 = a primeira) de cada campo: primeiro pelo título, depois na ordem do que sobrou.
fn mapear(campos: &[String], titulos: &[String], ocupadas: &HashSet<u32>) -> Vec<u32> {
    let mut livres: Vec<u32> = (1..=titulos.len() as u32).filter(|c| !ocupadas.contains(c)).collect();
    let mut mapa = vec![0; campos.len()];
    for (lugar, campo) in mapa.iter_mut().zip(campos) {
        let achada = livres.iter().position(|c| {
            let titulo = &titulos[*c as usize - 1];
            !titulo.trim().is_empty() && familia(titulo) == familia(campo)
        });
        if let Some(i) = achada {
            *lugar = livres.remove(i);
        }
    }
    let mut livres = livres.into_iter();
    for lugar in mapa.iter_mut().filter(|l| **l == 0) {
        *lugar = livres.next().unwrap_or(0);
    }
    mapa
}

fn colunas_do_arquivo(m: &CsvMetadata) -> HashSet<u32> {
    let mut c = HashSet::from([m.tags_column, m.guid_column]);
    if let Some(csv_metadata::Deck::DeckColumn(n)) = m.deck {
        c.insert(n);
    }
    if let Some(csv_metadata::Notetype::NotetypeColumn(n)) = m.notetype {
        c.insert(n);
    }
    c.remove(&0);
    c
}

/// Os avisos do começo do arquivo (`#chave:valor`), em minúsculas a chave.
fn avisos(texto: &str) -> Vec<(String, String)> {
    texto
        .trim_start_matches('\u{feff}')
        .lines()
        .take_while(|l| l.starts_with('#') || l.starts_with("tags:"))
        .filter_map(|l| {
            let (chave, valor) = l.strip_prefix('#').unwrap_or(l).split_once(':')?;
            Some((chave.trim().to_ascii_lowercase(), valor.to_string()))
        })
        .collect()
}

/// As linhas de um CSV como o crate `csv` as lê no rslib: aspas só no começo do campo, `""` dentro
/// delas, `#` no começo da linha é comentário e linha vazia não conta.
fn ler_linhas(texto: &str, separador: char) -> Vec<Vec<String>> {
    let texto = texto.trim_start_matches('\u{feff}');
    let texto = if texto.starts_with("tags:") { texto.split_once('\n').map_or("", |x| x.1) } else { texto };
    let mut linhas = Vec::new();
    let mut letras = texto.chars().peekable();
    while letras.peek().is_some() {
        if letras.peek() == Some(&'#') {
            for c in letras.by_ref() {
                if c == '\n' {
                    break;
                }
            }
            continue;
        }
        let mut linha = Vec::new();
        let mut campo = String::new();
        let (mut em_aspas, mut comecou) = (false, false);
        loop {
            match letras.next() {
                None => break,
                Some('"') if em_aspas => {
                    if letras.peek() == Some(&'"') {
                        letras.next();
                        campo.push('"');
                    } else {
                        em_aspas = false;
                    }
                }
                Some(c) if em_aspas => campo.push(c),
                Some('"') if !comecou => em_aspas = true,
                Some(c) if c == separador => {
                    linha.push(std::mem::take(&mut campo));
                    comecou = false;
                    continue;
                }
                Some('\r') if letras.peek() == Some(&'\n') => continue,
                Some('\n' | '\r') => break,
                Some(c) => campo.push(c),
            }
            comecou = true;
        }
        // linha vazia: um campo só, sem nada e sem aspas
        if linha.is_empty() && !comecou {
            continue;
        }
        linha.push(campo);
        linhas.push(linha);
    }
    linhas
}

fn escrever_linha(campos: &[String], separador: char) -> String {
    let partes: Vec<String> = campos
        .iter()
        .enumerate()
        .map(|(i, c)| {
            let cercar = c.contains([separador, '"', '\n', '\r']) || (i == 0 && c.starts_with('#')) || (campos.len() == 1 && c.is_empty());
            if cercar { format!("\"{}\"", c.replace('"', "\"\"")) } else { c.clone() }
        })
        .collect();
    partes.join(&separador.to_string())
}

/// A primeira linha parece os títulos das colunas: todas curtas, preenchidas, diferentes, e ao
/// menos uma das palavras de sempre.
fn parece_titulo(linha: &[String]) -> bool {
    let nomes: Vec<String> = linha.iter().map(|c| simples(c)).collect();
    let conhecida = |n: &String| [&FRENTE[..], &VERSO[..], &OUTROS[..]].iter().any(|l| l.contains(&n.as_str()));
    nomes.len() > 1
        && nomes.iter().all(|n| !n.is_empty() && n.chars().count() <= 30)
        && nomes.iter().collect::<HashSet<_>>().len() == nomes.len()
        && nomes.iter().any(conhecida)
}

impl Nucleo {
    /// O tipo de frente e verso da coleção: o "Básico" do Anki, pela origem gravada ou pelo nome;
    /// sem ele, um comum de um modelo e dois campos. Nunca o de lacuna nem o de imagem.
    pub(crate) fn tipo_frente_e_verso(&self) -> Result<Option<i64>> {
        let nomes: NotetypeNames = self.ponte.chamar(NOTETYPES, "get_notetype_names", &Empty {})?;
        let mut melhor: Option<(i32, i64)> = None;
        for t in nomes.entries {
            let tipo: Notetype = self.ponte.chamar(NOTETYPES, "get_notetype", &NotetypeId { ntid: t.id })?;
            let config = tipo.config.clone().unwrap_or_default();
            if config.kind == Kind::Cloze as i32 {
                continue;
            }
            let digitar = tipo.templates.iter().any(|m| m.config.as_ref().is_some_and(|c| c.q_format.contains("{{type:") || c.a_format.contains("{{type:")));
            let dois = tipo.fields.len() == 2 && tipo.templates.len() == 1 && !digitar;
            let basico = config.original_stock_kind == 1 || ["basic", "basico"].contains(&simples(&tipo.name).as_str());
            let pontos = match (basico, dois) {
                (true, true) => 3,
                (_, true) => 2,
                (true, _) => 1,
                _ => 0,
            };
            if melhor.is_none_or(|(p, id)| pontos > p || (pontos == p && t.id < id)) {
                melhor = Some((pontos, t.id));
            }
        }
        Ok(melhor.map(|(_, id)| id))
    }

    /// As escolhas do Ritfer por cima do que o rslib leu do arquivo.
    pub(crate) fn acertar_metadados(&self, caminho: &Path, meta: &mut CsvMetadata) -> Result<()> {
        let texto = std::fs::read_to_string(caminho)?;
        if !avisos(&texto).iter().any(|(k, _)| k == "tags column") {
            meta.tags_column = 0;
        }
        let ocupadas = colunas_do_arquivo(meta);
        if let Some(csv_metadata::Notetype::GlobalNotetype(g)) = meta.notetype.as_mut() {
            let campos: StringList = self.ponte.chamar(NOTETYPES, "get_field_names", &NotetypeId { ntid: g.id })?;
            g.field_columns = mapear(&campos.vals, &meta.column_labels, &ocupadas);
        }
        Ok(())
    }

    /// O arquivo diz o tipo de cada nota? Então a escolha é dele.
    pub(crate) fn planilha_diz_o_tipo(caminho: &Path) -> bool {
        std::fs::read_to_string(caminho)
            .is_ok_and(|t| avisos(&t).iter().any(|(k, _)| k == "notetype" || k == "notetype column"))
    }

    /// `{"m": "csv_preparar", "nome", "pular_primeira"?, "juntar"?: [{campo, colunas, rotular?}],
    /// "delimitador"?, "tipo_id"?}`: os metadados do arquivo preparado, com `nome` e `linhas`.
    pub(crate) fn csv_preparar(&mut self, p: &Value) -> Result<Value> {
        let original = importar::nome_original(&texto(p, "nome")?).to_string();
        let caminho = importar::caminho_temporario(&original)?;
        let meta = self.ler_metadados_csv(&caminho, p)?;
        let (separador, nome_separador) = SEPARADORES.get(meta.delimiter as usize).copied().unwrap_or((',', "comma"));
        let texto_todo = std::fs::read_to_string(&caminho)?;
        let mut linhas = ler_linhas(&texto_todo, separador);
        let largura = linhas.iter().map(Vec::len).max().unwrap_or(0);
        let mut titulos: Vec<String> = meta.column_labels.clone();
        titulos.resize(largura, String::new());
        if p["pular_primeira"].as_bool() == Some(true) && !linhas.is_empty() {
            for (t, c) in titulos.iter_mut().zip(linhas.remove(0)) {
                if t.is_empty() {
                    *t = c.split_whitespace().collect::<Vec<_>>().join(" ");
                }
            }
        }
        if linhas.is_empty() {
            bail!("a planilha não tem mais nenhuma linha");
        }

        // cada coluna do arquivo novo: uma do original, ou várias juntas
        enum Fonte {
            Uma(usize),
            Juntas { nome: String, colunas: Vec<usize>, rotular: bool },
        }
        let mut juntas: Vec<(usize, Fonte)> = Vec::new();
        let mut entraram = HashSet::new();
        for j in p["juntar"].as_array().into_iter().flatten() {
            let colunas: Vec<usize> = j["colunas"]
                .as_array()
                .ok_or_else(|| anyhow!("falta colunas"))?
                .iter()
                .map(|c| c.as_u64().unwrap_or(0) as usize)
                .collect();
            if colunas.is_empty() || colunas.iter().any(|c| *c == 0 || *c > largura) {
                bail!("coluna inexistente na planilha");
            }
            entraram.extend(colunas.iter().copied());
            let primeira = *colunas.iter().min().unwrap_or(&1);
            juntas.push((primeira, Fonte::Juntas { nome: texto(j, "campo")?, colunas, rotular: j["rotular"].as_bool().unwrap_or(false) }));
        }
        let mut fontes: Vec<Fonte> = Vec::new();
        for c in 1..=largura {
            let (aqui, resto): (Vec<_>, Vec<_>) = juntas.into_iter().partition(|(lugar, _)| *lugar == c);
            fontes.extend(aqui.into_iter().map(|(_, f)| f));
            juntas = resto;
            if !entraram.contains(&c) {
                fontes.push(Fonte::Uma(c));
            }
        }
        let lugar_novo = |c: u32| fontes.iter().position(|f| matches!(f, Fonte::Uma(x) if *x == c as usize)).map(|i| i + 1);

        // `<br>` se o arquivo é HTML; senão, a quebra de linha, que o importador converte
        let quebra = if meta.is_html { "<br>" } else { "\n" };
        let celula = |linha: &[String], c: usize| linha.get(c - 1).cloned().unwrap_or_default();
        let montar = |linha: &[String]| -> Vec<String> {
            fontes
                .iter()
                .map(|f| match f {
                    Fonte::Uma(c) => celula(linha, *c),
                    Fonte::Juntas { colunas, rotular, .. } => colunas
                        .iter()
                        .map(|c| (*c, celula(linha, *c)))
                        .filter(|(_, v)| !v.trim().is_empty())
                        .map(|(c, v)| match (*rotular, titulos[c - 1].trim()) {
                            (false, _) => v,
                            (true, "") => format!("Coluna {c}: {v}"),
                            (true, t) => format!("{t}: {v}"),
                        })
                        .collect::<Vec<_>>()
                        .join(quebra),
                })
                .collect()
        };

        let mut saida = format!("#separator:{nome_separador}\n#html:{}\n", meta.is_html);
        for (chave, valor) in avisos(&texto_todo) {
            match chave.as_str() {
                "separator" | "html" | "columns" => {}
                k if k.ends_with(" column") => {
                    if let Some(n) = valor.trim().parse().ok().and_then(lugar_novo) {
                        saida += &format!("#{k}:{n}\n");
                    }
                }
                k => saida += &format!("#{k}:{valor}\n"),
            }
        }
        let nomes: Vec<String> = fontes
            .iter()
            .map(|f| match f {
                Fonte::Uma(c) => titulos[*c - 1].clone(),
                Fonte::Juntas { nome, .. } => nome.split_whitespace().collect::<Vec<_>>().join(" "),
            })
            .collect();
        if nomes.iter().any(|n| !n.is_empty()) {
            saida += &format!("#columns:{}\n", escrever_linha(&nomes, separador));
        }
        for linha in &linhas {
            saida += &escrever_linha(&montar(linha), separador);
            saida.push('\n');
        }
        let nome = importar::nome_preparado(&original);
        std::fs::write(importar::caminho_temporario(&nome)?, saida)?;
        let mut v = self.csv_metadados(&json!({ "nome": nome, "tipo_id": p["tipo_id"] }))?;
        v["nome"] = json!(nome);
        v["linhas"] = json!(linhas.len());
        Ok(v)
    }

    /// O que a tela precisa saber do mapa: as colunas sem lugar e se a primeira linha é de títulos.
    pub(crate) fn completar_metadados(&self, caminho: &Path, meta: &CsvMetadata, v: &mut Value) -> Result<()> {
        let mut com_lugar = colunas_do_arquivo(meta);
        let por_coluna = matches!(meta.notetype, Some(csv_metadata::Notetype::NotetypeColumn(_)));
        if let Some(csv_metadata::Notetype::GlobalNotetype(g)) = &meta.notetype {
            com_lugar.extend(g.field_columns.iter().copied());
        }
        let sobrando: Vec<u32> = (1..=meta.column_labels.len() as u32).filter(|c| !por_coluna && !com_lugar.contains(c)).collect();
        v["colunas_sobrando"] = json!(sobrando);
        let sem_titulos = meta.column_labels.iter().all(String::is_empty);
        let (separador, _) = SEPARADORES.get(meta.delimiter as usize).copied().unwrap_or((',', "comma"));
        let primeira = if sem_titulos { ler_linhas(&std::fs::read_to_string(caminho)?, separador).into_iter().next() } else { None };
        v["cabecalho_provavel"] = json!(primeira.is_some_and(|l| parece_titulo(&l)));
        Ok(())
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    fn s(l: &[&str]) -> Vec<String> {
        l.iter().map(|x| x.to_string()).collect()
    }

    #[test]
    fn le_e_escreve_como_o_csv() {
        let t = "\u{feff}#separator:comma\n\"a, b\",\"diz \"\"oi\"\"\"\r\n\r\nc,\"duas\nlinhas\"\n,\n";
        let l = ler_linhas(t, ',');
        assert_eq!(l, vec![s(&["a, b", "diz \"oi\""]), s(&["c", "duas\nlinhas"]), s(&["", ""])]);
        let volta: String = l.iter().map(|x| escrever_linha(x, ',') + "\n").collect();
        assert_eq!(ler_linhas(&volta, ','), l);
        assert_eq!(escrever_linha(&s(&["#x", "#y"]), ';'), "\"#x\";#y");
    }

    #[test]
    fn mapeia_pelo_titulo_e_depois_pela_ordem() {
        let campos = s(&["Frente", "Verso"]);
        assert_eq!(mapear(&campos, &s(&["", "", ""]), &HashSet::new()), vec![1, 2]);
        assert_eq!(mapear(&campos, &s(&["Definição", "Termo"]), &HashSet::new()), vec![2, 1]);
        assert_eq!(mapear(&campos, &s(&["x", "Termo", "y"]), &HashSet::from([1])), vec![2, 3]);
        assert_eq!(mapear(&campos, &s(&["só uma"]), &HashSet::new()), vec![1, 0]);
    }

    #[test]
    fn reconhece_a_linha_dos_titulos() {
        assert!(parece_titulo(&s(&["Termo", "Definição", "Função"])));
        assert!(!parece_titulo(&s(&["Fêmur", "O osso da coxa"])));
        assert!(!parece_titulo(&s(&["Termo", ""])));
    }
}
