// Ritfer: o que a pessoa digitou e ainda não salvou. Guarda sozinho enquanto se escreve e volta ao
// reabrir, mesmo que o app feche no meio. Fica neste aparelho; some ao salvar, ao descartar ou
// depois de 14 dias.
//
//   const r = rascunho<{ frente: string }>("novo-cartao");
//   r.ler()            o que ficou guardado, ou null
//   r.guardar(valor)   grava 250 ms depois da última tecla (e na hora, se o app for escondido)
//   r.guardar(null)    não há nada escrito: apaga
//   r.apagar()         salvou ou descartou
//   r.soltar()         ao sair da tela: grava já o que estava esperando
// O aviso com "Descartar" é lib/AvisoRascunho.svelte.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

const PREFIXO = "ritfer:rascunho:";
const VALIDADE = 14 * 86_400_000;
const esperando = new Map<string, () => void>();
let ligado = false;

function gravarTudo() { for (const g of [...esperando.values()]) g(); }
function ligar() {
  if (ligado || typeof window === "undefined") return;
  ligado = true;
  addEventListener("pagehide", gravarTudo);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") gravarTudo(); });
  try {
    for (const k of Object.keys(localStorage)) {
      if (!k.startsWith(PREFIXO)) continue;
      const em = Number((JSON.parse(localStorage.getItem(k) ?? "{}") as { em?: number }).em);
      if (!(Date.now() - em < VALIDADE)) localStorage.removeItem(k);
    }
  } catch { /* sem armazenamento */ }
}

export interface Rascunho<T> {
  ler: () => T | null;
  guardar: (valor: T | null) => void;
  apagar: () => void;
  soltar: () => void;
}

export function rascunho<T>(nome: string): Rascunho<T> {
  ligar();
  const chave = PREFIXO + nome;
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const parar = () => { clearTimeout(relogio); esperando.delete(chave); };
  const apagar = () => { parar(); try { localStorage.removeItem(chave); } catch { /* sem armazenamento */ } };
  return {
    ler: () => {
      esperando.get(chave)?.();
      try {
        const x = JSON.parse(localStorage.getItem(chave) ?? "null") as { valor: T; em: number } | null;
        return x && Date.now() - x.em < VALIDADE ? x.valor : null;
      } catch { return null; }
    },
    guardar: (valor) => {
      if (valor === null) return apagar();
      // o valor de agora, não o que a tela tiver quando o relógio tocar
      const texto = JSON.stringify({ valor, em: Date.now() });
      const gravar = () => { parar(); try { localStorage.setItem(chave, texto); } catch { /* sem espaço: vale só agora */ } };
      parar();
      esperando.set(chave, gravar);
      relogio = setTimeout(gravar, 250);
    },
    apagar,
    soltar: () => esperando.get(chave)?.(),
  };
}
