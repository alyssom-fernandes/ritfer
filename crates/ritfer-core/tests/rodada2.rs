// Ritfer: testes do núcleo pedidos na rodada 2 da auditoria r11 (docs/auditoria-r11/09-verificacao.md,
// pacote A): backups (poda, nomes, restauração sem coleção, exportar para o Anki), marcas que a
// sincronização de mídia percebe, o filtrado do plano e a API nova da fila.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Cada teste usa uma coleção nova numa pasta temporária própria, apagada no fim.

use std::path::Path;
use std::path::PathBuf;
use std::sync::atomic::AtomicU32;
use std::sync::atomic::Ordering;

use ritfer_core::Nucleo;
use serde_json::json;
use serde_json::Value;

const DESCRIPTORS: &[u8] = include_bytes!(env!("DESCRIPTORS_BIN"));

/// Uma pasta temporária que se apaga sozinha.
struct Pasta(PathBuf);

impl Pasta {
    fn nova(nome: &str) -> Self {
        static N: AtomicU32 = AtomicU32::new(0);
        let p = std::env::temp_dir().join(format!(
            "ritfer-teste-{nome}-{}-{}",
            std::process::id(),
            N.fetch_add(1, Ordering::SeqCst)
        ));
        let _ = std::fs::remove_dir_all(&p);
        std::fs::create_dir_all(&p).unwrap();
        Pasta(p)
    }
    fn colecao(&self) -> PathBuf {
        self.0.join("colecao").join("collection.anki2")
    }
    fn dados(&self) -> PathBuf {
        self.0.join("app")
    }
}

impl Drop for Pasta {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

fn nucleo(pasta: &Pasta, quantos: usize, teto: Option<u64>) -> Nucleo {
    let mut n = Nucleo::novo(DESCRIPTORS)
        .unwrap()
        .com_pasta_dados(pasta.dados())
        .com_limite_backups(quantos, teto);
    std::fs::create_dir_all(pasta.colecao().parent().unwrap()).unwrap();
    n.abrir(&pasta.colecao()).unwrap();
    n
}

/// Atende um pedido e falha o teste se vier erro.
fn ok(n: &mut Nucleo, pedido: Value) -> Value {
    let r = n.atender(&pedido);
    match r {
        Ok(v) => v,
        Err(e) => panic!("{pedido} falhou: {e:#}"),
    }
}

fn nomes(n: &mut Nucleo) -> Vec<String> {
    ok(n, json!({ "m": "backups" }))["itens"]
        .as_array()
        .unwrap()
        .iter()
        .map(|i| i["nome"].as_str().unwrap().to_string())
        .collect()
}

fn existe_backup(pasta: &Pasta, nome: &str) -> bool {
    pasta.dados().join("backups").join(nome).is_file()
}

#[test]
fn restaurar_o_mais_antigo_com_30_backups() {
    let pasta = Pasta::nova("trinta");
    let mut n = nucleo(&pasta, 30, None);
    for _ in 0..30 {
        ok(&mut n, json!({ "m": "backup_criar" }));
    }
    let lista = nomes(&mut n);
    assert_eq!(lista.len(), 30);
    let mais_antigo = lista.last().unwrap().clone();
    let r = ok(&mut n, json!({ "m": "backup_restaurar", "nome": mais_antigo }));
    assert_eq!(r["ok"], true);
    // a origem da restauração não foi podada, nem durante nem depois
    assert!(existe_backup(&pasta, &mais_antigo), "o backup restaurado sumiu");
    assert!(r["backup_anterior"].as_str().is_some_and(|b| b.ends_with("-antes-de-restaurar.colpkg")));
    assert!(n.aberta());
}

#[test]
fn dois_backups_no_mesmo_segundo_ficam_os_dois() {
    let pasta = Pasta::nova("mesmo-segundo");
    let mut n = nucleo(&pasta, 30, None);
    let a = ok(&mut n, json!({ "m": "backup_criar" }))["nome"].as_str().unwrap().to_string();
    let b = ok(&mut n, json!({ "m": "backup_criar" }))["nome"].as_str().unwrap().to_string();
    let c = ok(&mut n, json!({ "m": "backup_criar" }))["nome"].as_str().unwrap().to_string();
    assert_ne!(a, b);
    assert_ne!(b, c);
    assert_eq!(nomes(&mut n).len(), 3);
    // o motivo continua no fim do nome (a interface o lê dali)
    for nome in [&a, &b, &c] {
        assert!(nome.ends_with("-manual.colpkg"), "{nome}");
    }
    // o mais novo vem primeiro
    assert_eq!(nomes(&mut n)[0], c);
}

#[test]
fn a_poda_respeita_o_limite_e_nao_apaga_a_origem() {
    let pasta = Pasta::nova("poda");
    let mut n = nucleo(&pasta, 3, None);
    for _ in 0..5 {
        ok(&mut n, json!({ "m": "backup_criar" }));
    }
    let lista = nomes(&mut n);
    assert_eq!(lista.len(), 3, "a casca pediu 3: {lista:?}");
    let origem = lista[2].clone();
    ok(&mut n, json!({ "m": "backup_restaurar", "nome": origem }));
    assert!(existe_backup(&pasta, &origem), "a poda apagou a origem da restauração");
    assert_eq!(nomes(&mut n).len(), 4, "o de antes de restaurar entra, e a origem fica");
    // na poda seguinte, a origem já não está protegida
    ok(&mut n, json!({ "m": "backup_criar" }));
    assert_eq!(nomes(&mut n).len(), 3);
}

#[test]
fn o_teto_de_bytes_guarda_so_o_mais_novo() {
    let pasta = Pasta::nova("teto");
    let mut n = nucleo(&pasta, 30, Some(1));
    for _ in 0..3 {
        ok(&mut n, json!({ "m": "backup_criar" }));
    }
    let r = ok(&mut n, json!({ "m": "backups" }));
    assert_eq!(r["itens"].as_array().unwrap().len(), 1, "o mais novo fica, mesmo acima do teto");
    assert_eq!(r["limite"], 30);
    assert_eq!(r["teto_bytes"], 1);
    assert!(r["total_bytes"].as_u64().unwrap() > 0);
}

#[test]
fn apagar_um_backup() {
    let pasta = Pasta::nova("apagar");
    let mut n = nucleo(&pasta, 30, None);
    let nome = ok(&mut n, json!({ "m": "backup_criar" }))["nome"].as_str().unwrap().to_string();
    ok(&mut n, json!({ "m": "backup_apagar", "nome": nome }));
    assert!(nomes(&mut n).is_empty());
    assert!(n.atender(&json!({ "m": "backup_apagar", "nome": "../colecao/collection.anki2" })).is_err());
    assert!(n.atender(&json!({ "m": "backup_apagar", "nome": "nao-existe.colpkg" })).is_err());
}

#[test]
fn exportar_para_o_anki_nao_cria_backup() {
    let pasta = Pasta::nova("exportar");
    let mut n = nucleo(&pasta, 30, None);
    for _ in 0..3 {
        let r = ok(&mut n, json!({ "m": "exportar_anki" }));
        let caminho = PathBuf::from(r["caminho"].as_str().unwrap());
        assert!(caminho.is_file());
        assert_eq!(std::fs::metadata(&caminho).unwrap().len(), r["bytes"].as_u64().unwrap());
        assert!(r["nome"].as_str().unwrap().ends_with(".colpkg"));
        // a casca entrega e apaga
        std::fs::remove_file(&caminho).unwrap();
    }
    assert!(nomes(&mut n).is_empty(), "exportar para o Anki entrou na lista de backups");
    assert!(n.aberta(), "a coleção tem de voltar aberta depois de exportar");
}

#[test]
fn restaurar_sem_colecao_aberta_guarda_a_que_nao_abre() {
    let pasta = Pasta::nova("sem-colecao");
    let nome = {
        let mut n = nucleo(&pasta, 30, None);
        ok(&mut n, json!({ "m": "nota_criar", "baralho": "Teste", "frente": "a", "verso": "b" }));
        let nome = ok(&mut n, json!({ "m": "backup_criar" }))["nome"].as_str().unwrap().to_string();
        n.fechar().unwrap();
        nome
    };
    // a coleção estraga (o que a gravação de momentos diferentes produzia no PWA)
    let lixo = b"isto nao e um banco sqlite".repeat(200);
    std::fs::write(pasta.colecao(), &lixo).unwrap();
    let mut n = Nucleo::novo(DESCRIPTORS).unwrap().com_pasta_dados(pasta.dados());
    assert!(n.abrir(&pasta.colecao()).is_err(), "o lixo abriu como coleção");
    // um -wal de outro momento ao lado (a tentativa de abrir apaga um -wal inválido que já
    // estivesse lá, então ele entra depois): ele também tem de ir para o lado, e não para a restaurada
    let wal = PathBuf::from(format!("{}-wal", pasta.colecao().display()));
    std::fs::write(&wal, b"wal velho").unwrap();
    assert!(!n.aberta());
    // a tela de falha lista e restaura
    assert_eq!(nomes(&mut n), vec![nome.clone()]);
    let r = ok(&mut n, json!({ "m": "backup_restaurar", "nome": nome }));
    assert_eq!(r["aberta"], true);
    assert!(r["backup_anterior"].is_null());
    assert!(n.aberta());
    let cartoes = n.ponte().consultar("select count() from cards", json!([])).unwrap();
    assert_eq!(cartoes[0][0], 1);
    // nada se apagou: o lixo e o wal estão de lado, com outro nome
    let guardada = r["guardada"].as_str().expect("falta o nome da coleção guardada");
    let pasta_col = pasta.colecao().parent().unwrap().to_path_buf();
    assert_eq!(std::fs::read(pasta_col.join(guardada)).unwrap(), lixo);
    let wal_guardado = std::fs::read_dir(&pasta_col)
        .unwrap()
        .flatten()
        .any(|e| e.file_name().to_string_lossy().starts_with("collection.anki2-wal.nao-abriu-"));
    assert!(wal_guardado, "o -wal da coleção que não abre não foi guardado de lado");
}

#[test]
fn marcas_mudam_o_mtime_da_pasta_de_midia() {
    let pasta = Pasta::nova("marcas");
    let mut n = nucleo(&pasta, 30, None);
    let midia = pasta.0.join("colecao").join("collection.media");
    let mtime = |p: &Path| std::fs::metadata(p).unwrap().modified().unwrap();
    ok(&mut n, json!({ "m": "marcas_gravar", "aparelho": "teste-01", "linhas": [{ "t": "conhecida", "lema": "a", "em": 1 }] }));
    let antes = mtime(&midia);
    std::thread::sleep(std::time::Duration::from_millis(30));
    ok(&mut n, json!({ "m": "marcas_gravar", "aparelho": "teste-01", "linhas": [{ "t": "conhecida", "lema": "b", "em": 2 }] }));
    assert_ne!(antes, mtime(&midia), "o Anki só procura mudanças na mídia quando o mtime da pasta muda");
    let linhas = ok(&mut n, json!({ "m": "marcas_ler" }))["linhas"].as_array().unwrap().len();
    assert_eq!(linhas, 2, "uma gravação apagou a anterior");
    // nenhum temporário ficou na pasta de mídia
    let sobras: Vec<_> = std::fs::read_dir(&midia)
        .unwrap()
        .flatten()
        .map(|e| e.file_name().to_string_lossy().to_string())
        .filter(|n| n != "_ritfer-teste-01.jsonl")
        .collect();
    assert!(sobras.is_empty(), "{sobras:?}");
}

#[test]
fn o_plano_nao_apaga_um_baralho_comum_chamado_recuperacao() {
    let pasta = Pasta::nova("recuperacao");
    let mut n = nucleo(&pasta, 30, None);
    let r = ok(&mut n, json!({ "m": "nota_criar", "baralho": "Recuperação", "frente": "a", "verso": "b" }));
    let did = r["deck_id"].as_i64().unwrap();
    let r = ok(&mut n, json!({ "m": "plano_encerrar" }));
    assert_eq!(r["havia"], false);
    let ainda = n.ponte().consultar("select count() from decks where id = ?", json!([did])).unwrap();
    assert_eq!(ainda[0][0], 1, "o baralho comum foi apagado");
    // sem nada vencido, aplicar o plano encerra sem tocar no baralho comum
    let r = ok(&mut n, json!({ "m": "plano_aplicar", "cota": 10 }));
    assert_eq!(r["encerrado"], true);
    let ainda = n.ponte().consultar("select count() from decks where id = ?", json!([did])).unwrap();
    assert_eq!(ainda[0][0], 1);
}

#[test]
fn fila_traz_ord_e_audio_e_reativar_devolve_o_suspenso() {
    let pasta = Pasta::nova("fila");
    let mut n = nucleo(&pasta, 30, None);
    let r = ok(&mut n, json!({ "m": "nota_criar", "baralho": "Teste", "frente": "frente", "verso": "verso" }));
    let deck_id = r["deck_id"].as_i64().unwrap();
    ok(&mut n, json!({ "m": "escolher_baralho", "deck_id": deck_id }));
    let f = ok(&mut n, json!({ "m": "fila" }));
    let cartao = &f["cartao"];
    assert_eq!(cartao["ord"], 0);
    assert_eq!(cartao["audio"], json!({ "tocar_sozinho": true, "repetir_pergunta": true }));
    let id = cartao["id"].as_i64().unwrap();

    ok(&mut n, json!({ "m": "suspender", "card_id": id }));
    assert!(ok(&mut n, json!({ "m": "fila" }))["cartao"].is_null());
    let r = ok(&mut n, json!({ "m": "reativar", "card_ids": [id] }));
    assert_eq!(r["cartoes"], 1);
    assert_eq!(ok(&mut n, json!({ "m": "fila" }))["cartao"]["id"], id);

    ok(&mut n, json!({ "m": "adiar", "card_id": id }));
    assert!(ok(&mut n, json!({ "m": "fila" }))["cartao"].is_null());
    ok(&mut n, json!({ "m": "desenterrar_baralho", "deck_id": deck_id }));
    assert_eq!(ok(&mut n, json!({ "m": "fila" }))["cartao"]["id"], id);
}

#[test]
fn oclusao_recusa_dois_pontos_no_nome() {
    let pasta = Pasta::nova("oclusao");
    let mut n = nucleo(&pasta, 30, None);
    let r = n.atender(&json!({
        "m": "oclusao_criar", "nome": "C:x.png", "dados": "", "baralho": "Teste",
        "mascaras": [{ "left": 0.1, "top": 0.1, "width": 0.2, "height": 0.2 }],
    }));
    assert!(r.unwrap_err().to_string().contains("nome de imagem inválido"));
}

/// Virada, etapa 2: criar baralho vazio, as opções principais e a próxima volta de cada baralho.
#[test]
fn opcoes_do_baralho() {
    let pasta = Pasta::nova("opcoes");
    let mut n = nucleo(&pasta, 30, None);
    let novo = ok(&mut n, json!({ "m": "baralho_criar", "nome": " Viagem::Hotel " }));
    assert_eq!(novo["existia"], false);
    let id = novo["id"].as_i64().unwrap();
    let de_novo = ok(&mut n, json!({ "m": "baralho_criar", "nome": "Viagem::Hotel" }));
    assert_eq!((de_novo["id"].as_i64(), &de_novo["existia"]), (Some(id), &json!(true)));
    let antes = ok(&mut n, json!({ "m": "opcoes_ler", "deck_id": id }));
    assert_eq!(antes["novos"], 20);
    let r = ok(&mut n, json!({ "m": "opcoes_gravar", "deck_id": id, "novos": 7 }));
    assert_eq!(r["novos"], 7);
    assert_eq!(r["revisoes"], antes["revisoes"], "o que não foi pedido não muda");
    assert!(r["retencao"].is_null(), "sem o FSRS não há retenção a escolher");

    // com o FSRS ligado, a retenção é lida, gravada e não mexe no resto; e o FSRS continua ligado
    let _: anki_proto::collection::OpChanges = n
        .ponte()
        .chamar(
            "BackendConfigService",
            "set_config_json",
            &anki_proto::config::SetConfigJsonRequest { key: "fsrs".into(), value_json: b"true".to_vec(), undoable: false },
        )
        .unwrap();
    assert_eq!(ok(&mut n, json!({ "m": "opcoes_ler", "deck_id": id }))["retencao"], 90);
    let r = ok(&mut n, json!({ "m": "opcoes_gravar", "deck_id": id, "retencao": 87 }));
    assert_eq!((&r["retencao"], &r["novos"]), (&json!(87), &json!(7)));
    assert_eq!(ok(&mut n, json!({ "m": "opcoes_ler", "deck_id": id }))["retencao"], 87);
    assert_eq!(ok(&mut n, json!({ "m": "opcoes_gravar", "deck_id": id, "retencao": 10 }))["retencao"], 70, "a faixa do Anki");
    assert!(ok(&mut n, json!({ "m": "baralhos" }))["voltas"].as_object().unwrap().is_empty());

    // com um cartão respondido "Fácil", o baralho dele diz em quantos dias volta
    let c = ok(&mut n, json!({ "m": "nota_criar", "baralho": "Verbos", "frente": "a", "verso": "b" }));
    let did = c["deck_id"].as_i64().unwrap();
    ok(&mut n, json!({ "m": "escolher_baralho", "deck_id": did }));
    let cartao = ok(&mut n, json!({ "m": "fila" }))["cartao"]["id"].as_i64().unwrap();
    ok(&mut n, json!({ "m": "responder", "card_id": cartao, "nota": 4, "tempo_ms": 900 }));
    let voltas = ok(&mut n, json!({ "m": "baralhos" }))["voltas"].clone();
    assert!(voltas[did.to_string()].as_i64().unwrap() > 0, "{voltas}");
}

/// Os dias de descanso viram "mínimo" nos dias leves de todas as predefinições, os outros dias
/// ficam, e nenhum baralho troca de predefinição (o Anki aplica ao alvo a última da lista).
#[test]
fn dias_leves_em_todas_as_predefinicoes() {
    use anki_proto::deck_config::DeckConfigsForUpdate;
    use anki_proto::deck_config::UpdateDeckConfigsRequest;
    let pasta = Pasta::nova("leves");
    let mut n = nucleo(&pasta, 30, None);
    let a = ok(&mut n, json!({ "m": "baralho_criar", "nome": "A" }))["id"].as_i64().unwrap();
    let b = ok(&mut n, json!({ "m": "baralho_criar", "nome": "B" }))["id"].as_i64().unwrap();
    // B ganha uma predefinição própria, "Outra"
    let o: DeckConfigsForUpdate = n
        .ponte()
        .chamar("BackendDeckConfigService", "get_deck_configs_for_update", &anki_proto::decks::DeckId { did: b })
        .unwrap();
    let mut outra = o.defaults.clone().unwrap();
    outra.name = "Outra".into();
    let _: anki_proto::collection::OpChanges = n
        .ponte()
        .chamar(
            "BackendDeckConfigService",
            "update_deck_configs",
            &UpdateDeckConfigsRequest {
                target_deck_id: b,
                configs: vec![outra],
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
    let predef = |n: &mut Nucleo, did: i64| ok(n, json!({ "m": "opcoes_ler", "deck_id": did }))["predefinicao"].clone();
    assert_eq!(predef(&mut n, b), json!("Outra"));
    let antes_a = predef(&mut n, a);

    // o baralho atual é um filtrado (como o do plano, depois do estudo): o Anki não lê opções de
    // filtrado, e os dias leves têm de funcionar mesmo assim
    ok(&mut n, json!({ "m": "nota_criar", "baralho": "A", "frente": "x", "verso": "y" }));
    let mut f: anki_proto::decks::FilteredDeckForUpdate = n
        .ponte()
        .chamar("BackendDecksService", "get_or_create_filtered_deck", &anki_proto::decks::DeckId { did: 0 })
        .unwrap();
    f.name = "Filtrado".into();
    f.allow_empty = true;
    if let Some(t) = f.config.as_mut().and_then(|c| c.search_terms.first_mut()) {
        t.search = "deck:A".into();
    }
    let filtrado: anki_proto::collection::OpChangesWithId =
        n.ponte().chamar("BackendDecksService", "add_or_update_filtered_deck", &f).unwrap();
    ok(&mut n, json!({ "m": "escolher_baralho", "deck_id": filtrado.id }));
    // domingo (6) e sábado (5) viram mínimo
    let r = ok(&mut n, json!({ "m": "dias_leves", "minimos": [6, 5], "normais": [] }));
    let lista = r["predefinicoes"].as_array().unwrap();
    assert!(lista.len() >= 2, "{r}");
    for p in lista {
        assert_eq!(p["dias"], json!([1.0, 1.0, 1.0, 1.0, 1.0, 0.0, 0.0]), "{p}");
    }
    assert_eq!(predef(&mut n, a), antes_a, "o baralho atual continua na mesma predefinição");
    assert_eq!(predef(&mut n, b), json!("Outra"), "o outro baralho também");

    // tirar o sábado volta só ele ao normal; o domingo fica
    let r = ok(&mut n, json!({ "m": "dias_leves", "minimos": [6], "normais": [5] }));
    for p in r["predefinicoes"].as_array().unwrap() {
        assert_eq!(p["dias"], json!([1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 0.0]), "{p}");
    }
}
