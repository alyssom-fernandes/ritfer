// Ritfer: o modo de foco dos exercícios. Enquanto um exercício da prática está aberto, a
// barra das áreas do celular sai da tela (o exercício ganha a altura toda e o botão principal
// fica no polegar); o "voltar" do exercício continua no alto.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

import { untrack } from "svelte";

// a conta fica fora do Svelte: na limpeza de um $effect, uma leitura de $state devolve o valor de
// antes da mudança, e a soma se perdia quando uma tela abria no mesmo instante em que outra fechava
let conta = 0;
let abertos = $state(0);
export const imersao = {
  get ativa() { return abertos > 0; },
  /** marca um exercício aberto; devolve a função que o fecha (para o retorno de um $effect) */
  entrar(): () => void {
    // sem rastrear: quem chama de um $effect não passa a depender da própria contagem
    untrack(() => (abertos = ++conta));
    let saiu = false;
    return () => { if (!saiu) { saiu = true; untrack(() => (abertos = --conta)); } };
  },
};
