# Ritfer: retransmissor WebSocket -> TCP para o experimento 0.5.
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
"""Os sockets do emscripten viram WebSockets no navegador. Este retransmissor
recebe esses WebSockets (via Caddy, em /__relay/) e repassa os bytes por TCP
**só** para o servidor de sincronização local (127.0.0.1:27701): não é um proxy
aberto. É a mesma ideia do Kioku (web/tools/serve.py e web/cloudflare/worker.js),
escrita do zero com a biblioteca padrão do Python.

Uso: python retransmissor.py [PORTA]   (padrão 27702, ouvindo só em 127.0.0.1)
"""

from __future__ import annotations

import asyncio
import base64
import hashlib
import struct
import sys

DESTINO = ("127.0.0.1", 27701)
GUID = b"258EAFA5-E914-47DA-95CA-C5AB0DC85B11"


async def ler_quadro(leitor: asyncio.StreamReader) -> tuple[int, bytes]:
    cab = await leitor.readexactly(2)
    opcode = cab[0] & 0x0F
    mascarado = cab[1] & 0x80
    tam = cab[1] & 0x7F
    if tam == 126:
        tam = struct.unpack(">H", await leitor.readexactly(2))[0]
    elif tam == 127:
        tam = struct.unpack(">Q", await leitor.readexactly(8))[0]
    mascara = await leitor.readexactly(4) if mascarado else b"\0\0\0\0"
    dados = bytearray(await leitor.readexactly(tam))
    for i in range(len(dados)):
        dados[i] ^= mascara[i % 4]
    return opcode, bytes(dados)


def quadro(opcode: int, dados: bytes) -> bytes:
    n = len(dados)
    if n < 126:
        cab = struct.pack(">BB", 0x80 | opcode, n)
    elif n < 65536:
        cab = struct.pack(">BBH", 0x80 | opcode, 126, n)
    else:
        cab = struct.pack(">BBQ", 0x80 | opcode, 127, n)
    return cab + dados


async def atender(leitor: asyncio.StreamReader, escritor: asyncio.StreamWriter) -> None:
    try:
        pedido = await leitor.readuntil(b"\r\n\r\n")
        linhas = pedido.decode("latin-1").split("\r\n")
        cab = {k.strip().lower(): v.strip() for k, _, v in (l.partition(":") for l in linhas[1:] if l)}
        chave = cab.get("sec-websocket-key")
        if not linhas[0].startswith("GET /__relay/") or not chave:
            escritor.write(b"HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\n\r\n")
            await escritor.drain()
            return
        aceite = base64.b64encode(hashlib.sha1(chave.encode() + GUID).digest()).decode()
        resposta = ("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                    f"Sec-WebSocket-Accept: {aceite}\r\n")
        if "binary" in cab.get("sec-websocket-protocol", ""):
            resposta += "Sec-WebSocket-Protocol: binary\r\n"
        escritor.write((resposta + "\r\n").encode())
        await escritor.drain()

        tcp_leitor, tcp_escritor = await asyncio.open_connection(*DESTINO)

        async def do_navegador() -> None:
            while True:
                opcode, dados = await ler_quadro(leitor)
                if opcode == 0x8:  # fechar
                    break
                if opcode == 0x9:  # ping
                    escritor.write(quadro(0xA, dados))
                    continue
                if opcode in (0x0, 0x1, 0x2):
                    tcp_escritor.write(dados)
                    await tcp_escritor.drain()
            tcp_escritor.close()

        async def do_servidor() -> None:
            while dados := await tcp_leitor.read(65536):
                escritor.write(quadro(0x2, dados))
                await escritor.drain()
            escritor.write(quadro(0x8, b""))
            await escritor.drain()

        tarefas = [asyncio.create_task(do_navegador()), asyncio.create_task(do_servidor())]
        await asyncio.wait(tarefas, return_when=asyncio.FIRST_COMPLETED)
        for t in tarefas:
            t.cancel()
    except (asyncio.IncompleteReadError, ConnectionError):
        pass
    finally:
        escritor.close()


async def main() -> None:
    porta = int(sys.argv[1]) if len(sys.argv) > 1 else 27702
    servidor = await asyncio.start_server(atender, "127.0.0.1", porta)
    print(f"retransmissor em 127.0.0.1:{porta} -> {DESTINO[0]}:{DESTINO[1]}", flush=True)
    async with servidor:
        await servidor.serve_forever()


if __name__ == "__main__":
    asyncio.run(main())
