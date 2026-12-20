<!--
  O nome na saudação, vazado: só o contorno das letras, no degradê da marca (o mesmo do
  contorno da Sessão de hoje). Em SVG, porque o CSS não pinta o contorno do texto com um
  degradê sem preencher as letras. A fonte e o tamanho vêm do título em volta (1em).
  A largura não é medida em JavaScript: um texto invisível com a mesma fonte dá a largura da
  caixa, e o SVG ocupa a mesma célula da grade. Medir com getComputedTextLength na montagem
  forçava uma disposição da página inteira no caminho até os números do Hoje (02-M2).
  O leitor de tela lê o texto normal, ao lado.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  let { texto }: { texto: string } = $props();
  const id = `vazado-${Math.random().toString(36).slice(2, 8)}`;
</script>

<span class="vazado"><span class="so-leitor">{texto}</span><span class="medida" aria-hidden="true">{texto}</span><svg aria-hidden="true" height="1.18em">
    <defs>
      <linearGradient {id} x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stop-color="#4b6bfb" />
        <stop offset="0.45" stop-color="#9b6bf0" />
        <stop offset="1" stop-color="#f08a6b" />
      </linearGradient>
    </defs>
    <text x="2" y="0.92em" fill="none" stroke="url(#{id})" stroke-width="1" stroke-linejoin="round">{texto}</text>
  </svg></span>

<style>
  /* a medida e o SVG na mesma célula: a medida dá a largura (com 2 px de cada lado, como o x=2
     do texto), e o SVG se estica nela. Na grade, a base do SVG é a borda de baixo dele; o top de
     0.22em o desce como o antigo vertical-align: -0.22em, sem mexer na linha */
  .vazado { display: inline-grid; vertical-align: baseline; align-items: baseline; }
  .medida, svg { grid-area: 1 / 1; }
  .medida { visibility: hidden; white-space: pre; padding: 0 2px; }
  svg { display: block; width: 0; min-width: 100%; height: 1.18em; margin-top: -0.22em; position: relative; top: 0.22em; overflow: visible; }
  text { font: inherit; font-size: 1em; letter-spacing: inherit; }
</style>
