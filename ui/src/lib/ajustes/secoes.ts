// Ritfer: o mapa dos Ajustes. As seções, nos grupos em que a pessoa procura, e cada ajuste com o lugar dele na tela: a
// busca acha o ajuste ("tamanho da letra"), e não só a seção em que ele está.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

export type Secao = "estudo" | "objetivo" | "metas" | "lembretes" | "aparencia" | "voz" | "google" | "linguas" | "conta" | "dados" | "privacidade" | "tipos" | "ia" | "ajuda" | "fontes";

/** `dentro`: abre a partir de outra seção, e o voltar do celular leva a ela */
export const SECOES: Record<Secao, { rotulo: string; dentro?: Secao }> = {
  estudo: { rotulo: "Estudo" }, objetivo: { rotulo: "Objetivo" }, metas: { rotulo: "Metas e sequência" }, lembretes: { rotulo: "Lembretes" },
  aparencia: { rotulo: "Aparência" }, voz: { rotulo: "Voz e áudio" }, google: { rotulo: "Voz do Google", dentro: "voz" }, linguas: { rotulo: "Línguas neste aparelho" },
  conta: { rotulo: "Conta e sincronização" }, dados: { rotulo: "Dados e backups" }, privacidade: { rotulo: "Privacidade" },
  tipos: { rotulo: "Tipos de cartão" }, ia: { rotulo: "Inteligência artificial" }, ajuda: { rotulo: "Ajuda" }, fontes: { rotulo: "Fontes e licenças" },
};
export const GRUPOS: { nome: string; secoes: Secao[] }[] = [
  { nome: "Estudar", secoes: ["estudo", "objetivo", "metas", "lembretes"] },
  { nome: "Ver e ouvir", secoes: ["aparencia", "voz", "linguas"] },
  { nome: "Guardar", secoes: ["conta", "dados", "privacidade"] },
  { nome: "Mais", secoes: ["tipos", "ia", "ajuda", "fontes"] },
];

/** `em`: o id do lugar dentro da seção; `chaves`: outras palavras com que se procura isto */
export interface Ajuste { nome: string; secao: Secao; em?: string; chaves?: string }
export const AJUSTES: Ajuste[] = [
  { nome: "Botões de resposta", secao: "estudo", em: "aj-botoes", chaves: "quatro dois notas de novo dificil bom facil" },
  { nome: "Só revelar, sem digitar", secao: "estudo", em: "aj-revelar", chaves: "escrever resposta teclado producao" },
  { nome: "Cartões por dia", secao: "estudo", em: "aj-por-dia", chaves: "novos limite quantidade retencao fsrs opcoes" },
  { nome: "Foco, minutos e nível", secao: "objetivo", em: "aj-foco", chaves: "ler ouvir falar escrever tempo" },
  { nome: "Como quer ser chamado", secao: "objetivo", em: "aj-nome", chaves: "nome apelido" },
  { nome: "Seu motivo", secao: "objetivo", em: "aj-motivo", chaves: "por que quando onde habito" },
  { nome: "Meta do dia e da semana", secao: "metas", em: "aj-metas", chaves: "minima cartoes quantos habito" },
  { nome: "Sequência de dias", secao: "metas", em: "aj-sequencia", chaves: "seguidos recorde fogo chama folga" },
  { nome: "Dias de descanso", secao: "metas", em: "aj-descanso", chaves: "folga fim de semana leves menos revisoes" },
  { nome: "Lembrete para estudar", secao: "lembretes", chaves: "aviso noite notificacao push hora alarme" },
  { nome: "Número no ícone do app", secao: "lembretes", em: "aj-icone", chaves: "emblema bolinha quantos faltam" },
  { nome: "Lembrete no calendário", secao: "lembretes", em: "aj-calendario", chaves: "ics agenda google outlook" },
  { nome: "Tema claro ou escuro", secao: "aparencia", em: "aj-tema", chaves: "cor noite dia automatico modo" },
  { nome: "Tamanho da letra", secao: "aparencia", em: "aj-letra", chaves: "fonte maior menor zoom aumentar" },
  { nome: "Letra do Ritfer", secao: "aparencia", em: "aj-fonte", chaves: "fonte tipografia arial" },
  { nome: "Movimento", secao: "aparencia", em: "aj-movimento", chaves: "animacao reduzir desligar" },
  { nome: "Ler os cartões em voz alta", secao: "voz", em: "aj-voz", chaves: "leitura tts voz velocidade falar pergunta" },
  { nome: "Gravador", secao: "voz", em: "aj-gravador", chaves: "gravar fala pronuncia microfone" },
  { nome: "Som na batida", secao: "voz", em: "aj-som", chaves: "tique barulho efeito mudo silencio" },
  { nome: "Sons da prática", secao: "voz", em: "aj-sons", chaves: "acerto erro exercicio barulho efeito mudo silencio" },
  { nome: "Voz do Google", secao: "google", chaves: "neural nuvem gerar audio chave tts" },
  { nome: "Baixar ou tirar uma língua", secao: "linguas", chaves: "ingles espanhol frances alemao japones pacote offline sem internet audio espaco" },
  { nome: "Entrar no AnkiWeb", secao: "conta", chaves: "login senha servidor e-mail conta sair esquecer nuvem" },
  { nome: "Sincronizar agora", secao: "conta", chaves: "sincronizacao completa historico" },
  { nome: "Criar backup", secao: "dados", em: "aj-backups", chaves: "copia de seguranca guardar" },
  { nome: "Restaurar um backup", secao: "dados", em: "aj-backups", chaves: "recuperar voltar copia apagar baixar" },
  { nome: "Trazer baralho, planilha ou coleção", secao: "dados", em: "aj-trazer", chaves: "importar apkg csv excel colpkg anki" },
  { nome: "Verificar a coleção", secao: "dados", em: "aj-verificar", chaves: "consertar banco erro midia imagens sons faltando sem uso lixeira cartoes vazios integridade" },
  { nome: "Levar para o Anki", secao: "dados", em: "aj-levar", chaves: "exportar colpkg baixar colecao computador" },
  { nome: "O que sai deste aparelho", secao: "privacidade", chaves: "privacidade dados rastreador" },
  { nome: "Envio da gravação", secao: "privacidade", em: "aj-envio", chaves: "whisper maquina entendeu fala desligar" },
  { nome: "Campos e aparência de um tipo de cartão", secao: "tipos", chaves: "tipo de nota modelo frente verso css html estilo template campo renomear novo" },
  { nome: "Chave da IA", secao: "ia", chaves: "groq inteligencia artificial explicar conversa corrigir" },
  { nome: "Dúvidas comuns", secao: "ajuda", chaves: "ajuda pergunta como prova concurso data marcada" },
  { nome: "Atalhos de teclado", secao: "ajuda", em: "t-atalhos", chaves: "ajuda teclas tecla" },
  { nome: "De onde vem o conteúdo", secao: "fontes", chaves: "fontes licencas creditos autores imagens dicionario sobre codigo aberto versao" },
];

const simples = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
/** Todas as palavras escritas, em qualquer ordem. Quem tem a palavra no nome vem antes de quem só a tem nas chaves. */
export function procurarAjuste(texto: string): Ajuste[] {
  const q = simples(texto).split(/[^\p{L}\d]+/u).filter(Boolean).map((x) => (x.length > 4 ? x.replace(/s$/, "") : x));
  if (!q.length) return [];
  const nota = (a: Ajuste) => {
    const nome = simples(a.nome), tudo = simples(`${a.nome} ${a.chaves ?? ""} ${SECOES[a.secao].rotulo}`);
    return q.every((x) => nome.includes(x)) ? 2 : q.every((x) => tudo.includes(x)) ? 1 : 0;
  };
  return AJUSTES.map((a) => [a, nota(a)] as const).filter(([, n]) => n).sort((a, b) => b[1] - a[1]).map(([a]) => a);
}
