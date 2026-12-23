// Ritfer: backup e restauração (escopo 5, item 4).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// O backup é um .colpkg com mídia, o mesmo formato do Anki (o backup automático do
// rslib não leva mídia). Fica em <pasta de dados>/backups. A interface só vê nomes
// de arquivo; o caminho é sempre montado aqui, dentro da pasta de backups.
//
// Cuidados (auditoria r11, docs/auditoria-r11/01-nucleo-e-dados.md):
// - no PWA a pasta de dados fica no IndexedDB, e cada backup com mídia vai inteiro para a
//   memória a cada abertura: cada casca diz quantos guardar e o teto de bytes
//   (`com_limite_backups`), e a interface pode apagar um backup;
// - "Levar para o Anki" não guarda backup: exporta para a pasta temporária do sistema
//   (`/tmp` no WebAssembly, fora do IndexedDB) e a casca entrega e apaga o arquivo;
// - a poda nunca apaga o backup que está sendo restaurado;
// - dois backups no mesmo segundo ganham nomes diferentes;
// - restaurar funciona sem coleção aberta (a coleção que não abre): os arquivos dela
//   são guardados de lado com outro nome, nada se apaga; Ajustes lista essas cópias e deixa
//   apagá-las (`guardadas`, `guardada_apagar`).
// - no PWA, a casca dá uma pasta de backups fora do IndexedDB (`com_pasta_backups`, rodada 3):
//   o núcleo grava ali, e wasm.ts leva cada backup para um banco próprio, lido só ao baixar,
//   restaurar ou apagar.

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

/// Backups guardados quando a casca não diz outro número (o app do computador).
pub(crate) const MANTER_PADRAO: usize = 30;

/// Os arquivos do SQLite que andam com a coleção. Guardar de lado só o banco e deixar um
/// `-wal` de outro momento faria o SQLite juntar os dois.
const PARES_DO_SQLITE: [&str; 4] = ["", "-wal", "-shm", "-journal"];

impl Nucleo {
    /// Pasta dos backups fora da pasta de dados. No PWA, /dados (a pasta de dados) inteira vai
    /// para a memória a cada abertura; a casca passa uma pasta comum, que só vive na memória
    /// enquanto o backup não é levado para o banco próprio (wasm.ts).
    pub fn com_pasta_backups(mut self, pasta: impl Into<PathBuf>) -> Self {
        self.pasta_backups = Some(pasta.into());
        self
    }

    fn pasta_backups(&self) -> Result<PathBuf> {
        let pasta = match &self.pasta_backups {
            Some(p) => p.clone(),
            None => self
                .pasta_dados
                .as_ref()
                .ok_or_else(|| anyhow!("este aparelho não tem pasta de dados configurada"))?
                .join("backups"),
        };
        std::fs::create_dir_all(&pasta)?;
        Ok(pasta)
    }

    fn colecao_atual(&self) -> Result<PathBuf> {
        self.colecao.clone().ok_or_else(|| anyhow!("nenhuma coleção aberta"))
    }

    /// Exporta a coleção com mídia para `destino` e reabre a coleção (a exportação do
    /// rslib fecha a coleção e não reabre). Devolve o tamanho do arquivo.
    fn exportar_para(&mut self, destino: &Path) -> Result<u64> {
        let colecao = self.colecao_atual()?;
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
        Ok(std::fs::metadata(destino).map(|m| m.len()).unwrap_or(0))
    }

    pub(crate) fn criar_backup(&mut self, motivo: &str) -> Result<Value> {
        self.criar_backup_protegendo(motivo, &[])
    }

    /// Cria um backup e poda os antigos, sem tocar nos `protegidos` (a origem de uma
    /// restauração em andamento).
    fn criar_backup_protegendo(&mut self, motivo: &str, protegidos: &[&Path]) -> Result<Value> {
        let pasta = self.pasta_backups()?;
        let nome = nome_livre(&pasta, &carimbo(), motivo);
        let destino = pasta.join(&nome);
        let bytes = self.exportar_para(&destino)?;
        let mut protegidos = protegidos.to_vec();
        // a prática deste aparelho, que veio com o pedido, vai ao lado: a coleção não a leva (D7)
        let pratica = match &self.pratica {
            Some(p) => std::fs::write(arquivo_da_pratica(&destino), p).is_ok(),
            None => false,
        };
        protegidos.push(&destino);
        self.podar_backups(&protegidos)?;
        Ok(json!({ "nome": nome, "bytes": bytes, "pratica": pratica }))
    }

    /// "Levar para o Anki": a coleção inteira com mídia na pasta temporária do sistema, fora
    /// da lista de backups. A casca lê e apaga o arquivo (no PWA, `tirarTemporarioWasm`).
    pub(crate) fn exportar_anki(&mut self) -> Result<Value> {
        let pasta = std::env::temp_dir();
        std::fs::create_dir_all(&pasta)?;
        let nome = nome_livre(&pasta, &carimbo(), "anki");
        let destino = pasta.join(&nome);
        let bytes = self.exportar_para(&destino)?;
        Ok(json!({ "caminho": destino.to_string_lossy(), "nome": nome, "bytes": bytes }))
    }

    /// Apaga os backups além do limite da casca (em número e, se houver, em bytes somados),
    /// do mais antigo para o mais novo. O mais novo e os protegidos ficam sempre.
    fn podar_backups(&self, protegidos: &[&Path]) -> Result<()> {
        let lista = self.backups_do_mais_novo()?;
        let (mut guardados, mut soma) = (0usize, 0u64);
        for (i, (caminho, _, bytes)) in lista.into_iter().enumerate() {
            let protegido = protegidos.iter().any(|p| *p == caminho.as_path());
            let cabe = guardados < self.manter_backups
                && self.teto_backups.is_none_or(|teto| soma + bytes <= teto);
            if i == 0 || protegido || cabe {
                guardados += 1;
                soma += bytes;
            } else {
                // um arquivo que não sai agora sai na próxima poda
                let _ = std::fs::remove_file(&caminho);
                let _ = std::fs::remove_file(arquivo_da_pratica(&caminho));
            }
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

    /// Os backups do mais novo para o mais antigo. Empate na hora (o sistema de arquivos
    /// pode guardar só segundos) desempata pelo nome, que leva o carimbo e o contador.
    fn backups_do_mais_novo(&self) -> Result<Vec<(PathBuf, u64, u64)>> {
        let mut lista = self.arquivos_de_backup()?;
        lista.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| ordem_do_nome(&b.0).cmp(&ordem_do_nome(&a.0))));
        Ok(lista)
    }

    pub(crate) fn listar_backups(&self) -> Result<Value> {
        let lista = self.backups_do_mais_novo()?;
        let total: u64 = lista.iter().map(|x| x.2).sum();
        let itens: Vec<Value> = lista
            .into_iter()
            .map(|(c, quando, bytes)| {
                json!({
                    "nome": c.file_name().map(|n| n.to_string_lossy().to_string()),
                    "quando_ms": quando,
                    "bytes": bytes,
                    "pratica": arquivo_da_pratica(&c).is_file(),
                })
            })
            .collect();
        Ok(json!({
            "itens": itens,
            "total_bytes": total,
            "limite": self.manter_backups,
            "teto_bytes": self.teto_backups,
        }))
    }

    /// O caminho de um backup da pasta, a partir do nome que a interface mandou.
    fn caminho_do_backup(&self, nome: &str) -> Result<PathBuf> {
        if nome.contains(['/', '\\', ':']) || nome.contains("..") || !nome.ends_with(".colpkg") {
            bail!("nome de backup inválido");
        }
        let caminho = self.pasta_backups()?.join(nome);
        if !caminho.is_file() {
            bail!("backup não encontrado: {nome}");
        }
        Ok(caminho)
    }

    /// `{"m": "backup_apagar", "nome"}`: apaga um backup da pasta de backups.
    pub(crate) fn apagar_backup(&mut self, nome: &str) -> Result<Value> {
        let caminho = self.caminho_do_backup(nome)?;
        std::fs::remove_file(&caminho)?;
        let _ = std::fs::remove_file(arquivo_da_pratica(&caminho));
        Ok(json!({ "ok": true, "apagado": nome }))
    }

    /// `{"m": "backup_pratica_ler", "nome"}`: `{dados}`, a prática guardada com o backup, ou nulo.
    pub(crate) fn ler_pratica_do_backup(&self, nome: &str) -> Result<Value> {
        let arquivo = arquivo_da_pratica(&self.caminho_do_backup(nome)?);
        Ok(json!({ "dados": std::fs::read_to_string(arquivo).ok() }))
    }

    /// Restaura um backup da pasta de backups. Com a coleção aberta, guarda antes a coleção
    /// atual num backup próprio, para a restauração também poder ser desfeita. Sem coleção
    /// aberta (ela não abriu), não há como exportar: os arquivos dela ficam de lado, com
    /// outro nome, na mesma pasta.
    pub(crate) fn restaurar_backup(&mut self, nome: &str) -> Result<Value> {
        let origem = self.caminho_do_backup(nome)?;
        if self.aberta() {
            let antes = self.criar_backup_protegendo("antes-de-restaurar", &[&origem])?;
            self.importar_colpkg(&origem)?;
            return Ok(json!({ "ok": true, "restaurado": nome, "backup_anterior": antes["nome"] }));
        }
        let destino = self
            .colecao
            .clone()
            .or_else(|| self.colecao_esperada.clone())
            .ok_or_else(|| anyhow!("este aparelho ainda não tem coleção: use Importar"))?;
        let guardados = guardar_de_lado(&destino)?;
        let guardada = guardados
            .first()
            .filter(|c| c.exists())
            .and_then(|c| c.file_name())
            .map(|n| n.to_string_lossy().to_string());
        match self.importar_colpkg_em(&origem, &destino) {
            Ok(r) => Ok(json!({
                "ok": true,
                "restaurado": nome,
                "backup_anterior": null,
                "aberta": r["aberta"],
                "guardada": guardada,
            })),
            Err(e) => {
                // a importação não trocou nada: os arquivos voltam ao lugar, como estavam
                if !destino.exists() {
                    for (guardado, original) in guardados.iter().zip(pares_do_sqlite(&destino)) {
                        let _ = std::fs::rename(guardado, original);
                    }
                }
                Err(e)
            }
        }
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

    /// A pasta da coleção (aberta, ou a que não abriu).
    fn pasta_da_colecao(&self) -> Option<(PathBuf, String)> {
        let c = self.colecao.as_ref().or(self.colecao_esperada.as_ref())?;
        Some((c.parent()?.to_path_buf(), c.file_name()?.to_string_lossy().to_string()))
    }

    /// `{"m": "guardadas"}`: as coleções que não abriram e ficaram guardadas de lado
    /// (`collection.anki2.nao-abriu-<carimbo>`, com o `-wal` e os outros do SQLite), da mais
    /// nova para a mais antiga. Cada uma: `{ carimbo, quando_ms, bytes, arquivos }`.
    pub(crate) fn listar_guardadas(&self) -> Result<Value> {
        let Some((pasta, base)) = self.pasta_da_colecao() else {
            return Ok(json!({ "itens": [], "total_bytes": 0 }));
        };
        let mut grupos: std::collections::BTreeMap<String, (u64, Vec<String>)> = Default::default();
        for e in std::fs::read_dir(&pasta).into_iter().flatten().flatten() {
            let nome = e.file_name().to_string_lossy().to_string();
            let Some(marca) = marca_de_guardada(&nome, &base) else { continue };
            let bytes = e.metadata().map(|m| m.len()).unwrap_or(0);
            let g = grupos.entry(marca.to_string()).or_default();
            g.0 += bytes;
            g.1.push(nome);
        }
        let total: u64 = grupos.values().map(|g| g.0).sum();
        let itens: Vec<Value> = grupos
            .into_iter()
            .rev()
            .map(|(carimbo, (bytes, mut arquivos))| {
                arquivos.sort();
                json!({
                    "carimbo": carimbo,
                    "quando_ms": ms_do_carimbo(&carimbo),
                    "bytes": bytes,
                    "arquivos": arquivos,
                })
            })
            .collect();
        Ok(json!({ "itens": itens, "total_bytes": total }))
    }

    /// `{"m": "guardada_apagar", "carimbo"}`: apaga uma coleção guardada de lado (o banco e os
    /// arquivos do SQLite dela). Nunca toca na coleção em uso: só nomes com `.nao-abriu-`.
    pub(crate) fn apagar_guardada(&mut self, carimbo: &str) -> Result<Value> {
        if !carimbo_valido(carimbo) {
            bail!("coleção guardada inválida");
        }
        let (pasta, base) = self
            .pasta_da_colecao()
            .ok_or_else(|| anyhow!("este aparelho ainda não tem coleção"))?;
        let mut bytes = 0u64;
        let mut apagados = 0usize;
        for s in PARES_DO_SQLITE {
            let caminho = pasta.join(format!("{base}{s}.nao-abriu-{carimbo}"));
            if let Ok(m) = std::fs::metadata(&caminho) {
                std::fs::remove_file(&caminho)?;
                bytes += m.len();
                apagados += 1;
            }
        }
        if apagados == 0 {
            bail!("coleção guardada não encontrada: {carimbo}");
        }
        Ok(json!({ "ok": true, "apagados": apagados, "bytes": bytes }))
    }
}

/// Ao lado do backup: `<nome>.colpkg.pratica.json`. O .colpkg continua sendo só o do Anki.
fn arquivo_da_pratica(backup: &Path) -> PathBuf {
    PathBuf::from(format!("{}.pratica.json", backup.to_string_lossy()))
}

/// `collection.anki2`, `collection.anki2-wal`, `-shm` e `-journal`.
fn pares_do_sqlite(colecao: &Path) -> Vec<PathBuf> {
    PARES_DO_SQLITE
        .iter()
        .map(|s| PathBuf::from(format!("{}{s}", colecao.to_string_lossy())))
        .collect()
}

/// Renomeia a coleção que não abre (e os arquivos do SQLite que andam com ela) para
/// `<nome>.nao-abriu-<carimbo>`, na mesma pasta. Devolve os caminhos novos, na ordem de
/// `pares_do_sqlite`; o banco vem primeiro.
fn guardar_de_lado(colecao: &Path) -> Result<Vec<PathBuf>> {
    // duas falhas no mesmo segundo: a segunda não pode renomear por cima da primeira
    let base = carimbo();
    let mut marca = format!("nao-abriu-{base}");
    let mut n = 2;
    while pares_do_sqlite(colecao)
        .iter()
        .any(|o| PathBuf::from(format!("{}.{marca}", o.to_string_lossy())).exists())
    {
        marca = format!("nao-abriu-{base}-{n}");
        n += 1;
    }
    let mut feitos: Vec<(PathBuf, PathBuf)> = Vec::new();
    for original in pares_do_sqlite(colecao) {
        let novo = PathBuf::from(format!("{}.{marca}", original.to_string_lossy()));
        if original.exists() {
            if let Err(e) = std::fs::rename(&original, &novo) {
                // nada pela metade: o que já foi renomeado volta
                for (o, n) in feitos {
                    let _ = std::fs::rename(n, o);
                }
                bail!("não deu para guardar de lado a coleção que não abre: {e}");
            }
        }
        feitos.push((original, novo));
    }
    Ok(feitos.into_iter().map(|(_, n)| n).collect())
}

/// O carimbo de um arquivo guardado de lado da coleção `base` (`collection.anki2`), ou nada se
/// o nome não for de um deles.
fn marca_de_guardada<'a>(nome: &'a str, base: &str) -> Option<&'a str> {
    let resto = nome.strip_prefix(base)?;
    let (sufixo, carimbo) = resto.split_once(".nao-abriu-")?;
    (PARES_DO_SQLITE.contains(&sufixo) && carimbo_valido(carimbo)).then_some(carimbo)
}

/// AAAAMMDD-HHMMSS, com um contador opcional (`-2`) de duas falhas no mesmo segundo.
fn carimbo_valido(c: &str) -> bool {
    let p: Vec<&str> = c.split('-').collect();
    let digitos = |s: &str, n: usize| s.len() == n && s.bytes().all(|b| b.is_ascii_digit());
    matches!(p.len(), 2 | 3)
        && digitos(p[0], 8)
        && digitos(p[1], 6)
        && p.get(2).is_none_or(|x| !x.is_empty() && x.len() < 6 && x.bytes().all(|b| b.is_ascii_digit()))
}

/// O instante (ms, UTC) de um carimbo AAAAMMDD-HHMMSS; 0 se não for um.
fn ms_do_carimbo(c: &str) -> u64 {
    if !carimbo_valido(c) {
        return 0;
    }
    let n = |a: usize, b: usize| c[a..b].parse::<i64>().unwrap_or(0);
    let (a, m, d) = (n(0, 4), n(4, 6), n(6, 8));
    let (h, mi, s) = (n(9, 11), n(11, 13), n(13, 15));
    // days_from_civil (Howard Hinnant), o inverso do que `carimbo` usa
    let a2 = if m <= 2 { a - 1 } else { a };
    let era = a2.div_euclid(400);
    let yoe = a2 - era * 400;
    let mp = (m + 9) % 12;
    let doy = (153 * mp + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    let dias = era * 146_097 + doe - 719_468;
    let seg = dias * 86_400 + h * 3600 + mi * 60 + s;
    u64::try_from(seg).unwrap_or(0) * 1000
}

/// `ritfer-<carimbo>-<motivo>.colpkg`, ou com `-2`, `-3`… antes do motivo quando o nome já
/// existe (dois backups no mesmo segundo). O motivo fica sempre no fim: a interface o lê dali.
fn nome_livre(pasta: &Path, carimbo: &str, motivo: &str) -> String {
    let mut nome = format!("ritfer-{carimbo}-{motivo}.colpkg");
    let mut n = 2;
    while pasta.join(&nome).exists() {
        nome = format!("ritfer-{carimbo}-{n}-{motivo}.colpkg");
        n += 1;
    }
    nome
}

/// Chave de ordem pelo nome: o carimbo e o contador (`-2`, `-3`…) do mesmo segundo.
fn ordem_do_nome(caminho: &Path) -> (String, u32) {
    let nome = caminho.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    // ritfer-AAAAMMDD-HHMMSS[-N]-motivo.colpkg
    let partes: Vec<&str> = nome.split('-').collect();
    let carimbo = partes.get(1..3).map(|p| p.join("-")).unwrap_or_default();
    let contador = partes.get(3).and_then(|p| p.parse().ok()).unwrap_or(1);
    (carimbo, contador)
}

/// AAAAMMDD-HHMMSS em UTC, sem depender de fuso nem de biblioteca de datas.
pub(crate) fn carimbo() -> String {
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

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn carimbo_volta_ao_instante() {
        let agora = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_secs();
        let c = carimbo();
        let ms = ms_do_carimbo(&c);
        assert!(ms / 1000 <= agora + 1 && ms / 1000 + 2 >= agora, "{c} -> {ms}");
        assert_eq!(ms_do_carimbo("20000301-000000"), 951_868_800_000);
        assert_eq!(ms_do_carimbo("20261220-123456-2"), ms_do_carimbo("20261220-123456"));
        assert_eq!(ms_do_carimbo("lixo"), 0);
    }

    #[test]
    fn nomes_guardados_de_lado() {
        let b = "collection.anki2";
        assert_eq!(marca_de_guardada("collection.anki2.nao-abriu-20261220-010203", b), Some("20261220-010203"));
        assert_eq!(marca_de_guardada("collection.anki2-wal.nao-abriu-20261220-010203-2", b), Some("20261220-010203-2"));
        assert_eq!(marca_de_guardada("collection.anki2", b), None);
        assert_eq!(marca_de_guardada("collection.anki2-wal", b), None);
        assert_eq!(marca_de_guardada("collection.anki2.nao-abriu-../x", b), None);
        assert_eq!(marca_de_guardada("collection.media.nao-abriu-20261220-010203", b), None);
        assert!(!carimbo_valido("20261220-010203/../x"));
    }
}
