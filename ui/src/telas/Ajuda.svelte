<!--
  Ritfer: Ajuda, uma seção dos Ajustes. As dúvidas comuns por tema, cada uma fechada até ser aberta, os gestos e os
  atalhos de teclado, com uma busca: são dezenas de perguntas, e ela lê também a resposta e outras palavras.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount, untrack } from "svelte";
  import Icone from "../lib/Icone.svelte";
  import Atalhos from "../lib/Atalhos.svelte";

  type Area = "inicio" | "ler" | "baralhos" | "relatorios" | "dados";
  let { onir, inicial = "" }: { onir?: (area: Area, secao?: string) => void; /** o que se procurou nos Ajustes sem achar */ inicial?: string } = $props();

  /** `chaves`: outras palavras com que se procura isto; `teclas`: a resposta traz a lista de atalhos */
  type Item = { p: string; r: string; chaves?: string; teclas?: boolean; ir?: { rotulo: string; area: Area; secao?: string } };
  const HOJE = { rotulo: "Ir para Hoje", area: "inicio" } as const, MATERIAS = { rotulo: "Ir para Matérias", area: "baralhos" } as const, PROGRESSO = { rotulo: "Ir para Progresso", area: "relatorios" } as const, LER = { rotulo: "Ir para a leitura", area: "ler" } as const;
  const ajuste = (rotulo: string, secao: string) => ({ rotulo, area: "dados" as const, secao });
  const GRUPOS: { tema: string; itens: Item[] }[] = [
    { tema: "Estudar", itens: [
      { p: "Como eu estudo?", r: "Em Hoje, toque em Começar. Vêm os cartões que voltam hoje, os atrasados e alguns novos, uma matéria por vez.", ir: HOJE },
      { p: "O que significam De novo, Difícil, Bom e Fácil?", r: "De novo: não lembrou. Difícil: lembrou com esforço. Bom: lembrou. Fácil: lembrou sem esforço. Quanto mais fácil, mais o cartão demora a voltar.", ir: ajuste("Usar só dois botões", "estudo") },
      { p: "Posso estudar uma parte só?", chaves: "baralho assunto matéria", r: "Pode. Em Hoje, toque na matéria. Para um assunto dela, abra Matérias, toque no assunto e em Estudar agora.", ir: MATERIAS },
      { p: "Juntei muitos atrasados. Preciso fazer tudo hoje?", chaves: "plano recuperar acumulado prazo", r: "Não. Quando são muitos, Hoje oferece um plano: acabar em alguns dias ou estudar alguns minutos por dia.", ir: HOJE },
      { p: "Tenho prova marcada. Como o app ajuda?", chaves: "prova concurso data dia revisar tudo revisão final", r: "Marque o dia na aba Prova da matéria. O app divide os novos até lá e, na reta final, passa tudo mais uma vez, sem mudar a data de nenhum cartão.", ir: MATERIAS },
      { p: "Dá para estudar tudo de uma vez?", chaves: "limite novos por dia hoje liberar segurou", r: "Dá. Quando o limite do dia segura cartões, Hoje diz quantos e libera com um toque.", ir: HOJE },
      { p: "Onde mudo quantos cartões novos por dia?", chaves: "novos por dia limite diário quantidade máximo opções", r: "Em Matérias, toque no assunto e em Opções. Vale dali em diante.", ir: MATERIAS },
      { p: "Como funciona a sequência de dias?", chaves: "fogo chama folga recorde título faísca", r: "Um cartão ou um exercício já faz o dia contar. Cada 7 dias guardam uma folga, até 2, e ela cobre um dia sem estudo. O recorde nunca zera.", ir: PROGRESSO },
      { p: "Posso descansar num dia fixo da semana?", chaves: "folga domingo sábado", r: "Pode. O dia de descanso não quebra a sequência e pode ter menos revisões.", ir: ajuste("Escolher os dias", "metas") },
      { p: "Um cartão vive dando errado. O que faço?", chaves: "difícil esqueço erro", r: "Reescreva: frase curta, uma ideia só. Progresso mostra os que mais escapam.", ir: PROGRESSO },
      { p: "Quanto eu deveria lembrar?", chaves: "retenção porcentagem acerto", r: "Perto de 90 em cada 100. Muito acima, você revisa mais do que precisa.", ir: PROGRESSO },
    ] },
    { tema: "Cartões e matérias", itens: [
      { p: "Como crio um cartão?", chaves: "criar novo adicionar imagem lacuna", r: "No + da barra de baixo; no computador, em Criar ou na tecla N." },
      { p: "Fiz algo sem querer. Como desfaço?", chaves: "desfazer voltar atrás ctrl z apaguei excluí errado", r: "Toque em Desfazer no aviso que aparece. No computador, Ctrl Z vale em qualquer tela." },
      { p: "Como acho um cartão?", chaves: "buscar procurar pesquisar", r: "Na lupa do alto; no computador, na tecla B. A busca do Anki também vale: deck:Frases, tag:verbo.", ir: MATERIAS },
      { p: "Como trago uma planilha ou um baralho de outra pessoa?", chaves: "importar planilha csv excel apkg colpkg arquivo lista", r: "Em Dados e backups, Importar. A planilha mostra uma prévia antes de entrar.", ir: ajuste("Abrir Dados e backups", "dados") },
      { p: "Como mando cartões para alguém?", chaves: "exportar compartilhar enviar apkg txt baralho colega", r: "Em Matérias, toque no assunto e em Exportar. O arquivo abre no Anki e no Ritfer.", ir: MATERIAS },
      { p: "Dá para renomear, mover ou excluir um assunto?", chaves: "renomear nome mover apagar excluir baralho organizar", r: "Dá. Em Matérias, toque no assunto. Excluir leva os cartões junto, e Desfazer traz de volta.", ir: MATERIAS },
      { p: "Posso mudar o tipo de nota, os campos ou o modelo?", chaves: "tipo de nota modelo campo campos html css template", r: "Sim: campos, frente, verso e estilo, com um cartão seu ao lado. Para trocar o tipo de um cartão, escolha-o em Matérias e abra Mais ações.", ir: ajuste("Abrir Tipos de cartão", "tipos") },
      { p: "Um cartão ficou sem imagem ou sem som. O que faço?", chaves: "consertar erro defeito corrompido banco mídia faltando verificar coleção", r: "Verifique a coleção: o app mostra o que falta ou está com defeito e conserta o que dá.", ir: ajuste("Verificar a coleção", "dados") },
      { p: "O que é o FSRS e como ligo?", chaves: "retenção algoritmo agendamento otimizar opções avançadas", r: "Ele marca o dia de cada cartão pelas suas respostas. Em Matérias, toque num assunto, Opções, Todas as opções do Anki, FSRS.", ir: MATERIAS },
    ] },
    { tema: "Línguas", itens: [
      { p: "Como estudo outra língua?", chaves: "espanhol francês alemão japonês inglês trocar baixar pacote idioma", r: "Em Matérias, toque em Nova matéria e escolha a língua. Cada uma guarda o próprio progresso.", ir: MATERIAS },
      { p: "O que querem dizer A1, A2, B1 e B2?", chaves: "nível iniciante básico intermediário avançado", r: "A1 é iniciante, A2 básico, B1 intermediário e B2 avançado. Na aba Ler, o teste de palavras mostra o seu.", ir: LER },
      { p: "O que é a porcentagem em cada texto?", chaves: "por cento conhece palavras", r: "É a parte das palavras que o app estima que você já sabe. Perto de 95%, a leitura flui." },
      { p: "Como transformo uma palavra do texto em cartão?", r: "Toque na palavra e em Criar o cartão. A frase do texto vai junto.", ir: LER },
      { p: "Os exercícios mexem nas minhas revisões?", chaves: "praticar prática", r: "Não. O que você errou volta nos próprios exercícios, até acertar três vezes seguidas." },
    ] },
    { tema: "Outros aparelhos", itens: [
      { p: "Como ligo a sincronização?", chaves: "ankiweb conta celular computador sincronizar", r: "Entre com a conta do AnkiWeb, a mesma do Anki. Depois disso, o Ritfer sincroniza sozinho.", ir: ajuste("Abrir a Conta", "conta") },
      { p: "O que é a sincronização completa?", chaves: "substituir lado escolher versão", r: "Quando o AnkiWeb não consegue juntar os dois lados, um substitui o outro. O Ritfer pergunta qual fica e guarda um backup antes." },
      { p: "Os exercícios de língua sincronizam?", chaves: "prática palavras levar exportar", r: "Só os dias praticados. Para levar o resto, use Exportar toda a prática, em Progresso.", ir: PROGRESSO },
      { p: "Se eu voltar para o Anki, perco o histórico?", chaves: "levar exportar colpkg", r: "Não. Levar para o Anki gera um arquivo com os cartões, as revisões e a mídia.", ir: ajuste("Abrir Dados e backups", "dados") },
      { p: "Funciona sem internet?", chaves: "offline avião", r: "Funciona, e as revisões sobem depois. O áudio de cada língua se baixa à parte.", ir: ajuste("Ver as línguas baixadas", "linguas") },
      { p: "Como aumento a letra?", chaves: "fonte tamanho maior enxergar acessibilidade texto grande zoom", r: "O app acompanha a letra do seu aparelho. Nos cartões, dá para aumentar mais em Aparência.", ir: ajuste("Abrir Aparência", "aparencia") },
      { p: "Como instalo no iPhone?", chaves: "tela de início safari app", r: "No Safari, toque em Compartilhar e em Adicionar à Tela de Início. Instalado, o Safari não apaga os seus dados por falta de uso." },
      { p: "Onde ficam os meus dados?", chaves: "privacidade servidor", r: "Neste aparelho. Só sai o que você manda, como ao sincronizar.", ir: ajuste("Ver Privacidade", "privacidade") },
    ] },
    { tema: "Gestos e teclas", itens: [
      { p: "Que gestos valem no celular?", chaves: "toque tocar puxar dedo voltar", r: "Toque no cartão para ver a resposta e na imagem para ampliar. Puxe o alto de uma folha para fechar. O voltar do aparelho sobe um nível." },
      { p: "O que dá para fazer com o mouse?", chaves: "arrastar botão direito clique duplo computador", r: "Em Matérias, arraste cartões até um assunto da lateral. O botão direito abre as ações, e o clique duplo edita." },
      { p: "Quais são os atalhos de teclado?", chaves: "atalho teclas tecla computador", teclas: true, r: "Em qualquer tela, a tecla ? mostra esta lista." },
    ] },
  ];

  const semAcento = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  let busca = $state(untrack(() => inicial));
  let campo: HTMLInputElement;
  // Ctrl F procura aqui, e não nos cartões
  onMount(() => {
    const f = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "f" && !document.querySelector("dialog[open]")) { e.preventDefault(); campo.focus(); campo.select(); } };
    addEventListener("keydown", f, true);
    return () => removeEventListener("keydown", f, true);
  });
  const visiveis = $derived.by(() => {
    // todas as palavras, em qualquer ordem; o plural acha o singular ("atalhos", "atalho")
    const q = semAcento(busca).split(/[^\p{L}\d]+/u).filter(Boolean).map((x) => (x.length > 4 ? x.replace(/s$/, "") : x));
    if (!q.length) return GRUPOS;
    const nota = (i: Item) => { const t = semAcento(`${i.p} ${i.chaves ?? ""}`); return q.every((x) => t.includes(x)) ? 2 : q.every((x) => `${t} ${semAcento(i.r)}`.includes(x)) ? 1 : 0; };
    // quem fala disso na pergunta vem antes de quem só cita na resposta
    return GRUPOS.map((g) => ({ ...g, melhor: Math.max(...g.itens.map(nota)), itens: g.itens.filter((i) => nota(i)).sort((a, b) => nota(b) - nota(a)) }))
      .filter((g) => g.itens.length).sort((a, b) => b.melhor - a.melhor);
  });
</script>

<div class="ajuda">
  <input class="v-busca" type="search" placeholder="Buscar uma dúvida" aria-label="Buscar uma dúvida" bind:value={busca} bind:this={campo} />

  <div class="grupos">
    {#each visiveis as g (g.tema)}
      <section aria-label={g.tema}>
        <h2>{g.tema}</h2>
        <div class="v-secoes">
          {#each g.itens as i (i.p)}
            <details open={!!busca.trim()} id={i.teclas ? "t-atalhos" : undefined}>
              <summary><span>{i.p.replace("De novo", "De\u00a0novo")}</span></summary>
              <p>{i.r}</p>
              {#if i.teclas}<div class="teclas"><Atalhos /></div>{/if}
              {#if i.ir && onir}<button class="ir" onclick={() => onir(i.ir!.area, i.ir!.secao)}>{i.ir.rotulo}<Icone nome="seta" tamanho={16} /></button>{/if}
            </details>
          {/each}
        </div>
      </section>
    {/each}
    {#if !visiveis.length}<p class="v-apoio">Nada com “{busca}”. Tente uma palavra só.</p>{/if}
  </div>

</div>

<style>
  .v-busca { max-width: 460px; }
  .grupos { display: grid; grid-template-columns: minmax(0, 1fr); gap: 32px; margin-top: 28px; }
  .ajuda h2 { margin: 0 0 4px; font-size: 1.25rem; line-height: 1.2; font-weight: 720; letter-spacing: -0.014em; }
  details { padding: 0; }
  summary { text-wrap: balance; }
  details p { margin: 0 0 14px; max-width: 58ch; font-size: 1rem; line-height: 1.5; color: var(--grafite); text-wrap: pretty; }
  .ir { min-height: 44px; margin: -6px 0 12px; padding: 0; display: inline-flex; align-items: center; gap: 6px; border: 0; background: none; color: var(--tinta); font: inherit; font-size: 0.96875rem; font-weight: 660; text-decoration: underline; text-decoration-color: var(--ritmo); text-decoration-thickness: 2px; text-underline-offset: 5px; cursor: pointer; }
  .teclas { margin-bottom: 18px; }
  /* no toque as teclas somem do app todo (tokens.css); aqui a pessoa pediu por elas */
  .teclas :global(kbd) { display: inline-block !important; }
  @media (min-width: 90em) {
    .grupos { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 40px 56px; align-items: start; }
    /* a lista de teclas pede a largura toda */
    section:last-child:has(.teclas) { grid-column: 1 / -1; }
    .teclas :global(.atalhos) { grid-template-columns: 1fr 1fr; gap: 26px 56px; }
    /* letra bem maior: uma coluna só, como no celular */
    :global(:root[data-letra-grande]) .grupos, :global(:root[data-letra-grande]) .teclas :global(.atalhos) { grid-template-columns: minmax(0, 1fr); }
  }
</style>
