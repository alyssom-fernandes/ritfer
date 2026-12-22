# Ritfer: palavras em ordem de frequência (wordfreq, CC BY-SA 4.0) para as línguas do acervo.
# Uso: python -I conteudo/ferramentas/frequencia.py PASTA_DE_SAIDA [N] [lingua...]
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later. A lista gerada segue a licença dos dados do wordfreq.
import json, sys, unicodedata
from wordfreq import top_n_list, zipf_frequency, tokenize

sys.stdout.reconfigure(encoding="utf-8")
pasta = sys.argv[1]
n = int(sys.argv[2]) if len(sys.argv) > 2 else 60000
for l in sys.argv[3:] or ["es", "fr", "de", "ja", "pt", "en"]:
    lista = []
    for w in top_n_list(l, n * 2):
        w = unicodedata.normalize("NFC", w)
        # só palavra de verdade: sem número, sem sinal solto
        if any(c.isdigit() for c in w) or not any(c.isalpha() for c in w):
            continue
        lista.append([w, round(zipf_frequency(w, l), 2)])
        if len(lista) >= n:
            break
    with open(f"{pasta}/{l}.json", "w", encoding="utf-8") as f:
        json.dump(lista, f, ensure_ascii=False, separators=(",", ":"))
    print(l, len(lista), "palavras; zipf da última:", lista[-1])
