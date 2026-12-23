<!--
  Ritfer: áudio da prática para usar sem internet (PWA). Cada pacote se baixa de uma vez para um
  cache à parte, que o service worker usa quando não há conexão (e responde em partes, para dar
  para avançar no áudio). Apagar o áudio nunca toca na coleção, que fica no IndexedDB.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";

  interface Pacote { id: string; nome: string; bytes: number; arquivos: string[] }
  const AUDIO = "ritfer-audio-v1";
  let base = "";
  let pacotes = $state<Pacote[]>([]);
  let baixados = $state(new Map<string, number>());
  let progresso = $state<{ id: string; feitos: number; total: number } | null>(null);
  let espaco = $state<{ usado: number; cota: number } | null>(null);
  let persistente = $state<boolean | null>(null);
  let erro = $state("");
  // só no PWA: no app do computador o áudio já está no disco
  const disponivel = typeof caches !== "undefined" && "serviceWorker" in navigator && !("__TAURI_INTERNALS__" in window);
  const mb = (b: number) => `${(b / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;

  /** Os áudios guardados de verdade: uma versão antiga podia guardar a página do app no lugar de um
   *  arquivo que saiu do ar (no Cloudflare, ela vem com 200), e o item ficava "baixado" e mudo. */
  async function guardados(c: Cache): Promise<Set<string>> {
    const [pedidos, respostas] = [await c.keys(), await c.matchAll()];
    const caminho = (r: Request) => new URL(r.url).pathname;
    if (pedidos.length !== respostas.length) return new Set(pedidos.map(caminho));
    return new Set(pedidos.filter((_, i) => !paginaNoLugar(respostas[i])).map(caminho));
  }
  const paginaNoLugar = (r: Response) => /^text\//i.test(r.headers.get("Content-Type") ?? "");
  /** O arquivo inteiro e com cara de áudio (MP3, M4A, Ogg ou WAV), ou um erro que a pessoa entende. */
  async function buscarAudio(url: string): Promise<Response> {
    const r = await fetch(url, { cache: "no-store" });
    if (r.status !== 200 || paginaNoLugar(r)) throw new Error("um áudio não está mais no ar");
    const corpo = await r.blob();
    const diz = Number(r.headers.get("Content-Length") ?? 0);
    // com compressão no caminho, o Content-Length é o do que viajou, não o do arquivo
    if (!corpo.size || (diz && !r.headers.get("Content-Encoding") && diz !== corpo.size)) throw new Error("um áudio chegou pela metade");
    const b = new Uint8Array(await corpo.slice(0, 12).arrayBuffer());
    const texto = String.fromCharCode(...b);
    if (!(texto.startsWith("ID3") || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) || texto.slice(4, 8) === "ftyp" || texto.startsWith("OggS") || texto.startsWith("RIFF"))) {
      throw new Error("um arquivo não é áudio");
    }
    return new Response(corpo, { headers: { "Content-Type": r.headers.get("Content-Type") || "audio/mpeg", "Content-Length": String(corpo.size) } });
  }

  async function contar() {
    const c = await caches.open(AUDIO);
    const urls = await guardados(c);
    baixados = new Map(pacotes.map((p) => [p.id, p.arquivos.filter((a) => urls.has(base + a)).length]));
    const e = await navigator.storage?.estimate?.();
    espaco = e ? { usado: e.usage ?? 0, cota: e.quota ?? 0 } : null;
    persistente = (await navigator.storage?.persisted?.()) ?? null;
  }
  onMount(async () => {
    if (!disponivel) return;
    try {
      const i = await (await fetch("/pacotes/en/pratica/audio/indice.json")).json();
      base = i.base; pacotes = i.pacotes;
      await contar();
    } catch (e) { erro = `O índice do áudio não carregou: ${(e as Error).message}`; }
  });
  async function baixar(p: Pacote) {
    erro = "";
    const c = await caches.open(AUDIO);
    const ja = await guardados(c);
    const falta = p.arquivos.filter((a) => !ja.has(base + a));
    progresso = { id: p.id, feitos: 0, total: falta.length };
    try {
      // de 6 em 6, para não engasgar a conexão do celular
      for (let k = 0; k < falta.length; k += 6) {
        await Promise.all(falta.slice(k, k + 6).map(async (a) => {
          await c.put(base + a, await buscarAudio(base + a));
          progresso = progresso && { ...progresso, feitos: progresso.feitos + 1 };
        }));
      }
    } catch (e) {
      const motivo = /quota/i.test(`${(e as Error).name} ${(e as Error).message}`) ? "o aparelho está sem espaço" : e instanceof TypeError ? "a internet caiu" : (e as Error).message;
      erro = `O download parou: ${motivo}. O que já baixou fica guardado; tente de novo para continuar.`;
    }
    progresso = null;
    await contar();
  }
  async function apagar(p: Pacote) {
    const c = await caches.open(AUDIO);
    await Promise.all(p.arquivos.map((a) => c.delete(base + a)));
    await contar();
  }
</script>

{#if disponivel && pacotes.length}
  <section class="bloco" aria-labelledby="t-audio-off">
    <h2 id="t-audio-off" class="repete">Áudio sem internet</h2>
    <p>Baixe os pacotes que quer usar sem conexão. O áudio fica guardado à parte: apagar um pacote nunca apaga os seus cartões nem o seu progresso.</p>
    <ul class="pacotes">
      {#each pacotes as p (p.id)}
        {@const n = baixados.get(p.id) ?? 0}
        <li>
          <span class="nome"><strong>{p.nome}</strong><small>{p.arquivos.length.toLocaleString("pt-BR")} arquivos, {mb(p.bytes)}</small></span>
          <span class="estado">{progresso?.id === p.id ? `baixando ${progresso.feitos} de ${progresso.total}` : n >= p.arquivos.length ? "baixado ✓" : n ? `${n} de ${p.arquivos.length}` : "na internet"}</span>
          <span class="acoes">
            {#if n < p.arquivos.length}<button class="botao pequeno" disabled={!!progresso} onclick={() => baixar(p)}>{n ? "Continuar" : "Baixar"}</button>{/if}
            {#if n}<button class="botao pequeno" disabled={!!progresso} onclick={() => apagar(p)}>Apagar</button>{/if}
          </span>
        </li>
      {/each}
    </ul>
    {#if erro}<p role="alert">{erro}</p>{/if}
    {#if espaco}
      <p class="nota">Espaço usado pelo app neste aparelho: {mb(espaco.usado)}{espaco.cota ? ` de ${mb(espaco.cota)} disponíveis para ele` : ""}.
        {persistente === false ? "O navegador pode limpar dados quando o aparelho fica sem espaço; faça backups em Seus dados e backups." : persistente ? "O navegador marcou os dados como persistentes." : ""}</p>
    {/if}
  </section>
{/if}

<style>
  .pacotes { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--e2); }
  .pacotes li { display: grid; grid-template-columns: 1fr auto auto; gap: var(--e3); align-items: center; border: 1px solid var(--linha); border-radius: var(--r-controle); padding: 8px 12px; }
  .nome { display: grid; }
  .nome small { color: var(--grafite); }
  .estado { color: var(--grafite); font-size: var(--t-1); }
  .acoes { display: flex; gap: var(--e2); }
  .nota { color: var(--grafite); font-size: var(--t-1); }
  .pacotes { container-type: inline-size; }
  @container (max-width: 32em) { .pacotes li { grid-template-columns: 1fr auto; } .pacotes .acoes { grid-column: 1 / -1; } }
</style>
