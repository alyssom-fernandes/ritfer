// Ritfer: backup e restauração (escopo 5, item 4).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// O backup é um .colpkg com mídia, o mesmo formato do Anki (o backup automático do
// rslib não leva mídia). Fica em <pasta de dados>/backups. A interface só vê nomes
// de arquivo; o caminho é sempre montado aqui, dentro da pasta de backups.

use std::path::Path;
use std::path::PathBuf;
use std::time::SystemTime;
use std::time::UNIX_EPOCH;

use anki_proto::generic::Empty;
use anki_proto::import_export::ExportCollectionPackageRequest;
use anki_proto::import_export::ImportCollectionPackageRequest;
use anyhow::anyhow;
use anyhow::bail;
use serde_json::json;
use serde_json::Value;

use crate::caminhos_de_midia;
use crate::Nucleo;
use crate::Result;
use crate::IMPEXP;

const MANTER: usize = 30;

impl Nucleo {
    fn pasta_backups(&self) -> Result<PathBuf> {
        let pasta = self
            .pasta_dados
            .as_ref()
            .ok_or_else(|| anyhow!("este aparelho não tem pasta de dados configurada"))?
            .join("backups");
        std::fs::create_dir_all(&pasta)?;
        Ok(pasta)
    }

    fn colecao_atual(&self) -> Result<PathBuf> {
        self.colecao.clone().ok_or_else(|| anyhow!("nenhuma coleção aberta"))
    }

    /// Exporta a coleção com mídia para a pasta de backups e reabre a coleção
    /// (a exportação do rslib fecha a coleção e não reabre).
    pub(crate) fn criar_backup(&mut self, motivo: &str) -> Result<Value> {
        let colecao = self.colecao_atual()?;
        let nome = format!("ritfer-{}-{}.colpkg", carimbo(), motivo);
        let destino = self.pasta_backups()?.join(&nome);
        let r: Result<Empty> = self.ponte.chamar(
            IMPEXP,
            "export_collection_package",
            &ExportCollectionPackageRequest {
                out_path: destino.to_string_lossy().into(),
                include_media: true,
                legacy: false,
            },
        );
        let reaberta = self.abrir(&colecao);
        r?;
        reaberta?;
        self.podar_backups()?;
        let bytes = std::fs::metadata(&destino).map(|m| m.len()).unwrap_or(0);
        Ok(json!({ "nome": nome, "bytes": bytes }))
    }

    fn podar_backups(&self) -> Result<()> {
        let mut lista = self.arquivos_de_backup()?;
        lista.sort_by(|a, b| b.1.cmp(&a.1));
        for (caminho, _, _) in lista.into_iter().skip(MANTER) {
            let _ = std::fs::remove_file(caminho);
        }
        Ok(())
    }

    fn arquivos_de_backup(&self) -> Result<Vec<(PathBuf, u64, u64)>> {
        let mut lista = Vec::new();
        for e in std::fs::read_dir(self.pasta_backups()?)?.flatten() {
            let caminho = e.path();
            if caminho.extension().and_then(|x| x.to_str()) != Some("colpkg") {
                continue;
            }
            let meta = e.metadata()?;
            let quando = meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_millis() as u64)
                .unwrap_or(0);
            lista.push((caminho, quando, meta.len()));
        }
        Ok(lista)
    }

    pub(crate) fn listar_backups(&self) -> Result<Value> {
        let mut lista = self.arquivos_de_backup()?;
        lista.sort_by(|a, b| b.1.cmp(&a.1));
        let itens: Vec<Value> = lista
            .into_iter()
            .map(|(c, quando, bytes)| {
                json!({
                    "nome": c.file_name().map(|n| n.to_string_lossy().to_string()),
                    "quando_ms": quando,
                    "bytes": bytes,
                })
            })
            .collect();
        Ok(json!({ "itens": itens }))
    }

    /// Restaura um backup da pasta de backups. Antes, guarda a coleção atual num
    /// backup próprio, para a restauração também poder ser desfeita.
    pub(crate) fn restaurar_backup(&mut self, nome: &str) -> Result<Value> {
        if nome.contains(['/', '\\']) || nome.contains("..") || !nome.ends_with(".colpkg") {
            bail!("nome de backup inválido");
        }
        let origem = self.pasta_backups()?.join(nome);
        if !origem.is_file() {
            bail!("backup não encontrado: {nome}");
        }
        let antes = self.criar_backup("antes-de-restaurar")?;
        self.importar_colpkg(&origem)?;
        Ok(json!({ "ok": true, "restaurado": nome, "backup_anterior": antes["nome"] }))
    }

    /// Substitui a coleção pelo conteúdo de um .colpkg (backup do Anki ou do Ritfer).
    /// O caminho de destino é a coleção atual ou, na primeira abertura, o que a casca
    /// passar. Depois de importar, a próxima sincronização vai pedir a completa.
    pub fn importar_colpkg_em(&mut self, origem: &Path, destino: &Path) -> Result<Value> {
        self.fechar()?;
        if let Some(pasta) = destino.parent() {
            std::fs::create_dir_all(pasta)?;
        }
        let (midia, midia_db) = caminhos_de_midia(destino);
        let r: Result<Empty> = self.ponte.chamar(
            IMPEXP,
            "import_collection_package",
            &ImportCollectionPackageRequest {
                col_path: destino.to_string_lossy().into(),
                backup_path: origem.to_string_lossy().into(),
                media_folder: midia.to_string_lossy().into(),
                media_db: midia_db.to_string_lossy().into(),
            },
        );
        let erro = r.err();
        // reabre de qualquer jeito: se a importação falhou, a coleção anterior continua lá
        let aberta = if destino.exists() { self.abrir(destino).ok() } else { None };
        if let Some(e) = erro {
            return Err(e);
        }
        Ok(json!({ "ok": true, "aberta": aberta.is_some() }))
    }

    pub fn importar_colpkg(&mut self, origem: &Path) -> Result<Value> {
        let destino = self.colecao_atual()?;
        self.importar_colpkg_em(origem, &destino)
    }
}

/// AAAAMMDD-HHMMSS em UTC, sem depender de fuso nem de biblioteca de datas.
fn carimbo() -> String {
    let s = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);
    let (dias, resto) = (s.div_euclid(86_400), s.rem_euclid(86_400));
    // algoritmo de Howard Hinnant (days_from_civil, invertido)
    let z = dias + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let a = yoe + era * 400 + i64::from(m <= 2);
    format!(
        "{a:04}{m:02}{d:02}-{:02}{:02}{:02}",
        resto / 3600,
        (resto % 3600) / 60,
        resto % 60
    )
}
