<!--
  A lista de atalhos de teclado do app, por tela. Aparece em Ajustes e no estudo (tecla ?).
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  let { so }: { so?: string } = $props();
  const GRUPOS: { tela: string; itens: [string, string][] }[] = [
    { tela: "Em qualquer tela", itens: [["N ou A", "Criar cartão"], ["B ou Ctrl F", "Buscar cartões"], ["D", "Matérias"], ["S", "Estudar"], ["T", "Progresso"], ["/ ou Ctrl K", "Todas as ações"],
      ["Ctrl Z", "Desfazer a última ação"], ["?", "Mostrar esta lista"], ["Alt 1 a Alt 4", "Hoje, Matérias, Progresso, Ajustes"], ["Esc", "Voltar ou fechar o que está aberto"]] },
    { tela: "Lista de cartões", itens: [["↓ ↑", "Andar na lista"], ["Espaço", "Virar o cartão ao lado"], ["Enter ou E", "Editar"], ["M", "Mover para outro baralho"], ["T", "Pôr etiqueta"], ["S", "Suspender ou reativar"], ["Delete", "Excluir"],
      ["Shift ↓ ou Shift clique", "Escolher até aqui"], ["Ctrl clique", "Somar mais um"], ["Ctrl A", "Escolher todos"], ["Botão direito", "O que fazer com o cartão"], ["Esc", "Voltar a um só ou limpar a busca"]] },
    { tela: "Escrever um cartão", itens: [["Ctrl Enter", "Criar ou salvar"], ["Ctrl B", "Negrito"], ["Ctrl I", "Itálico"], ["Ctrl Shift C", "Lacuna nova"], ["Ctrl Shift Alt C", "Lacuna junto da última"]] },
    { tela: "Estudo", itens: [
      ["Espaço ou Enter", "Mostrar a resposta; depois, responder com o botão padrão"], ["1 2 3 4", "De novo, Difícil, Bom, Fácil"],
      ["Ctrl Z", "Desfazer"], ["R", "Ouvir de novo"], ["M", "Silenciar ou ligar o som dos cartões"], ["G", "Gravar a sua voz e comparar"], ["F", "Frase nova com a palavra do cartão"],
      ["E", "Editar o cartão"], ["-", "Adiar para amanhã"], ["S ou @", "Suspender"], ["=", "Adiar a nota inteira"], ["!", "Suspender a nota inteira"], ["Shift A", "Avançar sozinho, no tempo das opções do baralho"], ["*", "Marcar"], ["I", "Informações do cartão"], ["Ctrl Delete", "Excluir"],
      ["Ctrl 1 a Ctrl 7", "Bandeira (a mesma de novo tira)"], ["Toque no cartão", "Mostrar a resposta"],
      ["?", "Mostrar esta lista"], ["Esc", "Sair do estudo"],
    ] },
    { tela: "Consultar (rever sem contar)", itens: [["Espaço ou Enter", "Mostrar a resposta; depois, o próximo"], ["← →", "Cartão anterior e próximo"], ["Esc", "Voltar"]] },
    { tela: "Prática", itens: [
      ["1 2 3", "Escolher a opção (contrastes, sons parecidos, mais natural)"], ["Enter", "Conferir e passar para a próxima"],
      ["Ctrl Espaço", "Ouvir de novo (ditado)"], ["Espaço", "Ouvir de novo (sons parecidos)"],
    ] },
    { tela: "Leitura", itens: [["← →", "Palavra anterior e próxima, com a tradução"], ["Enter", "Criar o cartão da palavra aberta"], ["Esc", "Fechar a palavra"]] },
    { tela: "Ouvir", itens: [["Espaço", "Tocar ou pausar"], ["← →", "Cartão anterior e próximo"], ["M", "Marcar para rever depois"]] },
    { tela: "Vídeo com legenda", itens: [["R", "Repetir a frase"], ["← →", "Frase anterior e próxima"], ["Espaço", "Tocar ou pausar"]] },
  ];
  const grupos = $derived(so ? GRUPOS.filter((g) => g.tela === so || g.tela === "Em qualquer tela") : GRUPOS);
</script>

<div class="atalhos">
  {#each grupos as g (g.tela)}
    <section>
      <h3>{g.tela}</h3>
      <dl>
        {#each g.itens as [tecla, o] (tecla + o)}
          <div><dt><kbd>{tecla}</kbd></dt><dd>{o}</dd></div>
        {/each}
      </dl>
    </section>
  {/each}
</div>

<style>
  .atalhos { display: grid; gap: var(--e4); }
  h3 { margin: 0 0 var(--e2); font-size: var(--t0); }
  dl { margin: 0; display: grid; gap: 6px; }
  dl div { display: grid; grid-template-columns: minmax(8em, max-content) 1fr; gap: var(--e3); align-items: baseline; }
  dt { margin: 0; }
  dd { margin: 0; color: var(--grafite); font-size: var(--t-1); }
  kbd { font: inherit; font-size: var(--t-1); padding: 2px 8px; border-radius: 6px; background: var(--papel); box-shadow: inset 0 0 0 1px var(--linha-forte); white-space: nowrap; }
</style>
