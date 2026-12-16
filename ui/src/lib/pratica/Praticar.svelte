<!--
  Ritfer: Praticar, o painel de exercícios de inglês. Os exercícios ficam fora do FSRS e do
  baralho: o que se mede aqui (acertos por habilidade, itens novos, erros que voltam) é guardado
  neste aparelho (armazem.ts). No alto, o que pede atenção hoje: erros para reparar e palavras
  guardadas para virar cartão.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount, untrack } from "svelte";
  import Dica from "../Dica.svelte";
  import Ditado from "./Ditado.svelte";
  import Contrastes from "./Contrastes.svelte";
  import OrdemOuvida from "./OrdemOuvida.svelte";
  import Pares from "./Pares.svelte";
  import Sistema from "./Sistema.svelte";
  import Escada from "./Escada.svelte";
  import Dialogos from "./Dialogos.svelte";
  import Roleplay from "./Roleplay.svelte";
  import FalaLivre from "./FalaLivre.svelte";
  import Escrita from "./Escrita.svelte";
  import Historias from "./Historias.svelte";
  import Legendas from "./Legendas.svelte";
  import Candidatos from "./Candidatos.svelte";
  import Licao from "./Licao.svelte";
  import Nivelamento from "./Nivelamento.svelte";
  import BancoErros from "./BancoErros.svelte";
  import ConversaIa from "./ConversaIa.svelte";
  import RevisaoTema from "./RevisaoTema.svelte";
  import { candidatos, errosPendentes, resumoPorTipo, type TipoPratica } from "./armazem";
  import { temChaveIa } from "../idioma/ia";

  let { pedido = null }: { pedido?: { ex: string; arg?: string } | null } = $props();
  const inicial = untrack(() => pedido);
  let aberto = $state<{ ex: string; arg?: string } | null>(inicial ? { ...inicial } : null);
  let vindoDaTrilha = $state(!!inicial);

  let pendentes = $state(0);
  let guardadas = $state(0);
  let resumo = $state<Map<TipoPratica, { recente: [number, number]; antes: [number, number] }>>(new Map());

  async function atualizar() {
    [pendentes, guardadas, resumo] = await Promise.all([
      errosPendentes().then((l) => l.length), candidatos().then((l) => l.length), resumoPorTipo(),
    ]);
  }
  onMount(atualizar);
  function abrir(ex: string, arg?: string) { aberto = { ex, arg }; scrollTo(0, 0); }
  function voltar() { aberto = null; vindoDaTrilha = false; void atualizar(); scrollTo(0, 0); }

  interface Cartao { ex: string; titulo: string; texto: string; tipos: TipoPratica[]; arg?: string; ia?: boolean }
  const GRUPOS: { titulo: string; dica: string; itens: Cartao[] }[] = [
    { titulo: "Ouvir", dica: "Entender a fala ligada do inglês: escrever o que ouviu, separar as palavras e distinguir sons parecidos, com várias vozes.", itens: [
      { ex: "ditado", titulo: "Ditado", texto: "Ouça e escreva. Mostra o que foi erro de escuta e o que foi de grafia.", tipos: ["ditado"] },
      { ex: "ordem", titulo: "Tocar o que ouviu", texto: "Monte a frase na ordem em que ouviu. O degrau antes do ditado.", tipos: ["ordem-ouvida"] },
      { ex: "conectada", titulo: "Fala conectada", texto: "gonna, wanna, would've: a fala rápida de verdade.", tipos: ["conectada"] },
      { ex: "pares", titulo: "Sons parecidos", texto: "ship × sheep, think × sink, com seis vozes diferentes.", tipos: ["pares"] },
      { ex: "radio", titulo: "Rádio", texto: "Histórias ouvidas uma atrás da outra, com perguntas no fim.", tipos: ["radio"] },
    ] },
    { titulo: "Gramática e escrita", dica: "Os pontos em que o português puxa para o erro, com a regra depois da tentativa, e a escrita livre revisada.", itens: [
      { ex: "contrastes", titulo: "Contrastes para brasileiros", texto: "since × for, did × have done, depend on. Com o porquê de cada erro.", tipos: ["contraste"] },
      { ex: "sistema", titulo: "Transformar e corrigir", texto: "Passe para o negativo, ache o erro, escolha a frase mais natural.", tipos: ["sistema"] },
      { ex: "escada", titulo: "Escada de produção", texto: "Do português ao inglês em três degraus: escolher, montar, digitar.", tipos: ["escada"] },
      { ex: "escrita", titulo: "Escrever", texto: "Escreva livremente; as marcas mostram os erros típicos de brasileiros.", tipos: ["escrita"] },
    ] },
    { titulo: "Falar", dica: "Falar em voz alta, gravar e comparar. Sem nota automática da pronúncia: você ouve a sua voz ao lado do modelo.", itens: [
      { ex: "dialogos", titulo: "Diálogos", texto: "Ouça, monte a conversa na ordem e depois faça um dos papéis.", tipos: ["dialogo"] },
      { ex: "roleplay", titulo: "Situações", texto: "Café, hotel, atraso, entrevista: você escolhe o que dizer.", tipos: ["roleplay"] },
      { ex: "fala", titulo: "Falar sem modelo", texto: "Responda a uma pergunta, descreva uma foto sua, reconte uma história.", tipos: ["fala"] },
    ] },
    { titulo: "Ler", dica: "Textos com áudio frase a frase e perguntas geradas do próprio texto.", itens: [
      { ex: "historias", titulo: "Histórias com perguntas", texto: "Leia (ou ouça) e responda: lacunas, ordem das frases, o que está no texto.", tipos: ["historia"] },
      { ex: "licao", titulo: "Lição do seu material", texto: "Cole um texto ou abra .txt, .srt ou EPUB: palavras novas e perguntas.", tipos: ["tema"] },
      { ex: "legendas", titulo: "Vídeo com legenda", texto: "Abra um vídeo seu e a legenda: frase a frase, repetir e guardar palavras.", tipos: ["legenda"] },
    ] },
    { titulo: "Seu progresso", dica: "Ferramentas para decidir o que praticar.", itens: [
      { ex: "candidatos", titulo: "Palavras guardadas", texto: "As palavras que você guardou lendo ou ouvindo, com a frase de onde vieram.", tipos: [] },
      { ex: "tema-rev", titulo: "Revisão por tema", texto: "Os seus cartões de uma situação (casa, trabalho, viagem), sem contar como revisão.", tipos: [] },
      { ex: "erros", titulo: "Banco de erros", texto: "Os erros que se repetem, com exemplos. Reparar traz frases novas do mesmo ponto.", tipos: [] },
      { ex: "nivelamento", titulo: "Nivelamento", texto: "Um teste curto por habilidade: ouvir, ler, gramática.", tipos: ["nivel"] },
      { ex: "ia", titulo: "Conversar com a IA", texto: "Diálogo livre, perguntas sobre uma frase, reescrever um texto seu.", tipos: [], ia: true },
    ] },
  ];

  function numeros(tipos: TipoPratica[]): string {
    let feitos = 0, certos = 0;
    for (const t of tipos) { const r = resumo.get(t); if (r) { feitos += r.recente[1]; certos += r.recente[0]; } }
    return feitos ? `${certos} de ${feitos} certos em 14 dias` : "";
  }
  const semIa = !temChaveIa();
</script>

{#if aberto}
  <div class="pagina">
    {#if aberto.ex === "ditado"}<Ditado onvoltar={voltar} />
    {:else if aberto.ex === "conectada"}<Ditado modo={"conectada"} onvoltar={voltar} />
    {:else if aberto.ex === "ordem"}<OrdemOuvida onvoltar={voltar} />
    {:else if aberto.ex === "pares"}<Pares contraste={aberto.arg} onvoltar={voltar} />
    {:else if aberto.ex === "contrastes"}<Contrastes padroes={aberto.arg ? aberto.arg.split(",") : []} onvoltar={voltar} />
    {:else if aberto.ex === "sistema"}<Sistema padrao={aberto.arg} onvoltar={voltar} />
    {:else if aberto.ex === "escada"}<Escada onvoltar={voltar} />
    {:else if aberto.ex === "escrita"}<Escrita onvoltar={voltar} />
    {:else if aberto.ex === "dialogos"}<Dialogos id={aberto.arg} onvoltar={voltar} />
    {:else if aberto.ex === "roleplay"}<Roleplay id={aberto.arg} onvoltar={voltar} />
    {:else if aberto.ex === "fala"}<FalaLivre id={aberto.arg} onvoltar={voltar} />
    {:else if aberto.ex === "historias"}<Historias filtro={aberto.arg} onvoltar={voltar} />
    {:else if aberto.ex === "radio"}<Historias radio filtro={aberto.arg} onvoltar={voltar} />
    {:else if aberto.ex === "licao"}<Licao onvoltar={voltar} />
    {:else if aberto.ex === "legendas"}<Legendas onvoltar={voltar} />
    {:else if aberto.ex === "candidatos"}<Candidatos onvoltar={voltar} />
    {:else if aberto.ex === "erros"}<BancoErros onvoltar={voltar} onreparar={(ex, arg) => abrir(ex, arg)} />
    {:else if aberto.ex === "nivelamento"}<Nivelamento onvoltar={voltar} onabrir={abrir} />
    {:else if aberto.ex === "ia"}<ConversaIa onvoltar={voltar} />
    {:else if aberto.ex === "tema-rev"}<RevisaoTema onvoltar={voltar} />
    {/if}
    {#if vindoDaTrilha}<p class="trilha-nota">Aberto pela trilha: na aba Trilha, o passo é recalculado pelo que você acertou aqui.</p>{/if}
  </div>
{:else}
  <div class="pagina praticar">
    <header class="pagina-cabeca">
      <div>
        <h1 tabindex="-1" class="com-dica">Praticar <Dica rotulo="Sobre a prática" texto="Exercícios de ouvir, gramática, escrita e fala. Eles não mexem nos seus cartões nem nas revisões: o progresso fica guardado neste aparelho." /></h1>
        <p class="sub">Exercícios curtos fora do baralho. Os erros voltam até você acertar três vezes seguidas.</p>
      </div>
    </header>

    {#if pendentes || guardadas}
      <div class="hoje" role="group" aria-label="Para hoje">
        {#if pendentes}<button class="botao principal" onclick={() => abrir("erros")}>Reparar {pendentes} {pendentes === 1 ? "erro" : "erros"}</button>{/if}
        {#if guardadas}<button class="botao" onclick={() => abrir("candidatos")}>{guardadas} {guardadas === 1 ? "palavra guardada" : "palavras guardadas"}</button>{/if}
      </div>
    {/if}

    {#each GRUPOS as g (g.titulo)}
      <section class="grupo" aria-labelledby="grupo-{g.titulo}">
        <h2 id="grupo-{g.titulo}" class="com-dica">{g.titulo} <Dica rotulo="Sobre {g.titulo}" texto={g.dica} /></h2>
        <ul class="grade">
          {#each g.itens as c (c.ex)}
            <li>
              <button class="ex" onclick={() => abrir(c.ex, c.arg)}>
                <span class="titulo">{c.titulo}</span>
                <span class="texto">{c.texto}</span>
                {#if c.ia && semIa}<span class="meta">Precisa da chave da IA (Ajustes, seção IA)</span>
                {:else if numeros(c.tipos)}<span class="meta">{numeros(c.tipos)}</span>{/if}
              </button>
            </li>
          {/each}
        </ul>
      </section>
    {/each}
  </div>
{/if}

<style>
  .hoje { display: flex; flex-wrap: wrap; gap: var(--e2); margin-bottom: var(--e5); }
  .grupo { margin-bottom: var(--e6); }
  .grupo h2 { font-size: var(--t2); margin: 0 0 var(--e3); }
  .grade { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr)); gap: var(--e3); }
  .ex { width: 100%; height: 100%; text-align: left; font: inherit; color: var(--tinta); background: var(--superficie); border: 0; border-radius: var(--r-palco); box-shadow: var(--sombra-palco); padding: var(--e4) var(--e4) var(--e4); cursor: pointer; display: grid; gap: 4px; align-content: start; }
  .ex:hover { background: var(--superficie-2); }
  .titulo { font-weight: 680; font-size: var(--t1); }
  .texto { color: var(--grafite); font-size: var(--t-1); line-height: 1.4; }
  .meta { color: var(--grafite); font-size: var(--t-1); font-weight: 600; margin-top: 4px; }
  .trilha-nota { color: var(--grafite); font-size: var(--t-1); margin-top: var(--e5); }
</style>
