// Ritfer: o desfazer geral, com o nome da ação (onda 2, D11 e B1 a B5).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// A pilha é a do rslib. Aqui ficam três cuidados em volta dela:
//
// - o nome da ação no nosso vocabulário: o rslib devolve o texto dele em português ("Mudar
//   Baralho", "Esquecer Cartão"), que a tela não usa;
// - uma ação feita de várias operações (criar o baralho, criar o tipo, criar os cartões) vira um
//   passo só (`em_um_passo`, com `add_custom_undo_entry` e `merge_undo_entries`);
// - escolher um baralho para estudar também é uma operação do Anki e entra na pilha. Para quem
//   toca em "Desfazer", isso não é uma ação: o desfazer passa por cima dela e desfaz a de baixo.

use anki_proto::generic::UInt32;

use super::*;

/// O texto do rslib em pt-BR (ftl/core-repo/core/pt-BR) e o nosso. O que não estiver aqui sai
/// como o Anki escreve.
const NOMES: [(&str, &str); 35] = [
    ("Adicionar Baralho", "Criar baralho"),
    ("Adicionar Nota", "Criar cartões"),
    ("Responder Cartão", "Responder"),
    ("Avaliar Agora", "Responder"),
    ("Ocultar", "Adiar cartões"),
    ("Suspenso", "Suspender cartões"),
    ("Remover Ocultação/Suspensão", "Reativar cartões"),
    ("Estudo Personalizado", "Estudo extra"),
    ("Cartões Vazios", "Excluir cartões vazios"),
    ("Importar", "Importar"),
    ("Excluir Baralho", "Excluir baralho"),
    ("Renomear Baralho", "Renomear baralho"),
    ("Mudar Baralho", "Mudar de baralho"),
    ("Atualizar Baralho", "Mudar baralho"),
    ("Opções do Baralho", "Mudar opções do baralho"),
    ("Excluir Nota", "Excluir cartões"),
    ("Atualizar Nota", "Editar cartão"),
    ("Atualizar Cartão", "Mudar cartão"),
    ("Esquecer Cartão", "Zerar cartões"),
    ("Definir Data de Revisão", "Mudar a data"),
    ("Definir Bandeira", "Mudar a bandeira"),
    ("Reposicionar", "Mudar a ordem dos novos"),
    ("Localizar e Substituir", "Substituir texto"),
    ("Atualizar Etiqueta", "Mudar etiquetas"),
    ("Remover Etiqueta", "Tirar etiquetas"),
    ("Renomear Etiqueta", "Renomear etiqueta"),
    ("Limpar Etiquetas Não-usadas", "Limpar etiquetas"),
    ("Criar Baralho", "Montar o plano"),
    ("Devolver cartões", "Desmontar o plano"),
    ("Adicionar Tipo de Nota", "Criar tipo de cartão"),
    ("Atualizar Tipo de Nota", "Mudar tipo de cartão"),
    ("Remover Tipo de Nota", "Excluir tipo de cartão"),
    ("Mudar Tipo de Nota", "Trocar o tipo"),
    ("Oclusão de Imagem", "Criar cartões de imagem"),
    ("Preferências", "Mudar preferências"),
];
const SELECAO: &str = "Selecionar Baralho";
/// Montar e guardar a fatia da revisão final (prova.rs) também não são ações da pessoa.
pub(crate) const MONTAR_PROVA: &str = "Montar a revisão final";
pub(crate) const GUARDAR_PROVA: &str = "Guardar a revisão final";

/// O passo é do app, e não de quem estuda: o desfazer passa por cima dele.
fn interno(op: &str) -> bool {
    [SELECAO, MONTAR_PROVA, GUARDAR_PROVA].contains(&op)
}

/// O nome do Anki sem o preenchimento invisível que algumas traduções trazem no fim (U+FFA0).
fn limpo(do_anki: &str) -> &str {
    do_anki.trim_matches(|c: char| c.is_whitespace() || c == '\u{ffa0}')
}

fn nome_da_acao(do_anki: &str) -> String {
    let n = limpo(do_anki);
    NOMES.iter().find(|(a, _)| *a == n).map_or(n, |(_, nosso)| nosso).to_string()
}

fn mudou(m: &OpChanges) -> bool {
    m.card || m.note || m.deck || m.tag || m.notetype || m.config || m.deck_config || m.mtime
}

impl Nucleo {
    fn pilha(&self) -> Result<UndoStatus> {
        self.ponte.chamar(COL, "get_undo_status", &Empty {})
    }

    /// Junta as operações de `f` num passo só do desfazer, com o nome `nome`. Se `f` parar no meio
    /// por um erro nosso, o que ela já fez é desfeito. Um erro do rslib limpa a pilha (é como ele
    /// volta atrás da própria operação), e aí o que veio antes dela fica: confira tudo antes.
    pub(crate) fn em_um_passo<T>(&self, nome: &str, f: impl FnOnce(&Self) -> Result<T>) -> Result<T> {
        let alvo: UInt32 =
            self.ponte.chamar(COL, "add_custom_undo_entry", &anki_proto::generic::String { val: nome.into() })?;
        let r = f(self);
        let junto: Result<OpChanges> = self.ponte.chamar(COL, "merge_undo_entries", &alvo);
        if let Ok(m) = junto {
            // nada mudou: um passo vazio na pilha faria o "Desfazer" não fazer nada
            if r.is_err() || !mudou(&m) {
                let _: Result<OpChangesAfterUndo> = self.ponte.chamar(COL, "undo", &Empty {});
            }
        }
        r
    }

    fn baralho_atual(&self) -> Result<i64> {
        Ok(self.ponte.chamar::<anki_proto::decks::Deck>(DECKS, "get_current_deck", &Empty {})?.id)
    }

    /// Escolhe o baralho do estudo. O que estava no topo da pilha fica anotado, porque a escolha
    /// entra por cima (ver o começo do arquivo).
    pub(crate) fn escolher_baralho(&mut self, did: i64) -> Result<()> {
        // a fatia da revisão final só existe enquanto se está nela
        let fatia = self.fatia_da_prova();
        if fatia != 0 && fatia != did {
            self.prova_guardar()?;
        }
        self.por_cima(|n| {
            let _: OpChanges = n.ponte.chamar(DECKS, "set_current_deck", &DeckId { did })?;
            Ok(())
        })
    }

    /// Faz um passo interno do app e anota o que estava no topo da pilha, que é o que o próximo
    /// "Desfazer" vai desfazer.
    pub(crate) fn por_cima<T>(&mut self, f: impl FnOnce(&mut Self) -> Result<T>) -> Result<T> {
        let antes = self.pilha()?;
        if antes.undo.is_empty() {
            self.sob_escolha.clear();
        }
        let r = f(self)?;
        let depois = self.pilha()?;
        if interno(limpo(&depois.undo)) && depois.last_step != antes.last_step {
            let em_cima = if interno(limpo(&antes.undo)) {
                self.sob_escolha.last().cloned().flatten()
            } else {
                Some((antes.undo, antes.last_step)).filter(|(u, _)| !u.is_empty())
            };
            self.sob_escolha.push(em_cima);
        }
        Ok(r)
    }

    /// O que o próximo "Desfazer" desfaria, por baixo dos passos internos: o nome do Anki e o número do passo.
    fn topo_real(&self) -> Result<Option<(String, u32)>> {
        let p = self.pilha()?;
        Ok(match limpo(&p.undo) {
            "" => None,
            topo if interno(topo) => self.sob_escolha.last().cloned().flatten(),
            _ => Some((p.undo, p.last_step)),
        })
    }

    /// `{"m": "desfazer", passo?}`: `{ok, acao, desfeito}`, ou `{ok: false, motivo}`. Com `passo` (o de
    /// `desfazer_estado`), só desfaz se ele ainda for o último: o aviso velho não desfaz outra ação.
    pub(crate) fn desfazer(&mut self, passo: Option<u32>) -> Result<Value> {
        if let Some(p) = passo {
            if self.topo_real()?.map(|t| t.1) != Some(p) {
                return Ok(json!({ "ok": false, "motivo": "outra" }));
            }
        }
        let estudando = self.baralho_atual()?;
        let mut pulou = false;
        let acao = loop {
            if self.pilha()?.undo.is_empty() {
                self.sob_escolha.clear();
                break None;
            }
            let r: OpChangesAfterUndo = self.ponte.chamar(COL, "undo", &Empty {})?;
            if !interno(limpo(&r.operation)) {
                break Some(nome_da_acao(&r.operation));
            }
            self.sob_escolha.pop();
            pulou = true;
        };
        // a escolha do baralho continua valendo. Só ao desfazer uma resposta o baralho volta junto:
        // é nele que o cartão reaparece
        if pulou && acao.as_deref() != Some("Responder") {
            let existe: Result<anki_proto::decks::Deck> = self.ponte.chamar(DECKS, "get_deck", &DeckId { did: estudando });
            if existe.is_ok() {
                self.escolher_baralho(estudando)?;
            }
        }
        Ok(match acao {
            Some(a) => json!({ "ok": true, "acao": a, "desfeito": a }),
            None => json!({ "ok": false, "motivo": "nada para desfazer" }),
        })
    }

    /// `{"m": "desfazer_estado"}`: `{acao, passo}`, o que o próximo desfazer desfaria; nulo = nada.
    pub(crate) fn desfazer_estado(&self) -> Result<Value> {
        let topo = self.topo_real()?;
        Ok(json!({ "acao": topo.as_ref().map(|t| nome_da_acao(limpo(&t.0))), "passo": topo.map(|t| t.1) }))
    }
}
