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
            self.auth = Some(SyncAuth {
                hkey: hkey.into(),
                endpoint: v["endpoint"].as_str().map(str::to_string),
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
                a.endpoint = Some(novo);
            }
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
        if resultado == "feita" {
            for (chave, local) in antes {
                let remoto = self.ler_config(&chave)?;
                let mtime = |v: &Value| v["mtime"].as_i64().unwrap_or(0);
                if remoto.is_null() || mtime(&local) > mtime(&remoto) {
                    self.gravar_config(&chave, &local)?;
                    regravadas.push(chave);
                }
            }
            if !regravadas.is_empty() {
                self.sync_normal()?;
            }
        }
        let (total_depois, _) = self.contagem_revlog()?;
        let linha = json!({
            "tipo": "normal",
            "resultado": resultado,
            "subiram": if resultado == "feita" { pendentes } else { 0 },
            "desceram": (total_depois - total_antes).max(0),
            "juncao": regravadas,
        });
        self.anotar(linha.clone());
        Ok(linha)
    }

    /// Sincronização completa, num sentido escolhido pelo usuário, com backup antes.
    pub(crate) fn sincronizar_completa(&mut self, p: &Value) -> Result<Value> {
        let enviar = match p["sentido"].as_str() {
            Some("enviar") => true,
            Some("receber") => false,
            _ => bail!("sentido deve ser \"enviar\" ou \"receber\""),
        };
        let auth = self.auth()?;
        let backup = self.criar_backup("antes-da-completa")?;
        let _: Empty = self.ponte.chamar(
            SYNC,
            "full_upload_or_download",
            &FullUploadOrDownloadRequest {
                auth: Some(auth),
                upload: enviar,
                server_usn: self.server_media_usn,
            },
        )?;
        let linha = json!({
            "tipo": if enviar { "completa-enviar" } else { "completa-receber" },
            "resultado": "feita",
            "snapshot": backup["nome"],
        });
        self.anotar(linha.clone());
        Ok(linha)
    }

    pub(crate) fn estado_midia(&self) -> Result<Value> {
        let r: MediaSyncStatusResponse = self.ponte.chamar(SYNC, "media_sync_status", &Empty {})?;
        Ok(json!({ "ativa": r.active }))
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
