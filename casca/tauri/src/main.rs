// Ritfer: casca Tauri 2 (Windows; depois Android).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// A interface (ui/) fala com o núcleo por um único comando, `ritfer(pedido)`, que
// passa o JSON ao contrato do ritfer-core (a ponte única para o rslib). A mídia da
// coleção é servida pelo protocolo `midia` (no Windows, http://midia.localhost/),
// que só entrega arquivos da pasta de mídia, por nome, nunca por caminho (17.5c).
//
// A coleção: a variável RITFER_COLECAO, ou <dados do app>/colecao/collection.anki2.
// Na primeira abertura não há coleção: a interface oferece importar um backup do
// Anki (.colpkg), escolhido numa janela de arquivo aberta aqui, no lado Rust; a
// interface nunca passa caminho de arquivo ao núcleo.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::path::PathBuf;
use std::sync::Arc;
use std::sync::Mutex;

use ritfer_core::Nucleo;
use tauri::http::Response;
use tauri::Manager;

const DESCRIPTORS: &[u8] = include_bytes!(env!("DESCRIPTORS_BIN"));

struct Estado {
    nucleo: Arc<Mutex<Nucleo>>,
    colecao: PathBuf,
}

/// O único comando da interface: um pedido JSON, uma resposta JSON.
/// Roda fora da thread da janela, para a interface nunca travar.
#[tauri::command]
async fn ritfer(estado: tauri::State<'_, Estado>, pedido: String) -> Result<String, String> {
    let nucleo = estado.nucleo.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let mut n = nucleo.lock().map_err(|_| "o núcleo parou numa falha anterior".to_string())?;
        let resposta = n.atender_texto(&pedido);
        if std::env::var_os("RITFER_LOG").is_some() {
            // registro para depuração: o método e o começo da resposta, nunca o conteúdo inteiro
            let metodo = serde_json::from_str::<serde_json::Value>(&pedido)
                .ok()
                .and_then(|v| v["m"].as_str().map(str::to_string))
                .unwrap_or_default();
            let inicio: String = resposta.chars().take(120).collect();
            eprintln!("ritfer: {metodo} -> {inicio}");
        }
        Ok(resposta)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Abre a janela de arquivo, importa o .colpkg escolhido e abre a coleção.
#[tauri::command]
async fn importar_colecao(app: tauri::AppHandle, estado: tauri::State<'_, Estado>) -> Result<String, String> {
    use tauri_plugin_dialog::DialogExt;
    let nucleo = estado.nucleo.clone();
    let destino = estado.colecao.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let escolhido = app
            .dialog()
            .file()
            .set_title("Importar backup do Anki")
            .add_filter("Backup do Anki (.colpkg)", &["colpkg"])
            .blocking_pick_file();
        let Some(arquivo) = escolhido else {
            return Ok(serde_json::json!({ "cancelado": true }).to_string());
        };
        let origem = arquivo.into_path().map_err(|e| e.to_string())?;
        let mut n = nucleo.lock().map_err(|_| "o núcleo parou numa falha anterior".to_string())?;
        Ok(match n.importar_colpkg_em(&origem, &destino) {
            Ok(v) => v.to_string(),
            Err(e) => serde_json::json!({ "erro": format!("{e:#}") }).to_string(),
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

fn caminho_da_colecao(app: &tauri::App) -> PathBuf {
    if let Ok(c) = std::env::var("RITFER_COLECAO") {
        return PathBuf::from(c);
    }
    app.path()
        .app_data_dir()
        .map(|d| d.join("colecao").join("collection.anki2"))
        .unwrap_or_else(|_| PathBuf::from("collection.anki2"))
}

fn pasta_de_midia(colecao: &std::path::Path) -> PathBuf {
    let base = colecao.with_extension("");
    PathBuf::from(format!("{}.media", base.to_string_lossy()))
}

fn tipo_midia(nome: &str) -> &'static str {
    match nome.rsplit('.').next().unwrap_or("").to_ascii_lowercase().as_str() {
        "mp3" => "audio/mpeg",
        "ogg" | "oga" => "audio/ogg",
        "wav" => "audio/wav",
        "m4a" | "mp4" => "audio/mp4",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "svg" => "image/svg+xml",
        _ => "application/octet-stream",
    }
}

fn decodificar(s: &str) -> String {
    let b = s.as_bytes();
    let mut saida = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                saida.push(v);
                i += 3;
                continue;
            }
        }
        saida.push(b[i]);
        i += 1;
    }
    String::from_utf8_lossy(&saida).into_owned()
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let colecao = caminho_da_colecao(app);
            let dados = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| PathBuf::from("ritfer-dados"));
            let mut nucleo = Nucleo::novo(DESCRIPTORS)?.com_pasta_dados(dados);
            if colecao.exists() {
                match nucleo.abrir(&colecao) {
                    Ok(r) => eprintln!("ritfer: {} -> {r}", colecao.display()),
                    Err(e) => eprintln!("ritfer: não abriu {}: {e:#}", colecao.display()),
                }
            } else {
                eprintln!("ritfer: coleção não encontrada em {}", colecao.display());
            }
            let midia = pasta_de_midia(&colecao);
            app.manage(Estado { nucleo: Arc::new(Mutex::new(nucleo)), colecao });
            app.manage(midia);
            Ok(())
        })
        .register_uri_scheme_protocol("midia", |ctx, pedido| {
            let pasta = ctx.app_handle().state::<PathBuf>().inner().clone();
            let nome = decodificar(pedido.uri().path().trim_start_matches('/'));
            let negar = |codigo: u16| Response::builder().status(codigo).body(Vec::new()).unwrap();
            if nome.is_empty() || nome.contains(['/', '\\']) || nome.contains("..") {
                return negar(400);
            }
            let Ok(raiz) = pasta.canonicalize() else { return negar(404) };
            match raiz.join(&nome).canonicalize() {
                Ok(arquivo) if arquivo.starts_with(&raiz) => match std::fs::read(&arquivo) {
                    Ok(dados) => Response::builder()
                        .header("Content-Type", tipo_midia(&nome))
                        .header("Access-Control-Allow-Origin", "*")
                        .body(dados)
                        .unwrap(),
                    Err(_) => negar(404),
                },
                _ => negar(404),
            }
        })
        .invoke_handler(tauri::generate_handler![ritfer, importar_colecao])
        .run(tauri::generate_context!())
        .expect("falha ao iniciar o Ritfer");
}
