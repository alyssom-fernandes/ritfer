// Ritfer: servidor de desenvolvimento da interface (só 127.0.0.1).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Deixa a interface Svelte rodar no navegador com o núcleo de verdade enquanto é
// desenhada (o Vite encaminha /ritfer e /midia para cá):
//   POST /ritfer        corpo = pedido JSON  ->  resposta do Nucleo
//   GET  /midia/<nome>  arquivo da pasta de mídia, só leitura e só nessa pasta
//
// E as telas do próprio Anki (os gráficos), abertas pela interface num iframe com origem
// própria, http://127.0.0.1:27800/graphs:
//   GET  /graphs, /_app/..., /anki-web/...  arquivos de ui/public/anki-web
//   POST /_anki/<método>                      corpo protobuf -> Nucleo::tela_anki
//
// Uso: servidor_dev COLECAO.anki2 PASTA_DE_MIDIA [PASTA_DE_DADOS]
// A porta é 27800; RITFER_PORTA troca (para testar sem parar o que já está no ar).
//
// Só atende quem é desta máquina (05-1): o Host tem de ser 127.0.0.1 ou localhost (na porta
// do servidor ou na do Vite, que encaminha sem trocar o Host), um Origin, se vier, tem de ser
// um desses endereços, e os POST têm de vir com o Content-Type do contrato. Sem isso, uma
// página qualquer aberta no navegador mandaria pedidos (um POST text/plain não passa por
// preflight) ou, por DNS rebinding, leria as respostas.

use std::io::BufRead;
use std::io::BufReader;
use std::io::Read;
use std::io::Write;
use std::net::TcpListener;
use std::path::Path;
use std::path::PathBuf;

const DESCRIPTORS: &[u8] = include_bytes!(env!("DESCRIPTORS_BIN"));
/// a porta do Vite de desenvolvimento (ui/vite.config.ts), que encaminha /ritfer e /midia
const PORTA_VITE: u16 = 5173;

fn main() -> ritfer_core::Result<()> {
    let args: Vec<String> = std::env::args().collect();
    let colecao = args.get(1).expect("uso: servidor_dev COLECAO.anki2 PASTA_DE_MIDIA");
    let midia = PathBuf::from(args.get(2).expect("falta a pasta de mídia")).canonicalize()?;
    let mut nucleo = ritfer_core::Nucleo::novo(DESCRIPTORS)?;
    if let Some(pasta) = args.get(3) {
        nucleo = nucleo.com_pasta_dados(pasta);
    }
    println!("{}", nucleo.abrir(std::path::Path::new(colecao))?);
    // A mídia de verdade fica na pasta do rslib, ao lado da coleção (COLECAO.media): é nela que
    // midia_adicionar grava, e uma pasta passada diferente dava 404 para toda mídia nova. A pasta
    // do argumento continua valendo, depois dela, para os arquivos que só existem lá.
    let mut pastas_midia: Vec<PathBuf> = Vec::new();
    if let Ok(p) = Path::new(colecao).with_extension("media").canonicalize() {
        pastas_midia.push(p);
    }
    if !pastas_midia.contains(&midia) {
        pastas_midia.push(midia);
    }

    let porta: u16 = std::env::var("RITFER_PORTA").ok().and_then(|p| p.parse().ok()).unwrap_or(27800);
    let ouvinte = TcpListener::bind(("127.0.0.1", porta))?;
    println!("servidor de desenvolvimento em http://127.0.0.1:{porta}");
    let locais = enderecos_locais(&[porta, PORTA_VITE]);
    for conexao in ouvinte.incoming() {
        let Ok(mut conexao) = conexao else { continue };
        // o servidor atende uma conexão por vez: uma conexão que o navegador abre adiantado e
        // não usa (pré-conexão) prendia tudo atrás dela; sem nada em 3 s, ela é largada
        let _ = conexao.set_read_timeout(Some(std::time::Duration::from_secs(3)));
        let mut leitor = BufReader::new(conexao.try_clone()?);
        let mut linha = String::new();
        if leitor.read_line(&mut linha).is_err() {
            continue;
        }
        let mut tamanho = 0usize;
        let (mut host, mut origem, mut tipo_corpo) = (None::<String>, None::<String>, String::new());
        loop {
            let mut cab = String::new();
            if leitor.read_line(&mut cab).is_err() || cab == "\r\n" || cab.is_empty() {
                break;
            }
            let Some((nome, valor)) = cab.split_once(':') else { continue };
            let valor = valor.trim();
            match nome.trim().to_ascii_lowercase().as_str() {
                "content-length" => tamanho = valor.parse().unwrap_or(0),
                "host" => host = Some(valor.to_ascii_lowercase()),
                "origin" => origem = Some(valor.to_ascii_lowercase()),
                "content-type" => tipo_corpo = valor.to_ascii_lowercase(),
                _ => {}
            }
        }
        let partes: Vec<&str> = linha.split_whitespace().collect();
        let (metodo, caminho) = (partes.first().copied().unwrap_or(""), partes.get(1).copied().unwrap_or(""));
        let recusa = motivo_da_recusa(&locais, metodo, caminho, host.as_deref(), origem.as_deref(), &tipo_corpo);
        let (status, tipo, corpo) = if let Some(motivo) = recusa {
            ("403 Forbidden", "text/plain; charset=utf-8", motivo.as_bytes().to_vec())
        } else if metodo == "POST" && caminho.starts_with("/_anki/") {
            let mut corpo = vec![0u8; tamanho];
            let _ = leitor.read_exact(&mut corpo);
            match nucleo.tela_anki(&caminho["/_anki/".len()..], &corpo) {
                Ok(saida) => ("200 OK", "application/binary", saida),
                Err(e) => ("500 Internal Server Error", "text/plain; charset=utf-8", format!("{e:#}").into_bytes()),
            }
        } else if metodo == "GET" && !caminho.starts_with("/midia/") && ritfer_core::arquivo_da_tela(caminho).is_some() {
            servir_tela(caminho)
        } else if metodo == "POST" && caminho == "/ritfer" {
            let mut corpo = vec![0u8; tamanho];
            let _ = leitor.read_exact(&mut corpo);
            let resposta = nucleo.atender_texto(&String::from_utf8_lossy(&corpo));
            ("200 OK", "application/json; charset=utf-8", resposta.into_bytes())
        } else if let Some(nome) = caminho.strip_prefix("/midia/") {
            servir_midia(&pastas_midia, nome)
        } else {
            ("404 Not Found", "text/plain", b"nao encontrado".to_vec())
        };
        let cabecalho = format!(
            "HTTP/1.1 {status}\r\nContent-Type: {tipo}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
            corpo.len()
        );
        let _ = conexao.write_all(cabecalho.as_bytes());
        let _ = conexao.write_all(&corpo);
    }
    Ok(())
}

/// "127.0.0.1:P" e "localhost:P" de cada porta.
fn enderecos_locais(portas: &[u16]) -> Vec<String> {
    portas.iter().flat_map(|p| [format!("127.0.0.1:{p}"), format!("localhost:{p}")]).collect()
}

/// Por que um pedido é recusado, ou nada se ele pode passar.
fn motivo_da_recusa(
    locais: &[String],
    metodo: &str,
    caminho: &str,
    host: Option<&str>,
    origem: Option<&str>,
    tipo_corpo: &str,
) -> Option<&'static str> {
    if !host.is_some_and(|h| locais.iter().any(|l| l == h)) {
        return Some("host recusado");
    }
    if let Some(o) = origem {
        let local = o.strip_prefix("http://").is_some_and(|resto| locais.iter().any(|l| l == resto));
        if !local {
            return Some("origem recusada");
        }
    }
    if metodo == "POST" {
        // o tipo sem os parâmetros ("; charset=utf-8")
        let tipo = tipo_corpo.split(';').next().unwrap_or("").trim();
        let esperado = if caminho == "/ritfer" {
            "application/json"
        } else if caminho.starts_with("/_anki/") {
            "application/binary"
        } else {
            return None;
        };
        if tipo != esperado {
            return Some("tipo de conteúdo recusado");
        }
    }
    None
}

/// Os arquivos das telas do Anki, de ui/public/anki-web (gerada por ui/tools/telas-anki.mjs).
fn servir_tela(caminho: &str) -> (&'static str, &'static str, Vec<u8>) {
    let raiz = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../ui/public/anki-web");
    let Some(nome) = ritfer_core::arquivo_da_tela(caminho) else {
        return ("404 Not Found", "text/plain", Vec::new());
    };
    match std::fs::read(raiz.join(&nome)) {
        Ok(dados) => ("200 OK", ritfer_core::tipo_da_tela(&nome), dados),
        Err(_) => (
            "404 Not Found",
            "text/plain; charset=utf-8",
            "as telas do Anki não foram copiadas: rode node ui/tools/telas-anki.mjs".as_bytes().to_vec(),
        ),
    }
}

fn servir_midia(pastas: &[PathBuf], nome: &str) -> (&'static str, &'static str, Vec<u8>) {
    let nome = decodificar(nome);
    // só um nome de arquivo, nunca um caminho (escopo 17.5c)
    if nome.is_empty() || nome.contains(['/', '\\']) || nome.contains("..") {
        return ("400 Bad Request", "text/plain", b"nome invalido".to_vec());
    }
    for pasta in pastas {
        if let Ok(c) = pasta.join(&nome).canonicalize() {
            if c.starts_with(pasta) {
                if let Ok(dados) = std::fs::read(&c) {
                    return ("200 OK", tipo_midia(&nome), dados);
                }
            }
        }
    }
    ("404 Not Found", "text/plain", Vec::new())
}

fn tipo_midia(nome: &str) -> &'static str {
    match nome.rsplit('.').next().unwrap_or("").to_ascii_lowercase().as_str() {
        "mp3" => "audio/mpeg",
        "ogg" => "audio/ogg",
        "wav" => "audio/wav",
        "m4a" => "audio/mp4",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "svg" => "image/svg+xml",
        _ => "application/octet-stream",
    }
}

fn decodificar(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut saida = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let Ok(b) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                saida.push(b);
                i += 3;
                continue;
            }
        }
        saida.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&saida).into_owned()
}
