<!--
  "Explicar com IA": depois de uma tentativa, pede à IA (com a chave do próprio usuário) uma
  explicação curta em português. Só vão a frase, a resposta certa e a tentativa; nada da coleção.
  A resposta aparece rotulada como sugestão, porque a IA pode errar em gramática sutil.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "../lingua/atual.svelte";
  import { respostaIa, temChaveIa } from "../idioma/ia";

  let { frase, certa, tentativa, pedido = "" }: { frase: string; certa: string; tentativa: string; pedido?: string } = $props();
  let texto = $state("");
  let pensando = $state(false);
  let erro = $state("");
  const disponivel = temChaveIa();

  async function explicar() {
    pensando = true;
    erro = "";
    try {
      texto = await respostaIa(
        `Você é um professor de ${lingua.nome} para brasileiros. Responda em português do Brasil, em no máximo 4 frases curtas, sem rodeios. Se a tentativa do aluno também estiver correta, diga isso.`,
        certa
          ? `${pedido || "Explique por que a resposta certa é essa e o que está errado na tentativa."}\nFrase: ${frase}\nResposta certa: ${certa}\nTentativa do aluno: ${tentativa || "(em branco)"}`
          : `${pedido || "Explique em português o sentido e a gramática desta frase."}\nFrase: ${frase}`,
      );
    } catch (e) {
      erro = (e as Error).message;
    }
    pensando = false;
  }
</script>

{#if disponivel}
  {#if texto}
    <div class="v-ia" role="status">
      <p class="v-rot">Sugestão da IA, que pode errar</p>
      <p>{texto}</p>
    </div>
  {:else}
    <button class="botao" onclick={explicar} disabled={pensando} aria-busy={pensando}>{pensando ? "Perguntando…" : certa ? "Explicar com IA" : "Explicar a frase com IA"}</button>
    {#if erro}<p class="v-credito" role="alert">{erro}</p>{/if}
  {/if}
{/if}

<style>
  .botao { justify-self: start; min-height: 48px; }
</style>
