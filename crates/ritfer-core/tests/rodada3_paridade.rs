// Ritfer: testes dos pedidos do pacote P da rodada 3 (paridade com o Anki, 06-3 e 06-9):
// criar cartão de qualquer tipo de nota, e excluir, mudar de baralho, suspender, reativar,
// etiquetar e paginar no navegador. Cada gravação tem de voltar com o desfazer do Anki.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Cada teste usa uma coleção nova numa pasta temporária própria, apagada no fim.

use std::path::PathBuf;
use std::sync::atomic::AtomicU32;
use std::sync::atomic::Ordering;

use ritfer_core::Nucleo;
use serde_json::json;
use serde_json::Value;

const DESCRIPTORS: &[u8] = include_bytes!(env!("DESCRIPTORS_BIN"));

struct Pasta(PathBuf);

impl Pasta {
    fn nova(nome: &str) -> Self {
        static N: AtomicU32 = AtomicU32::new(0);
        let p = std::env::temp_dir().join(format!(
            "ritfer-teste-p-{nome}-{}-{}",
            std::process::id(),
            N.fetch_add(1, Ordering::SeqCst)
        ));
        let _ = std::fs::remove_dir_all(&p);
        std::fs::create_dir_all(p.join("colecao")).unwrap();
        Pasta(p)
    }
}

impl Drop for Pasta {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

fn nucleo(pasta: &Pasta) -> Nucleo {
    let mut n = Nucleo::novo(DESCRIPTORS).unwrap().com_pasta_dados(pasta.0.join("app"));
    n.abrir(&pasta.0.join("colecao").join("collection.anki2")).unwrap();
    n
}

fn ok(n: &mut Nucleo, pedido: Value) -> Value {
    match n.atender(&pedido) {
        Ok(v) => v,
        Err(e) => panic!("{pedido} falhou: {e:#}"),
    }
}

fn erro(n: &mut Nucleo, pedido: Value) -> String {
    match n.atender(&pedido) {
        Ok(v) => panic!("{pedido} devia falhar e devolveu {v}"),
        Err(e) => format!("{e:#}"),
    }
}

fn total(n: &mut Nucleo, busca: &str) -> u64 {
    ok(n, json!({ "m": "buscar", "busca": busca, "limite": 1 }))["total"].as_u64().unwrap()
}

/// O id do tipo de nota padrão `estoque` (0 a 4) na coleção nova.
fn tipo(n: &mut Nucleo, estoque: i64) -> i64 {
    let o = ok(n, json!({ "m": "novo_cartao_opcoes" }));
    o["tipos"]
        .as_array()
        .unwrap()
        .iter()
        .find(|t| t["estoque"].as_i64() == Some(estoque))
        .unwrap_or_else(|| panic!("sem o tipo {estoque}: {o}"))["id"]
        .as_i64()
        .unwrap()
}

fn adicionar(n: &mut Nucleo, tipo_id: i64, baralho: &str, campos: &[&str]) -> Value {
    ok(n, json!({ "m": "nota_adicionar", "tipo_id": tipo_id, "baralho": baralho, "campos": campos }))
}

#[test]
fn opcoes_trazem_os_tipos_padrao_os_baralhos_e_o_padrao_do_anki() {
    let pasta = Pasta::nova("opcoes");
    let mut n = nucleo(&pasta);
    let o = ok(&mut n, json!({ "m": "novo_cartao_opcoes" }));
    let tipos = o["tipos"].as_array().unwrap();
    // a coleção nova tem os tipos padrão: nenhum falta
    for k in 0..=4 {
        assert!(tipos.iter().any(|t| t["estoque"].as_i64() == Some(k)), "falta o tipo {k}: {o}");
    }
    assert_eq!(o["faltam"].as_array().unwrap().len(), 0, "{o}");
    let cloze = tipos.iter().find(|t| t["estoque"] == 4).unwrap();
    assert_eq!(cloze["cloze"], true);
    // a oclusão de imagem é cloze, mas não conta como o "Cloze"
    assert!(tipos.iter().any(|t| t["oclusao"] == true && t["estoque"].is_null()));
    assert!(o["padrao"]["tipo_id"].as_i64().unwrap() > 0);
    assert!(o["baralhos"].is_array());
    // o padrão do Anki é "Ao adicionar, usar o baralho atual": o baralho não segue o tipo
    assert_eq!(o["baralho_segue_tipo"], false);
}

#[test]
fn cria_cloze_invertido_e_opcional_com_os_cartoes_certos() {
    let pasta = Pasta::nova("criar");
    let mut n = nucleo(&pasta);
    let (cloze, invertido, opcional) = (tipo(&mut n, 4), tipo(&mut n, 1), tipo(&mut n, 2));

    let r = adicionar(&mut n, cloze, "R3-P", &["{{c1::Paris}} é a capital da {{c2::França}}", "extra"]);
    assert_eq!(r["cartoes"], 2, "{r}");
    assert_eq!(total(&mut n, "\"deck:R3-P\""), 2);

    let r = adicionar(&mut n, invertido, "R3-P", &["dog", "cachorro"]);
    assert_eq!(r["cartoes"], 2, "{r}");

    // o invertido opcional só nasce com o terceiro campo preenchido
    let r = adicionar(&mut n, opcional, "R3-P", &["cat", "gato", ""]);
    assert_eq!(r["cartoes"], 1, "{r}");
    let r = adicionar(&mut n, opcional, "R3-P", &["bird", "pássaro", "y"]);
    assert_eq!(r["cartoes"], 2, "{r}");

    // o Anki lembra o último baralho de cada tipo
    let o = ok(&mut n, json!({ "m": "novo_cartao_opcoes" }));
    let t = o["tipos"].as_array().unwrap().iter().find(|t| t["id"] == opcional).unwrap().clone();
    assert_eq!(t["baralho_id"], r["deck_id"]);
    assert_eq!(o["padrao"]["tipo_id"], opcional);
}

#[test]
fn recusa_nota_vazia_e_cloze_sem_lacuna_e_avisa_duplicada() {
    let pasta = Pasta::nova("checar");
    let mut n = nucleo(&pasta);
    let (basico, cloze) = (tipo(&mut n, 0), tipo(&mut n, 4));
    let e = erro(&mut n, json!({ "m": "nota_adicionar", "tipo_id": basico, "baralho": "R3-P", "campos": ["  ", "x"] }));
    assert!(e.contains("vazio"), "{e}");
    let e = erro(&mut n, json!({ "m": "nota_adicionar", "tipo_id": cloze, "baralho": "R3-P", "campos": ["sem lacuna"] }));
    assert!(e.contains("lacuna"), "{e}");
    assert_eq!(total(&mut n, ""), 0, "nada pode ter sido criado");

    let r = adicionar(&mut n, basico, "R3-P", &["igual", "a"]);
    assert!(r["aviso"].is_null(), "{r}");
    let r = adicionar(&mut n, basico, "R3-P", &["igual", "b"]);
    assert_eq!(r["aviso"], "duplicada", "{r}");
}

#[test]
fn cria_o_tipo_padrao_que_falta_e_o_desfazer_tira_a_nota() {
    let pasta = Pasta::nova("estoque");
    let mut n = nucleo(&pasta);
    let antes = ok(&mut n, json!({ "m": "novo_cartao_opcoes" }))["tipos"].as_array().unwrap().len();
    let r = ok(
        &mut n,
        json!({ "m": "nota_adicionar", "estoque": 4, "baralho": "R3-P", "campos": ["um {{c1::dois}}"], "etiquetas": ["r3 p"] }),
    );
    assert_eq!(r["cartoes"], 1, "{r}");
    let depois = ok(&mut n, json!({ "m": "novo_cartao_opcoes" }))["tipos"].as_array().unwrap().len();
    assert_eq!(depois, antes + 1);
    assert_eq!(total(&mut n, "tag:r3_p"), 1);
    let d = ok(&mut n, json!({ "m": "desfazer" }));
    assert_eq!(d["ok"], true, "{d}");
    assert_eq!(total(&mut n, ""), 0);
}

#[test]
fn excluir_conta_antes_exclui_os_irmaos_e_volta_com_desfazer() {
    let pasta = Pasta::nova("excluir");
    let mut n = nucleo(&pasta);
    let invertido = tipo(&mut n, 1);
    adicionar(&mut n, invertido, "R3-P", &["dog", "cachorro"]);
    adicionar(&mut n, invertido, "R3-P", &["cat", "gato"]);
    let ids = ok(&mut n, json!({ "m": "buscar", "busca": "dog", "so_ids": true }))["ids"].clone();
    assert_eq!(ids.as_array().unwrap().len(), 2);
    let um = json!([ids[0]]);

    // um cartão escolhido leva a nota inteira (e o irmão), como no Anki
    let p = ok(&mut n, json!({ "m": "notas_excluir", "card_ids": um, "previa": true }));
    assert_eq!((p["notas"].as_u64(), p["cartoes"].as_u64()), (Some(1), Some(2)), "{p}");
    assert_eq!(total(&mut n, ""), 4, "a prévia não exclui");
    let r = ok(&mut n, json!({ "m": "notas_excluir", "card_ids": um }));
    assert_eq!((r["notas"].as_u64(), r["cartoes"].as_u64()), (Some(1), Some(2)), "{r}");
    assert_eq!(total(&mut n, ""), 2);
    ok(&mut n, json!({ "m": "desfazer" }));
    assert_eq!(total(&mut n, ""), 4);
    assert_eq!(total(&mut n, "dog"), 2);
}

#[test]
fn muda_de_baralho_suspende_reativa_e_etiqueta_em_lote() {
    let pasta = Pasta::nova("lote");
    let mut n = nucleo(&pasta);
    let basico = tipo(&mut n, 0);
    let mut notas = Vec::new();
    for i in 0..3 {
        notas.push(adicionar(&mut n, basico, "R3-P", &[&format!("frente {i}"), "verso"])["note_id"].clone());
    }
    let cartoes = ok(&mut n, json!({ "m": "buscar", "busca": "\"deck:R3-P\"", "so_ids": true }))["ids"].clone();

    // mudar de baralho pelo nome cria o baralho, e o desfazer devolve
    let r = ok(&mut n, json!({ "m": "cartoes_baralho", "card_ids": cartoes, "baralho": "R3-P::Destino" }));
    assert_eq!(r["cartoes"], 3, "{r}");
    assert_eq!(total(&mut n, "\"deck:R3-P::Destino\""), 3);
    ok(&mut n, json!({ "m": "desfazer" }));
    assert_eq!(total(&mut n, "\"deck:R3-P::Destino\""), 0);
    // por id do baralho, a partir das notas
    let destino = r["deck_id"].as_i64().unwrap();
    ok(&mut n, json!({ "m": "cartoes_baralho", "note_ids": [notas[0]], "deck_id": destino }));
    assert_eq!(total(&mut n, "\"deck:R3-P::Destino\""), 1);

    // suspender e reativar, pelas notas
    let r = ok(&mut n, json!({ "m": "cartoes_suspender", "note_ids": [notas[1], notas[2]] }));
    assert_eq!(r["cartoes"], 2, "{r}");
    assert_eq!(total(&mut n, "is:suspended"), 2);
    ok(&mut n, json!({ "m": "cartoes_reativar", "card_ids": cartoes }));
    assert_eq!(total(&mut n, "is:suspended"), 0);
    ok(&mut n, json!({ "m": "desfazer" }));
    assert_eq!(total(&mut n, "is:suspended"), 2, "o reativar volta com o desfazer");

    // pôr e tirar etiqueta, pelos cartões
    let r = ok(&mut n, json!({ "m": "notas_etiquetas", "card_ids": cartoes, "por": ["r3 lote", "outra"] }));
    assert_eq!(r["notas"], 3, "{r}");
    assert_eq!(total(&mut n, "tag:r3_lote tag:outra"), 3);
    ok(&mut n, json!({ "m": "notas_etiquetas", "note_ids": [notas[0]], "tirar": ["outra"] }));
    assert_eq!(total(&mut n, "tag:outra"), 2);
    ok(&mut n, json!({ "m": "desfazer" }));
    assert_eq!(total(&mut n, "tag:outra"), 3);
}

#[test]
fn busca_pagina_com_inicio_e_devolve_todos_os_ids() {
    let pasta = Pasta::nova("paginar");
    let mut n = nucleo(&pasta);
    let basico = tipo(&mut n, 0);
    for i in 0..7 {
        adicionar(&mut n, basico, "R3-P", &[&format!("item {i}"), "v"]);
    }
    let p1 = ok(&mut n, json!({ "m": "buscar", "busca": "item", "limite": 3 }));
    let p3 = ok(&mut n, json!({ "m": "buscar", "busca": "item", "limite": 3, "inicio": 6 }));
    assert_eq!(p1["total"], 7);
    assert_eq!(p1["itens"].as_array().unwrap().len(), 3);
    assert_eq!(p3["itens"].as_array().unwrap().len(), 1);
    assert_eq!(p3["inicio"], 6);
    let todos = ok(&mut n, json!({ "m": "buscar", "busca": "item", "so_ids": true }));
    let ids = todos["ids"].as_array().unwrap();
    assert_eq!(ids.len(), 7);
    // a mesma ordem das páginas
    assert_eq!(ids[0], p1["itens"][0]["id"]);
    assert_eq!(ids[6], p3["itens"][0]["id"]);
    assert!(todos.get("itens").is_none());
}
