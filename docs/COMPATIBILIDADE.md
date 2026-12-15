# Compatibilidade com o Anki

O que o Ritfer mostra, o que só preserva e o que ainda não suporta (escopo, seção 9). A coleção é a do próprio Anki, aberta pelo rslib 26.11. Por isso, o que o Ritfer não mostra continua guardado e intacto, e volta a aparecer no Anki original.

Estado em 14/12/2026, fim da fase 0. **"Conferido"** quer dizer testado nos experimentos (ver [fase-0.md](fase-0.md)).

## Estudo e agendamento

| Recurso do Anki | No Ritfer | Observação |
|---|---|---|
| Fila do dia (novos, aprendizado, revisão) | Mostra | Pelo `get_queued_cards` do rslib |
| Responder (De novo, Difícil, Bom, Fácil) | Mostra | **Conferido:** revlog e cartões iguais ao Anki em 4 cenários de 300 e 600 respostas |
| SM-2 | Mostra | É o agendador da coleção do autor; conferido |
| FSRS-6 | Mostra | Conferido com o FSRS ligado numa cópia |
| Intervalos nos botões | Mostra | Rótulos do Anki em pt-BR, reescritos na forma natural |
| Desfazer | Mostra | Pelo `undo` do rslib (Ctrl+Z) |
| Corrigir a última resposta | Mostra | Desfazer e responder de novo |
| Baralhos filtrados | Mostra, em parte | O planejador cria e reconstrói o "Recuperação"; os outros filtrados o rslib estuda, e a interface ainda não cria nem edita |
| Subbaralhos | Preserva | A árvore vem do rslib; a lista mostra o nível de cima |
| Limites "Today only", easy days, load balancer | Preserva | O rslib aplica; não há tela para mudar |
| Opções do baralho | Preserva | Fase 0.7/4: tela do Anki embutida ou redesenhada |

## Cartões

| Recurso | No Ritfer | Observação |
|---|---|---|
| Modelos com HTML e CSS | Mostra | Iframe isolado, com o CSS do modelo |
| Áudio `[sound:…]` | Mostra | Tocado pelo app, fora do iframe; R repete |
| Imagens da coleção | Mostra | Servidas pelo protocolo de mídia (Tauri) ou pelo servidor de desenvolvimento |
| Modo noturno do modelo | Mostra | Classes `nightMode` e `night_mode`, como no Anki |
| JavaScript nos modelos | **Não suporta** | O iframe não roda scripts (segurança). Modelos que dependem de JS aparecem sem o efeito |
| MathJax | Não suporta ainda | Entra no iframe isolado (escopo 17.5b) |
| LaTeX | Preserva | O app não gera LaTeX; mostra só imagens já geradas |
| Digitar a resposta (`{{type:…}}`) | Não suporta ainda | P1 do escopo |
| Oclusão de imagem | Preserva | Fase 4 |
| TTS do modelo (`{{tts}}`) | Não suporta ainda | P1: voz por idioma |

## Coleção e dados

| Recurso | No Ritfer | Observação |
|---|---|---|
| Abrir a coleção do Anki | Mostra | A mesma `collection.anki2`, sem conversão |
| Chaves próprias na `config` | — | Conferido: sobrevivem à sincronização e ao "Verificar banco de dados" (com a regra de junção; ver [SYNC.md](SYNC.md)) |
| Sincronizar com o servidor | Mostra | Tela Dados: entrar, sincronizar, decisão antes da completa, histórico |
| Backup `.colpkg` com mídia e restauração | Mostra | Tela Dados; conferido com 16.396 arquivos |
| Adicionar e editar notas | Não suporta ainda | Fase 4 (editor do Anki embutido ou redesenhado) |
| Navegador de cartões | Não suporta ainda | Fase 4 |
| Estatísticas do Anki | Parcial | O mapa do ritmo usa o revlog; os gráficos do Anki entram na fase 4 |
| Importar `.colpkg` (backup inteiro do Anki) | Mostra | Primeira abertura e tela Dados, no app |
| Importar `.apkg` e CSV | Não suporta ainda | O rslib faz; falta a tela |
| Add-ons Python | Não suporta | Fora do escopo; os essenciais viram recursos (escopo, seção 6) |

## Plataformas

| Plataforma | Estado |
|---|---|
| Windows (Tauri 2) | Fase 0.6: a interface e a fila do dia pelo rslib |
| Navegador no PC (PWA, núcleo em wasm) | Fase 0.5: passou no PC |
| iPhone (PWA) | Falta o teste do 0.5 no aparelho |
| Android (Tauri 2) | Fase 3 |
