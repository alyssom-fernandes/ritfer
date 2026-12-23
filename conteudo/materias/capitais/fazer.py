# Ritfer: baralho "Capitais do mundo". Uso: .ferramentas/kokoro/Scripts/python.exe -X utf8 conteudo/materias/capitais/fazer.py
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
from paises import MAIS, PAISES
from rede import fonte, gravar

assert len(PAISES) == 195 and len({p[0] for p in PAISES}) == 195, len(PAISES)
cartoes = []
for iso, pais, capital, cont in PAISES:
    if capital:
        cartoes.append({"k": iso, "a": cont, "tipo": "invertido", "frente": pais, "verso": capital})
    else:
        for k, f, v, extra in MAIS[iso]:
            cartoes.append({"k": k, "a": cont, "tipo": "basico", "frente": f, "verso": v, **({"extra": extra} if extra else {})})

gravar("capitais", {
    "id": "capitais", "nome": "Capitais do mundo", "resumo": "Os 195 países e suas capitais, nos dois sentidos.", "area": "Geografia", "amostra": "br",
    "fontes": [fonte("IBGE Países", "https://servicodados.ibge.gov.br/api/v1/paises", "ato oficial (Lei 9.610, art. 8º, IV)"),
               fonte("Wikidata", "https://www.wikidata.org/", "CC0 1.0")],
    "cartoes": cartoes})
