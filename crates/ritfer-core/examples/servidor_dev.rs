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

use std::io::BufRead;
use std::io::BufReader;
use std::io::Read;
use std::io::Write;
use std::net::TcpListener;
use std::path::Path;
use std::path::PathBuf;

const DESCRIPTORS: &[u8] = include_bytes!(env!("DESCRIPTORS_BIN"));

fn main() -> ritfer_core::Result<()> {
    let args: Vec<String> = std::env::args().collect();
    let colecao = args.get(1).expect("uso: servidor_dev COLECAO.anki2 PASTA_DE_MIDIA");
    let midia = PathBuf::from(args.get(2).expect("falta a pasta de mídia")).canonicalize()?;
    let mut nucleo = ritfer_core::Nucleo::novo(DESCRIPTORS)?;
    if let Some(pasta) = args.get(3) {
        nucleo = nucleo.com_pasta_dados(pasta);
    }
    println!("{}", nucleo.abrir(std::path::Path::new(colecao))?);

    let ouvinte = TcpListener::bind("127.0.0.1:27800")?;
    println!("servidor de desenvolvimento em http://127.0.0.1:27800");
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
        loop {
            let mut cab = String::new();
            if leitor.read_line(&mut cab).is_err() || cab == "\r\n" || cab.is_empty() {
                break;
            }
            if let Some(v) = cab.to_ascii_lowercase().strip_prefix("content-length:") {
                tamanho = v.trim().parse().unwrap_or(0);
            }
        }
        let partes: Vec<&str> = linha.split_whitespace().collect();
        let (metodo, caminho) = (partes.first().copied().unwrap_or(""), partes.get(1).copied().unwrap_or(""));
        let (status, tipo, corpo) = if metodo == "POST" && caminho.starts_with("/_anki/") {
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
            servir_midia(&midia, nome)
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

fn servir_midia(pasta: &Path, nome: &str) -> (&'static str, &'static str, Vec<u8>) {
    let nome = decodificar(nome);
    // só um nome de arquivo, nunca um caminho (escopo 17.5c)
    if nome.is_empty() || nome.contains(['/', '\\']) || nome.contains("..") {
        return ("400 Bad Request", "text/plain", b"nome invalido".to_vec());
    }
    let alvo = pasta.join(&nome);
    match alvo.canonicalize() {
        Ok(c) if c.starts_with(pasta) => match std::fs::read(&c) {
            Ok(dados) => ("200 OK", tipo_midia(&nome), dados),
            Err(_) => ("404 Not Found", "text/plain", Vec::new()),
        },
        _ => ("404 Not Found", "text/plain", Vec::new()),
    }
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
