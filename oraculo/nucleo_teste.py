# Ritfer: testes de integração do ritfer-core (planejador, backups, sincronização).
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
"""Conversa com o núcleo em Rust (exemplo `repl`) por um pipe, numa cópia da coleção.

 A. Planejador limpo (escopo 17.13): depois de aplicar o plano, a única diferença
    que o Anki do PC enxerga é o baralho "Recuperação", os cartões que entraram nele,
    o baralho atual e as chaves ritfer:*. Ao encerrar, os cartões voltam como estavam.
 B. Backup com mídia e restauração pelo núcleo.
 C. Sincronização pelo núcleo com a junção das chaves ritfer:* (o cliente A é o Anki
    oficial em Python; o B é o Ritfer).
 D. Saúde do "Difícil" na coleção.
 E. Primeira abertura: importar sem coleção aberta.
 F. Adiar e suspender, com o desfazer do Anki.
 G. Resposta digitada ({{type:Campo}} e {{type:cloze:Campo}}), comparada pelo Anki.
 H. Editar a nota de um cartão, com o desfazer do Anki.
 I. Busca com a sintaxe do Anki e as linhas do navegador do Anki.
 J. Áudio da voz no cartão: mídia gravada, [sound:] no campo, troca e desfazer.

Uso: python nucleo_teste.py DIR_SAIDA
"""

from __future__ import annotations

import json
import shutil
import sqlite3
import subprocess
import sys
import time
from pathlib import Path

from comum import abrir, nova_copia, recusar_perfil_real
from servidor import ENDPOINT, SENHA, USUARIO, Servidor, entrar, sincronizar

RAIZ = Path(__file__).resolve().parent.parent
REPL = RAIZ / "target" / "debug" / "examples" / ("repl.exe" if sys.platform == "win32" else "repl")
resultados: list[bool] = []


def conferir(nome: str, ok: bool, detalhe: str = "") -> None:
    resultados.append(ok)
    print(("OK   " if ok else "FALHA"), nome, detalhe)


class Repl:
    def __init__(self, pasta_dados: Path):
        self.p = subprocess.Popen([str(REPL), str(pasta_dados)], stdin=subprocess.PIPE,
                                  stdout=subprocess.PIPE, text=True, encoding="utf-8")

    def __call__(self, **pedido) -> dict:
        self.p.stdin.write(json.dumps(pedido) + "\n")
        self.p.stdin.flush()
        return json.loads(self.p.stdout.readline())

    def fechar(self) -> None:
        self(m="fechar")
        self.p.stdin.close()
        self.p.wait(timeout=30)


def tabela(caminho: Path, sql: str) -> list:
    con = sqlite3.connect(f"file:{caminho.as_posix()}?mode=ro", uri=True)
    try:
        return con.execute(sql).fetchall()
    finally:
        con.close()


def teste_plano(saida: Path) -> None:
    col = nova_copia(saida / "plano")
    cfg_antes = dict(tabela(col, "select key, val from config"))
    cartoes_antes = {r[0]: r for r in tabela(col, "select id, did, odid, due, odue, queue, type, ivl from cards")}
    decks_antes = {r[0] for r in tabela(col, "select name from decks")}
    n = Repl(saida / "plano-dados")
    n(m="abrir", caminho=str(col))
    n(m="config_gravar", chave="ritfer:plano", valor={"modo": "prazo", "dias": 14})
    r = n(m="plano_aplicar", cota=84)
    conferir("A. plano aplicado", "deck_id" in r, json.dumps(r, ensure_ascii=False)[:160])
    fila = n(m="fila")
    conferir("A. a fila do dia vem do filtrado", fila.get("cartao") is not None,
             f"contagens {fila.get('contagens')}")
    n.fechar()

    decks_depois = {r[0] for r in tabela(col, "select name from decks")}
    conferir("A. só o baralho Recuperação a mais", decks_depois - decks_antes == {"Recuperação"},
             str(decks_depois - decks_antes))
    cfg_depois = dict(tabela(col, "select key, val from config"))
    mudaram = {k for k in cfg_depois if cfg_antes.get(k) != cfg_depois[k]} | (cfg_antes.keys() - cfg_depois.keys())
    # lastUnburied: o agendador do Anki grava ao abrir a fila num dia novo (o Anki do PC também);
    # muda sempre que a cópia original é de outro dia
    fora = {k for k in mudaram if not k.startswith("ritfer:")} - {"curDeck", "activeDecks", "lastUnburied"}
    conferir("A. config: só ritfer:*, curDeck, activeDecks e lastUnburied mudaram", not fora,
             f"mudaram: {sorted(mudaram)}")
    cartoes_depois = {r[0]: r for r in tabela(col, "select id, did, odid, due, odue, queue, type, ivl from cards")}
    movidos = [c for c in cartoes_antes if cartoes_antes[c] != cartoes_depois[c]]
    no_filtrado = [c for c in movidos if cartoes_depois[c][2] != 0]
    conferir("A. só os cartões da cota mudaram, e todos foram para o filtrado",
             len(movidos) == 84 and len(no_filtrado) == 84, f"{len(movidos)} mudaram, {len(no_filtrado)} no filtrado")

    n = Repl(saida / "plano-dados")
    n(m="abrir", caminho=str(col))
    n(m="plano_encerrar")
    n.fechar()
    cartoes_fim = {r[0]: r for r in tabela(col, "select id, did, odid, due, odue, queue, type, ivl from cards")}
    voltaram = all(cartoes_fim[c] == cartoes_antes[c] for c in cartoes_antes)
    conferir("A. ao encerrar, os cartões voltam exatamente como estavam", voltaram)
    conferir("A. e o baralho Recuperação some",
             "Recuperação" not in {r[0] for r in tabela(col, "select name from decks")})


def teste_backup(saida: Path) -> None:
    col = nova_copia(saida / "backup")
    n = Repl(saida / "backup-dados")
    n(m="abrir", caminho=str(col))
    b = n(m="backup_criar")
    conferir("B. backup criado", "nome" in b, f"{b.get('nome')} ({b.get('bytes', 0) / 2**20:.1f} MB)")
    fila = n(m="fila")
    n(m="responder", card_id=fila["cartao"]["id"], nota=3, tempo_ms=4000)
    revlog_depois = n(m="resumo")
    lista = n(m="backups")
    conferir("B. backup aparece na lista", any(i["nome"] == b.get("nome") for i in lista["itens"]))
    r = n(m="backup_restaurar", nome=b["nome"])
    conferir("B. restaurado, com backup da coleção anterior", r.get("ok") is True, str(r.get("backup_anterior")))
    n.fechar()
    revlog = tabela(col, "select count() from revlog")[0][0]
    original = tabela(nova_copia(saida / "backup-ref"), "select count() from revlog")[0][0]
    conferir("B. a resposta dada depois do backup sumiu (coleção voltou ao backup)", revlog == original,
             f"revlog {revlog}, original {original}")
    del revlog_depois


def teste_sync(saida: Path) -> None:
    with Servidor(saida / "servidor"):
        a_col = nova_copia(saida / "a")
        a = abrir(a_col)
        auth_a = entrar(a)
        conferir("C. A (Anki oficial) envia a coleção inteira", sincronizar(a, auth_a) == "completa-envio")

        (saida / "b").mkdir(parents=True, exist_ok=True)
        b_col = saida / "b" / "collection.anki2"
        shutil.copyfile(nova_copia(saida / "vazia-ref"), b_col)  # B começa com a mesma base local
        b = Repl(saida / "b-dados")
        b(m="abrir", caminho=str(b_col))
        b(m="entrar", usuario=USUARIO, senha=SENHA, endpoint=ENDPOINT)
        r = b(m="sincronizar")
        conferir("C. B (Ritfer) não faz completa sozinho", r.get("resultado") == "pede_completa", str(r))
        r = b(m="sincronizar_completa", sentido="receber")
        conferir("C. B recebe tudo, com snapshot antes", r.get("resultado") == "feita" and bool(r.get("snapshot")),
                 str(r.get("snapshot")))

        # B muda a chave offline; depois A responde e sincroniza primeiro
        b(m="config_gravar", chave="ritfer:plano", valor={"modo": "prazo", "dias": 21})
        time.sleep(1.1)
        from anki.scheduler.v3 import CardAnswer
        qc = a.sched.get_queued_cards(fetch_limit=1).cards[0]
        card = a.get_card(qc.card.id)
        card.start_timer()
        a.sched.answer_card(a.sched.build_answer(card=card, states=qc.states, rating=CardAnswer.GOOD))
        sincronizar(a, auth_a)
        r = b(m="sincronizar")
        conferir("C. B sincroniza com junção da chave", r.get("juncao") == ["ritfer:plano"], str(r))
        conferir("C. a resposta de A desceu para B", r.get("desceram") == 1, f"desceram {r.get('desceram')}")
        v = b(m="config_ler", chave="ritfer:plano")["valor"]
        sincronizar(a, auth_a)
        va = a.get_config("ritfer:plano", None)
        conferir("C. a mudança de B sobreviveu e chegou em A", v.get("dias") == 21 and va and va.get("dias") == 21,
                 f"B {v.get('dias')}, A {va and va.get('dias')}")
        h = b(m="historico_sync")
        conferir("C. histórico do aparelho com 3 sincronizações", len(h["itens"]) == 3,
                 ", ".join(i["tipo"] + ":" + i["resultado"] for i in h["itens"]))

        # a revisão final da prova vive num baralho temporário, que é só deste aparelho
        montada = next((n for d in b(m="baralhos")["baralhos"] if not d["filtrado"]
                        and (n := b(m="prova_montar", deck_id=d["id"], desde=1, cota=5).get("cartoes", 0))), 0)
        r = b(m="sincronizar_completa", sentido="enviar")
        no_servidor = next((saida / "servidor").rglob("collection.anki2"))
        emprestados = tabela(no_servidor, "select count() from cards where odid != 0")[0][0]
        conferir("C. a completa não leva a revisão final montada",
                 montada > 0 and r.get("resultado") == "feita" and emprestados == 0,
                 f"montada com {montada}, no servidor {emprestados}, {r.get('resultado')}")
        b.fechar()
        a.close()


def teste_saude(saida: Path) -> None:
    col = nova_copia(saida / "saude")
    n = Repl(saida / "saude-dados")
    n(m="abrir", caminho=str(col))
    s = n(m="saude")
    n.fechar()
    pct = lambda x: "—" if x is None else f"{100 * x:.0f}%"
    conferir("D. saúde calculada", "aviso" in s,
             f"{s['revisoes']} revisões, Difícil em {pct(s['fatia_dificil'])}; passou na seguinte: "
             f"depois do Difícil {pct(s['passou_depois_dificil'])}, depois do Bom {pct(s['passou_depois_bom'])}; "
             f"aviso: {s['aviso']}")


def teste_emergencia(saida: Path) -> None:
    """Adiar e suspender tiram o cartão da fila, e o desfazer do Anki devolve."""
    col = nova_copia(saida / "emergencia")
    n = Repl(saida / "emergencia-dados")
    n(m="abrir", caminho=str(col))
    c = n(m="fila")["cartao"]
    antes_ms = int(time.time() * 1000)
    resp = n(m="responder", card_id=c["id"], nota=3, tempo_ms=3000)
    volta = resp.get("volta_ms")
    conferir("F. responder diz quando o cartão volta (depois de agora)", isinstance(volta, int) and volta > antes_ms,
             f"volta em {(volta - antes_ms) / 86_400_000:.1f} dias" if isinstance(volta, int) else str(resp))
    n(m="desfazer")
    for acao in ("adiar", "suspender"):
        antes = n(m="fila")["cartao"]["id"]
        r = n(m=acao, card_id=antes)
        depois = n(m="fila")["cartao"]["id"]
        d = n(m="desfazer")
        volta = n(m="fila")["cartao"]["id"]
        conferir(f"F. {acao}: sai da fila e o desfazer devolve",
                 r.get("ok") is True and depois != antes and d.get("ok") is True and volta == antes,
                 f"{antes} -> {depois} -> {volta}")
    n.fechar()


def teste_primeira_abertura(saida: Path) -> None:
    """Sem coleção aberta (primeira abertura), importar um backup cria a coleção."""
    col = nova_copia(saida / "origem-import")
    n = Repl(saida / "origem-import-dados")
    n(m="abrir", caminho=str(col))
    b = n(m="backup_criar")
    n.fechar()
    pacote = saida / "origem-import-dados" / "backups" / b["nome"]
    destino = saida / "primeira" / "collection.anki2"
    n = Repl(saida / "primeira-dados")
    r = n(m="importar", origem=str(pacote), destino=str(destino))
    conferir("E. primeira abertura: importa sem coleção aberta", r.get("ok") is True and r.get("aberta") is True,
             json.dumps(r, ensure_ascii=False)[:160])
    e = n(m="resumo")
    conferir("E. e a coleção importada responde", e.get("cartoes", 0) > 0, f"{e.get('cartoes')} cartões")
    n.fechar()


def modelo_digitar(a, nome: str, cloze: bool):
    """Um tipo de nota com resposta digitada, criado na cópia (não depende do idioma da coleção)."""
    mm = a.models
    m = mm.new(nome)
    campos = ("Text",) if cloze else ("Front", "Back")
    for c in campos:
        mm.add_field(m, mm.new_field(c))
    t = mm.new_template("Card 1")
    if cloze:
        m["type"] = 1
        t["qfmt"] = t["afmt"] = "{{cloze:Text}}<br>{{type:cloze:Text}}"
    else:
        t["qfmt"] = "{{Front}}\n\n{{type:Back}}"
        t["afmt"] = "{{Front}}\n\n<hr id=answer>\n\n{{type:Back}}"
    mm.add_template(m, t)
    mm.add(m)
    return mm.by_name(nome)


def teste_digitar(saida: Path) -> None:
    """A marca [[type:...]] sai da frente; comparar põe a comparação do Anki no verso."""
    col = nova_copia(saida / "digitar")
    a = abrir(col)
    d_basico = a.decks.id("Ritfer digitar")
    n = a.new_note(modelo_digitar(a, "Ritfer digitar", cloze=False))
    n["Front"], n["Back"] = "casa", "house"
    a.add_note(n, d_basico)
    d_cloze = a.decks.id("Ritfer digitar lacuna")
    n = a.new_note(modelo_digitar(a, "Ritfer digitar lacuna", cloze=True))
    n["Text"] = "O {{c1::rio}} corre para o mar."
    a.add_note(n, d_cloze)
    a.close()

    r = Repl(saida / "digitar-dados")
    r(m="abrir", caminho=str(col))
    r(m="escolher_baralho", deck_id=d_basico)
    c = r(m="fila")["cartao"]
    conferir("G. a fila diz qual campo digitar e tira a marca da frente",
             (c.get("digitar") or {}).get("campo") == "Back" and "[[type:" not in c["frente"]
             and "[[type:" in c["verso"], json.dumps(c.get("digitar"), ensure_ascii=False))
    certo = r(m="comparar", card_id=c["id"], digitado="house")
    errado = r(m="comparar", card_id=c["id"], digitado="hause")
    vazio = r(m="comparar", card_id=c["id"], digitado="")
    conferir("G. comparar: certo, errado e sem digitar",
             certo.get("certo") is True and "typeGood" in certo["verso"] and "[[type:" not in certo["verso"]
             and errado.get("certo") is False and "typeBad" in errado["verso"]
             and vazio.get("certo") is False and "house" in vazio["verso"],
             f"certo={certo.get('certo')}, errado={errado.get('certo')}, vazio={vazio.get('certo')}")
    conferir("G. a linha da resposta fica antes da comparação",
             certo["verso"].find("<hr id=answer>") < certo["verso"].find("ritfer-digitado"))
    r(m="escolher_baralho", deck_id=d_cloze)
    c = r(m="fila")["cartao"]
    certo = r(m="comparar", card_id=c["id"], digitado="rio")
    conferir("G. lacuna: o esperado é só a lacuna do cartão",
             c.get("digitar") is not None and certo.get("certo") is True,
             f"certo={certo.get('certo')}")
    r.fechar()


def teste_edicao(saida: Path) -> None:
    """nota_ler e nota_gravar: o cartão sai renderizado de novo, e o desfazer do Anki volta a nota."""
    col = nova_copia(saida / "edicao")
    n = Repl(saida / "edicao-dados")
    n(m="abrir", caminho=str(col))
    c = n(m="fila")["cartao"]
    nota = n(m="nota_ler", card_id=c["id"])
    conferir("H. nota_ler traz campos, etiquetas e tipo",
             len(nota.get("campos", [])) >= 2 and "tipo" in nota and isinstance(nota.get("etiquetas"), list),
             f"{nota.get('tipo')}: {[x['nome'] for x in nota.get('campos', [])]}, {nota.get('cartoes')} cartão(ões)")
    igual = n(m="nota_gravar", note_id=nota["note_id"], campos=[x["valor"] for x in nota["campos"]],
              etiquetas=nota["etiquetas"])
    conferir("H. sem mudança, nada é gravado", igual.get("mudou") is False)
    campos = [x["valor"] for x in nota["campos"]]
    campos[0] = "RITFER-EDITADO " + campos[0]
    g = n(m="nota_gravar", note_id=nota["note_id"], campos=campos, etiquetas=nota["etiquetas"] + ["ritfer-teste"])
    depois = n(m="fila")["cartao"]
    conferir("H. gravou, e o mesmo cartão volta com o texto novo",
             g.get("mudou") is True and depois["id"] == c["id"] and "RITFER-EDITADO" in depois["frente"] + depois["verso"])
    d = n(m="desfazer")
    volta = n(m="fila")["cartao"]
    lida = n(m="nota_ler", note_id=nota["note_id"])
    conferir("H. o desfazer do Anki volta a nota como era",
             d.get("ok") is True and "RITFER-EDITADO" not in volta["frente"] + volta["verso"]
             and lida["etiquetas"] == nota["etiquetas"], f"desfeito: {d.get('desfeito')}")
    n.fechar()


def teste_busca(saida: Path) -> None:
    """buscar: o total bate com a contagem do resumo; erro de sintaxe vira mensagem."""
    col = nova_copia(saida / "busca")
    n = Repl(saida / "busca-dados")
    n(m="abrir", caminho=str(col))
    resumo = n(m="resumo")
    b = n(m="buscar", busca="is:due -is:suspended -is:buried", limite=5)
    itens = b.get("itens", [])
    conferir("I. busca do Anki: total e linhas com pergunta, baralho e vencimento",
             (b.get("por") == "nota" or b.get("total") == resumo["vencidos"])
             and len(itens) == min(5, b.get("total", 0)) and all(i["pergunta"] and i["baralho"] for i in itens),
             f"{b.get('total')} achados (por {b.get('por')}), {len(itens)} linhas")
    e = n(m="buscar", busca="(")
    conferir("I. sintaxe inválida vira mensagem de erro", "erro" in e, str(e.get("erro"))[:120])
    alvo = n(m="nota_ler", **({"note_id": itens[0]["id"]} if b.get("por") == "nota" else {"card_id": itens[0]["id"]}))
    conferir("I. o resultado abre a nota para editar", "note_id" in alvo)
    n.fechar()


def teste_audio(saida: Path) -> None:
    """tts_tipos, tts_candidatos, midia_adicionar e tts_anexar (a voz do Google, sem o Google)."""
    import base64
    col = nova_copia(saida / "audio")
    n = Repl(saida / "audio-dados")
    n(m="abrir", caminho=str(col))
    tipos = n(m="tts_tipos")["tipos"]
    t = tipos[0]
    conferir("J. tipos de nota com campos e contagem", t["notas"] > 0 and len(t["campos"]) >= 2,
             f"{t['nome']}: {t['campos']}, {t['notas']} notas")
    antes = n(m="tts_candidatos", tipo=t["id"], campo=0, busca="")["notas"]
    alvo = antes[0]
    dados = base64.b64encode(b"\xff\xfb\x90\xc0" + bytes(413)).decode()
    nome = n(m="midia_adicionar", nome="ritfer-tts-teste.mp3", dados=dados)["nome"]
    arquivo = Path(str(col).replace(".anki2", ".media")) / nome
    conferir("J. o arquivo entra na pasta de mídia", arquivo.exists() and arquivo.stat().st_size == 417, str(arquivo.name))
    ruim = n(m="midia_adicionar", nome="../fora.mp3", dados=dados)
    conferir("J. nome com caminho é recusado", "erro" in ruim, str(ruim.get("erro")))
    a = n(m="tts_anexar", note_id=alvo["note_id"], campo=0, som=nome)
    lida = n(m="tts_candidatos", tipo=t["id"], campo=0, busca=f"nid:{alvo['note_id']}")["notas"][0]
    conferir("J. o campo ganha [sound:] no fim e o resto fica igual",
             a.get("mudou") is True and lida["valor"] == alvo["valor"].rstrip() + f" [sound:{nome}]", lida["valor"][-60:])
    de_novo = n(m="tts_anexar", note_id=alvo["note_id"], campo=0, som=nome)
    conferir("J. anexar o mesmo som de novo não muda nada", de_novo.get("mudou") is False)
    n(m="tts_anexar", note_id=alvo["note_id"], campo=0, som="outro.mp3", trocar=True)
    trocado = n(m="tts_candidatos", tipo=t["id"], campo=0, busca=f"nid:{alvo['note_id']}")["notas"][0]["valor"]
    conferir("J. trocar tira o som antigo e põe o novo",
             trocado.endswith("[sound:outro.mp3]") and f"[sound:{nome}]" not in trocado, trocado[-60:])
    n(m="desfazer")
    n(m="desfazer")
    volta = n(m="tts_candidatos", tipo=t["id"], campo=0, busca=f"nid:{alvo['note_id']}")["notas"][0]["valor"]
    conferir("J. o desfazer do Anki volta o campo como era", volta == alvo["valor"], volta[-60:])
    n.fechar()


def teste_idioma(saida: Path) -> None:
    """notas_estudo, nota_criar (básico e digitar), marcas, fila_escuta, bandeira e relatorios."""
    col = nova_copia(saida / "idioma")
    n = Repl(saida / "idioma-dados")
    n(m="abrir", caminho=str(col))
    ne = n(m="notas_estudo")
    com_cartoes = [x for x in ne["notas"] if x["cartoes"]]
    conferir("K. notas_estudo traz campos e cartões", len(com_cartoes) > 0 and "ivl" in com_cartoes[0]["cartoes"][0],
             f"{len(ne['notas'])} notas")
    criada = n(m="nota_criar", baralho="Ritfer teste::Fábrica", frente="I missed the <b>train</b>.", verso="Perdi o <b>trem</b>.",
               etiquetas=["ritfer-fabrica", "tatoeba::72340"])
    achada = n(m="buscar", busca="tag:ritfer-fabrica")
    conferir("K. nota_criar cria a nota no baralho novo, com etiquetas", "note_id" in criada and achada.get("total") == 1,
             str(achada.get("itens", [{}])[0].get("baralho")))
    dig = n(m="nota_criar", baralho="Ritfer teste::Produção", frente="Eu construí. I ___. <i>(build)</i><!--aceitas: built-->",
            verso="built", tipo="digitar")
    fila_dig = n(m="buscar", busca=f"nid:{dig.get('note_id')}")
    conferir("K. nota_criar com tipo digitar usa um tipo com {{type:}}", "note_id" in dig and fila_dig.get("total") == 1)
    n(m="marcas_gravar", aparelho="teste-01", linhas=[{"t": "ja_sei", "lema": "candle", "em": 1}])
    n(m="marcas_gravar", aparelho="teste-02", linhas=[{"t": "semente", "faixa": 1000, "em": 2}])
    marcas = n(m="marcas_ler")["linhas"]
    arq = Path(str(col).replace(".anki2", ".media")) / "_ritfer-teste-01.jsonl"
    conferir("K. marcas de dois aparelhos são lidas juntas, com o aparelho", len(marcas) == 2 and arq.exists()
             and {m["aparelho"] for m in marcas} == {"teste-01", "teste-02"}, str([m["aparelho"] for m in marcas]))
    ruim = n(m="marcas_gravar", aparelho="../x", linhas=[])
    conferir("K. aparelho com caminho é recusado", "erro" in ruim, str(ruim.get("erro")))
    esc = n(m="fila_escuta", modo="revisados", limite=5)["cartoes"]
    conferir("K. fila_escuta traz cartões renderizados", all("frente" in c and "verso" in c for c in esc), f"{len(esc)} cartões")
    if esc:
        n(m="bandeira", card_ids=[esc[0]["id"]], bandeira=1)
        flag = n(m="buscar", busca=f"cid:{esc[0]['id']} flag:1")
        conferir("K. bandeira põe a bandeira vermelha", flag.get("total") == 1)
    rel = n(m="relatorios")
    conferir("K. relatorios traz retenção, carga e cartões-problema",
             all(k in rel for k in ("retencao", "carga", "problemas", "por_hora", "maduros")) and len(rel["retencao"]) == 4,
             f"{rel.get('total_revisoes')} revisões")
    n.fechar()


def main() -> None:
    saida = Path(sys.argv[1])
    recusar_perfil_real(saida)
    if saida.exists():
        shutil.rmtree(saida)
    saida.mkdir(parents=True)
    teste_plano(saida)
    teste_backup(saida)
    teste_sync(saida)
    teste_saude(saida)
    teste_primeira_abertura(saida)
    teste_emergencia(saida)
    teste_digitar(saida)
    teste_edicao(saida)
    teste_busca(saida)
    teste_audio(saida)
    teste_idioma(saida)
    print(f"\n{sum(resultados)} de {len(resultados)} conferências passaram")
    if not all(resultados):
        sys.exit(1)


if __name__ == "__main__":
    main()
