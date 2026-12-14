# Fase 0: resultados

Fase 0 do escopo v4.2 (seção 17.1). Começou em 14/12/2026. Tudo foi feito em cópias, em `C:\dev\ritfer\dados\` (fora do git). O perfil real do Anki só foi lido, nunca aberto pelo Anki nem pelos scripts: `oraculo/comum.py` recusa qualquer caminho dentro de `AppData\Roaming\Anki2`.

| Etapa | Situação |
|---|---|
| 0.1 Leitura e inventário | **Passou** |
| 0.3 Servidor local, backup e restauração | **Mecanismo passou com 300 arquivos de mídia.** Falta rodar com a mídia inteira, o que depende de espaço em disco |
| 0.4 rslib fora do Qt | **O lado Anki está pronto e validado. As chaves próprias foram testadas: sobrevivem, mas há um achado importante.** Falta o programa Rust, que depende de espaço em disco |
| 0.5 WASM | Não começou: decisão do autor |

## Ambiente

- Windows 11, 12 CPUs lógicas, 5,9 GB de RAM.
- **Disco C: com 1,5 GB livres de 238 GB** (medido em 14/12, ~16h). É a única unidade. Ver "Bloqueio" no fim.
- Instalado nesta fase: só o ambiente virtual `.venv-oraculo` (51 MB, fora do git), com o Python 3.14 que já existia e o pacote `anki==26.11`. O build hash do pacote é `3bd44804`, o mesmo commit do submódulo.
- O Anki instalado no PC também é 26.11. O executável não traz `python.exe`, e os `.pyc` são para o Python 3.13; por isso o oráculo usa o pacote do PyPI.
- **Não instalados:** Rust, `protoc`, Visual Studio Build Tools.

## 0.1 Leitura e inventário: passou

- Repositório git local em `C:\dev\ritfer`, ramo `main`, sem remoto. O Anki oficial está no submódulo `anki-upstream/`, na tag 26.11 (`3bd448040c3d`), em clone raso (`shallow = true` no `.gitmodules`).
- Inventário em [`inventario-reaproveitamento.md`](inventario-reaproveitamento.md): 31 trechos dos quatro projetos, com commit, licença, copyright, uso (copiar, adaptar ou referência), mudança e destino.
- Achados que corrigem o escopo:
  - o Cardly usa um commit do ramo principal do Anki, não uma tag estável;
  - o Amgi usa a tag 26.05 e é AGPL-3.0 **sem** "or later". Por isso a ponte e o despachante entram como adaptação escrita do zero;
  - o iframe das telas do Anki no Cardly acessa o documento do iframe direto, sem `sandbox`. O Ritfer não copia isso;
  - o Kioku registra dois aprendizados que valem para o 0.5: o `opt-level "s"` (o Safari do iPhone encerrava a aba com `opt-level 3`) e a ordem de gravação da mídia no navegador.

## 0.3 Servidor local, backup e restauração

Script: `oraculo/backup_restauracao.py`. Servidor: o oficial do Anki 26.11 (`python -m anki.syncserver`), ouvindo só em `127.0.0.1:27701`, com usuário e senha de teste (`oraculo/servidor.py`).

**Rodada de 14/12, com 300 arquivos de mídia (9,1 MB): 7 de 7 conferências passaram.**

| # | Conferência | Resultado |
|---|---|---|
| 1 | Cliente 1 (cópia da coleção + mídia) faz a sincronização completa (envio) e a de mídia | OK |
| 2 | Cliente 2 (vazio) recebe a coleção inteira | OK |
| 2 | Cliente 2 igual ao 1: cartões, notas, revlog e baralhos | OK |
| 2 | Mídia do cliente 2 igual: SHA-256 de cada arquivo | OK (300 de 300) |
| 3 | Backup `.colpkg` com mídia | OK (9,0 MB) |
| 4 | Restaurado numa pasta vazia igual ao cliente 1 | OK |
| 4 | Mídia restaurada igual (SHA-256) | OK (300 de 300) |
| 5 | Depois da restauração, o servidor pede | **sincronização completa** (informativo) |

O item 5 confirma a seção 7 do escopo: restaurar um backup leva a uma sincronização completa, e o app precisa mostrar a tela que explica os dois lados antes dela.

**Falta:** rodar `python backup_restauracao.py ..\dados\e3 --midia 0`, com a mídia inteira (16.396 arquivos; o perfil tem 308 MB). O cliente 1, o servidor, o cliente 2, o backup e a restauração guardam cada um uma cópia da mídia. Isso não cabe com folga em 1,5 GB livres.

## 0.4 rslib fora do Qt

### O oráculo (lado Anki): pronto e validado

Scripts em `oraculo/`:

- `gerar_roteiro.py`: prepara uma cópia-base, responde N cartões na ordem da fila e grava o roteiro. Cada passo guarda o cartão, a nota, o horário fixo da resposta e o tempo gasto. Grava também o estado final: o revlog inteiro e todos os cartões.
- `reproduzir.py`: reproduz o roteiro numa segunda cópia da mesma base. Usa `GetSchedulingStates` e `AnswerCard`, a mesma sequência que o programa Rust fará pela ponte única.
- `comparar.py`: compara o revlog inteiro, coluna por coluna, e todos os cartões.

**Limitação medida no código do rslib 26.11:** não dá para fixar o relógio. `TimestampSecs::now()` lê a hora do sistema, e só a variável `ANKI_TEST_MODE` mexe nele, para outra finalidade. Os horários das respostas são fixos (`answered_at_millis`), e por isso o revlog sai idêntico. Duas colunas dos cartões dependem do segundo em que o programa rodou e são normalizadas:

- `cards.mod` é ignorada;
- nos cartões em aprendizado do dia, o `due` é um horário Unix ("agora + intervalo com fuzz"). Compara-se `due - mod`, com tolerância de 1 s.

O dia do Anki tem de ser o mesmo nos dois lados: o script recusa reproduzir se o dia mudou.

**Preparo:** a coleção do autor tem 1.170 cartões, 1.000 revisões vencidas hoje (o limite diário é 1.000), nenhum cartão novo e usa o **SM-2** (FSRS desligado). Para cobrir os quatro tipos de cartão, a cópia-base:

- ganha 30 cartões tornados novos ("esquecer");
- tem o limite de novos de hoje aumentado em 30;
- tem a opção "novos ignoram o limite de revisões" ligada;
- no cenário FSRS, tem o FSRS ligado.

O preparo roda uma vez só, e os dois lados partem da mesma base, porque o "esquecer" grava no revlog uma linha com a hora real. Os cartões em (re)aprendizado são respondidos antes da hora em 1 de cada 5 passos. O rslib aceita isso para cartões em aprendizado; para cartões novos fora da ordem da fila, ele recusa com `not at top of queue`.

**Rodada de 14/12, Python contra Python** (valida o método antes de existir o lado Rust):

| Cenário | Respostas | Revlog | Cartões | Resultado |
|---|---|---|---|---|
| SM-2 | 300 (7 novos, 4 aprendizado, 238 revisão, 51 reaprendizado) | 8.689 × 8.689 linhas | 1.170 × 1.170 | **IGUAIS** |
| FSRS | 300 (mesma distribuição) | 8.689 × 8.689 linhas | 1.170 × 1.170 | **IGUAIS** |

A fila do lado que reproduz teve a mesma ordem do oráculo em todos os passos.

**Falta: o programa Rust.** Ele lê o mesmo `roteiro.json`, abre uma cópia da mesma base, faz `GetSchedulingStates` e `AnswerCard` para cada passo pelo `run_service_method` do rslib, fecha a coleção e roda `comparar.py`. Depende do Rust e de um compilador C (ver "Bloqueio").

### Chaves próprias na tabela `config` (escopo 17.9 e 17.13)

Script: `oraculo/chaves_config.py`, com o servidor local. **Rodada de 14/12: 7 de 8 conferências passaram; a que falhou é um achado esperado pelo código.**

| # | Conferência | Resultado |
|---|---|---|
| 1 | A grava `ritfer:estado` e envia a coleção inteira | OK |
| 2 | B (vazio) recebe a coleção inteira, e a chave chega igual | OK |
| 3 | A chave sobrevive ao "Verificar banco de dados" do Anki | OK |
| 3 | A sincronização normal leva as respostas de B para A | OK |
| 3 | A chave continua igual nos dois depois da sincronização normal | OK |
| 4 | **Conflito, só com o protocolo do Anki:** A muda a chave offline; B responde um cartão depois e sincroniza primeiro; A sincroniza depois | **FALHA: a mudança de A se perde** |
| 5 | O mesmo conflito com a junção do Ritfer | OK: a mudança de A chega a B |

**Por que a 4 falha (lido no código, `rslib/src/sync/collection/changes.rs` e `storage/config/mod.rs`):** na sincronização normal, a tabela `config` não é juntada por chave. Só o lado com a coleção modificada mais recentemente manda a sua `config`, e manda a tabela inteira. O outro lado apaga a tabela (`delete from config`) e grava a recebida. Basta qualquer mudança mais nova do outro lado, mesmo uma resposta de cartão, para uma mudança de chave feita offline sumir.

**Consequência para o escopo:**

- **17.9:** guardar o estado na `config` continua valendo. A chave sobrevive à sincronização completa, à normal e ao "Verificar banco de dados";
- **17.13:** "vence a mais recente por chave" **não vem do Anki**. Tem de ser feito pela camada do Ritfer em volta de toda sincronização: guardar as chaves `ritfer:*` antes, sincronizar, juntar por `mtime` e, se algo mudou, gravar e sincronizar de novo. O teste 5 mostra que isso funciona com o protocolo do Anki;
- **Limite:** se o Anki do PC sincronizar entre o "antes" e o "depois" de um aparelho, a junção ainda funciona, porque o aparelho guardou suas chaves antes. Uma mudança feita offline num aparelho que nunca mais roda o Ritfer se perde.

**"Abrir no Anki original":** feito com o pacote `anki` 26.11, o mesmo núcleo (build `3bd44804`) do Anki do PC, incluindo o "Verificar banco de dados". Abrir a cópia na interface gráfica do Anki ainda não foi feito.

## Bloqueio: espaço em disco

O disco C: tem **1,5 GB livres** (medido; caiu de 2,1 GB para 1,5 GB durante a sessão, e esta sessão ocupou ~100 MB). Faltam duas coisas:

1. **0.3 com a mídia inteira:** cerca de 1,2 GB de cópias ao mesmo tempo (estimativa: 4 cópias de ~300 MB).
2. **0.4, programa Rust:**
   - Rust 1.99.0 (fixado pelo Anki em `rust-toolchain.toml`);
   - um compilador C para as dependências do rslib que têm código C (SQLite, zstd, ring);
   - o `protoc`;
   - o `target/` da compilação.

   Não medi; a estimativa é de 6 a 10 GB livres.

Pastas grandes, medidas em 14/12 (nada foi apagado):

| Pasta | Tamanho |
|---|---|
| `C:\Games` | 110.032 MB |
| `Downloads` | 12.636 MB |
| `C:\Windows\SoftwareDistribution\Download` (cache do Windows Update) | 7.433 MB |
| Lixeira (inclui a pasta `Flash`) | 2.158 MB |
| `C:\$WinREAgent` | 1.458 MB |
| `AppData\Local\npm-cache` | 1.159 MB |
| `AppData\Local\Temp` | 899 MB |
| `AppData\Local\ms-playwright` | 718 MB |

Caminhos possíveis:

- **(a) liberar espaço e compilar aqui.** Só o cache do Windows Update, a Lixeira e o cache do npm somam 10.750 MB, sem dado pessoal; a "Limpeza de Disco" do Windows limpa os dois primeiros;
- **(b) compilar no GitHub Actions**, como o escopo prevê para "não compilou na máquina". Exige um repositório privado no GitHub e push, que dependem do OK do autor. O executável volta como artefato e roda aqui contra a cópia. Cada ajuste no código Rust vira uma volta no CI.

## Como repetir

```powershell
cd C:\dev\ritfer\oraculo
$env:PYTHONIOENCODING = "utf-8"
..\.venv-oraculo\Scripts\python.exe gerar_roteiro.py ..\dados\e04\sm2\oraculo --respostas 300
..\.venv-oraculo\Scripts\python.exe reproduzir.py ..\dados\e04\sm2\oraculo ..\dados\e04\sm2\python
..\.venv-oraculo\Scripts\python.exe comparar.py ..\dados\e04\sm2\oraculo\estado.json ..\dados\e04\sm2\python\estado.json
..\.venv-oraculo\Scripts\python.exe chaves_config.py ..\dados\e1
..\.venv-oraculo\Scripts\python.exe backup_restauracao.py ..\dados\e3 --midia 300
```

A cópia de partida é `dados\original\collection.anki2`, somente leitura. É uma cópia do arquivo do perfil feita em 14/12, com o mesmo SHA-256 do original.
