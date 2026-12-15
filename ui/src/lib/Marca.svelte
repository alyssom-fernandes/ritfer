<!-- O logotipo: "ritfer" com o pingo do i em forma de cartão de estudo, virando.
     Os traçados são os do vetor gerado na IA do Figma e escolhido pelo autor (arquivo
     "Ritfer — logotipo", nó 1:68), sem redesenho: só as cores fixas viraram as do tema, para
     funcionar no claro e no escuro. Letras na cor do texto; o cartão no acento (--marca), com a
     dobra num tom mais claro (--marca-cartao). O ícone do app (casca/tauri/icone.svg) é o "i"
     desta arte, com o mesmo cartão. Ao abrir, o cartão vira uma vez; para quem prefere menos
     movimento, ele já está no lugar. -->
<script lang="ts">
  let { altura = 24 }: { altura?: number } = $props();
</script>

<svg height={altura} width={(altura * 358) / 118} viewBox="141 38 358 118" aria-hidden="true" class="logotipo">
  <g fill="currentColor">
    <path d="M145 142V89C145 83 148 80 154 80H157C162.333 80 165 82.6667 165 88V92C171 83.3333 178.333 79 187 79H190C195.333 79 198 81.6667 198 87V92C198 97.3333 195.333 100 190 100H186C172.667 100 166 107 166 121V142C166 148 163 151 157 151H154C148 151 145 148 145 142Z" />
    <path d="M208 89C208 83 211 80 217 80H220C226 80 229 83 229 89V142C229 148 226 151 220 151H217C211 151 208 148 208 142V89Z" />
    <path d="M246 80V64C246 58 249 55 255 55H258C264 55 267 58 267 64V80H281C286.333 80 289 82.6667 289 88V90C289 95.3333 286.333 98 281 98H267V126C267 131.333 269.667 134 275 134H282C287.333 134 290 136.667 290 142V144C290 148.667 287.333 151.333 282 152H273C255 152 246 143.667 246 127V98H242C236.667 98 234 95.3333 234 90V88C234 82.6667 236.667 80 242 80H246Z" />
    <path d="M301 80V75C301 57 310.333 48 329 48H337C342.333 48.6667 345 51.6667 345 57V59C345 64.3333 342.333 67 337 67H331C325 67 322 70 322 76V80H335C340.333 80 343 82.6667 343 88V90C343 95.3333 340.333 98 335 98H322V142C322 148 319 151 313 151H310C304 151 301 148 301 142V98H297C292.333 98 290 95.3333 290 90V88C290 82.6667 292.333 80 297 80H301Z" />
    <path d="M431 142V89C431 83 434 80 440 80H443C448.333 80 451 82.6667 451 88V92C457 83.3333 465 79 475 79H487C492.333 79 495 81.6667 495 87V92C495 97.3333 492.333 100 487 100H474C459.333 100 452 107 452 121V142C452 148 449 151 443 151H440C434 151 431 148 431 142Z" />
    <path fill-rule="evenodd" clip-rule="evenodd" d="M386 79C408 79 419 90.3333 419 113V117C419 121.667 416.333 124 411 124H373C375 132 380.667 136 390 136C396 136 401.667 134.667 407 132C411 130 414 131.333 416 136L417 138C419 142.667 417.667 146 413 148C406.333 151.333 398.333 153 389 153C364.333 153 352 140.667 352 116C352 91.3333 363.333 79 386 79ZM373 109H399C398.333 100.333 394 96 386 96C378.667 96 374.333 100.333 373 109Z" />
  </g>
  <g class="vira">
    <path d="M205 48L226 42C228.667 41.3333 230.333 42.3333 231 45L234 59C234.667 61.6667 233.667 63.3333 231 64L211 70C208.333 70.6667 206.667 69.6667 206 67L202 53C201.333 50.3333 202.333 48.6667 205 48Z" fill="var(--marca)" />
    <path d="M226 42C228.667 41.3333 230.333 42.3333 231 45L234 59C234.667 61.6667 233.667 63.3333 231 64L227 65L226 42Z" fill="var(--marca-cartao)" />
  </g>
</svg>

<style>
  .logotipo { display: block; overflow: visible; }
  .vira { transform-box: fill-box; transform-origin: 50% 100%; }
  @media (prefers-reduced-motion: no-preference) {
    /* o cartão vira uma vez, no lugar do pingo */
    .vira { animation: virar 700ms var(--mola) 150ms both; }
    @keyframes virar {
      from { transform: rotate(-24deg) scaleX(0.15); }
      to { transform: none; }
    }
  }
</style>
