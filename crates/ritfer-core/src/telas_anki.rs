// Ritfer: as telas web do próprio Anki (anki-upstream/ts/routes) falando com o núcleo.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// As telas do Anki chamam o backend por `POST /_anki/<método>`, com o corpo em protobuf
// binário (ts/lib/generated/post.ts). O nome vem em camelCase ("getGraphPreferences");
// aqui vira o nome do .proto em snake_case e passa pela ponte única, mas só se estiver
// na lista abaixo: como a `exposed_backend_list` do Anki do computador
// (qt/aqt/mediasrv.py), a tela não chama qualquer método do backend.
//
// Quem atende o HTTP é a casca: o protocolo `anki` no Tauri, o servidor de
// desenvolvimento e, no PWA, o service worker (que repassa à página pelo contrato JSON,
// `{"m": "tela_anki", "metodo", "dados"}`, com os bytes em base64).

use base64::Engine;

use super::*;

/// Os métodos que as telas embutidas podem chamar: a de estatísticas (graphs: as traduções,
/// os gráficos e as preferências deles, que gravam na coleção) e a de opções do baralho
/// (deck-options: ler e gravar as predefinições, e o FSRS dela: otimizar os parâmetros,
/// avaliar, simular a carga e calcular a retenção). São os mesmos que o Anki do computador
/// expõe a essas duas telas (qt/aqt/mediasrv.py).
pub const METODOS_TELAS: &[&str] = &[
    "i18n_resources",
    "graphs",
    "get_graph_preferences",
    "set_graph_preferences",
    // opções do baralho
    "get_deck_configs_for_update",
    "update_deck_configs",
    "get_deck",
    "get_deck_names",
    "get_notetype",
    "get_notetype_names",
    "get_ignored_before_count",
    "compute_fsrs_params",
    "compute_optimal_retention",
    "evaluate_params_legacy",
    "get_optimal_retention_parameters",
    "get_retention_workload",
    "simulate_fsrs_review",
    "simulate_fsrs_workload",
    "set_wants_abort",
    "latest_progress",
];

/// Avisos que a tela de opções manda à janela do Anki do computador (pronta; pedir para
/// fechar com mudanças pendentes). Não são do backend: aqui não há janela Qt, e a resposta
/// é vazia (quem fecha é a interface do Ritfer).
pub const AVISOS_TELAS: &[&str] = &["deck_options_ready", "deck_options_require_close"];

/// "getGraphPreferences" -> "get_graph_preferences"; "i18nResources" -> "i18n_resources".
pub fn camel_para_snake(nome: &str) -> String {
    let mut s = String::with_capacity(nome.len() + 4);
    for c in nome.chars() {
        if c.is_ascii_uppercase() {
            s.push('_');
            s.push(c.to_ascii_lowercase());
        } else {
            s.push(c);
        }
    }
    s
}

/// Os arquivos das telas ficam em `ui/public/anki-web` (cópia de `anki-upstream/out/sveltekit`,
/// feita por `ui/tools/telas-anki.mjs`). Na origem das telas, a URL vira o arquivo assim:
/// `/_app/...` e `/anki-web/...` são arquivos; uma rota (`/graphs`) é a página única do
/// SvelteKit, `index.html`. Nunca sai da pasta: `..`, barra invertida e nome vazio são recusados.
pub fn arquivo_da_tela(caminho: &str) -> Option<String> {
    let caminho = caminho.split(['?', '#']).next().unwrap_or("");
    if caminho.contains("..") || caminho.contains('\\') || caminho.contains("//") {
        return None;
    }
    if let Some(resto) = caminho.strip_prefix("/_app/") {
        return (!resto.is_empty()).then(|| format!("_app/{resto}"));
    }
    if let Some(resto) = caminho.strip_prefix("/anki-web/") {
        return (!resto.is_empty()).then(|| resto.to_string());
    }
    let ultimo = caminho.rsplit('/').next().unwrap_or("");
    // uma rota do SvelteKit não tem extensão; um arquivo que não existe é 404
    (!ultimo.contains('.')).then(|| "index.html".to_string())
}

/// O tipo de conteúdo dos arquivos das telas.
pub fn tipo_da_tela(nome: &str) -> &'static str {
    match nome.rsplit('.').next().unwrap_or("").to_ascii_lowercase().as_str() {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "woff2" => "font/woff2",
        "woff" => "font/woff",
        "ttf" => "font/ttf",
        _ => "application/octet-stream",
    }
}

impl Ponte {
    /// Chama um método pelo nome só (sem o serviço), com os bytes protobuf como vieram.
    /// Os nomes são únicos entre os serviços `Backend*` (o Python do Anki os chama todos
    /// pelo mesmo objeto, `col._backend.<nome>`).
    pub fn chamar_bruto(&self, metodo: &str, entrada: &[u8]) -> Result<Vec<u8>> {
        let &(s, m) = self
            .por_nome
            .get(metodo)
            .ok_or_else(|| anyhow!("método desconhecido: {metodo}"))?;
        match self.backend.run_service_method(s, m, entrada) {
            Ok(saida) => Ok(saida),
            Err(erro) => {
                let erro = BackendError::decode(erro.as_slice())?;
                bail!("{}", erro.message)
            }
        }
    }
}

impl Nucleo {
    /// Atende `POST /_anki/<método>` de uma tela do Anki: o nome em camelCase, como vem
    /// na URL, e o corpo protobuf. Devolve o corpo protobuf da resposta.
    pub fn tela_anki(&mut self, metodo: &str, corpo: &[u8]) -> Result<Vec<u8>> {
        let nome = camel_para_snake(metodo);
        if AVISOS_TELAS.contains(&nome.as_str()) {
            return Ok(Vec::new());
        }
        if !METODOS_TELAS.contains(&nome.as_str()) {
            bail!("método não liberado para as telas do Anki: {metodo}");
        }
        self.ponte.chamar_bruto(&nome, corpo)
    }

    /// O mesmo pelo contrato JSON (o PWA): `{"m": "tela_anki", "metodo", "dados"}`, com os
    /// bytes em base64 nos dois sentidos.
    pub(crate) fn tela_anki_json(&mut self, p: &Value) -> Result<Value> {
        let b64 = base64::engine::general_purpose::STANDARD;
        let entrada = b64.decode(p["dados"].as_str().unwrap_or("").trim())?;
        let saida = self.tela_anki(&texto(p, "metodo")?, &entrada)?;
        Ok(json!({ "dados": b64.encode(saida) }))
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn nomes_das_telas() {
        assert_eq!(camel_para_snake("getGraphPreferences"), "get_graph_preferences");
        assert_eq!(camel_para_snake("i18nResources"), "i18n_resources");
        assert_eq!(camel_para_snake("graphs"), "graphs");
        assert_eq!(camel_para_snake("getDeckConfigsForUpdate"), "get_deck_configs_for_update");
    }

    #[test]
    fn metodos_liberados_existem() {
        // todo método liberado às telas tem de existir na ponte (um nome errado só daria
        // erro quando a tela o chamasse)
        let ponte = Ponte::nova(include_bytes!(env!("DESCRIPTORS_BIN"))).expect("ponte");
        for m in METODOS_TELAS {
            assert!(ponte.por_nome.contains_key(*m), "método inexistente: {m}");
        }
    }

    #[test]
    fn arquivos_das_telas() {
        assert_eq!(arquivo_da_tela("/graphs").as_deref(), Some("index.html"));
        assert_eq!(arquivo_da_tela("/graphs?x=1").as_deref(), Some("index.html"));
        assert_eq!(arquivo_da_tela("/_app/immutable/a.js").as_deref(), Some("_app/immutable/a.js"));
        assert_eq!(arquivo_da_tela("/anki-web/ritfer-anki.css").as_deref(), Some("ritfer-anki.css"));
        assert_eq!(arquivo_da_tela("/_app/../../segredo"), None);
        assert_eq!(arquivo_da_tela("/_app/..\\x"), None);
        assert_eq!(arquivo_da_tela("/favicon.ico"), None);
    }
}
