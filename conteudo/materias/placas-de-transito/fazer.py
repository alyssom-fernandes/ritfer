# Ritfer: baralho "Placas de trânsito". Uso: .ferramentas/kokoro/Scripts/python.exe -X utf8 conteudo/materias/placas-de-transito/fazer.py
# Nomes oficiais: índices dos volumes I (regulamentação) e II (advertência) do Manual Brasileiro de Sinalização de Trânsito, edição de 2022.
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
import io, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "capitais"))
from rede import MATERIAS, commons, fonte, gravar, pegar, registro
from PIL import Image

NOMES = dict(x.split(" ", 1) for x in """R-1 Parada obrigatória
R-2 Dê a preferência
R-3 Sentido proibido
R-4a Proibido virar à esquerda
R-4b Proibido virar à direita
R-5a Proibido retornar à esquerda
R-5b Proibido retornar à direita
R-6a Proibido estacionar
R-6b Estacionamento regulamentado
R-6c Proibido parar e estacionar
R-7 Proibido ultrapassar
R-8a Proibido mudar de faixa ou pista de trânsito da esquerda para direita
R-8b Proibido mudar de faixa ou pista de trânsito da direita para esquerda
R-9 Proibido trânsito de caminhões
R-10 Proibido trânsito de veículos automotores
R-11 Proibido trânsito de veículos de tração animal
R-12 Proibido trânsito de bicicletas
R-13 Proibido trânsito de tratores e máquinas de obras
R-14 Peso bruto total máximo permitido
R-15 Altura máxima permitida
R-16 Largura máxima permitida
R-17 Peso máximo permitido por eixo
R-18 Comprimento máximo permitido
R-19 Velocidade máxima permitida
R-20 Proibido acionar buzina ou sinal sonoro
R-21 Alfândega
R-22 Uso obrigatório de corrente
R-23 Conserve-se à direita
R-24a Sentido de circulação da via/pista
R-24b Passagem obrigatória
R-25a Vire à esquerda
R-25b Vire à direita
R-25c Siga em frente ou à esquerda
R-25d Siga em frente ou à direita
R-26 Siga em frente
R-27 Ônibus, caminhões e veículos de grande porte mantenham-se à direita
R-28 Duplo sentido de circulação
R-29 Proibido trânsito de pedestres
R-30 Pedestre, ande pela esquerda
R-31 Pedestre, ande pela direita
R-32 Circulação exclusiva de veículos de transporte público coletivo
R-33 Sentido de circulação na rotatória
R-34 Circulação exclusiva de bicicletas
R-35a Ciclista, transite à esquerda
R-35b Ciclista, transite à direita
R-36a Ciclistas à esquerda, pedestres à direita
R-36b Pedestres à esquerda, ciclistas à direita
R-37 Proibido trânsito de motocicletas, motonetas e ciclomotores
R-38 Proibido trânsito de ônibus
R-39 Circulação exclusiva de caminhão
R-40 Trânsito proibido a carros de mão
A-1a Curva acentuada à esquerda
A-1b Curva acentuada à direita
A-2a Curva à esquerda
A-2b Curva à direita
A-3a Pista sinuosa à esquerda
A-3b Pista sinuosa à direita
A-4a Curva acentuada em “S” à esquerda
A-4b Curva acentuada em “S” à direita
A-5a Curva em “S” à esquerda
A-5b Curva em “S” à direita
A-6 Cruzamento de vias
A-7a Via lateral à esquerda
A-7b Via lateral à direita
A-8 Interseção em “T”
A-9 Bifurcação em “Y”
A-10a Entroncamento oblíquo à esquerda
A-10b Entroncamento oblíquo à direita
A-11a Junções sucessivas contrárias, a primeira à esquerda
A-11b Junções sucessivas contrárias, a primeira à direita
A-12 Interseção em círculo
A-13a Confluência à esquerda
A-13b Confluência à direita
A-14 Semáforo à frente
A-15 Parada obrigatória à frente
A-16 Bonde / VLT
A-17 Pista irregular
A-18 Saliência ou lombada
A-19 Depressão
A-20a Declive acentuado
A-20b Aclive acentuado
A-21a Estreitamento de pista ao centro
A-21b Estreitamento de pista à esquerda
A-21c Estreitamento de pista à direita
A-21d Alargamento de pista à esquerda
A-21e Alargamento de pista à direita
A-22 Ponte estreita
A-23 Ponte móvel
A-24 Obras
A-25 Mão dupla adiante
A-26a Sentido único
A-26b Sentido duplo
A-27 Área com desmoronamento
A-28 Pista escorregadia
A-29 Projeção de cascalho
A-30a Trânsito de ciclistas
A-30b Passagem sinalizada de ciclistas
A-30c Trânsito compartilhado por ciclistas e pedestres
A-31 Trânsito de tratores ou maquinária agrícola
A-32a Trânsito de pedestres
A-32b Passagem sinalizada de pedestres
A-33a Área escolar
A-33b Passagem sinalizada de escolares
A-34 Crianças
A-35 Animais
A-36 Animais selvagens
A-37 Altura limitada
A-38 Largura limitada
A-39 Passagem de nível sem barreira
A-40 Passagem de nível com barreira
A-41 Cruz de Santo André
A-42a Início de pista dupla
A-42b Fim de pista dupla
A-42c Pista dividida
A-43 Aeroporto
A-44 Vento lateral
A-45 Rua sem saída
A-46 Peso bruto total limitado
A-47 Peso limitado por eixo
A-48 Comprimento limitado""".split("\n"))

# o que o motorista faz, só quando o nome não basta
EXTRA = {
    "R-1": "Pare o veículo antes de entrar na via ou cruzá-la.", "R-2": "Reduza e ceda a passagem; pare se for preciso.",
    "R-6a": "Parar só para embarque e desembarque continua permitido.", "R-6c": "Ali não se pode nem parar para embarque e desembarque.",
    "R-6b": "A placa complementar diz as condições para estacionar.", "R-19": "O número é o limite em km/h.",
    "A-14": "Prepare-se para parar no semáforo.", "A-15": "Há uma placa de Pare adiante: reduza.", "A-18": "Reduza antes de passar.",
    "A-41": "Fica no próprio cruzamento com a linha do trem.",
}
ORDEM = """R-1 R-2 R-19 R-6a R-6c R-3 R-4a R-4b R-7 R-6b A-18 A-14 A-32a A-32b A-33a A-33b A-6 A-1a A-1b A-2a A-2b A-24 R-24a R-24b R-25a R-25b
R-25c R-25d R-26 R-28 R-33 A-12 A-15 A-28 A-25 A-26a A-26b A-5a A-5b A-3a A-3b A-4a A-4b R-5a R-5b R-8a R-8b""".split()
ORDEM += [c for c in NOMES if c not in ORDEM]


def assunto(c):
    n = int("".join(x for x in c[2:] if x.isdigit()))
    if c[0] == "R":
        return "Regulamentação: proibir e limitar" if n <= 20 or n in (29, 37, 38, 40) else "Regulamentação: obrigar"
    if n <= 13:
        return "Advertência: curvas e cruzamentos"
    if n <= 29 or n in (42, 44, 45):
        return "Advertência: a pista"
    return "Advertência: quem passa e limites"


arquivos = {c: f"Brasil {c}.svg" for c in NOMES}
arquivos["R-19"] = "Brasil R-19 (60).svg"
arquivos["A-41"] = "Brasil A-41a.svg"
info = commons(list(arquivos.values()), 330)
pasta = MATERIAS / "placas-de-transito"
(pasta / "midia").mkdir(parents=True, exist_ok=True)


def gravar_png(img, caminho, cores):
    img.quantize(cores, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(caminho, "PNG", optimize=True)


cartoes, midia = [], []
for c in ORDEM:
    i = info[arquivos[c]]
    img = Image.open(io.BytesIO(pegar(i["mini"], pausa=0.8))).convert("RGBA")
    img.thumbnail((320, 320), Image.LANCZOS)
    nome = f"{c.lower()}.png"
    gravar_png(img, pasta / "midia" / nome, 96)
    midia.append(registro(nome, i, f"Placa {c}: {NOMES[c]}", "reduzida para até 320 px, PNG com paleta"))
    cartoes.append({"k": c.lower(), "a": assunto(c), "tipo": "basico", "imagem": nome, "frente": "O que esta placa indica?", "verso": NOMES[c],
                    "extra": f"{c}. {EXTRA[c]}" if c in EXTRA else c})
    if c == "R-1":
        capa = img.copy()
        capa.thumbnail((240, 240), Image.LANCZOS)
        gravar_png(capa, pasta / "capa.png", 48)

gravar("placas-de-transito", {
    "id": "placas-de-transito", "nome": "Placas de trânsito", "resumo": "Regulamentação e advertência, com o nome oficial de cada placa.",
    "area": "Trânsito", "amostra": "r-1", "capa": "capa.png",
    "fontes": [fonte("Manual Brasileiro de Sinalização de Trânsito, vol. I (Res. Contran 973/2022)",
                     "https://www.gov.br/dnit/pt-br/rodovias/operacoes-rodoviarias/faixa-de-dominio/regulamentacao-atual/microsoft-word-01-mbst-vol-i-sin-vert-regulamenta_347_343o.pdf",
                     "ato oficial (Lei 9.610, art. 8º, IV)"),
               fonte("Manual Brasileiro de Sinalização de Trânsito, vol. II (Res. Contran 973/2022)",
                     "https://www.gov.br/transportes/pt-br/assuntos/transito/arquivos-senatran/docs/copy_of___02___MBST_Vol._II___Sin._Vert._Advertencia.pdf",
                     "ato oficial (Lei 9.610, art. 8º, IV)"),
               fonte("Wikimedia Commons", "https://commons.wikimedia.org/", "domínio público")],
    "cartoes": cartoes}, midia)
