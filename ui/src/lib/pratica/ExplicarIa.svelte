<!--
  "Explicar com IA": depois de uma tentativa, pede à IA (com a chave do próprio usuário) uma
  explicação curta em português. Só vão a frase, a resposta certa e a tentativa; nada da coleção.
  A resposta aparece rotulada como sugestão, porque a IA pode errar em gramática sutil.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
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
        "Você é um professor de inglês para brasileiros. Responda em português do Brasil, em no máximo 4 frases curtas, sem rodeios. Se a tentativa do aluno também estiver correta, diga isso.",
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
    <div class="ia" role="status">
      <p class="rotulo">Sugestão da IA (pode errar)</p>
      <p>{texto}</p>
    </div>
  {:else}
    <button class="botao" onclick={explicar} disabled={pensando} aria-busy={pensando}>{pensando ? "Perguntando…" : certa ? "Explicar com IA" : "Explicar a frase com IA"}</button>
    {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
  {/if}
{/if}

<style>
  .ia { border-left: 3px solid var(--marca); padding: var(--e2) var(--e3); background: var(--papel); border-radius: 0 var(--r-controle) var(--r-controle) 0; }
  .ia p { margin: 0; }
  .ia .rotulo { color: var(--grafite); font-size: var(--t-1); font-weight: 600; margin-bottom: 4px; }
  .erro { color: var(--tinta); margin: 0; }
</style>
