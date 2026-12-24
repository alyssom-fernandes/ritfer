<!--
  Ajustes, Voz e áudio: a leitura dos cartões em voz alta, o gravador, os sons do estudo e da prática, e o caminho para
  a Voz do Google e para as línguas baixadas. Tudo vale neste aparelho.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Dica from "../Dica.svelte";
  import Icone from "../Icone.svelte";
  import { lingua } from "../lingua/atual.svelte";
  import { gravarSom, somLigado, tique } from "../som";
  import { gravarNivelSom, nivelSom, somRetorno, type NivelSom } from "../sons";
  import { falar, gravarPrefVoz, idiomasComVoz, lerPrefVoz, listarVozes, nomeDaVoz, temGravador, temVoz, type PrefVoz } from "../voz";
  import type { Secao } from "./secoes";
  let { onsecao }: { onsecao: (s: Secao) => void } = $props();

  let som = $state(somLigado());
  let sonsPratica = $state<NivelSom>(nivelSom());
  function mudarSonsPratica(n: NivelSom) {
    sonsPratica = n;
    gravarNivelSom(n);
    if (n !== "desligado") somRetorno("certo");
  }
  function mudarSom(ligado: boolean) {
    som = ligado;
    gravarSom(ligado);
    if (ligado) ouvirSom();
  }
  const ouvirSom = () => ([1, 2, 3, 4] as const).forEach((n, i) => tique(n, i * 0.16, true));

  // vozes do sistema (texto-para-fala)
  let voz = $state<PrefVoz>(lerPrefVoz());
  let vozes = $state<SpeechSynthesisVoice[]>([]);
  let idiomas = $state<string[]>([]);
  onMount(() => {
    void idiomasComVoz().then((l) => (idiomas = l));
    void listarVozes().then((v) => {
      // os idiomas mais prováveis primeiro (português e a língua que se estuda), e dentro deles as vozes neurais
      const peso = (x: SpeechSynthesisVoice) =>
        (x.lang.startsWith("pt") ? 0 : x.lang.slice(0, 2) === lingua.id ? 1 : 2) * 10 + (/natural|neural|online|google/i.test(x.name) ? 0 : 1);
      vozes = [...v].sort((a, b) => peso(a) - peso(b) || a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name));
    });
  });
  $effect(() => gravarPrefVoz($state.snapshot(voz)));
  const amostra = (lang: string) =>
    lang.startsWith("pt") ? "É assim que o cartão vai soar." : lang.startsWith("es") ? "Así va a sonar la tarjeta."
    : lang.startsWith("fr") ? "Voici comment la carte va sonner." : lang.startsWith("de") ? "So wird die Karte klingen."
    : lang.startsWith("ja") ? "カードはこのように聞こえます。" : "This is how the card will sound.";
  function ouvirVoz(uri: string) {
    const v = vozes.find((x) => x.voiceURI === uri);
    if (v) void falar([{ texto: amostra(v.lang), voz: uri }], voz.velocidade);
  }
</script>

<section class="bloco" aria-labelledby="t-voz" id="aj-voz">
  <h2 id="t-voz" class="com-dica">Voz dos cartões <Dica rotulo="Sobre a voz" texto="Cartões com {'{{tts}}'} do Anki são lidos sempre, na voz do idioma do cartão. Aqui você liga a leitura dos outros, com uma voz para a pergunta e outra para a resposta. As vozes são as do sistema; as marcadas como naturais soam melhor. A tecla R repete." /></h2>
  {#if !temVoz() || !vozes.length}
    <p class="nota">Este aparelho não oferece vozes de leitura.</p>
  {:else}
    <div class="preferencia">
      <label class="chave">
        <input type="checkbox" role="switch" bind:checked={voz.automatica} />
        <span class="trilho" aria-hidden="true"><span></span></span>
        <span class="texto"><strong>Ler os cartões em voz alta</strong><span>Ao aparecer e ao revelar.</span></span>
      </label>
    </div>
    <!-- desligada, as vozes somem: três campos apagados só ocupavam a tela -->
    {#if voz.automatica}
      <div class="vozes">
        {#each [["pergunta", "Voz da pergunta"], ["resposta", "Voz da resposta"]] as [lado, rotulo] (lado)}
          <label>
            <span>{rotulo}</span>
            <span class="escolha">
              <select bind:value={voz[lado as "pergunta" | "resposta"]}>
                <option value="">Não ler este lado</option>
                {#each vozes as v (v.voiceURI)}<option value={v.voiceURI}>{nomeDaVoz(v)}</option>{/each}
              </select>
              <button class="discreto" disabled={!voz[lado as "pergunta" | "resposta"]} onclick={() => ouvirVoz(voz[lado as "pergunta" | "resposta"])}>Ouvir</button>
            </span>
          </label>
        {/each}
        <label>
          <span>Velocidade <strong>{voz.velocidade.toFixed(2).replace(".", ",")}×</strong></span>
          <input type="range" min="0.6" max="1.4" step="0.05" bind:value={voz.velocidade} style:--p="{((voz.velocidade - 0.6) / 0.8) * 100}%" />
        </label>
      </div>
      <p class="nota com-dica">Vozes neste aparelho: {idiomas.join(", ")}. <Dica rotulo="Outros idiomas" texto="Cartões num idioma sem voz não são lidos (o app avisa). No Windows, outros idiomas entram em Configurações, Hora e idioma, Fala." /></p>
    {/if}
  {/if}
  {#if temGravador()}
    <div class="preferencia" id="aj-gravador">
      <label class="chave">
        <input type="checkbox" role="switch" bind:checked={voz.gravador} />
        <span class="trilho" aria-hidden="true"><span></span></span>
        <span class="texto"><strong>Gravador para treinar a fala</strong><span>Nenhuma gravação é guardada.</span></span>
      </label>
    </div>
  {/if}
</section>
<section class="bloco" aria-labelledby="t-sons">
  <h2 id="t-sons">Sons</h2>
  <div class="preferencia" id="aj-som">
    <label class="chave">
      <input type="checkbox" role="switch" checked={som} onchange={(e) => mudarSom(e.currentTarget.checked)} />
      <span class="trilho" aria-hidden="true"><span></span></span>
      <span class="texto"><strong>Som na batida</strong><span>Um tique a cada resposta.</span></span>
    </label>
    <button class="discreto" onclick={ouvirSom}>Ouvir</button>
  </div>
  <div class="preferencia" id="aj-sons">
    <label class="lado">
      <span class="texto"><strong>Sons da prática</strong><span>Acerto, erro e fim de rodada.</span></span>
      <select value={sonsPratica} onchange={(e) => mudarSonsPratica(e.currentTarget.value as NivelSom)}>
        <option value="desligado">Desligados</option>
        <option value="discreto">Discretos</option>
        <option value="claro">Claros</option>
      </select>
    </label>
  </div>
</section>
<nav class="bloco subpaginas" aria-label="Mais de voz e áudio">
  <button onclick={() => onsecao("google")}>
    <span class="texto"><strong>Voz do Google</strong><span>Vozes neurais gravadas no cartão</span></span><Icone nome="seta" tamanho={18} />
  </button>
  <button onclick={() => onsecao("linguas")}>
    <span class="texto"><strong>Línguas neste aparelho</strong><span>Textos, exercícios e áudio</span></span><Icone nome="seta" tamanho={18} />
  </button>
</nav>

<style>
  .vozes { display: grid; gap: 16px; }
  .vozes .escolha { display: flex; align-items: center; gap: 14px; }
  .lado { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 16px; }
  .lado .texto { flex: 1 1 200px !important; }
  .lado select { width: 170px !important; }
</style>
