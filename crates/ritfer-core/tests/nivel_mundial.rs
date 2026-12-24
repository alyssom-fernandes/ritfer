// Ritfer: testes dos pedidos da onda 2 do nível mundial, pacote C1: resposta com o próximo cartão,
// desfazer com nome, gestão de baralhos, exportar, tabela, lote, informações, limite de hoje,
// várias notas, planilha, manutenção, tipos de nota, "já sei" e o backup com a prática.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Cada teste usa uma coleção nova numa pasta temporária própria, apagada no fim.

use std::path::PathBuf;
use std::sync::atomic::AtomicU32;
use std::sync::atomic::Ordering;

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
            "ritfer-teste-nm-{nome}-{}-{}",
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

fn achados(n: &mut Nucleo, busca: &str) -> Vec<i64> {
    lista(&ok(n, json!({ "m": "buscar", "busca": busca, "so_ids": true }))["ids"])
}

fn lista(v: &Value) -> Vec<i64> {
    v.as_array().unwrap().iter().map(|x| x.as_i64().unwrap()).collect()
}

/// O id do tipo padrão do Anki `estoque` (0 = frente e verso, 1 = invertido, 4 = lacuna).
fn tipo(n: &mut Nucleo, estoque: i64) -> i64 {
    let o = ok(n, json!({ "m": "novo_cartao_opcoes" }));
    let t = o["tipos"].as_array().unwrap().iter().find(|t| t["estoque"].as_i64() == Some(estoque)).unwrap();
    t["id"].as_i64().unwrap()
}

/// Cria cartões de frente e verso e devolve o id do baralho.
fn encher(n: &mut Nucleo, baralho: &str, quantos: usize) -> i64 {
    let t = tipo(n, 0);
    let mut deck_id = 0;
    for i in 0..quantos {
        let campos = [format!("{baralho} frente {i:03}"), format!("verso {i:03}")];
        deck_id = ok(n, json!({ "m": "nota_adicionar", "baralho": baralho, "tipo_id": t, "campos": campos }))["deck_id"].as_i64().unwrap();
    }
    deck_id
}

/// O nó de um baralho na resposta de `baralhos`.
fn no(v: &Value, id: i64) -> Option<Value> {
    v.as_array()?.iter().find_map(|b| if b["id"] == id { Some(b.clone()) } else { no(&b["filhos"], id) })
}

fn baralho(n: &mut Nucleo, id: i64) -> Value {
    let b = ok(n, json!({ "m": "baralhos" }));
    no(&b["baralhos"], id).unwrap_or_else(|| panic!("sem o baralho {id}: {b}"))
}

fn acao(n: &mut Nucleo) -> Value {
    ok(n, json!({ "m": "desfazer_estado" }))["acao"].clone()
}

fn desfazer(n: &mut Nucleo) -> String {
    let r = ok(n, json!({ "m": "desfazer" }));
    assert_eq!(r["ok"], true, "{r}");
    r["acao"].as_str().unwrap_or("(sem nome)").to_string()
}

// ---------------------------------------------------------------- estudar e desfazer

#[test]
fn responder_ja_traz_o_proximo_cartao() {
    let pasta = Pasta::nova("proximo");
    let mut n = nucleo(&pasta);
    let did = encher(&mut n, "Estudo", 2);
    ok(&mut n, json!({ "m": "escolher_baralho", "deck_id": did }));
    let f = ok(&mut n, json!({ "m": "fila" }));
    assert!(f["cartao"].get("voltas").is_none(), "as voltas saíram do pedido");
    let primeiro = f["cartao"]["id"].as_i64().unwrap();
    let r = ok(&mut n, json!({ "m": "responder", "card_id": primeiro, "nota": 4, "tempo_ms": 900, "proximo": true }));
    assert!(r["volta_ms"].as_i64().unwrap() > 0);
    let sozinha = ok(&mut n, json!({ "m": "fila" }));
    assert_eq!(r["proximo"], sozinha, "o próximo é o mesmo que a fila devolveria");
    assert_ne!(r["proximo"]["cartao"]["id"], primeiro);
    let segundo = r["proximo"]["cartao"]["id"].clone();
    let r = ok(&mut n, json!({ "m": "responder", "card_id": segundo, "nota": 4, "tempo_ms": 900, "proximo": true }));
    assert!(r["proximo"]["cartao"].is_null() && r["proximo"]["contagens"].is_object(), "{r}");
    // sem pedir, a resposta continua como era
    assert_eq!(desfazer(&mut n), "Responder");
    let r = ok(&mut n, json!({ "m": "responder", "card_id": segundo, "nota": 4, "tempo_ms": 900 }));
    assert!(r.get("proximo").is_none());
}

/// O botão do aviso só desfaz a ação do aviso: com outra por cima, ou já desfeita, não mexe em nada.
#[test]
fn aviso_velho_nao_desfaz_outra_acao() {
    let pasta = Pasta::nova("aviso");
    let mut n = nucleo(&pasta);
    let did = encher(&mut n, "Aviso", 3);
    ok(&mut n, json!({ "m": "escolher_baralho", "deck_id": did }));
    let responder = |n: &mut Nucleo| {
        let c = ok(n, json!({ "m": "fila" }))["cartao"]["id"].clone();
        ok(n, json!({ "m": "responder", "card_id": c, "nota": 4, "tempo_ms": 900 }));
    };
    responder(&mut n);
    let da_primeira = ok(&mut n, json!({ "m": "desfazer_estado" }));
    assert!(da_primeira["passo"].is_u64(), "{da_primeira}");
    // escolher um baralho entra por cima na pilha, mas a ação da pessoa continua sendo a mesma
    let outro = encher_sem_passo(&mut n, did);
    assert_eq!(ok(&mut n, json!({ "m": "desfazer_estado" })), da_primeira, "a escolha do baralho {outro} não conta");
    responder(&mut n);
    let r = ok(&mut n, json!({ "m": "desfazer", "passo": da_primeira["passo"] }));
    assert_eq!((&r["ok"], &r["motivo"]), (&json!(false), &json!("outra")), "{r}");
    assert_eq!(acao(&mut n), "Responder", "nada foi desfeito");
    let da_segunda = ok(&mut n, json!({ "m": "desfazer_estado" }));
    assert_ne!(da_segunda["passo"], da_primeira["passo"]);
    assert_eq!(ok(&mut n, json!({ "m": "desfazer", "passo": da_segunda["passo"] }))["ok"], true);
    assert_eq!(ok(&mut n, json!({ "m": "desfazer", "passo": da_segunda["passo"] }))["motivo"], "outra", "duas vezes não");
    assert_eq!(ok(&mut n, json!({ "m": "desfazer", "passo": da_primeira["passo"] }))["ok"], true, "a primeira voltou a ser a última");
}

/// Escolhe outro baralho e volta: passos internos do app.
fn encher_sem_passo(n: &mut Nucleo, did: i64) -> i64 {
    ok(n, json!({ "m": "escolher_baralho", "deck_id": 1 }));
    ok(n, json!({ "m": "escolher_baralho", "deck_id": did }));
    1
}

#[test]
fn preferencia_nao_limpa_o_desfazer() {
    let pasta = Pasta::nova("preferencia");
    let mut n = nucleo(&pasta);
    let did = encher(&mut n, "A", 2);
    ok(&mut n, json!({ "m": "escolher_baralho", "deck_id": did }));
    let c = ok(&mut n, json!({ "m": "fila" }))["cartao"]["id"].clone();
    ok(&mut n, json!({ "m": "responder", "card_id": c, "nota": 3, "tempo_ms": 500 }));
    ok(&mut n, json!({ "m": "config_gravar", "chave": "ritfer:teste", "valor": { "x": 1 } }));
    assert_eq!(desfazer(&mut n), "Responder");
    assert_eq!(ok(&mut n, json!({ "m": "config_ler", "chave": "ritfer:teste" }))["valor"]["x"], 1, "a preferência fica");
    assert_eq!(ok(&mut n, json!({ "m": "fila" }))["cartao"]["id"], c);
}

#[test]
fn desfazer_diz_o_nome_de_cada_acao() {
    let pasta = Pasta::nova("nomes");
    let mut n = nucleo(&pasta);
    encher(&mut n, "A", 3);
    let ids = achados(&mut n, "deck:A");
    let casos = [
        (json!({ "m": "cartoes_baralho", "card_ids": ids, "deck_id": 1 }), "Mudar de baralho"),
        (json!({ "m": "cartoes_suspender", "card_ids": ids }), "Suspender cartões"),
        (json!({ "m": "lote", "card_ids": ids, "acao": "enterrar" }), "Adiar cartões"),
        (json!({ "m": "lote", "card_ids": ids, "acao": "bandeira", "bandeira": 3 }), "Mudar a bandeira"),
        (json!({ "m": "lote", "card_ids": ids, "acao": "vencimento", "dias": "3" }), "Mudar a data"),
        (json!({ "m": "lote", "card_ids": ids, "acao": "zerar" }), "Zerar cartões"),
        (json!({ "m": "notas_etiquetas", "card_ids": ids, "por": ["x"], "tirar": ["y"] }), "Mudar etiquetas"),
        (json!({ "m": "substituir", "procurar": "frente", "trocar": "lado" }), "Substituir texto"),
        (json!({ "m": "ordenar_novos", "card_ids": [ids[0], ids[2], ids[1]] }), "Mudar a ordem dos novos"),
        (json!({ "m": "baralho_criar", "nome": "Novo" }), "Criar baralho"),
        (json!({ "m": "notas_excluir", "card_ids": [ids[0]] }), "Excluir cartões"),
        (json!({ "m": "nota_adicionar", "estoque": 0, "baralho": "Outro novo", "campos": ["a", "b"] }), "Criar cartão"),
    ];
    let antes = acao(&mut n);
    for (pedido, nome) in casos {
        ok(&mut n, pedido.clone());
        assert_eq!(acao(&mut n), nome, "{pedido}");
        assert_eq!(desfazer(&mut n), nome, "{pedido}");
        assert_eq!(acao(&mut n), antes, "um passo só: {pedido}");
    }
    assert_eq!(achados(&mut n, "deck:A is:new").len(), 3);
    assert!(erro(&mut n, json!({ "m": "exportar", "busca": "deck:\"Outro novo\"", "formato": "txt" })).contains("não há cartões"));
}

#[test]
fn escolher_baralho_nao_conta_como_acao() {
    let pasta = Pasta::nova("escolha");
    let mut n = nucleo(&pasta);
    let (a, b) = (encher(&mut n, "A", 2), encher(&mut n, "B", 2));
    ok(&mut n, json!({ "m": "escolher_baralho", "deck_id": a }));
    let ids = achados(&mut n, "deck:A");
    ok(&mut n, json!({ "m": "cartoes_suspender", "card_ids": ids }));
    ok(&mut n, json!({ "m": "escolher_baralho", "deck_id": b }));
    ok(&mut n, json!({ "m": "escolher_baralho", "deck_id": a }));
    ok(&mut n, json!({ "m": "escolher_baralho", "deck_id": b }));
    let desfeito = desfazer(&mut n);
    assert!(achados(&mut n, "is:suspended").is_empty(), "desfez \"{desfeito}\", e os cartões continuam suspensos");
    assert_eq!(desfeito, "Suspender cartões");
    ok(&mut n, json!({ "m": "cartoes_suspender", "card_ids": ids }));
    ok(&mut n, json!({ "m": "escolher_baralho", "deck_id": a }));
    ok(&mut n, json!({ "m": "escolher_baralho", "deck_id": b }));
    assert_eq!(acao(&mut n), "Suspender cartões", "o nome é o da ação, não o da escolha");
    assert_eq!(ok(&mut n, json!({ "m": "baralhos" }))["atual"], b, "o baralho escolhido continua o mesmo");
    // só escolhas na pilha: nada para desfazer
    while acao(&mut n) != Value::Null {
        desfazer(&mut n);
    }
    assert_eq!(ok(&mut n, json!({ "m": "desfazer" }))["ok"], false);
}

// ---------------------------------------------------------------- baralhos

#[test]
fn renomear_mover_e_excluir_baralhos() {
    let pasta = Pasta::nova("baralhos");
    let mut n = nucleo(&pasta);
    let filho = encher(&mut n, "Anatomia::Ossos", 2);
    let outro = encher(&mut n, "Biologia", 1);
    let r = ok(&mut n, json!({ "m": "baralho_renomear", "deck_id": filho, "nome": " Esqueleto " }));
    assert_eq!(r["nome"], "Anatomia::Esqueleto");
    assert!(erro(&mut n, json!({ "m": "baralho_renomear", "deck_id": filho, "nome": "a::b" })).contains("::"));
    assert!(erro(&mut n, json!({ "m": "baralho_renomear", "deck_id": filho, "nome": " " })).contains("nome"));
    assert_eq!(desfazer(&mut n), "Renomear baralho");

    let r = ok(&mut n, json!({ "m": "baralho_mover", "deck_ids": [outro], "pai_id": filho }));
    assert_eq!(r["baralhos"], 1);
    assert_eq!(achados(&mut n, "deck:Anatomia::Ossos::Biologia").len(), 1);
    assert!(erro(&mut n, json!({ "m": "baralho_mover", "deck_ids": [filho], "pai_id": outro })).contains("dentro dele"));
    assert_eq!(desfazer(&mut n), "Mover baralho");
    ok(&mut n, json!({ "m": "baralho_mover", "deck_ids": [filho], "pai_id": null }));
    assert_eq!(achados(&mut n, "deck:Ossos").len(), 2);
    desfazer(&mut n);

    let pai = ok(&mut n, json!({ "m": "baralho_criar", "nome": "Anatomia" }))["id"].clone();
    let previa = ok(&mut n, json!({ "m": "baralho_excluir", "deck_ids": [pai], "previa": true }));
    assert_eq!((&previa["cartoes"], &previa["baralhos"]), (&json!(2), &json!(2)));
    assert_eq!(achados(&mut n, "").len(), 3, "a prévia não exclui");
    let r = ok(&mut n, json!({ "m": "baralho_excluir", "deck_ids": [pai] }));
    assert_eq!((&r["cartoes"], &r["baralhos"]), (&json!(2), &json!(2)));
    assert_eq!(achados(&mut n, "").len(), 1);
    assert_eq!(desfazer(&mut n), "Excluir baralho");
    assert_eq!(achados(&mut n, "").len(), 3);
    assert!(erro(&mut n, json!({ "m": "baralho_excluir", "deck_ids": [1] })).contains("padrão"));
}

#[test]
fn exportar_o_baralho_e_o_texto() {
    let pasta = Pasta::nova("exportar");
    let mut n = nucleo(&pasta);
    let did = encher(&mut n, "Fisiologia::Coração", 3);
    encher(&mut n, "Outro", 2);
    let r = ok(&mut n, json!({ "m": "exportar", "baralho": did, "formato": "apkg" }));
    assert_eq!(r["cartoes"], 3);
    let nome = r["nome"].as_str().unwrap().to_string();
    assert!(nome.starts_with("Coracao-") && nome.ends_with(".apkg"), "{nome}");
    let caminho = PathBuf::from(r["caminho"].as_str().unwrap());
    // os bytes que a interface lê são os do arquivo
    let parte = ok(&mut n, json!({ "m": "exportado_ler", "nome": nome, "inicio": 0 }));
    let bytes = base64::engine::general_purpose::STANDARD.decode(parte["dados"].as_str().unwrap()).unwrap();
    assert_eq!(bytes, std::fs::read(&caminho).unwrap());
    assert!(erro(&mut n, json!({ "m": "exportado_ler", "nome": "../x", "inicio": 0 })).contains("não encontrado"));

    // e o arquivo entra noutra coleção com os três cartões
    let outra = Pasta::nova("exportar-volta");
    let mut m = nucleo(&outra);
    ok(&mut m, json!({ "m": "importar_parte", "nome": "x.apkg", "inicio": 0, "dados": parte["dados"] }));
    assert_eq!(ok(&mut m, json!({ "m": "importar_apkg", "nome": "x.apkg" }))["novas"], 3);

    ok(&mut n, json!({ "m": "exportado_apagar", "nome": nome }));
    assert!(!caminho.exists());

    let r = ok(&mut n, json!({ "m": "exportar", "baralho": did, "busca": "001", "formato": "txt" }));
    assert_eq!(r["cartoes"], 1);
    let texto = std::fs::read_to_string(r["caminho"].as_str().unwrap()).unwrap();
    assert!(texto.contains("Fisiologia::Coração frente 001\tverso 001"), "{texto}");
    assert!(!texto.contains("frente 002"));
    ok(&mut n, json!({ "m": "exportado_apagar", "nome": r["nome"] }));
}

/// "Liberar hoje" numa matéria com assuntos dentro solta tudo de uma vez, e um desfazer volta tudo.
#[test]
fn liberar_hoje_alcanca_os_assuntos() {
    let pasta = Pasta::nova("liberar");
    let mut n = nucleo(&pasta);
    encher(&mut n, "Medicina::Ossos", 45);
    encher(&mut n, "Medicina::Ossos::Mão", 30);
    encher(&mut n, "Medicina::Sangue", 25);
    let b = ok(&mut n, json!({ "m": "baralhos" }));
    let mae = b["baralhos"].as_array().unwrap().iter().find(|x| x["nome"] == "Medicina").unwrap()["id"].as_i64().unwrap();
    let novos = |n: &mut Nucleo| (baralho(n, mae)["novos"].as_i64().unwrap(), ok(n, json!({ "m": "limite_hoje", "deck_id": mae }))["novos_segurados"].as_i64().unwrap());
    let (mostra, presos) = novos(&mut n);
    assert!(presos > 0 && mostra + presos == 100, "{mostra} + {presos}");
    let r = ok(&mut n, json!({ "m": "liberar_hoje", "deck_id": mae, "oque": "novos" }));
    assert_eq!((&r["soltos"], &r["segurados"]), (&json!(presos), &json!(0)), "{r}");
    assert_eq!(novos(&mut n), (100, 0));
    assert_eq!(desfazer(&mut n), "Liberar hoje");
    assert_eq!(novos(&mut n), (mostra, presos), "um desfazer só volta tudo");
}

#[test]
fn limite_so_de_hoje_e_quantos_ficam_segurados() {
    let pasta = Pasta::nova("limite");
    let mut n = nucleo(&pasta);
    let did = encher(&mut n, "Muitos", 30);
    // o normal do Anki: 20 novos por dia
    let l = ok(&mut n, json!({ "m": "limite_hoje", "deck_id": did }));
    assert_eq!((&l["novos"], &l["novos_so_hoje"], &l["novos_segurados"]), (&json!(20), &json!(false), &json!(10)), "{l}");
    let b = baralho(&mut n, did);
    assert_eq!((&b["novos"], &b["novos_segurados"], &b["revisoes_seguradas"]), (&json!(20), &json!(10), &json!(0)));
    assert_eq!(ok(&mut n, json!({ "m": "resumo" }))["novos_segurados"], 10);

    let l = ok(&mut n, json!({ "m": "limite_hoje", "deck_id": did, "novos": 25 }));
    assert_eq!((&l["novos"], &l["novos_so_hoje"], &l["novos_segurados"]), (&json!(25), &json!(true), &json!(5)), "{l}");
    assert_eq!(l["revisoes_so_hoje"], false, "o que não veio fica como estava");
    assert_eq!(ok(&mut n, json!({ "m": "opcoes_ler", "deck_id": did }))["novos"], 20, "a opção do baralho não muda");
    assert_eq!(desfazer(&mut n), "Mudar o limite de hoje");
    assert_eq!(baralho(&mut n, did)["novos"], 20);

    ok(&mut n, json!({ "m": "limite_hoje", "deck_id": did, "novos": 25 }));
    let l = ok(&mut n, json!({ "m": "limite_hoje", "deck_id": did, "novos": null }));
    assert_eq!((&l["novos"], &l["novos_so_hoje"]), (&json!(20), &json!(false)));
    // mudar a opção depois não ressuscita o "só hoje" que já não vale
    ok(&mut n, json!({ "m": "opcoes_gravar", "deck_id": did, "novos": 7 }));
    let l = ok(&mut n, json!({ "m": "limite_hoje", "deck_id": did }));
    assert_eq!((&l["novos"], &l["novos_so_hoje"]), (&json!(7), &json!(false)), "{l}");
}

#[test]
fn baralho_do_plano_some_da_lista_e_conta_na_origem() {
    let pasta = Pasta::nova("plano");
    let mut n = nucleo(&pasta);
    let did = encher(&mut n, "Pai::Filho", 6);
    let ids = achados(&mut n, "deck:Pai::Filho");
    let pedido = anki_proto::scheduler::SetDueDateRequest { card_ids: ids[..4].to_vec(), days: "0".into(), config_key: None };
    let _: anki_proto::collection::OpChanges = n.ponte().chamar("BackendSchedulerService", "set_due_date", &pedido).unwrap();
    let antes = ok(&mut n, json!({ "m": "baralhos" }))["baralhos"].clone();
    assert_eq!(no(&antes, did).unwrap()["revisao"], 4);
    let r = ok(&mut n, json!({ "m": "plano_aplicar", "cota": 3 }));
    assert_eq!(r["cartoes"], 3, "{r}");
    let durante = ok(&mut n, json!({ "m": "baralhos" }))["baralhos"].clone();
    assert!(no(&durante, r["deck_id"].as_i64().unwrap()).is_none(), "{durante}");
    for campo in ["novos", "aprendizado", "revisao", "total"] {
        assert_eq!(no(&durante, did).unwrap()[campo], no(&antes, did).unwrap()[campo], "{campo}");
        assert_eq!(durante[0][campo], antes[0][campo], "{campo} do pai");
    }
    assert_eq!(desfazer(&mut n), "Montar o plano");
    assert!(achados(&mut n, "deck:filtered").is_empty());
}

/// Quem respondeu um cartão e saiu do estudo não conseguia mais desfazer: uma consulta do Hoje começava com
/// `with`, e o rslib trata como mudança tudo o que não começa com `select`. Nada do que a tela só lê pode
/// mexer na pilha.
#[test]
fn nada_do_que_a_tela_le_apaga_o_desfazer() {
    let pasta = Pasta::nova("so-leitura");
    let mut n = nucleo(&pasta);
    let did = encher(&mut n, "Leitura", 4);
    ok(&mut n, json!({ "m": "escolher_baralho", "deck_id": did }));
    let primeiro = ok(&mut n, json!({ "m": "fila" }))["cartao"].clone();
    let (card, nota) = (primeiro["id"].as_i64().unwrap(), primeiro["note_id"].as_i64().unwrap());
    ok(&mut n, json!({ "m": "responder", "card_id": card, "nota": 3, "tempo_ms": 900, "proximo": true }));
    let t = tipo(&mut n, 0);
    let antes = ok(&mut n, json!({ "m": "desfazer_estado" }));
    assert_eq!(antes["acao"], "Responder");
    for pedido in [
        json!({ "m": "estado" }),
        json!({ "m": "resumo" }),
        json!({ "m": "baralhos" }),
        json!({ "m": "saude" }),
        json!({ "m": "fila" }),
        json!({ "m": "relatorios" }),
        json!({ "m": "liberar_irmaos" }),
        json!({ "m": "prontos_tem" }),
        json!({ "m": "cartoes_vazios" }),
        json!({ "m": "backups" }),
        json!({ "m": "marcas_ler" }),
        json!({ "m": "novo_cartao_opcoes" }),
        json!({ "m": "tts_tipos" }),
        json!({ "m": "historico", "dias": 30 }),
        json!({ "m": "config_ler", "chave": "ritfer:plano" }),
        json!({ "m": "plano_novos", "cota": 5 }),
        json!({ "m": "notas_estudo", "busca": "" }),
        json!({ "m": "buscar", "busca": "is:new", "limite": 10 }),
        json!({ "m": "buscar", "busca": "", "so_ids": true }),
        json!({ "m": "linhas", "ids": [card], "por": "cartao" }),
        json!({ "m": "cartao_info", "card_id": card }),
        json!({ "m": "nota_ler", "card_id": card }),
        json!({ "m": "notas_excluir", "note_ids": [nota], "previa": true }),
        json!({ "m": "opcoes_ler", "deck_id": did }),
        json!({ "m": "limite_hoje", "deck_id": did }),
        json!({ "m": "prova_ritmo", "deck_id": did }),
        json!({ "m": "prova_contas", "deck_id": did, "dias": 9, "desde": 7 }),
        json!({ "m": "tipo_ler", "tipo_id": t }),
        // sem histórico bastante ela responde com erro, e nem assim pode mexer na pilha
        json!({ "m": "calibracao", "busca": "" }),
    ] {
        let r = n.atender(&pedido);
        assert!(r.is_ok() || pedido["m"] == "calibracao", "{pedido}: {r:?}");
        let depois = ok(&mut n, json!({ "m": "desfazer_estado" }));
        assert_eq!((&depois["acao"], &depois["passo"]), (&antes["acao"], &antes["passo"]), "depois de {pedido}");
    }
    assert_eq!(desfazer(&mut n), "Responder");
}

/// Copiar um tipo é o jeito de mexer sem estragar o que já se usa; a cópia nasce sem cartões e sincroniza sem
/// pergunta. Um tipo em uso não sai, e um vazio só com a sincronização completa aceita.
#[test]
fn copia_um_tipo_e_so_exclui_o_que_ninguem_usa() {
    let pasta = Pasta::nova("tipo-copia");
    let mut n = nucleo(&pasta);
    encher(&mut n, "Tipos", 1);
    let id = tipo(&mut n, 0);
    let antes = (ok(&mut n, json!({ "m": "tipo_ler", "tipo_id": id })), esquema(&n));
    let r = ok(&mut n, json!({ "m": "tipo_copiar", "tipo_id": id, "nome": " Meu tipo " }));
    let copia = &r["tipo"];
    assert_eq!((&copia["nome"], &copia["notas"]), (&json!("Meu tipo"), &json!(0)));
    for igual in ["campos", "modelos", "css", "cloze"] {
        assert_eq!(copia[igual], antes.0[igual], "{igual}");
    }
    assert_ne!(copia["id"], json!(id));
    assert_eq!(esquema(&n), antes.1);
    let lista = ok(&mut n, json!({ "m": "tipos_ler" }))["tipos"].clone();
    let uso = |t: i64| lista.as_array().unwrap().iter().find(|x| x["id"] == t).map(|x| (x["cartoes"].clone(), x["campos"].clone())).unwrap();
    assert_eq!((uso(id), uso(copia["id"].as_i64().unwrap())), ((json!(1), json!(2)), (json!(0), json!(2))));
    assert!(erro(&mut n, json!({ "m": "tipo_copiar", "tipo_id": id, "nome": " " })).contains("nome"));

    assert!(erro(&mut n, json!({ "m": "tipo_excluir", "tipo_id": id, "aceita_completa": true })).contains("cartões"));
    let pede = ok(&mut n, json!({ "m": "tipo_excluir", "tipo_id": copia["id"] }));
    assert_eq!((&pede["ok"], &pede["pede_completa"]), (&json!(false), &json!(true)));
    assert_eq!(ok(&mut n, json!({ "m": "tipo_excluir", "tipo_id": copia["id"], "aceita_completa": true }))["ok"], true);
    assert!(n.atender(&json!({ "m": "tipo_ler", "tipo_id": copia["id"] })).is_err());
    assert_eq!(desfazer(&mut n), "Excluir tipo de cartão");
    assert_eq!(ok(&mut n, json!({ "m": "tipo_ler", "tipo_id": copia["id"] }))["nome"], "Meu tipo");
}

/// O Anki grava "última revisão em 1970" ao mostrar um cartão nunca respondido: o banco acusava um conserto (que
/// obriga a sincronizar tudo de novo) e, com o FSRS, o próximo intervalo saía de quem estava parado há 57 anos.
#[test]
fn olhar_um_cartao_nao_muda_o_cartao() {
    let pasta = Pasta::nova("olhar");
    let mut n = nucleo(&pasta);
    encher(&mut n, "Olhar", 2);
    let ids = achados(&mut n, "deck:Olhar");
    ok(&mut n, json!({ "m": "lote", "card_ids": [ids[0]], "acao": "vencimento", "dias": "3" }));
    let dados = |n: &Nucleo| n.ponte().consultar("select id, data, mod, usn from cards order by id", json!([])).unwrap();
    let antes = (dados(&n), acao(&mut n));
    for id in &ids {
        let i = ok(&mut n, json!({ "m": "cartao_info", "card_id": id }));
        assert_eq!(i["baralho"], "Olhar");
    }
    assert_eq!((dados(&n), acao(&mut n)), antes);
    assert_eq!(ok(&mut n, json!({ "m": "verificar_banco" }))["problemas"], json!([]));
}

/// O Hoje dizia 133 e, montado o plano, 153: os atrasados emprestados deixavam de ocupar o limite de
/// revisões, e os novos que eles seguravam voltavam a caber. O previsto tem de ser o que aparece.
#[test]
fn os_novos_previstos_sao_os_que_o_plano_solta() {
    let pasta = Pasta::nova("plano-novos");
    let mut n = nucleo(&pasta);
    let (a, b) = (encher(&mut n, "Pai::A", 12), encher(&mut n, "Pai::B", 9));
    let outro = encher(&mut n, "Outro", 10);
    let topo = ok(&mut n, json!({ "m": "baralhos" }))["baralhos"].clone();
    let pai = topo.as_array().unwrap().iter().find(|x| no(&x["filhos"], a).is_some()).unwrap()["id"].as_i64().unwrap();
    // metade de cada um vencida, cada cartão com a sua chance de lembrar (é a ordem do plano); o resto é novo
    let fsrs = anki_proto::config::SetConfigJsonRequest { key: "fsrs".into(), value_json: b"true".to_vec(), undoable: false };
    let _: anki_proto::collection::OpChanges = n.ponte().chamar("BackendConfigService", "set_config_json", &fsrs).unwrap();
    let agora = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_secs();
    for (k, (did, quantos)) in [("Pai::A", 7), ("Pai::B", 5), ("Outro", 6)].into_iter().enumerate() {
        let ids = achados(&mut n, &format!("deck:{did}"));
        let pedido = anki_proto::scheduler::SetDueDateRequest { card_ids: ids[..quantos].to_vec(), days: "0".into(), config_key: None };
        let _: anki_proto::collection::OpChanges = n.ponte().chamar("BackendSchedulerService", "set_due_date", &pedido).unwrap();
        for (i, id) in ids[..quantos].iter().enumerate() {
            // revisto há dez dias: numa coleção criada hoje, sem isto todos empatam e o Anki sorteia
            let memoria = json!({ "s": 3.0 + (i * 3 + k) as f64, "d": 5.0, "lrt": agora - 864_000 }).to_string();
            n.ponte().consultar("update cards set ivl = 10, data = ? where id = ?", json!([memoria, id])).unwrap();
        }
    }
    let novos = |lista: &Value| -> Vec<(i64, i64)> {
        let mut l: Vec<_> = lista.as_array().unwrap().iter().map(|x| (x["id"].as_i64().unwrap(), x["novos"].as_i64().unwrap())).collect();
        l.sort();
        l
    };
    let mut mudou = 0;
    for (limite_a, limite_pai, limite_outro) in [(9, 13, 7), (7, 200, 6), (200, 12, 200), (3, 9, 8)] {
        for (did, revisoes) in [(a, limite_a), (pai, limite_pai), (outro, limite_outro)] {
            ok(&mut n, json!({ "m": "limite_hoje", "deck_id": did, "revisoes": revisoes }));
        }
        ok(&mut n, json!({ "m": "limite_hoje", "deck_id": b, "novos": 2 }));
        let antes = novos(&ok(&mut n, json!({ "m": "baralhos" }))["baralhos"]);
        for cota in [1, 4, 9, 13, 18] {
            let previsto = novos(&ok(&mut n, json!({ "m": "plano_novos", "cota": cota }))["baralhos"]);
            let r = ok(&mut n, json!({ "m": "plano_aplicar", "cota": cota }));
            assert_eq!(r["cartoes"], cota, "{r}");
            let medido = novos(&ok(&mut n, json!({ "m": "baralhos" }))["baralhos"]);
            assert_eq!(previsto, medido, "cota {cota}, limites {limite_a} {limite_pai} {limite_outro}");
            // com o plano já montado, a conta é a mesma: ele se refaz do zero
            assert_eq!(novos(&ok(&mut n, json!({ "m": "plano_novos", "cota": cota }))["baralhos"]), medido, "remontado, cota {cota}");
            mudou += (medido != antes) as i32;
            assert_eq!(desfazer(&mut n), "Montar o plano");
        }
    }
    assert!(mudou >= 6, "o teste precisa de casos em que o plano solta novos: {mudou}");
}

// ---------------------------------------------------------------- a tabela

#[test]
fn busca_na_ordem_pedida() {
    let pasta = Pasta::nova("ordem");
    let mut n = nucleo(&pasta);
    let t = tipo(&mut n, 0);
    let notas = json!([{ "campos": ["b", "3"] }, { "campos": ["c", "1"] }, { "campos": ["a", "2"] }]);
    ok(&mut n, json!({ "m": "notas_criar", "baralho": "O", "tipo_id": t, "notas": notas }));
    let mut frentes = |ordem: Value| -> String {
        let mut p = json!({ "m": "buscar", "busca": "" });
        p.as_object_mut().unwrap().extend(ordem.as_object().unwrap().clone());
        let r = ok(&mut n, p);
        r["itens"].as_array().unwrap().iter().map(|i| i["pergunta"].as_str().unwrap()).collect()
    };
    assert_eq!(frentes(json!({})), "acb", "sem ordem, os mais novos primeiro");
    assert_eq!(frentes(json!({ "coluna": "criado" })), "bca");
    assert_eq!(frentes(json!({ "coluna": "frente" })), "abc");
    assert_eq!(frentes(json!({ "coluna": "frente", "inversa": true })), "cba");
    assert_eq!(frentes(json!({ "coluna": "verso" })), "cab");
    assert_eq!(frentes(json!({ "coluna": "verso", "inversa": true })), "bac");
    for coluna in ["modificado", "nota_modificada", "primeiro_campo", "baralho", "tipo", "modelo", "vencimento", "intervalo",
        "facilidade", "dificuldade", "estabilidade", "lembranca", "lapsos", "revisoes", "etiquetas", "posicao"]
    {
        assert_eq!(frentes(json!({ "coluna": coluna })).len(), 3, "{coluna}");
    }
    assert!(erro(&mut n, json!({ "m": "buscar", "busca": "", "coluna": "x" })).contains("coluna"));
}

#[test]
fn linhas_da_tabela_e_acoes_em_lote() {
    let pasta = Pasta::nova("linhas");
    let mut n = nucleo(&pasta);
    let did = encher(&mut n, "T::Sub", 3);
    let mut ids = achados(&mut n, "");
    ids.reverse();
    let r = ok(&mut n, json!({ "m": "linhas", "ids": [ids[1], 12345, ids[0]] }))["linhas"].clone();
    assert_eq!(r.as_array().unwrap().len(), 2, "o id que não existe não vem");
    let l = &r[0];
    assert_eq!((&l["id"], &l["deck_id"], &l["baralho"]), (&json!(ids[1]), &json!(did), &json!("T::Sub")));
    assert_eq!((l["frente"].as_str().unwrap(), l["verso"].as_str().unwrap()), ("T::Sub frente 001", "verso 001"));
    assert_eq!((&l["estado"], &l["ord"], &l["oclusao"], &l["bandeira"]), (&json!("novo"), &json!(0), &json!(false), &json!(0)));
    assert!(l["vencimento"].as_str().unwrap().starts_with("novo, nº ") && l["vence_ms"].is_null() && l["facilidade"].is_null());

    let mut lote = |acao: &str, extra: Value| -> Value {
        let mut p = json!({ "m": "lote", "card_ids": [ids[0]], "acao": acao });
        p.as_object_mut().unwrap().extend(extra.as_object().unwrap().clone());
        assert_eq!(ok(&mut n, p)["cartoes"], 1, "{acao}");
        ok(&mut n, json!({ "m": "linhas", "ids": [ids[0]] }))["linhas"][0].clone()
    };
    assert_eq!(lote("vencimento", json!({ "dias": "3" }))["vencimento"], "em 3 dias");
    let l = lote("vencimento", json!({ "dias": "0" }));
    assert_eq!((&l["vencimento"], &l["estado"]), (&json!("hoje"), &json!("revisao")));
    assert_eq!(lote("bandeira", json!({ "bandeira": 5 }))["bandeira"], 5);
    assert_eq!(lote("enterrar", json!({}))["adiado"], true);
    assert_eq!(lote("suspender", json!({}))["suspenso"], true);
    let l = lote("reativar", json!({}));
    assert_eq!((&l["suspenso"], &l["adiado"]), (&json!(false), &json!(false)));
    assert_eq!(lote("zerar", json!({ "contagens": true }))["estado"], "novo");
    let antes = acao(&mut n);
    assert!(erro(&mut n, json!({ "m": "lote", "card_ids": [ids[0]], "acao": "vencimento", "dias": "x" })).contains("1-7"));
    assert_eq!(acao(&mut n), antes, "o pedido errado não limpa o desfazer");
    // na busca, a bandeira não esconde que o cartão está suspenso
    ok(&mut n, json!({ "m": "lote", "card_ids": [ids[1]], "acao": "bandeira", "bandeira": 2 }));
    ok(&mut n, json!({ "m": "lote", "card_ids": [ids[1]], "acao": "suspender" }));
    let i = ok(&mut n, json!({ "m": "buscar", "busca": format!("cid:{}", ids[1]) }))["itens"][0].clone();
    assert_eq!((&i["estado"], &i["bandeira"]), (&json!("suspenso"), &json!(2)));
    // no modo de notas, o primeiro cartão de cada uma
    let invertido = tipo(&mut n, 1);
    let nota = ok(&mut n, json!({ "m": "nota_adicionar", "tipo_id": invertido, "baralho": "I", "campos": ["ida", "volta"], "etiquetas": ["marked"] }));
    let r = ok(&mut n, json!({ "m": "linhas", "ids": [nota["note_id"]], "por": "nota" }))["linhas"].clone();
    assert_eq!((&r[0]["frente"], &r[0]["ord"], &r[0]["marcado"]), (&json!("ida"), &json!(0), &json!(true)));
}

#[test]
fn informacoes_do_cartao() {
    let pasta = Pasta::nova("info");
    let mut n = nucleo(&pasta);
    let did = encher(&mut n, "Info", 1);
    ok(&mut n, json!({ "m": "escolher_baralho", "deck_id": did }));
    let c = ok(&mut n, json!({ "m": "fila" }))["cartao"]["id"].clone();
    let i = ok(&mut n, json!({ "m": "cartao_info", "card_id": c }));
    assert!(i["posicao"].is_i64() && i["vence_ms"].is_null() && i["primeira_ms"].is_null(), "{i}");
    ok(&mut n, json!({ "m": "responder", "card_id": c, "nota": 4, "tempo_ms": 2000 }));
    let i = ok(&mut n, json!({ "m": "cartao_info", "card_id": c }));
    assert_eq!((&i["baralho"], &i["baralho_origem"], &i["revisoes"]), (&json!("Info"), &Value::Null, &json!(1)), "{i}");
    let h = i["historico"].as_array().unwrap();
    assert_eq!((h.len(), &h[0]["tipo"], &h[0]["nota"], &h[0]["tempo_s"]), (1, &json!("aprender"), &json!(4), &json!(2.0)));
    assert!(i["vence_ms"].as_i64().unwrap() > i["ultima_ms"].as_i64().unwrap());
}

// ---------------------------------------------------------------- criar, repetidas, substituir

#[test]
fn varias_notas_de_uma_vez() {
    let pasta = Pasta::nova("varias");
    let mut n = nucleo(&pasta);
    let t = tipo(&mut n, 0);
    let notas = json!([
        { "campos": ["um", "1"], "etiquetas": ["duas palavras"] }, { "campos": ["  ", "vazia"] },
        { "campos": ["<b>um</b>", "repetida"] }, { "campos": ["dois", "2"] }
    ]);
    let r = ok(&mut n, json!({ "m": "notas_criar", "baralho": "V", "tipo_id": t, "notas": notas, "pular_repetidas": true }));
    assert_eq!((&r["criadas"], &r["cartoes"]), (&json!(2), &json!(2)), "{r}");
    assert_eq!((lista(&r["recusadas"]), lista(&r["repetidas"])), (vec![1], vec![2]));
    assert_eq!(achados(&mut n, "tag:duas_palavras").len(), 1);
    let guids: std::collections::HashSet<i64> = lista(&r["note_ids"]).into_iter().collect();
    assert_eq!(guids.len(), 2);
    assert_eq!(lista(&ok(&mut n, json!({ "m": "nota_repetida", "tipo_id": t, "campo": "<i>dois</i>" }))["ids"]), vec![r["note_ids"][1].as_i64().unwrap()]);
    assert!(lista(&ok(&mut n, json!({ "m": "nota_repetida", "tipo_id": t, "campo": "três" }))["ids"]).is_empty());
    assert_eq!(desfazer(&mut n), "Criar cartões");
    assert!(achados(&mut n, "").is_empty());
    assert_eq!(acao(&mut n), Value::Null, "o baralho criado junto voltou no mesmo passo");

    // sem pular, a repetida entra; e a lacuna sem lacuna fica de fora
    let r = ok(&mut n, json!({ "m": "notas_criar", "baralho": "V", "tipo_id": t, "notas": notas }));
    assert_eq!((&r["criadas"], lista(&r["repetidas"])), (&json!(3), vec![2]));
    let r = ok(&mut n, json!({ "m": "notas_criar", "baralho": "V", "estoque": 4, "notas": [{ "campos": ["sem"] }, { "campos": ["{{c1::a}} {{c2::b}}"] }] }));
    assert_eq!((&r["criadas"], &r["cartoes"], lista(&r["recusadas"])), (&json!(1), &json!(2), vec![0]));
}

#[test]
fn substituir_so_no_alvo() {
    let pasta = Pasta::nova("substituir");
    let mut n = nucleo(&pasta);
    encher(&mut n, "S", 3);
    let ids = achados(&mut n, "");
    let r = ok(&mut n, json!({ "m": "substituir", "card_ids": [ids[0]], "procurar": "FRENTE", "trocar": "$1", "campo": "" }));
    assert_eq!(r["notas"], 1);
    assert_eq!(ok(&mut n, json!({ "m": "linhas", "ids": [ids[0]] }))["linhas"][0]["frente"], "S $1 002");
    assert_eq!(ok(&mut n, json!({ "m": "substituir", "card_ids": [], "procurar": "S", "trocar": "x" }))["notas"], 0, "alvo vazio não é a coleção");
    assert_eq!(ok(&mut n, json!({ "m": "substituir", "procurar": "FRENTE", "trocar": "x", "maiusculas": true }))["notas"], 0);
    assert_eq!(ok(&mut n, json!({ "m": "substituir", "procurar": "0+(\\d)", "trocar": "$1", "regex": true }))["notas"], 3);
}

#[test]
fn oclusao_nao_muda_o_baralho_do_estudo() {
    let pasta = Pasta::nova("oclusao");
    let mut n = nucleo(&pasta);
    let did = encher(&mut n, "Estudando", 1);
    ok(&mut n, json!({ "m": "escolher_baralho", "deck_id": did }));
    let png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    let r = ok(&mut n, json!({
        "m": "oclusao_criar", "nome": "x.png", "dados": png, "baralho": "Imagens",
        "mascaras": [{ "left": 0.1, "top": 0.1, "width": 0.2, "height": 0.2, "nome": " Aorta: arco & \"ramo\" " }, { "left": 0.5, "top": 0.5, "width": 0.2, "height": 0.2 }]
    }));
    assert_ne!(r["deck_id"], did);
    assert_eq!(ok(&mut n, json!({ "m": "baralhos" }))["atual"], did);
    let ids = achados(&mut n, "deck:Imagens");
    let l = ok(&mut n, json!({ "m": "linhas", "ids": ids }))["linhas"].clone();
    assert_eq!(l.as_array().unwrap().iter().filter(|x| x["oclusao"] == true).count(), 2);
    // o nome da parte vai escapado no campo, como o editor do Anki grava um texto, e volta inteiro na tabela
    let campo = n.ponte().consultar("select flds from notes where flds like '%image-occlusion%'", json!([])).unwrap();
    assert!(campo[0][0].as_str().unwrap().contains(r#":oi=1:text=Aorta\: arco & "ramo"}}"#), "{campo:?}");
    let mut nomes: Vec<&str> = l.as_array().unwrap().iter().map(|x| x["parte"].as_str().unwrap()).collect();
    nomes.sort_unstable();
    assert_eq!(nomes, ["", r#"Aorta: arco & "ramo""#]);
    assert_eq!(desfazer(&mut n), "Criar cartões de imagem");
    assert_eq!(achados(&mut n, "").len(), 1);
}

#[test]
fn notas_de_estudo_so_as_pedidas() {
    let pasta = Pasta::nova("estudo");
    let mut n = nucleo(&pasta);
    encher(&mut n, "A", 3);
    encher(&mut n, "B", 2);
    let conta = |v: Value| v["notas"].as_array().unwrap().len();
    assert_eq!(conta(ok(&mut n, json!({ "m": "notas_estudo" }))), 5);
    assert_eq!(conta(ok(&mut n, json!({ "m": "notas_estudo", "busca": "deck:B" }))), 2);
    assert_eq!(conta(ok(&mut n, json!({ "m": "notas_estudo", "busca": "deck:nenhum" }))), 0);
    let uma = ok(&mut n, json!({ "m": "notas_estudo" }))["notas"][1].clone();
    let r = ok(&mut n, json!({ "m": "notas_estudo", "note_ids": [uma["note_id"]] }));
    assert_eq!(r["notas"], json!([uma]));
}

// ---------------------------------------------------------------- planilha

fn enviar(n: &mut Nucleo, nome: &str, texto: &str) {
    let dados = base64::engine::general_purpose::STANDARD.encode(texto);
    ok(n, json!({ "m": "importar_parte", "nome": nome, "inicio": 0, "dados": dados }));
}

fn temporario(nome: &str) -> PathBuf {
    std::env::temp_dir().join(format!("ritfer-importar-{nome}"))
}

#[test]
fn planilha_sempre_frente_e_verso() {
    let pasta = Pasta::nova("csv-tipo");
    let mut n = nucleo(&pasta);
    let (basico, cloze) = (tipo(&mut n, 0), tipo(&mut n, 4));
    // o último tipo usado é o de lacuna: o Anki escolheria ele
    ok(&mut n, json!({ "m": "nota_adicionar", "tipo_id": cloze, "baralho": "L", "campos": ["{{c1::x}}"] }));
    let nome = format!("nm-tipo-{}.csv", std::process::id());
    enviar(&mut n, &nome, "Termo,Definição,Função\nFêmur,osso da coxa,sustentar\nRim,órgão,filtrar\n");
    let m = ok(&mut n, json!({ "m": "csv_metadados", "nome": nome }));
    assert_eq!((&m["tipo"]["id"], &m["tipo"]["campos"]), (&json!(basico), &json!([1, 2])), "{m}");
    assert_eq!((&m["coluna_etiquetas"], &m["colunas_sobrando"]), (&json!(0), &json!([3])));
    assert_eq!(m["cabecalho_provavel"], true);
    ok(&mut n, json!({ "m": "importar_descartar", "nome": nome }));

    // o que o arquivo declara continua valendo
    enviar(&mut n, &nome, "#separator:Comma\n#notetype:Cloze\n#tags column:3\n{{c1::a}},b,t\n");
    let cloze_nome = ok(&mut n, json!({ "m": "tipo_ler", "tipo_id": cloze }))["nome"].as_str().unwrap().to_string();
    enviar(&mut n, &nome, &format!("#separator:Comma\n#notetype:{cloze_nome}\n#tags column:3\n{{{{c1::a}}}},b,t\n"));
    let m = ok(&mut n, json!({ "m": "csv_metadados", "nome": nome }));
    assert_eq!((&m["tipo"]["id"], &m["coluna_etiquetas"], &m["colunas_sobrando"]), (&json!(cloze), &json!(3), &json!([])), "{m}");
    ok(&mut n, json!({ "m": "importar_descartar", "nome": nome }));
}

#[test]
fn planilha_preparada_sem_titulo_e_com_colunas_juntas() {
    let pasta = Pasta::nova("csv-preparar");
    let mut n = nucleo(&pasta);
    let nome = format!("nm-preparar-{}.csv", std::process::id());
    let texto = "Termo;Definição;Função;Onde fica\n\"Fêmur; osso\";\"o \"\"maior\"\"\";sustentar;coxa\nRim;órgão;;abdome\n";
    enviar(&mut n, &nome, texto);
    let juntar = json!([{ "campo": "Verso", "colunas": [2, 3, 4], "rotular": true }]);
    let m = ok(&mut n, json!({ "m": "csv_preparar", "nome": nome, "pular_primeira": true, "juntar": juntar }));
    assert_eq!((&m["linhas"], &m["colunas"], &m["tipo"]["campos"]), (&json!(2), &json!(["Termo", "Verso"]), &json!([1, 2])), "{m}");
    assert_eq!((&m["colunas_sobrando"], &m["cabecalho_provavel"]), (&json!([]), &json!(false)));
    assert_eq!(std::fs::read_to_string(temporario(&nome)).unwrap(), texto, "a planilha enviada fica intacta");

    // preparar de novo parte do original, mesmo com o nome da preparada
    let preparada = m["nome"].as_str().unwrap().to_string();
    let m = ok(&mut n, json!({ "m": "csv_preparar", "nome": preparada, "pular_primeira": true }));
    assert_eq!((&m["nome"], &m["colunas_sobrando"]), (&json!(preparada), &json!([3, 4])));
    ok(&mut n, json!({ "m": "csv_preparar", "nome": nome, "pular_primeira": true, "juntar": juntar }));

    let r = ok(&mut n, json!({
        "m": "importar_csv", "nome": preparada, "tipo_id": m["tipo"]["id"], "campos": [1, 2], "baralho_nome": "P", "duplicadas": "duplicar"
    }));
    assert_eq!(r["novas"], 2, "{r}");
    let cid = achados(&mut n, "coxa")[0];
    let nota = ok(&mut n, json!({ "m": "nota_ler", "card_id": cid }));
    assert_eq!(nota["campos"][0]["valor"], "Fêmur; osso");
    assert_eq!(nota["campos"][1]["valor"], "Definição: o &quot;maior&quot;<br>Função: sustentar<br>Onde fica: coxa");
    assert_eq!(achados(&mut n, "deck:P Função").len(), 1, "a parte vazia não entra");
    assert!(!temporario(&nome).exists() && !temporario(&preparada).exists(), "os dois temporários saem");
}

// ---------------------------------------------------------------- manutenção

#[test]
fn verificar_banco_midia_e_cartoes_vazios() {
    let pasta = Pasta::nova("manutencao");
    let mut n = nucleo(&pasta);
    let invertido = tipo(&mut n, 1);
    let nota = ok(&mut n, json!({ "m": "nota_adicionar", "tipo_id": invertido, "baralho": "M", "campos": ["ida", "volta <img src=\"falta.png\">"] }));
    let r = ok(&mut n, json!({ "m": "verificar_banco" }));
    assert!(r["problemas"].is_array() && r["backup"].as_str().unwrap().ends_with("-antes-de-verificar.colpkg"), "{r}");

    let midia = pasta.0.join("colecao").join("collection.media");
    std::fs::write(midia.join("sobra.png"), b"x").unwrap();
    std::fs::write(midia.join("_ritfer-aparelho.jsonl"), b"{}\n").unwrap();
    let m = ok(&mut n, json!({ "m": "verificar_midia" }));
    assert_eq!((&m["faltando"], &m["sem_uso"], &m["tem_lixeira"]), (&json!(["falta.png"]), &json!(["sobra.png"]), &json!(false)), "{m}");
    assert_eq!(m["notas_faltando"], json!([nota["note_id"]]));
    let r = ok(&mut n, json!({ "m": "midia_lixeira", "nomes": ["sobra.png", "_ritfer-aparelho.jsonl", "../x"] }));
    assert_eq!(r["arquivos"], 1, "só o que ninguém usa");
    assert!(!midia.join("sobra.png").exists() && midia.join("_ritfer-aparelho.jsonl").exists());
    ok(&mut n, json!({ "m": "midia_lixeira_restaurar" }));
    assert!(midia.join("sobra.png").exists());
    ok(&mut n, json!({ "m": "midia_lixeira", "nomes": ["sobra.png"] }));
    ok(&mut n, json!({ "m": "midia_lixeira_esvaziar" }));
    assert_eq!(ok(&mut n, json!({ "m": "verificar_midia" }))["tem_lixeira"], false);

    assert_eq!(ok(&mut n, json!({ "m": "cartoes_vazios" }))["cartoes"], 0);
    ok(&mut n, json!({ "m": "nota_gravar", "note_id": nota["note_id"], "campos": ["ida", ""] }));
    let v = ok(&mut n, json!({ "m": "cartoes_vazios" }));
    assert_eq!((&v["cartoes"], &v["notas"][0]["texto"], &v["notas"][0]["apaga_nota"]), (&json!(1), &json!("ida"), &json!(false)), "{v}");
    // pedir todos exclui só o vazio
    let todos = achados(&mut n, "");
    assert_eq!(ok(&mut n, json!({ "m": "cartoes_vazios_excluir", "card_ids": todos }))["cartoes"], 1);
    assert_eq!(desfazer(&mut n), "Excluir cartões vazios");
    assert_eq!(achados(&mut n, "").len(), 2);
}

// ---------------------------------------------------------------- tipos de nota

fn esquema(n: &Nucleo) -> Value {
    n.ponte().consultar("select scm from col", json!([])).unwrap()[0][0].clone()
}

#[test]
fn ler_e_gravar_o_tipo() {
    let pasta = Pasta::nova("tipo");
    let mut n = nucleo(&pasta);
    encher(&mut n, "T", 1);
    let id = tipo(&mut n, 0);
    let t = ok(&mut n, json!({ "m": "tipo_ler", "tipo_id": id }));
    assert_eq!((&t["cloze"], &t["notas"], t["campos"].as_array().unwrap().len()), (&json!(false), &json!(1), 2), "{t}");
    let scm = esquema(&n);

    // nome, CSS, texto do modelo e nome de campo: sem sincronização completa
    let campo0 = t["campos"][0]["nome"].as_str().unwrap().to_string();
    let r = ok(&mut n, json!({
        "m": "tipo_gravar", "tipo_id": id, "nome": "Meu", "css": ".card{color:red}",
        "campos": [{ "ord": 0, "nome": "Pergunta" }, { "ord": 1, "nome": t["campos"][1]["nome"] }],
    }));
    assert_eq!((&r["ok"], &r["pede_completa"], &r["tipo"]["nome"]), (&json!(true), &json!(false), &json!("Meu")), "{r}");
    let frente = r["tipo"]["modelos"][0]["frente"].as_str().unwrap();
    assert!(frente.contains("{{Pergunta}}") && !frente.contains(&campo0), "o modelo acompanha o nome do campo: {frente}");
    assert_eq!(esquema(&n), scm);

    // estrutura: só com a permissão
    let novo = json!([{ "ord": 1, "nome": "Verso" }, { "ord": 0, "nome": "Pergunta" }, { "nome": "Extra" }]);
    let r = ok(&mut n, json!({ "m": "tipo_gravar", "tipo_id": id, "campos": novo }));
    assert_eq!((&r["ok"], &r["pede_completa"]), (&json!(false), &json!(true)));
    assert_eq!((ok(&mut n, json!({ "m": "tipo_ler", "tipo_id": id }))["campos"].as_array().unwrap().len(), esquema(&n)), (2, scm.clone()));
    let r = ok(&mut n, json!({ "m": "tipo_gravar", "tipo_id": id, "campos": novo, "aceita_completa": true }));
    assert_eq!((&r["ok"], &r["tipo"]["campo_ordem"]), (&json!(true), &json!(1)), "{r}");
    assert_ne!(esquema(&n), scm);
    let cid = achados(&mut n, "")[0];
    let nota = ok(&mut n, json!({ "m": "nota_ler", "card_id": cid }));
    let valores: Vec<&str> = nota["campos"].as_array().unwrap().iter().map(|c| c["valor"].as_str().unwrap()).collect();
    assert_eq!(valores, ["verso 000", "T frente 000", ""], "o conteúdo acompanha o campo");
    assert_eq!(desfazer(&mut n), "Mudar tipo de cartão");
    // o campo da ordem por posição na lista nova; e, se ele sai, vale o que ficou
    let troca = json!([{ "ord": 1, "nome": "Verso" }, { "ord": 0, "nome": "Pergunta" }]);
    let r = ok(&mut n, json!({ "m": "tipo_gravar", "tipo_id": id, "campos": troca, "campo_ordem": 0, "aceita_completa": true }));
    assert_eq!((&r["tipo"]["campo_ordem"], &r["tipo"]["campos"][0]["nome"]), (&json!(0), &json!("Verso")));
    let r = ok(&mut n, json!({ "m": "tipo_gravar", "tipo_id": id, "campo_ordem": 0, "aceita_completa": false }));
    assert_eq!(r["pede_completa"], false, "o mesmo campo não é mudança");

    for (ruim, motivo) in [
        (json!([]), "ao menos um"),
        (json!([{ "ord": 0, "nome": "a" }, { "ord": 1, "nome": "A" }]), "dois com o nome"),
        (json!([{ "ord": 0, "nome": "a" }, { "ord": 0, "nome": "b" }]), "repetida"),
    ] {
        assert!(erro(&mut n, json!({ "m": "tipo_gravar", "tipo_id": id, "campos": ruim, "aceita_completa": true })).contains(motivo));
    }
}

#[test]
fn previa_e_troca_de_tipo() {
    let pasta = Pasta::nova("troca");
    let mut n = nucleo(&pasta);
    encher(&mut n, "T", 1);
    let (basico, invertido, cloze) = (tipo(&mut n, 0), tipo(&mut n, 1), tipo(&mut n, 4));
    let nid = ok(&mut n, json!({ "m": "notas_estudo" }))["notas"][0]["note_id"].clone();
    let campos = ok(&mut n, json!({ "m": "tipo_ler", "tipo_id": basico }))["campos"].clone();
    let frente = format!("<i>{{{{{}}}}}</i>", campos[0]["nome"].as_str().unwrap());
    let p = ok(&mut n, json!({ "m": "tipo_previa", "tipo_id": basico, "ord": 0, "frente": frente, "verso": "{{FrontSide}}!", "css": "x", "note_id": nid }));
    assert_eq!((&p["frente"], &p["verso"], &p["css"]), (&json!("<i>T frente 000</i>"), &json!("<i>T frente 000</i>!"), &json!("x")));
    let c = ok(&mut n, json!({ "m": "tipo_ler", "tipo_id": cloze }));
    let m = &c["modelos"][0];
    let p = ok(&mut n, json!({ "m": "tipo_previa", "tipo_id": cloze, "ord": 0, "frente": m["frente"], "verso": m["verso"], "css": "" }));
    assert!(p["frente"].as_str().unwrap().contains("cloze"), "{p}");

    let m = ok(&mut n, json!({ "m": "tipo_troca_ler", "note_ids": [nid], "para": invertido }));
    assert_eq!((&m["campos"], m["modelos"].as_array().unwrap().len()), (&json!([0, 1]), 2), "{m}");
    let cartoes = achados(&mut n, "");
    let pelos_cartoes = ok(&mut n, json!({ "m": "tipo_troca_ler", "card_ids": cartoes, "para": invertido }));
    assert_eq!((&pelos_cartoes["de"], &pelos_cartoes["campos"]), (&m["de"], &m["campos"]));
    assert!(erro(&mut n, json!({ "m": "tipo_trocar", "note_ids": [nid], "para": invertido, "campos": [0], "modelos": [0, -1] })).contains("mapa"));
    let r = ok(&mut n, json!({ "m": "tipo_trocar", "note_ids": [nid], "para": invertido, "campos": [1, 0], "modelos": [0, -1] }));
    assert_eq!(r["notas"], 1);
    let nota = ok(&mut n, json!({ "m": "nota_ler", "note_id": nid }));
    assert_eq!((&nota["campos"][0]["valor"], &nota["cartoes"]), (&json!("verso 000"), &json!(2)));
    assert_eq!(desfazer(&mut n), "Trocar o tipo");
}

// ---------------------------------------------------------------- backup com a prática

#[test]
fn backup_leva_a_pratica_ao_lado() {
    let pasta = Pasta::nova("pratica");
    let mut n = nucleo(&pasta);
    encher(&mut n, "A", 1);
    let sem = ok(&mut n, json!({ "m": "backup_criar" }));
    assert_eq!(sem["pratica"], false);
    let pratica = r#"{"formato":"ritfer-pratica","eventos":[1]}"#;
    let com = ok(&mut n, json!({ "m": "backup_criar", "pratica": pratica }));
    let itens = ok(&mut n, json!({ "m": "backups" }))["itens"].clone();
    assert_eq!(itens.as_array().unwrap().len(), 2, "o arquivo da prática não vira um backup: {itens}");
    assert_eq!((&itens[0]["pratica"], &itens[1]["pratica"]), (&json!(true), &json!(false)));
    assert_eq!(ok(&mut n, json!({ "m": "backup_pratica_ler", "nome": com["nome"] }))["dados"], pratica);
    assert_eq!(ok(&mut n, json!({ "m": "backup_pratica_ler", "nome": sem["nome"] }))["dados"], Value::Null);
    ok(&mut n, json!({ "m": "backup_restaurar", "nome": com["nome"], "pratica": pratica }));
    let itens = ok(&mut n, json!({ "m": "backups" }))["itens"].clone();
    assert_eq!(itens[0]["pratica"], true, "o backup de antes de restaurar também leva");
    ok(&mut n, json!({ "m": "backup_apagar", "nome": com["nome"] }));
    let sobras = std::fs::read_dir(pasta.0.join("app").join("backups")).unwrap().flatten();
    assert_eq!(sobras.filter(|e| e.file_name().to_string_lossy().ends_with(".pratica.json")).count(), 1);
}

// ---------------------------------------------------------------- a prova com data (prova.rs)

/// Marca a data dos cartões: `dias` como o Anki escreve ("0", "5", "-3").
fn marcar(n: &mut Nucleo, ids: &[i64], dias: &str) {
    let pedido = anki_proto::scheduler::SetDueDateRequest { card_ids: ids.to_vec(), days: dias.into(), config_key: None };
    let _: anki_proto::collection::OpChanges = n.ponte().chamar("BackendSchedulerService", "set_due_date", &pedido).unwrap();
}

/// (tipo, fila, data, intervalo, baralho) de cada cartão, na ordem do id: o que o agendamento guarda.
fn agendamento(n: &mut Nucleo) -> Value {
    json!(n.ponte().consultar("select id, type, queue, due, ivl, factor, reps, lapses, did, odid, data from cards order by id", json!([])).unwrap())
}

#[test]
fn a_revisao_final_passa_por_tudo_sem_mudar_nenhuma_data() {
    let pasta = Pasta::nova("prova");
    let mut n = nucleo(&pasta);
    let did = encher(&mut n, "Direito::Poderes", 6);
    let pai = ok(&mut n, json!({ "m": "baralhos" }))["baralhos"][0]["id"].as_i64().unwrap();
    let ids = achados(&mut n, "deck:Direito");
    marcar(&mut n, &ids[..2], "30");
    marcar(&mut n, &ids[2..4], "3");
    let contas = ok(&mut n, json!({ "m": "prova_contas", "deck_id": pai, "dias": 5, "desde": 1 }));
    assert_eq!((&contas["total"], &contas["novos"], &contas["vistos"]), (&json!(6), &json!(2), &json!(4)), "{contas}");
    assert_eq!((&contas["firmes"], &contas["agenda"]), (&json!(2), &json!([0, 0, 0, 2, 0, 0])), "{contas}");
    // marcar a data não é responder: os quatro ainda faltam
    assert_eq!((&contas["revistos"], &contas["faltam"]), (&json!(0), &json!(4)), "{contas}");

    let antes = agendamento(&mut n);
    let r = ok(&mut n, json!({ "m": "prova_montar", "deck_id": pai, "desde": 1, "cota": 3 }));
    assert_eq!(r["cartoes"], 3, "{r}");
    // o baralho temporário não aparece, e nada some do baralho de origem
    let durante = ok(&mut n, json!({ "m": "baralhos" }))["baralhos"].clone();
    assert!(no(&durante, r["deck_id"].as_i64().unwrap()).is_none(), "{durante}");
    assert_eq!((&no(&durante, did).unwrap()["total"], &no(&durante, did).unwrap()["revisao"]), (&json!(6), &json!(0)), "{durante}");
    for k in 0..3 {
        let f = ok(&mut n, json!({ "m": "fila" }));
        assert_eq!(f["prova"], true, "{f}");
        ok(&mut n, json!({ "m": "responder", "card_id": f["cartao"]["id"], "nota": 3, "ms": 1000 }));
        let _ = k;
    }
    let fim = ok(&mut n, json!({ "m": "fila" }));
    assert!(fim["cartao"].is_null(), "{fim}");
    assert_eq!(ok(&mut n, json!({ "m": "prova_guardar" }))["havia"], true);
    assert!(achados(&mut n, "deck:filtered").is_empty());
    // o FSRS e as datas ficam como estavam; só o número de respostas anda, como na prévia do Anki
    let limpo = |v: &Value| -> Vec<Value> {
        v.as_array().unwrap().iter().map(|l| { let mut l = l.as_array().unwrap().clone(); l.remove(6); json!(l) }).collect()
    };
    assert_eq!(limpo(&agendamento(&mut n)), limpo(&antes));

    // a fatia seguinte só tem o que falta, e depois dela não falta nada
    let contas = ok(&mut n, json!({ "m": "prova_contas", "deck_id": pai, "dias": 5, "desde": 1 }));
    assert_eq!((&contas["revistos"], &contas["faltam"], &contas["hoje"]), (&json!(3), &json!(1), &json!(3)), "{contas}");
    assert_eq!(ok(&mut n, json!({ "m": "prova_montar", "deck_id": pai, "desde": 1, "cota": 9 }))["cartoes"], 1);
    let f = ok(&mut n, json!({ "m": "fila" }));
    ok(&mut n, json!({ "m": "responder", "card_id": f["cartao"]["id"], "nota": 3, "ms": 1000 }));
    assert_eq!(ok(&mut n, json!({ "m": "prova_montar", "deck_id": pai, "desde": 1, "cota": 9 }))["cartoes"], 0);
    assert!(achados(&mut n, "deck:filtered").is_empty());
}

#[test]
fn o_que_vence_hoje_fica_para_o_fim_da_revisao_final() {
    let pasta = Pasta::nova("prova-vence-hoje");
    let mut n = nucleo(&pasta);
    let did = encher(&mut n, "Direito", 5);
    let mut ids = achados(&mut n, "deck:Direito");
    ids.sort_unstable();
    marcar(&mut n, &ids[..2], "0");
    marcar(&mut n, &ids[2..], "3");
    let mut fatia = |cota: i64| {
        ok(&mut n, json!({ "m": "prova_montar", "deck_id": did, "desde": 1, "cota": cota }));
        let mut l = achados(&mut n, "deck:filtered");
        l.sort_unstable();
        l
    };
    // o estudo de sempre já mostra os dois de hoje: a fatia pega primeiro os outros três
    assert_eq!(fatia(3), ids[2..].to_vec());
    // sem adiantados que cheguem, entram os de hoje; pedir mais do que há não repete nenhum
    assert_eq!(fatia(4).len(), 4);
    assert_eq!(fatia(9), ids);
}

#[test]
fn a_fatia_some_ao_escolher_outro_baralho_e_ao_reabrir() {
    let pasta = Pasta::nova("prova-some");
    let mut n = nucleo(&pasta);
    let did = encher(&mut n, "Direito", 4);
    let outro = encher(&mut n, "Outro", 1);
    let ids = achados(&mut n, "deck:Direito");
    marcar(&mut n, &ids, "4");
    ok(&mut n, json!({ "m": "prova_montar", "deck_id": did, "desde": 1, "cota": 4 }));
    assert_eq!(achados(&mut n, "deck:filtered").len(), 4);
    ok(&mut n, json!({ "m": "escolher_baralho", "deck_id": outro }));
    assert!(achados(&mut n, "deck:filtered").is_empty());
    ok(&mut n, json!({ "m": "prova_montar", "deck_id": did, "desde": 1, "cota": 4 }));
    ok(&mut n, json!({ "m": "fechar" }));
    n.abrir(&pasta.0.join("colecao").join("collection.anki2")).unwrap();
    assert!(achados(&mut n, "deck:filtered").is_empty(), "o app fechou no meio: os cartões voltam");
}

#[test]
fn desfazer_na_revisao_final_desfaz_a_resposta_e_nao_o_baralho_temporario() {
    let pasta = Pasta::nova("prova-desfazer");
    let mut n = nucleo(&pasta);
    let did = encher(&mut n, "Direito", 3);
    let ids = achados(&mut n, "deck:Direito");
    marcar(&mut n, &ids, "4");
    ok(&mut n, json!({ "m": "prova_montar", "deck_id": did, "desde": 1, "cota": 3 }));
    // antes da primeira resposta, o desfazer não oferece "montar"
    assert_ne!(ok(&mut n, json!({ "m": "desfazer_estado" }))["acao"], "Montar a revisão final");
    let f = ok(&mut n, json!({ "m": "fila" }));
    ok(&mut n, json!({ "m": "responder", "card_id": f["cartao"]["id"], "nota": 3, "ms": 1000 }));
    ok(&mut n, json!({ "m": "prova_guardar" }));
    assert_eq!(ok(&mut n, json!({ "m": "desfazer_estado" }))["acao"], "Responder");
    assert_eq!(desfazer(&mut n), "Responder");
    let contas = ok(&mut n, json!({ "m": "prova_contas", "deck_id": did, "dias": 4, "desde": 1 }));
    assert_eq!(contas["revistos"], 0, "{contas}");
    // a resposta desfeita põe a pessoa de volta na fatia, no mesmo cartão
    let g = ok(&mut n, json!({ "m": "fila" }));
    assert_eq!((&g["prova"], &g["cartao"]["id"]), (&json!(true), &f["cartao"]["id"]), "{g}");
}

#[test]
fn novos_por_dia_da_prova_valem_so_no_baralho_e_voltam() {
    let pasta = Pasta::nova("prova-ritmo");
    let mut n = nucleo(&pasta);
    let did = encher(&mut n, "Direito", 3);
    let outro = encher(&mut n, "Outro", 3);
    let normal = ok(&mut n, json!({ "m": "opcoes_ler", "deck_id": outro }))["novos"].clone();
    let r = ok(&mut n, json!({ "m": "prova_ritmo", "deck_id": did, "novos": 35 }));
    assert_eq!((&r["antes"], &r["novos"]), (&Value::Null, &json!(35)), "{r}");
    assert_eq!(ok(&mut n, json!({ "m": "opcoes_ler", "deck_id": outro }))["novos"], normal, "o outro baralho não muda");
    let r = ok(&mut n, json!({ "m": "prova_ritmo", "deck_id": did, "novos": null }));
    assert_eq!((&r["antes"], &r["novos"]), (&json!(35), &normal), "{r}");
}

// ---------------------------------------------------------------- baralhos prontos (prontos.rs)

/// Um PNG de 1 × 1, em base64.
const PONTO: &str = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

fn pronto(cartoes: Value) -> Value {
    json!({ "m": "baralho_pronto", "id": "teste", "nome": "Teste pronto", "cartoes": cartoes,
        "midia": { "br.png": { "d": PONTO, "c": "Fulano \"F\", CC BY 4.0" }, "osso.png": { "d": PONTO } } })
}

#[test]
fn baralho_pronto_entra_num_passo_e_nao_repete() {
    let pasta = Pasta::nova("pronto");
    let mut n = nucleo(&pasta);
    let tipos = |n: &mut Nucleo| n.ponte().consultar("select count() from notetypes", json!([])).unwrap()[0][0].as_i64().unwrap();
    let antes = tipos(&mut n);
    let mut cartoes = vec![
        json!({ "k": "a", "a": "Um", "tipo": "basico", "frente": "Que país é este?", "verso": "Brasil", "extra": "O maior da América do Sul", "imagem": "br.png" }),
        json!({ "k": "b", "a": "Um", "tipo": "invertido", "frente": "Peru", "verso": "Lima" }),
        json!({ "k": "c", "a": "Dois", "tipo": "digitar", "frente": "Símbolo do sódio", "verso": "Na" }),
        json!({ "k": "d", "a": "Dois", "tipo": "lacuna", "texto": "O prazo é de {{c1::cinco}} dias.", "extra": "Art. 1º" }),
        json!({ "k": "e", "a": "Dois", "tipo": "imagem", "imagem": "osso.png", "cabecalho": "Perna", "mascaras": [{ "x": 0.1, "y": 0.1, "w": 0.2, "h": 0.1, "r": "fêmur" }, { "x": 0.5, "y": 0.5, "w": 0.2, "h": 0.1, "r": "tíbia" }] }),
    ];
    let r = ok(&mut n, pronto(json!(cartoes)));
    // o invertido e as duas partes da imagem dão um cartão a mais cada
    assert_eq!((&r["criadas"], &r["cartoes"], &r["ja_tinha"]), (&json!(5), &json!(7), &json!(0)), "{r}");
    assert_eq!(achados(&mut n, "\"deck:Teste pronto::Um\"").len(), 3);
    assert_eq!(achados(&mut n, "\"deck:Teste pronto::Dois\"").len(), 4);
    let campos = n.ponte().consultar("select flds from notes where guid = 'ritfer:teste:a'", json!([])).unwrap();
    let campos = campos[0][0].as_str().unwrap();
    assert!(campos.contains("ritfer-teste-br") && campos.contains("title=\"Fulano &quot;F&quot;, CC BY 4.0\""), "{campos}");
    assert!(campos.ends_with("Brasil<br><small>O maior da América do Sul</small>"), "{campos}");
    let osso = achados(&mut n, "\"deck:Teste pronto::Dois\" is:new");
    let l = ok(&mut n, json!({ "m": "linhas", "ids": osso }))["linhas"].clone();
    let partes: Vec<&str> = l.as_array().unwrap().iter().filter_map(|x| x["parte"].as_str()).filter(|p| !p.is_empty()).collect();
    assert!(partes.contains(&"fêmur") && partes.contains(&"tíbia"), "{partes:?}");

    // a vitrine sabe que ele já está aqui; uma nota comum não conta
    let tem = ok(&mut n, json!({ "m": "prontos_tem" }))["tem"].clone();
    assert_eq!((&tem["teste"]["notas"], tem.as_object().unwrap().len()), (&json!(5), 1), "{tem}");
    assert!(tem["teste"]["deck_id"].as_i64().unwrap() > 1);

    // de novo: nada se repete, e nenhum tipo de nota nasce outra vez
    let com = tipos(&mut n);
    let r = ok(&mut n, pronto(json!(cartoes)));
    assert_eq!((&r["criadas"], &r["ja_tinha"]), (&json!(0), &json!(5)), "{r}");
    // uma versão com um cartão a mais só traz o que falta
    cartoes.push(json!({ "k": "f", "a": "Um", "tipo": "basico", "frente": "Capital do Chile", "verso": "Santiago" }));
    let r = ok(&mut n, pronto(json!(cartoes)));
    assert_eq!((&r["criadas"], &r["cartoes"], &r["ja_tinha"]), (&json!(1), &json!(1), &json!(5)), "{r}");
    assert_eq!(tipos(&mut n), com);

    // dois passos: o cartão a mais e, antes dele, o baralho inteiro, com os baralhos e os tipos criados
    ok(&mut n, json!({ "m": "desfazer" }));
    assert_eq!(achados(&mut n, "\"deck:Teste pronto\"").len(), 7);
    ok(&mut n, json!({ "m": "desfazer" }));
    assert!(achados(&mut n, "\"deck:Teste pronto\"").is_empty());
    assert_eq!(tipos(&mut n), antes);
}

#[test]
fn baralho_pronto_segue_a_ordem_da_lista_e_os_novos_escolhidos() {
    let pasta = Pasta::nova("pronto-ordem");
    let mut n = nucleo(&pasta);
    let conta = |n: &mut Nucleo| n.ponte().consultar("select count() from deck_config", json!([])).unwrap()[0][0].as_i64().unwrap();
    let antes = conta(&mut n);
    // os assuntos se alternam: em ordem de nome, os dois de "Aves" viriam antes
    let cartoes: Vec<Value> = [("a", "Zebras"), ("b", "Aves"), ("c", "Zebras"), ("d", "Aves")]
        .iter()
        .map(|(k, a)| json!({ "k": k, "a": a, "tipo": "basico", "frente": k, "verso": "sim" }))
        .collect();
    let mut p = pronto(json!(cartoes));
    p["novos"] = json!(3);
    let did = ok(&mut n, p)["deck_id"].clone();
    ok(&mut n, json!({ "m": "escolher_baralho", "deck_id": did }));
    let mut ordem = String::new();
    for _ in 0..3 {
        let id = ok(&mut n, json!({ "m": "fila" }))["cartao"]["id"].clone();
        ordem += n.ponte().consultar("select substr(guid, 14) from notes where id = (select nid from cards where id = ?)", json!([id])).unwrap()[0][0].as_str().unwrap();
        ok(&mut n, json!({ "m": "responder", "card_id": id, "nota": 4, "ms": 1000 }));
    }
    assert_eq!(ordem, "abc");
    assert!(ok(&mut n, json!({ "m": "fila" }))["cartao"].is_null(), "três por dia");
    // outro baralho pronto usa a mesma predefinição; desfeito tudo, ela some junto
    assert_eq!(conta(&mut n), antes + 1);
    for _ in 0..4 {
        ok(&mut n, json!({ "m": "desfazer" }));
    }
    assert_eq!(conta(&mut n), antes);
}

#[test]
fn baralho_pronto_com_erro_nao_deixa_nada_pela_metade() {
    let pasta = Pasta::nova("pronto-erro");
    let mut n = nucleo(&pasta);
    let ruim = json!([{ "k": "a", "a": "Um", "tipo": "basico", "frente": "Certo", "verso": "Sim" }, { "k": "b", "a": "Um", "tipo": "imagem", "imagem": "osso.png", "mascaras": [] }]);
    assert!(erro(&mut n, pronto(ruim)).contains("sem partes"));
    assert!(achados(&mut n, "\"deck:Teste pronto\"").is_empty());
    let nomes = ok(&mut n, json!({ "m": "baralhos" }))["baralhos"].to_string();
    assert!(!nomes.contains("Teste pronto"), "{nomes}");
}

/// O cronômetro e o avanço automático da predefinição, e a bandeira, chegam com o cartão; "=" e "!" levam a nota toda.
#[test]
fn fila_traz_tempo_e_bandeira_e_a_nota_inteira_sai() {
    use anki_proto::deck_config::DeckConfigsForUpdate;
    use anki_proto::deck_config::UpdateDeckConfigsRequest;
    let pasta = Pasta::nova("tempo");
    let mut n = nucleo(&pasta);
    // frente e verso invertido: dois cartões da mesma nota
    let t = tipo(&mut n, 1);
    let r = ok(&mut n, json!({ "m": "nota_adicionar", "baralho": "Tempo", "tipo_id": t, "campos": ["casa", "house"] }));
    let did = r["deck_id"].as_i64().unwrap();
    ok(&mut n, json!({ "m": "escolher_baralho", "deck_id": did }));
    let c = ok(&mut n, json!({ "m": "fila" }))["cartao"].clone();
    // de fábrica: nada aparece e nada anda sozinho
    assert_eq!((&c["tempo"]["mostrar"], &c["tempo"]["pergunta_s"], &c["bandeira"]), (&json!(false), &json!(0.0), &json!(0)));

    let o: DeckConfigsForUpdate = n
        .ponte()
        .chamar("BackendDeckConfigService", "get_deck_configs_for_update", &anki_proto::decks::DeckId { did })
        .unwrap();
    let mut p = o.defaults.clone().unwrap();
    p.name = "Com tempo".into();
    let k = p.config.as_mut().unwrap();
    (k.show_timer, k.stop_timer_on_answer, k.cap_answer_time_to_secs) = (true, true, 45);
    (k.seconds_to_show_question, k.seconds_to_show_answer, k.wait_for_audio) = (6.0, 2.5, true);
    (k.question_action, k.answer_action) = (1, 2);
    let _: anki_proto::collection::OpChanges = n
        .ponte()
        .chamar(
            "BackendDeckConfigService",
            "update_deck_configs",
            &UpdateDeckConfigsRequest {
                target_deck_id: did,
                configs: vec![p],
                removed_config_ids: vec![],
                mode: 0,
                card_state_customizer: o.card_state_customizer,
                limits: o.current_deck.and_then(|d| d.limits),
                new_cards_ignore_review_limit: o.new_cards_ignore_review_limit,
                fsrs: o.fsrs,
                apply_all_parent_limits: o.apply_all_parent_limits,
                fsrs_reschedule: false,
                fsrs_health_check: o.fsrs_health_check,
            },
        )
        .unwrap();
    ok(&mut n, json!({ "m": "bandeira", "card_ids": [c["id"]], "bandeira": 3 }));
    let c = ok(&mut n, json!({ "m": "fila" }))["cartao"].clone();
    assert_eq!(c["bandeira"], 3);
    assert_eq!(
        c["tempo"],
        json!({ "mostrar": true, "parar_na_resposta": true, "teto_s": 45, "pergunta_s": 6.0, "resposta_s": 2.5,
            "na_pergunta": "aviso", "na_resposta": "3", "espera_audio": true })
    );

    // a nota inteira: os dois cartões saem, e um desfazer só traz os dois
    let nota = c["note_id"].clone();
    for (acao, busca) in [("suspender", "is:suspended"), ("adiar", "is:buried")] {
        let r = ok(&mut n, json!({ "m": acao, "card_id": c["id"], "note_id": nota }));
        assert_eq!(r["cartoes"], 2, "{acao}");
        assert_eq!(achados(&mut n, busca).len(), 2, "{acao}");
        ok(&mut n, json!({ "m": "desfazer" }));
        assert_eq!(achados(&mut n, busca).len(), 0, "{acao}");
    }
    // sem a nota, só o cartão
    assert_eq!(ok(&mut n, json!({ "m": "suspender", "card_id": c["id"] }))["cartoes"], 1);
    assert!(erro(&mut n, json!({ "m": "suspender" })).contains("card_id"));
}
