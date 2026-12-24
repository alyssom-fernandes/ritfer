// Ritfer: sincronização (docs/SYNC.md).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// - O login fica neste aparelho (pasta de dados, sincronizacao.json): endereço,
//   usuário e a chave de sessão do servidor (hkey). A senha nunca é gravada.
// - A sincronização normal é a do Anki, mais a junção das chaves "ritfer:*": o Anki
//   manda a tabela config inteira do lado mais novo, então o Ritfer guarda as
//   suas chaves antes, junta por mtime depois e sincroniza de novo se precisou.
// - A sincronização completa nunca acontece sozinha: o pedido normal só devolve
//   "pede_completa"; a completa tem pedido próprio, e antes dela vai um backup com mídia.
// - Cada sincronização vira uma linha no histórico deste aparelho (historico-sync.jsonl).

use std::io::Write;

use anki_proto::generic::Empty;
use anki_proto::sync::sync_collection_response::ChangesRequired;
use anki_proto::sync::sync_status_response::Required;
use anki_proto::sync::FullUploadOrDownloadRequest;
use anki_proto::sync::MediaSyncStatusResponse;
use anki_proto::sync::SyncAuth;
use anki_proto::sync::SyncCollectionRequest;
use anki_proto::sync::SyncCollectionResponse;
use anki_proto::sync::SyncLoginRequest;
use anki_proto::sync::SyncStatusResponse;
use anyhow::anyhow;
use anyhow::bail;
use serde_json::json;
use serde_json::Value;

use crate::agora_ms;
use crate::texto;
use crate::Nucleo;
use crate::Result;
use crate::SYNC;

const ARQ_LOGIN: &str = "sincronizacao.json";
const ARQ_HISTORICO: &str = "historico-sync.jsonl";

impl Nucleo {
    pub(crate) fn carregar_login(&mut self) {
        let Some(pasta) = &self.pasta_dados else { return };
        let Ok(texto) = std::fs::read_to_string(pasta.join(ARQ_LOGIN)) else { return };
        let Ok(v) = serde_json::from_str::<Value>(&texto) else { return };
        if let Some(hkey) = v["hkey"].as_str() {
            // o endereço que o AnkiWeb mandou usar (06-18) vale sobre o que o usuário escreveu;
            // a tela continua mostrando o escrito ("o AnkiWeb", quando vazio)
            let endpoint = v["endpoint_atual"].as_str().or(v["endpoint"].as_str()).map(str::to_string);
            self.auth = Some(SyncAuth {
                hkey: hkey.into(),
                endpoint,
                io_timeout_secs: None,
            });
            self.servidor = Some(json!({ "endpoint": v["endpoint"], "usuario": v["usuario"] }));
        }
    }

    pub(crate) fn entrar(&mut self, p: &Value) -> Result<Value> {
        let endpoint = p["endpoint"].as_str().map(str::to_string);
        let usuario = texto(p, "usuario")?;
        let auth: SyncAuth = self.ponte.chamar(
            SYNC,
            "sync_login",
            &SyncLoginRequest {
                username: usuario.clone(),
                password: texto(p, "senha")?,
                endpoint: endpoint.clone(),
            },
        )?;
        if let Some(pasta) = &self.pasta_dados {
            let gravado = json!({ "endpoint": endpoint, "usuario": usuario, "hkey": auth.hkey });
            std::fs::write(pasta.join(ARQ_LOGIN), serde_json::to_vec_pretty(&gravado)?)?;
        }
        self.servidor = Some(json!({ "endpoint": endpoint, "usuario": usuario }));
        self.auth = Some(auth);
        Ok(json!({ "ok": true, "servidor": self.servidor }))
    }

    pub(crate) fn sair(&mut self) -> Result<Value> {
        self.auth = None;
        self.servidor = None;
        if let Some(pasta) = &self.pasta_dados {
            let _ = std::fs::remove_file(pasta.join(ARQ_LOGIN));
        }
        Ok(json!({ "ok": true }))
    }

    fn auth(&self) -> Result<SyncAuth> {
        self.auth
            .clone()
            .ok_or_else(|| anyhow!("nenhum servidor configurado neste aparelho"))
    }

    pub(crate) fn estado_sync(&self) -> Result<Value> {
        let r: SyncStatusResponse = self.ponte.chamar(SYNC, "sync_status", &self.auth()?)?;
        let estado = match r.required() {
            Required::NoChanges => "em_dia",
            Required::NormalSync => "normal",
            Required::FullSync => "completa",
        };
        Ok(json!({ "estado": estado }))
    }

    /// Revisões no revlog e quantas ainda não subiram (usn = -1).
    fn contagem_revlog(&self) -> Result<(i64, i64)> {
        let l = self.ponte.consultar(
            "select count(), coalesce(sum(usn = -1), 0) from revlog",
            json!([]),
        )?;
        let n = |i: usize| l.first().and_then(|x| x.get(i)).and_then(Value::as_i64).unwrap_or(0);
        Ok((n(0), n(1)))
    }

    /// As chaves "ritfer:*" da tabela config, como estão agora.
    fn chaves_ritfer(&self) -> Result<Vec<(String, Value)>> {
        let linhas = self.ponte.consultar(
            "select key, cast(val as text) from config where key glob 'ritfer:*'",
            json!([]),
        )?;
        Ok(linhas
            .into_iter()
            .filter_map(|l| {
                let chave = l.first()?.as_str()?.to_string();
                let valor = serde_json::from_str(l.get(1)?.as_str()?).ok()?;
                Some((chave, valor))
            })
            .collect())
    }

    fn sync_normal(&mut self) -> Result<&'static str> {
        let r: SyncCollectionResponse = self.ponte.chamar(
            SYNC,
            "sync_collection",
            &SyncCollectionRequest {
                auth: Some(self.auth()?),
                sync_media: true,
            },
        )?;
        self.server_media_usn = Some(r.server_media_usn);
        if let Some(novo) = r.new_endpoint.clone().filter(|e| !e.is_empty()) {
            if let Some(a) = self.auth.as_mut() {
                a.endpoint = Some(novo.clone());
            }
            // como o Anki (set_current_sync_url): o endereço novo fica gravado, senão cada
            // abertura começaria pelo antigo
            self.gravar_endpoint_atual(&novo);
        }
        // fora a completa, o rslib começa a mídia em segundo plano depois da normal
        if matches!(r.required(), ChangesRequired::NoChanges | ChangesRequired::NormalSync) {
            self.midia_iniciada = true;
            self.midia_erro = None;
        }
        Ok(match r.required() {
            ChangesRequired::NoChanges | ChangesRequired::NormalSync => "feita",
            ChangesRequired::FullSync => "pede_completa",
            ChangesRequired::FullDownload => "pede_receber_tudo",
            ChangesRequired::FullUpload => "pede_enviar_tudo",
        })
    }

    /// Sincronização normal + junção das chaves "ritfer:*" (vence o maior mtime).
    pub(crate) fn sincronizar(&mut self) -> Result<Value> {
        // o baralho temporário da revisão final é deste aparelho
        self.prova_guardar()?;
        let antes = self.chaves_ritfer()?;
        let (total_antes, pendentes) = self.contagem_revlog()?;
        let resultado = match self.sync_normal() {
            Ok(r) => r,
            Err(e) => {
                self.anotar(json!({ "tipo": "normal", "resultado": "erro", "erro": e.to_string() }));
                return Err(e);
            }
        };
        let mut regravadas = Vec::new();
        let mut erro_juncao = None;
        let mut segunda = None;
        if resultado == "feita" {
            // a sincronização já deu certo: um erro daqui em diante vai para o histórico, e as
            // chaves regravadas sobem na próxima vez
            match self.juntar_chaves(antes) {
                Ok(r) => regravadas = r,
                Err(e) => erro_juncao = Some(format!("{e:#}")),
            }
            if erro_juncao.is_none() && !regravadas.is_empty() {
                match self.sync_normal() {
                    Ok("feita") => {}
                    Ok(outro) => segunda = Some(outro.to_string()),
                    Err(e) => erro_juncao = Some(format!("{e:#}")),
                }
            }
        }
        let (total_depois, _) = self.contagem_revlog()?;
        let mut linha = json!({
            "tipo": "normal",
            "resultado": resultado,
            "subiram": if resultado == "feita" { pendentes } else { 0 },
            "desceram": (total_depois - total_antes).max(0),
            "juncao": regravadas,
        });
        if let Some(e) = erro_juncao {
            linha["erro_juncao"] = json!(e);
        }
        if let Some(s) = segunda {
            // a segunda sincronização (a que leva as chaves regravadas) pediu outra coisa
            linha["segunda"] = json!(s);
        }
        self.anotar(linha.clone());
        Ok(linha)
    }

    /// A junção das chaves "ritfer:*" depois de a coleção mudar pelo servidor: cada chave
    /// guardada antes que sumiu ou que tinha `mtime` maior é gravada de novo. Devolve as
    /// regravadas; quem chamou sincroniza outra vez se houver alguma.
    fn juntar_chaves(&mut self, antes: Vec<(String, Value)>) -> Result<Vec<String>> {
        // depois de sincronizar, a data da coleção é a do relógio do servidor
        let data = |n: &Self| -> Result<i64> {
            let linhas = n.ponte.consultar("select mod from col", json!([]))?;
            Ok(linhas.first().and_then(|l| l[0].as_i64()).unwrap_or(0))
        };
        let do_servidor = data(self)?;
        let mut regravadas = Vec::new();
        for (chave, local) in antes {
            let remoto = self.ler_config(&chave)?;
            let mtime = |v: &Value| v["mtime"].as_i64().unwrap_or(0);
            if remoto.is_null() || mtime(&local) > mtime(&remoto) {
                self.gravar_config(&chave, &local)?;
                regravadas.push(chave);
            }
        }
        // a tabela config vai inteira do lado mais novo. Com o relógio deste aparelho atrasado, gravar agora
        // deixaria a coleção mais velha que a do servidor, e a segunda sincronização traria a config de lá
        // por cima do que acabou de ser juntado
        if !regravadas.is_empty() && data(self)? <= do_servidor {
            self.ponte.consultar("update col set mod = ?", json!([do_servidor + 1]))?;
        }
        Ok(regravadas)
    }

    /// Guarda no `sincronizacao.json` o endereço que o servidor mandou usar.
    fn gravar_endpoint_atual(&self, novo: &str) {
        let Some(pasta) = &self.pasta_dados else { return };
        let caminho = pasta.join(ARQ_LOGIN);
        let Ok(texto) = std::fs::read_to_string(&caminho) else { return };
        let Ok(mut v) = serde_json::from_str::<Value>(&texto) else { return };
        if v["endpoint_atual"].as_str() == Some(novo) {
            return;
        }
        v["endpoint_atual"] = json!(novo);
        if let Ok(bytes) = serde_json::to_vec_pretty(&v) {
            let _ = std::fs::write(&caminho, bytes);
        }
    }

    /// Sincronização completa, num sentido escolhido pelo usuário, com backup antes.
    pub(crate) fn sincronizar_completa(&mut self, p: &Value) -> Result<Value> {
        let enviar = match p["sentido"].as_str() {
            Some("enviar") => true,
            Some("receber") => false,
            _ => bail!("sentido deve ser \"enviar\" ou \"receber\""),
        };
        let auth = self.auth()?;
        // o baralho temporário da revisão final é deste aparelho
        self.prova_guardar()?;
        let backup = self.criar_backup("antes-da-completa")?;
        // ao receber, a coleção inteira vem do servidor, com a tabela config dele: as chaves
        // "ritfer:*" deste aparelho mais novas que as de lá se perderiam (01-M2)
        let antes = if enviar { Vec::new() } else { self.chaves_ritfer()? };
        let _: Empty = self.ponte.chamar(
            SYNC,
            "full_upload_or_download",
            &FullUploadOrDownloadRequest {
                auth: Some(auth),
                upload: enviar,
                server_usn: self.server_media_usn,
            },
        )?;
        if self.server_media_usn.is_some() {
            self.midia_iniciada = true;
            self.midia_erro = None;
        }
        let mut linha = json!({
            "tipo": if enviar { "completa-enviar" } else { "completa-receber" },
            "resultado": "feita",
            "snapshot": backup["nome"],
        });
        if !enviar {
            match self.juntar_chaves(antes) {
                Ok(regravadas) => {
                    if !regravadas.is_empty() {
                        match self.sync_normal() {
                            Ok("feita") => {}
                            Ok(outro) => linha["segunda"] = json!(outro),
                            Err(e) => linha["erro_juncao"] = json!(format!("{e:#}")),
                        }
                    }
                    linha["juncao"] = json!(regravadas);
                }
                Err(e) => linha["erro_juncao"] = json!(format!("{e:#}")),
            }
        }
        self.anotar(linha.clone());
        Ok(linha)
    }

    /// `{"m": "estado_midia"}`: como está a sincronização de mídia, que o rslib faz em
    /// segundo plano depois da normal. `estado`: "sincronizando", "em_dia", "erro" ou
    /// "parada" (nenhuma desde que o app abriu). O erro do rslib só aparece uma vez, então
    /// fica guardado até a próxima sincronização.
    pub(crate) fn estado_midia(&mut self) -> Result<Value> {
        let r: Result<MediaSyncStatusResponse> = self.ponte.chamar(SYNC, "media_sync_status", &Empty {});
        let ativa = match r {
            Ok(r) => r.active,
            Err(e) => {
                self.midia_erro = Some(json!({ "erro": format!("{e:#}"), "quando_ms": agora_ms() }));
                false
            }
        };
        let estado = if ativa {
            "sincronizando"
        } else if self.midia_erro.is_some() {
            "erro"
        } else if self.midia_iniciada {
            "em_dia"
        } else {
            "parada"
        };
        let mut v = json!({ "ativa": ativa, "estado": estado });
        if let Some(e) = &self.midia_erro {
            v["erro"] = e["erro"].clone();
            v["erro_ms"] = e["quando_ms"].clone();
        }
        Ok(v)
    }

    fn anotar(&self, mut linha: Value) {
        let Some(pasta) = &self.pasta_dados else { return };
        if let Some(obj) = linha.as_object_mut() {
            obj.insert("quando_ms".into(), json!(agora_ms()));
        }
        if let Ok(mut f) = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(pasta.join(ARQ_HISTORICO))
        {
            let _ = writeln!(f, "{linha}");
        }
    }

    pub(crate) fn ler_historico_sync(&self) -> Result<Value> {
        let Some(pasta) = &self.pasta_dados else { return Ok(json!({ "itens": [] })) };
        let texto = std::fs::read_to_string(pasta.join(ARQ_HISTORICO)).unwrap_or_default();
        let mut itens: Vec<Value> =
            texto.lines().filter_map(|l| serde_json::from_str(l).ok()).collect();
        itens.reverse();
        itens.truncate(50);
        Ok(json!({ "itens": itens }))
    }
}

#[cfg(test)]
mod testes {
    use serde_json::json;

    use crate::Nucleo;

    const DESCRIPTORS: &[u8] = include_bytes!(env!("DESCRIPTORS_BIN"));

    /// A completa "receber" troca a tabela config pela do servidor. A junção que roda depois
    /// dela tem de trazer de volta a chave local mais nova e a que sumiu, e deixar a do
    /// servidor quando a do servidor é a mais nova (01-M2). Sem servidor, a troca é imitada
    /// gravando por cima o que o servidor teria mandado.
    #[test]
    fn juncao_depois_de_receber_mantem_a_chave_local_mais_nova() {
        let pasta = std::env::temp_dir().join(format!("ritfer-teste-juncao-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&pasta);
        std::fs::create_dir_all(&pasta).unwrap();
        let mut n = Nucleo::novo(DESCRIPTORS).unwrap();
        n.abrir(&pasta.join("collection.anki2")).unwrap();

        n.gravar_config("ritfer:local-nova", &json!({ "v": "local", "mtime": 2_000 })).unwrap();
        n.gravar_config("ritfer:servidor-nova", &json!({ "v": "local", "mtime": 1_000 })).unwrap();
        n.gravar_config("ritfer:sumiu", &json!({ "v": "local", "mtime": 1_000 })).unwrap();
        let antes = n.chaves_ritfer().unwrap();

        // o que viria do servidor
        n.gravar_config("ritfer:local-nova", &json!({ "v": "servidor", "mtime": 1_000 })).unwrap();
        n.gravar_config("ritfer:servidor-nova", &json!({ "v": "servidor", "mtime": 3_000 })).unwrap();
        let _: anki_proto::collection::OpChanges = n
            .ponte
            .chamar(crate::CONFIG, "remove_config", &anki_proto::generic::String { val: "ritfer:sumiu".into() })
            .unwrap();

        let mut regravadas = n.juntar_chaves(antes).unwrap();
        regravadas.sort();
        assert_eq!(regravadas, vec!["ritfer:local-nova", "ritfer:sumiu"]);
        assert_eq!(n.ler_config("ritfer:local-nova").unwrap()["v"], "local");
        assert_eq!(n.ler_config("ritfer:sumiu").unwrap()["v"], "local");
        assert_eq!(n.ler_config("ritfer:servidor-nova").unwrap()["v"], "servidor");

        n.fechar().unwrap();
        drop(n);
        let _ = std::fs::remove_dir_all(&pasta);
    }

    /// Com o relógio do aparelho atrás do relógio do servidor, a chave juntada ainda deixa a coleção mais nova que
    /// a de lá: sem isso, a segunda sincronização traz a config do servidor por cima e a mudança se perde.
    #[test]
    fn juncao_vale_com_o_relogio_do_aparelho_atrasado() {
        let pasta = std::env::temp_dir().join(format!("ritfer-teste-relogio-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&pasta);
        std::fs::create_dir_all(&pasta).unwrap();
        let mut n = Nucleo::novo(DESCRIPTORS).unwrap();
        n.abrir(&pasta.join("collection.anki2")).unwrap();
        let data = |n: &Nucleo| n.ponte.consultar("select mod from col", json!([])).unwrap()[0][0].as_i64().unwrap();

        n.gravar_config("ritfer:plano", &json!({ "v": "local", "mtime": 2_000 })).unwrap();
        let antes = n.chaves_ritfer().unwrap();
        // o que o servidor, um minuto e meio adiantado, teria deixado aqui
        n.gravar_config("ritfer:plano", &json!({ "v": "servidor", "mtime": 1_000 })).unwrap();
        let do_servidor = crate::agora_ms() + 90_000;
        n.ponte.consultar("update col set mod = ?", json!([do_servidor])).unwrap();

        assert_eq!(n.juntar_chaves(antes).unwrap(), vec!["ritfer:plano"]);
        assert_eq!(n.ler_config("ritfer:plano").unwrap()["v"], "local");
        assert!(data(&n) > do_servidor, "a coleção ficou mais velha que a do servidor");

        // sem nada para juntar, a data fica como o servidor deixou
        let (iguais, agora) = (n.chaves_ritfer().unwrap(), data(&n));
        assert!(n.juntar_chaves(iguais).unwrap().is_empty());
        assert_eq!(data(&n), agora);

        n.fechar().unwrap();
        drop(n);
        let _ = std::fs::remove_dir_all(&pasta);
    }

    /// O endereço novo que o AnkiWeb manda fica gravado e vale na próxima abertura (06-18).
    #[test]
    fn endereco_novo_do_servidor_fica_gravado() {
        let pasta = std::env::temp_dir().join(format!("ritfer-teste-endereco-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&pasta);
        std::fs::create_dir_all(&pasta).unwrap();
        std::fs::write(
            pasta.join(super::ARQ_LOGIN),
            json!({ "endpoint": null, "usuario": "u", "hkey": "k" }).to_string(),
        )
        .unwrap();
        let n = Nucleo::novo(DESCRIPTORS).unwrap().com_pasta_dados(&pasta);
        n.gravar_endpoint_atual("https://sync9.ankiweb.net/");
        let n = Nucleo::novo(DESCRIPTORS).unwrap().com_pasta_dados(&pasta);
        assert_eq!(n.auth.as_ref().unwrap().endpoint.as_deref(), Some("https://sync9.ankiweb.net/"));
        // a tela continua mostrando o que o usuário escreveu (vazio = o AnkiWeb)
        assert!(n.servidor.as_ref().unwrap()["endpoint"].is_null());
        let _ = std::fs::remove_dir_all(&pasta);
    }
}
