// Ritfer: casca Tauri 2 (Windows; depois Android).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// A interface (ui/) fala com o núcleo por um único comando, `ritfer(pedido)`, que
// passa o JSON ao contrato do ritfer-core (a ponte única para o rslib). A mídia da
// coleção é servida pelo protocolo `midia` (no Windows, http://midia.localhost/),
// que só entrega arquivos da pasta de mídia, por nome, nunca por caminho (17.5c).
//
// As telas do próprio Anki (os gráficos de Relatórios) rodam num iframe com origem própria,
// o protocolo `anki` (http://anki.localhost/graphs): os arquivos vêm de ui/dist/anki-web,
// embutidos no executável com o resto da interface, e `POST /_anki/<método>` vai ao núcleo
// (Nucleo::tela_anki, que só aceita os métodos liberados para as telas).
//
// Os pacotes das línguas e os baralhos prontos passam de 400 MB, e não vão dentro do programa: ficam na pasta
// `acervo`, ao lado dele (ou na de RITFER_ACERVO), e saem pelo protocolo `acervo` (http://acervo.localhost/),
// que só entrega o que está em `pacotes` e `baralhos`.
//
// A coleção: a variável RITFER_COLECAO, ou <dados do app>/colecao/collection.anki2.
// Na primeira abertura não há coleção: a interface oferece importar um backup do
// Anki (.colpkg), escolhido numa janela de arquivo aberta aqui, no lado Rust; a
// interface nunca passa caminho de arquivo ao núcleo. RITFER_DADOS troca a pasta de dados do app (backups e
// preferências do núcleo): os testes usam as duas, para nunca tocar na coleção de verdade.
//
// Voz do Google (texto para fala): `tts_google` chama a API do Google Cloud Text-to-Speech
// com a chave que o usuário digitou nas Preferências. A chamada sai daqui, e não da
// interface, porque a política de conteúdo da janela só deixa a interface falar com o
// núcleo. A chave vai no cabeçalho X-Goog-Api-Key, nunca na URL; só duas rotas passam
// (a lista de vozes e a síntese). A trava de caracteres do mês fica na interface
// (ui/src/lib/vozGoogle.ts), que conta antes de pedir.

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

const GOOGLE_TTS: &str = "https://texttospeech.googleapis.com/v1/";

/// Uma chamada à API de voz do Google: `voices?languageCode=..` (GET) ou
/// `text:synthesize` (POST, com o corpo JSON). Devolve o JSON da resposta.
#[tauri::command]
async fn tts_google(rota: String, chave: String, corpo: Option<String>) -> Result<String, String> {
    let chave = chave.trim();
    if chave.is_empty() || chave.len() > 200 || !chave.chars().all(|c| c.is_ascii_graphic()) {
        return Err("A chave da API está vazia ou tem caracteres inválidos.".into());
    }
    let sintese = rota == "text:synthesize";
    let vozes = rota.starts_with("voices?languageCode=")
        && rota["voices?languageCode=".len()..].chars().all(|c| c.is_ascii_alphanumeric() || c == '-');
    if !sintese && !vozes {
        return Err("rota da API de voz não permitida".into());
    }
    // só nas compilações de desenvolvimento: um servidor falso local, para testar sem chave
    let base = match std::env::var("RITFER_TTS_URL") {
        Ok(u) if cfg!(debug_assertions) && u.starts_with("http://127.0.0.1:") => u,
        _ => GOOGLE_TTS.to_string(),
    };
    let cliente = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .build()
        .map_err(|e| e.to_string())?;
    let pedido = if sintese {
        cliente
            .post(format!("{base}{rota}"))
            .header("Content-Type", "application/json; charset=utf-8")
            .body(corpo.unwrap_or_default())
    } else {
        cliente.get(format!("{base}{rota}"))
    };
    let resposta = pedido
        .header("X-Goog-Api-Key", chave)
        .send()
        .await
        .map_err(|e| format!("Sem resposta do Google: {e}"))?;
    let status = resposta.status();
    let texto = resposta.text().await.map_err(|e| e.to_string())?;
    if status.is_success() {
        Ok(texto)
    } else {
        // a mensagem de erro do Google (sem a chave, que nunca volta na resposta)
        let msg = serde_json::from_str::<serde_json::Value>(&texto)
            .ok()
            .and_then(|v| v["error"]["message"].as_str().map(str::to_string))
            .unwrap_or_else(|| texto.chars().take(300).collect());
        Err(format!("O Google recusou ({}): {msg}", status.as_u16()))
    }
}

/// Gera frases com a IA da Groq (API compatível com a da OpenAI), com a chave do próprio
/// usuário: só para a fábrica de cartões, quando o acervo não tem frase com a palavra.
/// O corpo vem pronto da interface (ui/src/lib/idioma/ia.ts); aqui só a rota fixa e a chave.
#[tauri::command]
async fn ia_groq(chave: String, corpo: String) -> Result<String, String> {
    let chave = chave.trim();
    if chave.is_empty() || chave.len() > 200 || !chave.chars().all(|c| c.is_ascii_graphic()) {
        return Err("A chave da Groq está vazia ou tem caracteres inválidos.".into());
    }
    if corpo.len() > 20_000 {
        return Err("pedido grande demais".into());
    }
    let cliente = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(45))
        .build()
        .map_err(|e| e.to_string())?;
    let resposta = cliente
        .post("https://api.groq.com/openai/v1/chat/completions")
        .header("Content-Type", "application/json; charset=utf-8")
        .bearer_auth(chave)
        .body(corpo)
        .send()
        .await
        .map_err(|e| format!("Sem resposta da Groq: {e}"))?;
    let status = resposta.status();
    let texto = resposta.text().await.map_err(|e| e.to_string())?;
    if status.is_success() {
        Ok(texto)
    } else {
        let msg = serde_json::from_str::<serde_json::Value>(&texto)
            .ok()
            .and_then(|v| v["error"]["message"].as_str().map(str::to_string))
            .unwrap_or_else(|| texto.chars().take(300).collect());
        Err(format!("A Groq recusou ({}): {msg}", status.as_u16()))
    }
}

/// Cria uma coleção vazia no lugar de sempre e a abre ("Começar do zero", na primeira
/// abertura). O Anki cria o arquivo ao abrir um caminho que ainda não existe.
#[tauri::command]
async fn criar_colecao(estado: tauri::State<'_, Estado>) -> Result<String, String> {
    let nucleo = estado.nucleo.clone();
    let destino = estado.colecao.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let mut n = nucleo.lock().map_err(|_| "o núcleo parou numa falha anterior".to_string())?;
        if n.aberta() {
            return Ok(serde_json::json!({ "erro": "já há uma coleção aberta" }).to_string());
        }
        if destino.exists() {
            return Ok(serde_json::json!({ "erro": "já existe uma coleção neste aparelho" }).to_string());
        }
        if let Some(pasta) = destino.parent() {
            std::fs::create_dir_all(pasta).map_err(|e| e.to_string())?;
        }
        Ok(match n.abrir(&destino) {
            Ok(v) => v.to_string(),
            Err(e) => serde_json::json!({ "erro": format!("{e:#}") }).to_string(),
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

/// O lembrete do estudo: uma notificação do Windows com o título e o texto dados. A janela
/// decide quando avisar (Ajustes, Hábito e metas); aqui só se mostra.
#[tauri::command]
fn avisar(app: tauri::AppHandle, titulo: String, corpo: String) -> Result<(), String> {
    use tauri_plugin_notification::NotificationExt;
    app.notification().builder().title(titulo).body(corpo).show().map_err(|e| e.to_string())
}

/// Abre um endereço https no navegador do sistema (links de fonte, YouGlish, Forvo). Só https,
/// sem espaços, aspas nem caracteres de controle; vai como um argumento só ao rundll32 (sem
/// interpretador de comandos no meio).
#[tauri::command]
fn abrir_link(url: String) -> Result<(), String> {
    let valida = url.starts_with("https://")
        && url.len() < 2048
        && !url.chars().any(|c| c.is_whitespace() || c.is_control() || c == '"');
    if !valida {
        return Err("endereço recusado".into());
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        // rundll32 url.dll abre a URL no navegador padrão sem passar pelo interpretador do cmd
        std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", &url])
            .creation_flags(0x0800_0000)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(not(windows))]
    {
        let _ = url;
        return Err("abrir links só no Windows por enquanto".into());
    }
    Ok(())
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

fn pasta_do_acervo() -> PathBuf {
    if let Ok(p) = std::env::var("RITFER_ACERVO") {
        return PathBuf::from(p);
    }
    // compilação de desenvolvimento (sem custom-protocol): os arquivos do repositório
    if cfg!(debug_assertions) {
        return std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../ui/public");
    }
    std::env::current_exe()
        .ok()
        .and_then(|e| e.parent().map(|p| p.join("acervo")))
        .unwrap_or_else(|| PathBuf::from("acervo"))
}

/// Um arquivo do acervo. `caminho` é "/pacotes/en/manifesto.json" ou "/baralhos/indice.json".
fn arquivo_do_acervo(raiz: &std::path::Path, caminho: &str) -> Response<Vec<u8>> {
    let negar = |codigo: u16| {
        Response::builder()
            .status(codigo)
            .header("Access-Control-Allow-Origin", "*")
            .body(Vec::new())
            .unwrap()
    };
    let nome = decodificar(caminho.trim_start_matches('/'));
    let limpo = nome
        .split('/')
        .all(|p| !p.is_empty() && !p.starts_with('.') && !p.contains(['\\', ':']));
    if !limpo || !(nome.starts_with("pacotes/") || nome.starts_with("baralhos/")) {
        return negar(404);
    }
    match std::fs::read(raiz.join(&nome)) {
        Ok(dados) => Response::builder()
            .header("Content-Type", if nome.ends_with(".json") { "application/json" } else { tipo_midia(&nome) })
            .header("Access-Control-Allow-Origin", "*")
            .body(dados)
            .unwrap(),
        Err(_) => negar(404),
    }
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

/// Um arquivo das telas do Anki. O resolvedor de arquivos do Tauri devolve o index.html do
/// app quando não acha o caminho; aqui isso vira 404, para a tela nunca receber outra página.
/// As fontes da interface, para as telas do Anki: a origem é outra, e o navegador só as aceita da própria origem.
fn fonte_da_interface(caminho: &str) -> Option<&str> {
    let nome = caminho.strip_prefix("/assets/")?;
    let limpo = nome.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'));
    (limpo && nome.ends_with(".woff2")).then(|| caminho.trim_start_matches('/'))
}

fn arquivo_tela_anki(app: &tauri::AppHandle, caminho: &str) -> Response<Vec<u8>> {
    let negar = |codigo: u16| Response::builder().status(codigo).body(Vec::new()).unwrap();
    if let Some(fonte) = fonte_da_interface(caminho) {
        return match app.asset_resolver().get(fonte.to_string()) {
            Some(a) => Response::builder().header("Content-Type", "font/woff2").body(a.bytes).unwrap(),
            None => negar(404),
        };
    }
    let Some(nome) = ritfer_core::arquivo_da_tela(caminho) else { return negar(404) };
    let tipo = ritfer_core::tipo_da_tela(&nome);
    let dados = match app.asset_resolver().get(format!("anki-web/{nome}")) {
        Some(a) if (nome.ends_with(".html")) == a.mime_type.starts_with("text/html") => Some(a.bytes),
        // compilação de desenvolvimento (sem custom-protocol): os arquivos ficam no Vite; lê do disco
        _ if cfg!(debug_assertions) => std::fs::read(
            std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../ui/public/anki-web").join(&nome),
        )
        .ok(),
        _ => None,
    };
    match dados {
        Some(d) => Response::builder()
            .header("Content-Type", tipo)
            .header("X-Content-Type-Options", "nosniff")
            .body(d)
            .unwrap(),
        None => negar(404),
    }
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .setup(|app| {
            // a janela aparece antes da página: com o Windows no escuro, ela não pisca clara
            if let Some(j) = app.get_webview_window("main") {
                if matches!(j.theme(), Ok(tauri::Theme::Dark)) {
                    let _ = j.set_background_color(Some(tauri::window::Color(11, 11, 12, 255)));
                }
            }
            let colecao = caminho_da_colecao(app);
            let dados = std::env::var("RITFER_DADOS").map(PathBuf::from).unwrap_or_else(|_| {
                app.path()
                    .app_data_dir()
                    .unwrap_or_else(|_| PathBuf::from("ritfer-dados"))
            });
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
        .register_asynchronous_uri_scheme_protocol("acervo", |_ctx, pedido, responder| {
            let caminho = pedido.uri().path().to_string();
            // um lote de áudio tem mais de 1 MB: lê fora da thread da janela
            tauri::async_runtime::spawn_blocking(move || {
                responder.respond(arquivo_do_acervo(&pasta_do_acervo(), &caminho));
            });
        })
        .register_asynchronous_uri_scheme_protocol("anki", |ctx, pedido, responder| {
            let app = ctx.app_handle().clone();
            let caminho = pedido.uri().path().to_string();
            if pedido.method() != "POST" {
                responder.respond(arquivo_tela_anki(&app, &caminho));
                return;
            }
            let Some(metodo) = caminho.strip_prefix("/_anki/").map(str::to_string) else {
                responder.respond(Response::builder().status(404).body(Vec::new()).unwrap());
                return;
            };
            let nucleo = app.state::<Estado>().nucleo.clone();
            let corpo = pedido.into_body();
            tauri::async_runtime::spawn_blocking(move || {
                let r = match nucleo.lock() {
                    Ok(mut n) => n.tela_anki(&metodo, &corpo).map_err(|e| format!("{e:#}")),
                    Err(_) => Err("o núcleo parou numa falha anterior".to_string()),
                };
                responder.respond(match r {
                    Ok(saida) => Response::builder().header("Content-Type", "application/binary").body(saida).unwrap(),
                    Err(msg) => Response::builder()
                        .status(500)
                        .header("Content-Type", "text/plain; charset=utf-8")
                        .body(msg.into_bytes())
                        .unwrap(),
                });
            });
        })
        .invoke_handler(tauri::generate_handler![ritfer, importar_colecao, criar_colecao, tts_google, ia_groq, avisar, abrir_link])
        .run(tauri::generate_context!())
        .expect("falha ao iniciar o Ritfer");
}

#[cfg(test)]
mod testes {
    use super::*;

    /// Ligado (o padrão do Tauri), o arrastar do Windows fica com a casca: soltar um arquivo na janela e levar
    /// cartões para outro baralho não chegam à página.
    #[test]
    fn o_arrastar_e_da_pagina() {
        let conf = include_str!("../tauri.conf.json");
        assert!(conf.contains("\"dragDropEnabled\": false"));
    }

    #[test]
    fn a_tela_do_anki_so_pega_fonte() {
        assert_eq!(fonte_da_interface("/assets/mona-sans-BMVx8nn_.woff2"), Some("assets/mona-sans-BMVx8nn_.woff2"));
        for fora in ["/assets/index-1.js", "/assets/../index.woff2", "/assets/a/b.woff2", "/graphs", "/assets/%2e%2e.woff2"] {
            assert_eq!(fonte_da_interface(fora), None, "{fora}");
        }
    }

    #[test]
    fn acervo_so_entrega_o_que_e_dele() {
        let raiz = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../ui/public");
        let codigo = |c: &str| arquivo_do_acervo(&raiz, c).status().as_u16();
        assert_eq!(codigo("/pacotes/linguas.json"), 200);
        assert_eq!(codigo("/baralhos/indice.json"), 200);
        for fora in ["/sw.js", "/pacotes/../sw.js", "/pacotes/..%2Fsw.js", "/pacotes/%2e%2e/sw.js", "/pacotes/..%5Csw.js", "/pacotes", "/pacotes/", "/C:/Windows/win.ini", "/pacotes/nada.json"] {
            assert_eq!(codigo(fora), 404, "{fora}");
        }
    }
}
