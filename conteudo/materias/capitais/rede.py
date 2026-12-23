# Ritfer: rede e gravação dos baralhos de dado livre: um pedido por vez, 300 ms entre eles, resposta guardada em disco.
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
import hashlib, html, io, json, re, time, urllib.error, urllib.parse, urllib.request
from pathlib import Path

MATERIAS = Path(__file__).resolve().parent.parent
CACHE = MATERIAS.parent.parent / "dados" / "nivel-mundial" / "dev" / "baralhos-dados" / "cache"
HOJE = "2026-12-23"
_ultimo = 0.0


def pegar(url, pausa=0.3, aceita=None):
    global _ultimo
    CACHE.mkdir(parents=True, exist_ok=True)
    nome = CACHE / hashlib.sha1(url.encode()).hexdigest()
    if nome.exists():
        return nome.read_bytes()
    cab = {"User-Agent": "baralhos/1.0"}
    if aceita:
        cab["Accept"] = aceita
    for vez in range(6):
        time.sleep(max(0, _ultimo + pausa - time.time()))
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=cab), timeout=90) as r:
                b = r.read()
            _ultimo = time.time()
            if b[:9] == b'{"error":':  # o serviço está ocupado: não se guarda
                raise RuntimeError(b[:200].decode("utf-8", "replace"))
            nome.write_bytes(b)
            return b
        except urllib.error.HTTPError as e:
            _ultimo = time.time()
            if (e.code == 429 or e.code >= 500) and vez < 5:
                s = int(e.headers.get("retry-after") or 30 * (vez + 1))
                print(f"  {e.code}: espero {s} s", flush=True)
                time.sleep(s)
                continue
            raise


def jsn(url, **o):
    return json.loads(pegar(url, **o))


def sparql(q):
    r = jsn("https://query.wikidata.org/sparql?format=json&query=" + urllib.parse.quote(q), pausa=1.5, aceita="application/sparql-results+json")
    return [{k: v["value"] for k, v in b.items()} for b in r["results"]["bindings"]]


def commons(titulos, largura):
    """informação de arquivos do Commons (a licença de cada página), de 40 em 40"""
    fora = {}
    for i in range(0, len(titulos), 40):
        lote = ["File:" + t.replace("_", " ") for t in titulos[i : i + 40]]
        u = ("https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=imageinfo"
             f"&iiprop=url%7Cextmetadata%7Csize%7Cmime&iiurlwidth={largura}&titles=" + urllib.parse.quote("|".join(lote)))
        r = jsn(u)["query"]
        vira = {x["from"]: x["to"] for x in r.get("normalized", []) + r.get("redirects", [])}
        pags = {p["title"]: p for p in r["pages"]}
        for t in lote:
            n = t
            while n in vira:
                n = vira[n]
            p = pags.get(n, {})
            if p.get("imageinfo"):
                ii = p["imageinfo"][0]
                fora[t[5:]] = {"titulo": p["title"], "pagina": ii["descriptionurl"], "url": ii["url"], "mini": ii.get("thumburl"), "w": ii["width"], "h": ii["height"],
                               "meta": {k: v["value"] for k, v in ii.get("extmetadata", {}).items()}}
    return fora


def sem_tags(h):
    h = re.sub(r"<style[\s\S]*?</style>", "", str(h or ""))
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", h))).strip()


def licenca(meta):
    """a licença da página do arquivo, na forma da lista do conferidor; None quando não serve"""
    s = sem_tags(meta.get("LicenseShortName"))
    l = None
    if re.match(r"(?i)public domain|pd\b", s):
        l = "domínio público"
    elif re.match(r"(?i)cc0", s):
        l = "CC0 1.0"
    else:
        m = re.fullmatch(r"(?i)cc by(-sa)? (2\.0|2\.5|3\.0|4\.0)( [a-z]{2})?", s)
        if m:
            l = f"CC BY{'-SA' if m[1] else ''} {m[2]}{(m[3] or '').upper()}"
    return l


def registro(arquivo, info, titulo, mudou=None):
    m = info["meta"]
    l = licenca(m)
    if not l:
        raise SystemExit(f"licença não serve: {info['titulo']}: {sem_tags(m.get('LicenseShortName'))}")
    r = {"arquivo": arquivo, "titulo": titulo, "origem": info["pagina"], "autor": sem_tags(m.get("Artist"))[:160], "licenca": l}
    if m.get("LicenseUrl"):
        r["licenca_url"] = m["LicenseUrl"]
    if mudou:
        r["mudou"] = mudou
    r["em"] = HOJE
    return r


def gravar(id, baralho, midia=None):
    pasta = MATERIAS / id
    pasta.mkdir(parents=True, exist_ok=True)
    cab = {k: v for k, v in baralho.items() if k != "cartoes"}
    linhas = ",\n".join("    " + json.dumps(c, ensure_ascii=False) for c in baralho["cartoes"])
    txt = json.dumps(cab, ensure_ascii=False, indent=2)[:-2] + ',\n  "cartoes": [\n' + linhas + "\n  ]\n}\n"
    (pasta / "baralho.json").write_text(txt, encoding="utf-8", newline="\n")
    if midia is not None:
        (pasta / "midia.json").write_text("[\n" + ",\n".join("  " + json.dumps(m, ensure_ascii=False) for m in midia) + "\n]\n", encoding="utf-8", newline="\n")
    print(id, len(baralho["cartoes"]), "notas")


def fonte(nome, url, licenca_):
    return {"nome": nome, "url": url, "licenca": licenca_, "em": HOJE}
