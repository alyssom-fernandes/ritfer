// Ritfer: testes da importação de .apkg e CSV para dentro da coleção (rodada 3, pacote I;
// auditoria r11, 06-4).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Cada teste usa coleções novas numa pasta temporária própria, apagada no fim. O .apkg é gerado
// aqui mesmo, pelo exportador do Anki, a partir de um baralho de outra coleção. Com a variável
// RITFER_GUARDAR_APKG, o teste do .apkg deixa uma cópia dele nesse caminho (para o teste da
// interface).

use std::path::PathBuf;
use std::sync::atomic::AtomicU32;
use std::sync::atomic::Ordering;

use anki_proto::generic::UInt32;
use anki_proto::import_export::export_limit::Limit;
use anki_proto::import_export::ExportAnkiPackageOptions;
use anki_proto::import_export::ExportAnkiPackageRequest;
use anki_proto::import_export::ExportLimit;
use base64::Engine;
use ritfer_core::Nucleo;
use serde_json::json;
use serde_json::Value;

const DESCRIPTORS: &[u8] = include_bytes!(env!("DESCRIPTORS_BIN"));

struct Pasta(PathBuf);

impl Pasta {
    fn nova(nome: &str) -> Self {
        static N: AtomicU32 = AtomicU32::new(0);
        let p = std::env::temp_dir().join(format!(
            "ritfer-teste-imp-{nome}-{}-{}",
            std::process::id(),
            N.fetch_add(1, Ordering::SeqCst)
        ));
        let _ = std::fs::remove_dir_all(&p);
        std::fs::create_dir_all(&p).unwrap();
        Pasta(p)
    }
}

impl Drop for Pasta {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

/// Uma coleção nova em `<pasta>/<nome>/collection.anki2`, com pasta de dados (backups) ou sem.
fn nucleo(pasta: &Pasta, nome: &str, com_dados: bool) -> Nucleo {
    let mut n = Nucleo::novo(DESCRIPTORS).unwrap();
    if com_dados {
        n = n.com_pasta_dados(pasta.0.join(nome).join("app"));
    }
    let col = pasta.0.join(nome).join("colecao").join("collection.anki2");
    std::fs::create_dir_all(col.parent().unwrap()).unwrap();
    n.abrir(&col).unwrap();
    n
}

fn ok(n: &mut Nucleo, pedido: Value) -> Value {
    match n.atender(&pedido) {
        Ok(v) => v,
        Err(e) => panic!("{pedido} falhou: {e:#}"),
    }
}

fn cartoes(n: &mut Nucleo) -> u64 {
    ok(n, json!({ "m": "resumo" }))["cartoes"].as_u64().unwrap()
}

/// Manda o arquivo em partes, como a interface faz.
fn enviar(n: &mut Nucleo, nome: &str, dados: &[u8], parte: usize) {
    let b64 = base64::engine::general_purpose::STANDARD;
    let mut inicio = 0;
    for pedaco in dados.chunks(parte) {
        let r = ok(n, json!({ "m": "importar_parte", "nome": nome, "inicio": inicio, "dados": b64.encode(pedaco) }));
        inicio += pedaco.len();
        assert_eq!(r["bytes"].as_u64().unwrap() as usize, inicio);
    }
}

/// Um .apkg com 3 notas num baralho "Compartilhado", exportado de outra coleção.
fn gerar_apkg(pasta: &Pasta) -> Vec<u8> {
    let mut outra = nucleo(pasta, "origem", false);
    let mut deck_id = 0;
    for (frente, verso) in [("apple", "maçã"), ("house", "casa"), ("dog", "cachorro")] {
        let r = ok(&mut outra, json!({ "m": "nota_criar", "baralho": "Compartilhado", "frente": frente, "verso": verso }));
        deck_id = r["deck_id"].as_i64().unwrap();
    }
    let saida = pasta.0.join("compartilhado.apkg");
    let _: UInt32 = outra
        .ponte()
        .chamar(
            "BackendImportExportService",
            "export_anki_package",
            &ExportAnkiPackageRequest {
                out_path: saida.to_string_lossy().into(),
                options: Some(ExportAnkiPackageOptions {
                    with_scheduling: false,
                    with_deck_configs: false,
                    with_media: true,
                    legacy: false,
                }),
                limit: Some(ExportLimit { limit: Some(Limit::DeckId(deck_id)) }),
            },
        )
        .unwrap();
    let dados = std::fs::read(&saida).unwrap();
    if let Ok(destino) = std::env::var("RITFER_GUARDAR_APKG") {
        std::fs::write(destino, &dados).unwrap();
    }
    dados
}

fn temporario(nome: &str) -> PathBuf {
    std::env::temp_dir().join(format!("ritfer-importar-{nome}"))
}

#[test]
fn apkg_entra_junto_com_a_colecao_com_backup_antes() {
    let pasta = Pasta::nova("apkg");
    let apkg = gerar_apkg(&pasta);
    let mut n = nucleo(&pasta, "destino", true);
    ok(&mut n, json!({ "m": "nota_criar", "baralho": "Meu", "frente": "minha", "verso": "nota" }));
    assert_eq!(cartoes(&mut n), 1);

    let nome = format!("compartilhado-{}.apkg", std::process::id());
    // partes pequenas para passar por várias
    enviar(&mut n, &nome, &apkg, 1000);
    let r = ok(&mut n, json!({ "m": "importar_apkg", "nome": nome }));
    assert_eq!(r["novas"], 3, "{r}");
    assert_eq!(r["atualizadas"], 0);
    assert_eq!(r["ignoradas"], 0);
    assert_eq!(r["exemplos"]["novas"].as_array().unwrap().len(), 3);
    // a coleção não foi trocada: a nota de antes continua
    assert_eq!(cartoes(&mut n), 4);
    let baralhos = ok(&mut n, json!({ "m": "baralhos" }));
    let nomes: Vec<&str> = baralhos["baralhos"].as_array().unwrap().iter().map(|b| b["nome"].as_str().unwrap()).collect();
    assert!(nomes.contains(&"Meu") && nomes.contains(&"Compartilhado"), "{nomes:?}");
    // o backup de antes está na lista e o temporário saiu
    let backup = r["backup"].as_str().unwrap();
    assert!(backup.ends_with("-antes-de-importar.colpkg"), "{backup}");
    let lista = ok(&mut n, json!({ "m": "backups" }));
    assert!(lista["itens"].as_array().unwrap().iter().any(|i| i["nome"] == backup));
    assert!(!temporario(&nome).exists());

    // de novo: nada novo, as 3 notas iguais são ignoradas
    enviar(&mut n, &nome, &apkg, 1 << 20);
    let r = ok(&mut n, json!({ "m": "importar_apkg", "nome": nome }));
    assert_eq!(r["novas"], 0, "{r}");
    assert_eq!(r["ignoradas"], 3, "{r}");
    assert_eq!(r["motivos"]["iguais"], 3);
    assert_eq!(cartoes(&mut n), 4);

}

#[test]
fn csv_com_previa_mapeamento_e_duplicadas() {
    let pasta = Pasta::nova("csv");
    let mut n = nucleo(&pasta, "destino", true);
    // o cabeçalho do jeito do Anki (sem `#columns:`, a primeira linha seria uma nota)
    let mut texto = String::from("#separator:Semicolon\n#columns:Frente;Verso\n");
    for i in 1..=10 {
        texto.push_str(&format!("palavra {i};tradução {i}\n"));
    }
    let nome = format!("planilha-{}.csv", std::process::id());
    enviar(&mut n, &nome, texto.as_bytes(), 64);

    let m = ok(&mut n, json!({ "m": "csv_metadados", "nome": nome }));
    assert_eq!(m["delimitador"], "ponto-e-virgula", "{m}");
    assert_eq!(m["previa"].as_array().unwrap().len(), 5);
    assert_eq!(m["colunas"], json!(["Frente", "Verso"]));
    let tipo_id = m["tipo"]["id"].as_i64().unwrap();
    let tipo = m["tipos"].as_array().unwrap().iter().find(|t| t["id"] == tipo_id).unwrap().clone();
    assert_eq!(tipo["campos"].as_array().unwrap().len(), 2, "{tipo}");
    assert!(!m["baralhos"].as_array().unwrap().is_empty());

    // um campo sem coluna nenhuma não passa
    let e = n.atender(&json!({ "m": "importar_csv", "nome": nome, "tipo_id": tipo_id, "campos": [0, 0] }));
    assert!(e.is_err());

    let pedido = json!({
        "m": "importar_csv", "nome": nome, "delimitador": "ponto-e-virgula", "tipo_id": tipo_id,
        "campos": [1, 2], "baralho_nome": "Planilha", "etiquetas": ["planilha"], "duplicadas": "manter",
    });
    let r = ok(&mut n, pedido.clone());
    assert_eq!(r["novas"], 10, "{r}");
    assert!(r["backup"].as_str().unwrap().ends_with("-antes-de-importar.colpkg"));
    assert_eq!(cartoes(&mut n), 10);
    let busca = ok(&mut n, json!({ "m": "buscar", "busca": "deck:Planilha tag:planilha", "limite": 50 }));
    assert_eq!(busca["total"], 10, "{busca}");
    assert!(!temporario(&nome).exists());

    // de novo, mantendo as que já existem: as 10 ficam de fora
    enviar(&mut n, &nome, texto.as_bytes(), 1 << 20);
    let r = ok(&mut n, pedido);
    assert_eq!(r["novas"], 0, "{r}");
    assert_eq!(r["ignoradas"], 10, "{r}");
    assert_eq!(cartoes(&mut n), 10);
}

#[test]
fn sem_backup_nada_entra() {
    let pasta = Pasta::nova("sem-backup");
    let mut n = nucleo(&pasta, "destino", false);
    let nome = format!("sem-backup-{}.csv", std::process::id());
    enviar(&mut n, &nome, b"a,b\nc,d\n", 1024);
    let m = ok(&mut n, json!({ "m": "csv_metadados", "nome": nome }));
    let e = n
        .atender(&json!({ "m": "importar_csv", "nome": nome, "tipo_id": m["tipo"]["id"], "campos": [1, 2] }))
        .unwrap_err();
    assert!(format!("{e:#}").contains("backup"), "{e:#}");
    assert_eq!(cartoes(&mut n), 0);
    ok(&mut n, json!({ "m": "importar_descartar", "nome": nome }));
    assert!(!temporario(&nome).exists());
}

#[test]
fn partes_e_nomes_recusados() {
    let pasta = Pasta::nova("partes");
    let mut n = nucleo(&pasta, "destino", true);
    let b64 = base64::engine::general_purpose::STANDARD;
    // só as extensões de importação
    for nome in ["virus.exe", "semextensao", "colecao.colpkg", ".apkg"] {
        assert!(n.atender(&json!({ "m": "importar_parte", "nome": nome, "inicio": 0, "dados": "" })).is_err(), "{nome}");
    }
    // um caminho vira só um nome, dentro da pasta temporária
    let r = ok(&mut n, json!({ "m": "importar_parte", "nome": "../../fora.csv", "inicio": 0, "dados": b64.encode("a,b\n") }));
    assert_eq!(r["bytes"], 4);
    assert!(temporario(".._.._fora.csv").exists() || temporario("_.._fora.csv").exists());
    ok(&mut n, json!({ "m": "importar_descartar", "nome": "../../fora.csv" }));
    // parte fora de ordem
    let nome = format!("ordem-{}.csv", std::process::id());
    ok(&mut n, json!({ "m": "importar_parte", "nome": nome, "inicio": 0, "dados": b64.encode("abc") }));
    let e = n.atender(&json!({ "m": "importar_parte", "nome": nome, "inicio": 10, "dados": b64.encode("d") }));
    assert!(e.is_err());
    ok(&mut n, json!({ "m": "importar_descartar", "nome": nome }));
    // importar sem ter enviado
    assert!(n.atender(&json!({ "m": "importar_apkg", "nome": "nunca-veio.apkg" })).is_err());
}
