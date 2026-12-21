<!--
  Voz do Google: a chave da API, a voz, o uso do mês com a trava e a geração do áudio dos
  cartões em lote. A lógica (e a trava) fica em vozGoogle.ts; aqui só a tela.
  Fluxo da geração: escolher o tipo de nota e o campo (a frente, por padrão), contar (mostra
  quantas notas e quantos caracteres, e se cabe no teto), gerar (uma nota por vez, com
  progresso e um botão para parar). As notas que já têm áudio ficam como estão, a menos que
  você peça para trocar.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { nucleo, type TipoNota } from "./nucleo";
  import {
    apagarChave, contar, ErroTrava, FAMILIAS, familiaDaVoz, gravarChave, gravarPref, lerChave, lerPref,
    listarVozes, mudarTeto, nomeDoArquivo, sintetizar, tetoMaximo, textoDoCampo, usoDoMes,
    MAX_POR_PEDIDO, type VozGoogle,
  } from "./vozGoogle";

  const numero = new Intl.NumberFormat("pt-BR");
  const IDIOMAS: [string, string][] = [
    ["en-US", "Inglês (EUA)"], ["en-GB", "Inglês (Reino Unido)"], ["pt-BR", "Português (Brasil)"],
    ["es-ES", "Espanhol (Espanha)"], ["es-US", "Espanhol (EUA)"], ["fr-FR", "Francês"], ["de-DE", "Alemão"],
    ["it-IT", "Italiano"], ["ja-JP", "Japonês"], ["ko-KR", "Coreano"], ["cmn-CN", "Mandarim"],
  ];
  const AMOSTRA: Record<string, string> = {
    "en-US": "This is how your cards will sound.", "en-GB": "This is how your cards will sound.",
    "pt-BR": "É assim que os seus cartões vão soar.", "es-ES": "Así sonarán tus tarjetas.", "es-US": "Así sonarán tus tarjetas.",
    "fr-FR": "Voici comment vos cartes vont sonner.", "de-DE": "So werden deine Karten klingen.",
    "it-IT": "Ecco come suoneranno le tue carte.", "ja-JP": "カードはこのように聞こえます。",
    "ko-KR": "카드는 이렇게 들립니다.", "cmn-CN": "你的卡片听起来会是这样。",
  };

  let temChave = $state(!!lerChave());
  let novaChave = $state("");
  let pref = $state(lerPref());
  let vozes = $state<VozGoogle[]>([]);
  let carregandoVozes = $state(false);
  let erro = $state("");
  let aviso = $state("");
  let versaoUso = $state(0); // força reler o contador depois de cada uso
  const familia = $derived(familiaDaVoz(pref.voz));
  const uso = $derived.by(() => { versaoUso; return familia ? usoDoMes(familia) : null; });

  let tipos = $state<TipoNota[]>([]);
  let tipo = $state<number | null>(null);
  let campo = $state(0);
  let busca = $state("");
  let trocar = $state(false);
  let lote = $state<{ note_id: number; texto: string; n: number }[] | null>(null);
  let jaTem = $state(0);
  let gerando = $state(false);
  let feitos = $state(0);
  let parar = false;
  const tipoAtual = $derived(tipos.find((t) => t.id === tipo) ?? null);
  const totalLote = $derived(lote ? unicos(lote).reduce((s, x) => s + x.n, 0) : 0);

  function unicos(l: { texto: string; n: number }[]) {
    const vistos = new Set<string>();
    return l.filter((x) => (vistos.has(x.texto) ? false : (vistos.add(x.texto), true)));
  }

  onMount(async () => {
    tipos = await nucleo.ttsTipos().catch(() => []);
    if (tipos.length) tipo = tipos[0].id;
    if (temChave) carregarVozes();
  });

  async function carregarVozes() {
    erro = "";
    carregandoVozes = true;
    try {
      vozes = await listarVozes(pref.idioma);
      if (!vozes.some((v) => v.nome === pref.voz) && vozes.length) {
        pref = { ...pref, voz: (vozes.find((v) => v.familia === "neural2") ?? vozes[0]).nome };
      }
      gravarPref(pref);
    } catch (e) {
      erro = e instanceof Error ? e.message : String(e);
    } finally {
      carregandoVozes = false;
    }
  }

  function salvarChave() {
    if (!novaChave.trim()) return;
    gravarChave(novaChave);
    novaChave = "";
    temChave = true;
    carregarVozes();
  }
  function esquecerChave() {
    apagarChave();
    temChave = false;
    vozes = [];
  }

  async function ouvir() {
    erro = "";
    try {
      const b64 = await sintetizar(AMOSTRA[pref.idioma] ?? AMOSTRA["en-US"], pref);
      versaoUso++;
      await new Audio(`data:audio/mpeg;base64,${b64}`).play();
    } catch (e) {
      versaoUso++;
      erro = e instanceof Error ? e.message : String(e);
    }
  }

  async function contarLote() {
    erro = "";
    aviso = "";
    lote = null;
    if (tipo === null) return;
    try {
      const notas = await nucleo.ttsCandidatos(tipo, campo, busca);
      jaTem = notas.filter((n) => n.tem_som).length;
      lote = notas
        .filter((n) => trocar || !n.tem_som)
        .map((n) => { const texto = textoDoCampo(n.valor); return { note_id: n.note_id, texto, n: contar(texto) }; })
        .filter((x) => x.n > 0 && x.n <= MAX_POR_PEDIDO);
    } catch (e) {
      erro = e instanceof Error ? e.message : String(e);
    }
  }

  async function gerar() {
    if (!lote || !lote.length || !familia) return;
    erro = "";
    aviso = "";
    gerando = true;
    parar = false;
    feitos = 0;
    const prontos = new Map<string, string>(); // texto -> arquivo (o mesmo texto não é pedido duas vezes)
    try {
      for (const item of lote) {
        if (parar) { aviso = `Parado: ${feitos} de ${lote.length} notas ganharam áudio.`; break; }
        let arquivo = prontos.get(item.texto);
        if (!arquivo) {
          const b64 = await sintetizar(item.texto, pref);
          versaoUso++;
          arquivo = await nucleo.midiaAdicionar(await nomeDoArquivo(item.texto, pref.voz), b64);
          prontos.set(item.texto, arquivo);
        }
        await nucleo.ttsAnexar(item.note_id, campo, arquivo, trocar);
        feitos++;
      }
      if (!parar) aviso = `Pronto: ${feitos} ${feitos === 1 ? "nota ganhou" : "notas ganharam"} áudio. Ele toca no Ritfer e no Anki, depois de sincronizar.`;
      lote = null;
    } catch (e) {
      versaoUso++;
      erro = (e instanceof ErroTrava ? "" : `Parou na nota ${feitos + 1}: `) + (e instanceof Error ? e.message : String(e));
    } finally {
      gerando = false;
    }
  }
</script>

<section class="bloco" aria-labelledby="t-google">
  <h2 id="t-google" class="repete">Voz do Google</h2>
  <p class="linha-estado">
    Gera o áudio dos cartões com as vozes neurais do Google Cloud e o guarda no próprio cartão, como o AwesomeTTS: toca
    offline, no Ritfer e no Anki. Precisa de uma chave da API do Google Cloud (Text-to-Speech) sua.
  </p>

  {#if !temChave}
    <form class="linha-campos" onsubmit={(e) => { e.preventDefault(); salvarChave(); }}>
      <label>
        <span>Chave da API do Google Cloud</span>
        <input type="password" autocomplete="off" spellcheck="false" bind:value={novaChave} />
      </label>
      <button class="primario" type="submit" disabled={!novaChave.trim()}>Guardar a chave</button>
    </form>
    <p class="nota">A chave fica só neste aparelho: não vai para a coleção nem sincroniza. Use uma chave só para o Ritfer, para o contador abaixo ver todo o uso dela.</p>
  {:else}
    <div class="linha-campos centro">
      <p class="linha-estado">Chave guardada neste aparelho.</p>
      <button class="discreto" onclick={esquecerChave}>Apagar a chave</button>
    </div>

    <div class="linha-campos">
      <label>
        <span>Idioma da voz</span>
        <select bind:value={pref.idioma} onchange={carregarVozes} disabled={gerando}>
          {#each IDIOMAS as [cod, nome] (cod)}<option value={cod}>{nome}</option>{/each}
        </select>
      </label>
      <label>
        <span>Voz</span>
        <select bind:value={pref.voz} onchange={() => gravarPref(pref)} disabled={gerando || carregandoVozes || !vozes.length}>
          {#if !vozes.length}<option value={pref.voz}>{pref.voz}</option>{/if}
          {#each vozes as v (v.nome)}
            <option value={v.nome}>{v.nome.replace(/^[a-z]+-[A-Z]+-/, "")} · {FAMILIAS[v.familia].nome}, {v.genero}</option>
          {/each}
        </select>
      </label>
      <button class="discreto" onclick={ouvir} disabled={gerando || !familia}>Ouvir</button>
    </div>

    {#if uso && familia}
      <div class="uso">
        <div class="barra" aria-hidden="true"><span style:width="{Math.min(100, (uso.usado / uso.franquia) * 100)}%"></span><i style:left="{(uso.teto / uso.franquia) * 100}%"></i></div>
        <p>
          Neste mês: <strong>{numero.format(uso.usado)}</strong> de <strong>{numero.format(uso.teto)}</strong> caracteres
          (o teto). A franquia grátis das vozes {FAMILIAS[familia].nome} é de {numero.format(uso.franquia)} por mês; acima do
          teto, o app recusa e nada é enviado ao Google.
        </p>
        <label class="teto">
          <span>Teto do mês</span>
          <input type="number" min="0" max={tetoMaximo(familia)} step="10000" value={uso.teto}
            onchange={(e) => { mudarTeto(familia, Number(e.currentTarget.value)); versaoUso++; }} />
          <small>no máximo {numero.format(tetoMaximo(familia))}</small>
        </label>
      </div>
    {/if}

    <h3 class="titulo-lista">Gerar o áudio dos cartões</h3>
    <div class="linha-campos">
      <label>
        <span>Tipo de nota</span>
        <select bind:value={tipo} onchange={() => { campo = 0; lote = null; }} disabled={gerando}>
          {#each tipos as t (t.id)}<option value={t.id}>{t.nome} ({numero.format(t.notas)})</option>{/each}
        </select>
      </label>
      <label>
        <span>Campo lido</span>
        <select bind:value={campo} onchange={() => (lote = null)} disabled={gerando || !tipoAtual}>
          {#each tipoAtual?.campos ?? [] as c, i (i)}<option value={i}>{c}</option>{/each}
        </select>
      </label>
      <label>
        <span>Só as notas da busca (opcional)</span>
        <input type="text" placeholder="deck:Inglês" bind:value={busca} oninput={() => (lote = null)} disabled={gerando} />
      </label>
    </div>
    <label class="marcar">
      <input type="checkbox" bind:checked={trocar} onchange={() => (lote = null)} disabled={gerando} />
      Trocar também o áudio que as notas já têm
    </label>

    <div class="acoes">
      <button onclick={contarLote} disabled={gerando || tipo === null}>Contar</button>
      {#if lote && familia && uso}
        <button class="primario" onclick={gerar}
          disabled={gerando || !lote.length || uso.usado + totalLote > uso.teto}>
          {gerando ? `Gerando… ${feitos} de ${lote.length}` : "Gerar o áudio"}
        </button>
        {#if gerando}<button onclick={() => (parar = true)}>Parar</button>{/if}
      {/if}
    </div>

    {#if lote && uso && !gerando}
      <p class="linha-estado" role="status">
        {#if !lote.length}
          Nenhuma nota para gerar{jaTem ? `: as ${numero.format(jaTem)} notas com texto já têm áudio` : ""}.
        {:else}
          <strong>{numero.format(lote.length)}</strong> {lote.length === 1 ? "nota" : "notas"}{trocar ? "" : " sem áudio"}{#if jaTem && !trocar}{" "}({numero.format(jaTem)} já têm e ficam como estão){/if},
          <strong>{numero.format(totalLote)}</strong> caracteres{lote.length > unicos(lote).length ? ` (textos repetidos são pedidos uma vez só)` : ""}.
          {#if uso.usado + totalLote > uso.teto}
            Passa do teto deste mês em {numero.format(uso.usado + totalLote - uso.teto)} caracteres: escolha uma busca menor.
          {:else}
            Cabe no teto: sobram {numero.format(uso.teto - uso.usado - totalLote)} caracteres no mês.
          {/if}
        {/if}
      </p>
    {/if}
    {#if gerando && lote}
      <div class="progresso" role="progressbar" aria-valuemin="0" aria-valuemax={lote.length} aria-valuenow={feitos}
        aria-label="Notas com áudio gerado"><span style:width="{(feitos / lote.length) * 100}%"></span></div>
    {/if}
  {/if}

  {#if aviso}<p class="certo" role="status">{aviso}</p>{/if}
  {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
</section>

<style>
  section { display: grid; gap: var(--e3); align-content: start; }
  h2 { margin: 0; font-size: var(--t2); }
  .titulo-lista { margin: var(--e5) 0 var(--e1); font-size: var(--t0); font-weight: 600; color: var(--grafite); font-stretch: 100%; }
  .linha-estado { margin: 0; color: var(--grafite); max-width: 62ch; }
  .linha-estado strong { color: var(--tinta); font-weight: 650; }
  .nota { margin: 0; font-size: var(--t-1); color: var(--grafite); max-width: 62ch; }
  .linha-campos { display: flex; flex-wrap: wrap; gap: var(--e3); align-items: end; }
  .linha-campos.centro { align-items: center; }
  .linha-campos label { display: grid; gap: 4px; font-size: var(--t-1); color: var(--grafite); font-weight: 540; flex: 1 1 200px; }
  input[type="password"], input[type="text"], input[type="number"], select {
    font: inherit;
    font-size: var(--t0);
    color: var(--tinta);
    background: var(--superficie);
    border: 1px solid var(--linha-forte);
    border-radius: var(--r-controle);
    padding: 9px 11px;
    min-width: 0;
  }
  input:focus-visible, select:focus-visible { outline: 2px solid var(--foco); outline-offset: 0; border-color: transparent; }
  button {
    border: 1px solid var(--linha-forte);
    background: none;
    border-radius: var(--r-controle);
    padding: 10px 16px;
    font-weight: 600;
    cursor: pointer;
    transition: transform var(--d-rapida) var(--mola), background var(--d-rapida);
  }
  @media (hover: hover) { button:hover:not(:disabled) { background: var(--superficie-2); } }
  button:active:not(:disabled) { transform: scale(0.985); }
  button:disabled { opacity: 0.5; cursor: default; }
  .primario { background: var(--marca); color: var(--marca-tinta); border-color: transparent; }
  @media (hover: hover) { .primario:hover:not(:disabled) { background: var(--marca); filter: brightness(1.08); } }
  .discreto { border-color: transparent; color: var(--grafite); padding: 8px 10px; }
  .acoes { display: flex; gap: var(--e3); flex-wrap: wrap; }
  .marcar { display: inline-flex; gap: var(--e2); align-items: center; color: var(--tinta); cursor: pointer; }
  .marcar input { accent-color: var(--marca); width: 16px; height: 16px; }
  .uso {
    display: grid;
    gap: var(--e3);
    padding: var(--e4);
    border-radius: var(--r-controle);
    background: var(--superficie);
    box-shadow: inset 0 0 0 1px var(--linha);
  }
  .uso p { margin: 0; color: var(--grafite); font-size: var(--t-1); }
  .uso strong { color: var(--tinta); }
  .barra { position: relative; height: 8px; border-radius: 999px; background: var(--superficie-2); }
  .barra span { display: block; height: 100%; border-radius: inherit; background: var(--marca); }
  /* o teto marcado na barra: dali para a frente o app recusa */
  .barra i { position: absolute; top: -4px; bottom: -4px; width: 2px; background: var(--tinta); border-radius: 1px; }
  .teto { display: flex; flex-wrap: wrap; gap: var(--e2); align-items: center; font-size: var(--t-1); color: var(--grafite); }
  .teto input { width: 140px; }
  .progresso { height: 6px; border-radius: 999px; background: var(--superficie-2); overflow: hidden; }
  .progresso span { display: block; height: 100%; background: var(--marca); transition: width var(--d-media) var(--mola); }
  .certo { margin: 0; color: var(--nota-3-texto); font-weight: 560; }
  .erro { margin: 0; color: var(--nota-1-texto); font-weight: 560; max-width: 62ch; }
</style>
