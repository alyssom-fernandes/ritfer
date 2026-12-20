// Ritfer: o número no ícone do app (Badging API), com os cartões que faltam hoje.
// Fica desligado até a pessoa ligar em Ajustes, Hábito e metas: no iPhone o número só aparece
// com a permissão de notificação, e essa permissão só se pede por um toque dela, nunca sozinha.
// A escolha vale para este aparelho (localStorage). O Hoje manda o número quando carrega.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

const CHAVE = "ritfer:emblema";
let ultimo: number | null = null;

type ComEmblema = Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
const nav = () => (typeof navigator === "undefined" ? null : (navigator as ComEmblema));

/** O aparelho sabe pôr número no ícone? Sem a API, ou numa aba do navegador (o app não está
 *  instalado, não há ícone), o controle nem aparece. */
export const temEmblema = (): boolean => {
  if (typeof nav()?.setAppBadge !== "function") return false;
  const instalado = matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return instalado;
};

export function emblemaLigado(): boolean {
  try { return localStorage.getItem(CHAVE) === "sim"; } catch { return false; }
}

// No Safari (iPhone e Mac) o número só aparece com a permissão de notificação; no Chrome e no
// Edge, não precisa dela, e pedir seria um aviso à toa
const pedePermissao = () => typeof Notification !== "undefined" && /Apple/.test(navigator.vendor ?? "");

async function aplicar(n: number | null) {
  const N = nav();
  if (!N?.setAppBadge) return;
  try {
    if (n && n > 0 && emblemaLigado()) await N.setAppBadge(n);
    else await N.clearAppBadge?.();
  } catch { /* sem permissão ou fora do app instalado: o ícone fica sem número */ }
}

/** O Hoje chama ao carregar; com zero, o número sai do ícone. */
export function atualizarEmblema(n: number): void {
  ultimo = Math.max(0, Math.round(n));
  void aplicar(ultimo);
}

/** Liga ou desliga. Ao ligar no Safari, pede a permissão de notificação (o toque da pessoa é o gesto
 *  que o sistema exige). Devolve o que ficou valendo e, se não deu, o porquê, em poucas palavras. */
export async function ligarEmblema(ligar: boolean): Promise<{ ligado: boolean; motivo?: string }> {
  if (ligar && pedePermissao() && Notification.permission !== "granted") {
    let p: NotificationPermission = Notification.permission;
    try { if (p === "default") p = await Notification.requestPermission(); } catch { p = "denied"; }
    if (p !== "granted") {
      try { localStorage.setItem(CHAVE, "nao"); } catch { /* vale só agora */ }
      return { ligado: false, motivo: "Sem a permissão de notificação, o iPhone não mostra o número. Dá para liberar em Ajustes do iPhone, Notificações, Ritfer." };
    }
  }
  try { localStorage.setItem(CHAVE, ligar ? "sim" : "nao"); } catch { /* vale só agora */ }
  await aplicar(ligar ? ultimo : 0);
  return { ligado: ligar };
}
