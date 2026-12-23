// Ritfer: a letra dos cartões, deste aparelho (Ajustes > Aparência).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// O tamanho (80% a 150%) vale para todos os cartões. A letra do Ritfer só existe nos cartões que
// ainda têm o visual padrão do Anki: desligada, eles ficam com a letra do próprio modelo (como no
// Anki), ainda no cartão do Ritfer. Os cartões rodam em quadros separados e leem daqui.
//
// A letra maior que a pessoa escolheu no aparelho vale para o app inteiro: a interface está em rem, e o
// rem acompanha sozinho o Android, o Windows (<meta name="text-scale"> no index.html) e a letra padrão do
// navegador. O iPhone não passa o "Tamanho do Texto" ao rem: a régua é a letra de texto do sistema, que
// tem 17 px no tamanho normal. O cartão tem medidas em px e multiplica pelo mesmo fator (`escala`).

const CHAVE_TAMANHO = "ritfer:letra-tamanho";
const CHAVE_RITFER = "ritfer:letra-ritfer";
export const TAMANHO = { min: 80, max: 150, passo: 5, padrao: 100 };

function lerTamanho(): number {
  try {
    const v = Number(localStorage.getItem(CHAVE_TAMANHO));
    return Number.isInteger(v) && v >= TAMANHO.min && v <= TAMANHO.max && v % TAMANHO.passo === 0 ? v : TAMANHO.padrao;
  } catch {
    return TAMANHO.padrao;
  }
}
function lerRitfer(): boolean {
  try {
    return localStorage.getItem(CHAVE_RITFER) !== "nao";
  } catch {
    return true;
  }
}

let tamanho = $state(lerTamanho());
let ritfer = $state(lerRitfer());
let aparelho = $state(1);

/** Mede a letra do aparelho antes de a interface montar e a acompanha enquanto o app está aberto. */
export function acompanharLetra(): void {
  const raiz = document.documentElement;
  // duas réguas: a largura de uma é a letra de texto do sistema da Apple; a da outra, 1 rem
  const regua = (css: string) => {
    const r = document.createElement("div");
    r.setAttribute("aria-hidden", "true");
    r.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;height:0;${css}`;
    document.body.append(r);
    return r;
  };
  // no Mac a mesma palavra-chave dá 13 px e não é escolha da pessoa: só vale em tela de toque
  const daApple = CSS.supports("font", "-apple-system-body") && matchMedia("(any-pointer: coarse)").matches ? regua("font:-apple-system-body;width:1em") : null;
  const umRem = regua("width:1rem");
  const medir = () => {
    if (daApple) {
      const f = parseFloat(getComputedStyle(daApple).fontSize) / 17;
      raiz.style.fontSize = Math.abs(f - 1) < 0.02 ? "" : `${Math.round(Math.min(MAIOR, Math.max(MENOR, f)) * 1000) / 10}%`;
    }
    const f = parseFloat(getComputedStyle(raiz).fontSize) / 16;
    if (Math.abs(f - aparelho) > 0.005) aparelho = f;
    // bem maior, o CSS muda de arranjo onde a linha não comporta (tokens.css)
    raiz.toggleAttribute("data-letra-grande", f > 1.4);
    // e a tela pode ser estreita só para esta letra: 390 px com a letra a 130% são como 300. O em das @media
    // acompanha a letra no Android e no Windows, e no iPhone não: a marca vale igual nos dois
    raiz.toggleAttribute("data-apertada", raiz.clientWidth < 368 * f);
  };
  medir();
  const olho = new ResizeObserver(() => requestAnimationFrame(medir));
  for (const r of [daApple, umRem]) if (r) olho.observe(r);
  addEventListener("resize", medir);
}
/** do menor tamanho do iPhone ao dobro: acima disso (só na lupa da Acessibilidade) a tela não teria o que mostrar */
const MENOR = 0.85, MAIOR = 2;

export const letra = {
  /** em porcentagem: 100 é o tamanho de fábrica */
  get tamanho() { return tamanho; },
  set tamanho(v: number) {
    tamanho = Math.min(TAMANHO.max, Math.max(TAMANHO.min, Math.round(v / TAMANHO.passo) * TAMANHO.passo));
    try { localStorage.setItem(CHAVE_TAMANHO, String(tamanho)); } catch { /* vale só agora */ }
  },
  /** quanto a letra do aparelho é maior que a normal: 1, 1.3, 2… */
  get aparelho() { return aparelho; },
  /** o que o cartão multiplica: a escolha dos Ajustes sobre a do aparelho */
  get escala() { return (tamanho / 100) * aparelho; },
  /** a letra do Ritfer nos cartões com o visual padrão do Anki */
  get ritfer() { return ritfer; },
  set ritfer(v: boolean) {
    ritfer = v;
    try { localStorage.setItem(CHAVE_RITFER, v ? "sim" : "nao"); } catch { /* vale só agora */ }
  },
};
