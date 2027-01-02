// A copy de uma landing page, do jeito que os bots (e qualquer IA pelo
// conector) entregam: os mesmos 7 blocos da página, com um nome claro por
// campo e os limites de tamanho. Esta tabela é a fonte única do guia, da
// validação e da gravação. Puro, sem banco.

import { LP_ICONES, LP_ICONE_PADRAO, LP_LIMITES, LP_MODELOS, linkSeguro, type LpConteudo } from "./types";

type Tipo = "texto" | "opcao" | "link" | "numeros" | "precos" | "diferenciais" | "perguntas" | "lista";

export interface CampoCopy {
  chave: string;
  /** Campo correspondente em LpConteudo. */
  interno: keyof LpConteudo;
  bloco: string;
  tipo: Tipo;
  /** Tamanho que lê bem no celular (aviso se passar). */
  ideal?: number;
  /** Limite duro (erro se passar). */
  max?: number;
  obrigatorio?: boolean;
  /** Só vale para a página com formulário: com o botão do WhatsApp, deixa de ser obrigatório. */
  soFormulario?: boolean;
  /** Valores aceitos (tipo "opcao"). */
  opcoes?: readonly string[];
  como: string;
}

export const BLOCOS_COPY = [
  "1. Primeira tela",
  "2. O empreendimento",
  "3. Diferenciais",
  "4. Áreas comuns",
  "5. Formulário",
  "6. Localização",
  "7. Rodapé e compartilhamento",
] as const;

const [B1, B2, B3, B4, B5, B6, B7] = BLOCOS_COPY;

export const CAMPOS_COPY: CampoCopy[] = [
  { chave: "selo", interno: "selo", bloco: B1, tipo: "texto", ideal: 24, max: 40, como: "Etiqueta curta acima do título. Ex.: Lançamento, Últimas unidades (só se for verdade), Minha Casa Minha Vida." },
  { chave: "titulo", interno: "titulo", bloco: B1, tipo: "texto", ideal: 60, max: 120, obrigatorio: true, como: "A headline. Produto + o benefício mais forte, com número ou lugar. Sem adjetivo vazio (exclusivo, incrível, sonho)." },
  { chave: "subtitulo", interno: "subtitulo", bloco: B1, tipo: "texto", ideal: 110, max: 220, obrigatorio: true, como: "A subheadline. A condição comercial e o que a pessoa recebe ao se cadastrar (tabela, plantas, simulação)." },
  { chave: "precos", interno: "precos", bloco: B1, tipo: "precos", como: "O preço em destaque: exatamente 2 itens {rotulo, valor}, mostrados lado a lado na primeira tela e de novo ao lado do formulário. Rótulo até 40 caracteres, valor até 24. Ex.: {Entrada a partir de, R$ 29.900} e {Parcelas de, R$ 899}; ou valor total e entrada. Só com os valores reais do briefing; sem preço no briefing, pergunte ou deixe de fora." },
  { chave: "preco_nota", interno: "preco_nota", bloco: B1, tipo: "texto", ideal: 60, max: 120, como: "Observação miúda abaixo do preço (opcional). Ex.: Consulte as condições." },
  { chave: "numeros", interno: "destaques", bloco: B1, tipo: "numeros", como: `De 3 a ${LP_LIMITES.destaques} itens {valor, rotulo}. A ficha do imóvel, não o preço (o preço vai em precos). Valor até 24 caracteres (58 a 84 m², 2 e 3, 2028); rótulo até 40 (Plantas, Quartos, Vagas, Entrega). Só dados reais do briefing.` },
  { chave: "empreendimento_titulo", interno: "empreendimento_titulo", bloco: B2, tipo: "texto", ideal: 50, max: 100, obrigatorio: true, como: "Título do bloco com a fachada. O conceito do empreendimento numa frase." },
  { chave: "empreendimento_texto", interno: "empreendimento_texto", bloco: B2, tipo: "texto", ideal: 180, max: 400, obrigatorio: true, como: "Duas frases sobre o projeto: torre, plantas, arquitetura. Fatos, não elogios." },
  { chave: "diferenciais_titulo", interno: "beneficios_titulo", bloco: B3, tipo: "texto", ideal: 40, max: 80, obrigatorio: true, como: "Título do bloco. Ex.: Por que morar aqui." },
  { chave: "diferenciais", interno: "beneficios", bloco: B3, tipo: "diferenciais", obrigatorio: true, como: `Exatamente 4 itens {icone, titulo, texto} (máximo ${LP_LIMITES.beneficios}). Título até 60 caracteres (ideal 28), texto de apoio até 140 (ideal 70). Ícone: uma das chaves da lista de ícones.` },
  { chave: "areas_titulo", interno: "galeria_titulo", bloco: B4, tipo: "texto", ideal: 40, max: 80, obrigatorio: true, como: "Título do carrossel de áreas comuns. Ex.: Áreas comuns, Lazer completo." },
  { chave: "areas_texto", interno: "galeria_texto", bloco: B4, tipo: "texto", ideal: 90, max: 200, como: "Uma linha de apoio (opcional). Ex.: Tudo entregue equipado e decorado." },
  { chave: "chamada", interno: "chamada", bloco: B5, tipo: "opcao", opcoes: ["formulario", "whatsapp"], como: "Como a pessoa fala com o corretor, na primeira tela e no bloco 5: formulario (padrão, com cadastro) ou whatsapp (só um botão que abre a conversa, sem cadastro). Use whatsapp quando o dono pedir. Com whatsapp, form_titulo, form_botao, perguntas e obrigado_* não aparecem." },
  { chave: "whatsapp_link", interno: "whatsapp_link", bloco: B5, tipo: "link", max: 1000, como: "Só com chamada whatsapp: o link que o botão abre (https://wa.me/55…). Sem ele a página não publica. Nunca invente; se não vier no briefing, o dono preenche no painel." },
  { chave: "whatsapp_botao", interno: "whatsapp_botao", bloco: B5, tipo: "texto", ideal: 28, max: 40, como: "Só com chamada whatsapp: o texto do botão. Ex.: Falar no WhatsApp, Pedir a tabela." },
  { chave: "form_titulo", interno: "form_titulo", bloco: B5, tipo: "texto", ideal: 40, max: 80, obrigatorio: true, soFormulario: true, como: "Título do cartão do formulário (aparece na primeira tela e de novo no bloco 5). Diga o que a pessoa recebe." },
  { chave: "form_botao", interno: "form_botao", bloco: B5, tipo: "texto", ideal: 28, max: 40, obrigatorio: true, soFormulario: true, como: "Texto do botão, com verbo e o que a pessoa recebe. Ex.: Quero receber a tabela. Nunca Enviar." },
  { chave: "form_nota", interno: "form_nota", bloco: B5, tipo: "texto", ideal: 60, max: 120, como: "Frase miúda abaixo do botão. Ex.: Um corretor responde em minutos." },
  { chave: "perguntas", interno: "perguntas", bloco: B5, tipo: "perguntas", como: `De 0 a ${LP_LIMITES.perguntas} perguntas de qualificação {pergunta, opcoes}. Viram listas de escolha depois de Nome e WhatsApp. Pergunta até 120 caracteres; de 2 a ${LP_LIMITES.opcoes} opções de até 60. Uma ou duas bastam (morar ou investir, prazo de compra, faixa de renda).` },
  { chave: "form_bloco_titulo", interno: "final_titulo", bloco: B5, tipo: "texto", ideal: 50, max: 120, obrigatorio: true, como: "Título ao lado do formulário no bloco 5. Uma chamada direta para o cadastro." },
  { chave: "form_bloco_texto", interno: "final_texto", bloco: B5, tipo: "texto", ideal: 110, max: 200, como: "Linha de apoio ao lado do formulário no bloco 5." },
  { chave: "obrigado_titulo", interno: "obrigado_titulo", bloco: B5, tipo: "texto", ideal: 30, max: 80, obrigatorio: true, soFormulario: true, como: "Título que aparece depois do cadastro. Ex.: Tabela a caminho." },
  { chave: "obrigado_texto", interno: "obrigado_texto", bloco: B5, tipo: "texto", ideal: 120, max: 240, obrigatorio: true, soFormulario: true, como: "O que acontece agora. Ex.: Um corretor vai enviar a tabela no seu WhatsApp em instantes." },
  { chave: "whatsapp_mensagem", interno: "whatsapp_mensagem", bloco: B5, tipo: "texto", ideal: 100, max: 240, como: "Mensagem já escrita para a pessoa mandar no WhatsApp depois do cadastro (opcional)." },
  { chave: "local_titulo", interno: "local_titulo", bloco: B6, tipo: "texto", ideal: 40, max: 80, obrigatorio: true, como: "Título da localização. Ex.: Perto do que importa." },
  { chave: "local_texto", interno: "local_texto", bloco: B6, tipo: "texto", ideal: 160, max: 320, como: "Uma ou duas frases sobre o endereço (opcional)." },
  { chave: "local_pontos", interno: "local_pontos", bloco: B6, tipo: "lista", como: `De 3 a ${LP_LIMITES.pontos} pontos próximos, até 60 caracteres cada, com a distância em minutos. Ex.: 5 min da praia. Só o que estiver no briefing.` },
  { chave: "rodape", interno: "rodape", bloco: B7, tipo: "texto", max: 600, como: "Texto legal. Sempre começa com Imagens meramente ilustrativas. Depois, se houver: razão social, CRECI, registro de incorporação." },
  { chave: "seo_titulo", interno: "seo_titulo", bloco: B7, tipo: "texto", ideal: 60, max: 70, como: "Título que aparece ao compartilhar o link no WhatsApp (opcional)." },
  { chave: "seo_descricao", interno: "seo_descricao", bloco: B7, tipo: "texto", ideal: 150, max: 160, como: "Descrição que aparece ao compartilhar o link (opcional)." },
];

export class ErroCopy extends Error {}

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

function curto(v: unknown, rotulo: string, max: number): string {
  if (v === undefined || v === null) return "";
  if (typeof v !== "string") throw new ErroCopy(`"${rotulo}" precisa ser texto.`);
  const s = v.replace(/\s+/g, " ").trim();
  if (s.length > max) throw new ErroCopy(`"${rotulo}" tem ${s.length} caracteres; o limite é ${max}. Reescreva mais curto.`);
  return s;
}

function arranjo(v: unknown, rotulo: string, max: number): unknown[] {
  if (!Array.isArray(v)) throw new ErroCopy(`"${rotulo}" precisa ser uma lista.`);
  if (v.length > max) throw new ErroCopy(`"${rotulo}" aceita no máximo ${max} itens; vieram ${v.length}.`);
  return v;
}

export interface CopyLida {
  /** Campos de LpConteudo já prontos para gravar (só os que vieram). */
  conteudo: Partial<LpConteudo>;
  /** Textos que passaram do tamanho ideal para o celular. */
  avisos: string[];
}

/**
 * Lê a copy enviada pelo bot. Texto acima do limite vira erro (o bot reescreve);
 * acima do ideal vira aviso. `completa` exige os campos obrigatórios (criação);
 * na edição só o que vier é alterado.
 */
export function lerCopy(raw: unknown, completa: boolean): CopyLida {
  const c = obj(raw);
  if (!c) throw new ErroCopy('Envie a copy em "copy", um objeto com os campos do guia (guia_landing_page).');
  const conhecidas = new Set(CAMPOS_COPY.map((f) => f.chave));
  const estranhas = Object.keys(c).filter((k) => !conhecidas.has(k));
  if (estranhas.length) throw new ErroCopy(`Campo desconhecido na copy: ${estranhas.join(", ")}. Use só os campos do guia_landing_page.`);

  const conteudo: Record<string, unknown> = {};
  const avisos: string[] = [];
  const semFormulario = c.chamada === "whatsapp";
  for (const campo of CAMPOS_COPY) {
    const v = c[campo.chave];
    const exige = completa && Boolean(campo.obrigatorio) && !(semFormulario && campo.soFormulario);
    const veio = v !== undefined && v !== null;
    if (!veio) {
      if (exige) throw new ErroCopy(`Falta "${campo.chave}" (${campo.bloco}). ${campo.como}`);
      continue;
    }
    if (campo.tipo === "texto") {
      const s = curto(v, campo.chave, campo.max ?? 200);
      if (!s && exige) throw new ErroCopy(`"${campo.chave}" está vazio (${campo.bloco}). ${campo.como}`);
      if (campo.ideal && s.length > campo.ideal) avisos.push(`"${campo.chave}" tem ${s.length} caracteres; o ideal para o celular é até ${campo.ideal}.`);
      conteudo[campo.interno] = s;
    } else if (campo.tipo === "opcao") {
      if (typeof v !== "string" || !campo.opcoes?.includes(v)) throw new ErroCopy(`"${campo.chave}" precisa ser um de: ${campo.opcoes?.join(", ")}.`);
      conteudo[campo.interno] = v;
    } else if (campo.tipo === "link") {
      const s = curto(v, campo.chave, campo.max ?? 1000);
      const link = s ? linkSeguro(s) : "";
      if (link === null) throw new ErroCopy(`"${campo.chave}" precisa ser um link que comece com https:// ou wa.me/.`);
      conteudo[campo.interno] = link;
    } else if (campo.tipo === "precos") {
      const itens = arranjo(v, "precos", LP_LIMITES.precos).map((item, i) => {
        const d = obj(item);
        if (!d) throw new ErroCopy(`precos[${i}] precisa ser {rotulo, valor}.`);
        const valor = curto(d.valor, `precos[${i}].valor`, 24);
        const rotulo = curto(d.rotulo, `precos[${i}].rotulo`, 40);
        if (!valor || !rotulo) throw new ErroCopy(`precos[${i}] precisa de "rotulo" e "valor".`);
        return { valor, rotulo };
      });
      if (itens.length === 1) avisos.push("Veio só 1 valor em precos; o destaque de preço foi pensado para 2 (ex.: entrada e parcela).");
      conteudo[campo.interno] = itens;
    } else if (campo.tipo === "numeros") {
      conteudo[campo.interno] = arranjo(v, "numeros", LP_LIMITES.destaques).map((item, i) => {
        const d = obj(item);
        if (!d) throw new ErroCopy(`numeros[${i}] precisa ser {valor, rotulo}.`);
        const valor = curto(d.valor, `numeros[${i}].valor`, 24);
        if (!valor) throw new ErroCopy(`numeros[${i}] está sem "valor".`);
        return { valor, rotulo: curto(d.rotulo, `numeros[${i}].rotulo`, 40) };
      });
    } else if (campo.tipo === "diferenciais") {
      const itens = arranjo(v, "diferenciais", LP_LIMITES.beneficios).map((item, i) => {
        const d = obj(item);
        if (!d) throw new ErroCopy(`diferenciais[${i}] precisa ser {icone, titulo, texto}.`);
        const titulo = curto(d.titulo, `diferenciais[${i}].titulo`, 60);
        if (!titulo) throw new ErroCopy(`diferenciais[${i}] está sem "titulo".`);
        const icone = typeof d.icone === "string" ? d.icone.trim() : "";
        if (icone && !(icone in LP_ICONES)) throw new ErroCopy(`diferenciais[${i}].icone "${icone}" não existe. Use um de: ${Object.keys(LP_ICONES).join(", ")}.`);
        if (titulo.length > 34) avisos.push(`diferenciais[${i}].titulo tem ${titulo.length} caracteres; o ideal é até 28.`);
        return { icone: icone || LP_ICONE_PADRAO, titulo, texto: curto(d.texto, `diferenciais[${i}].texto`, 140) };
      });
      if (completa && itens.length < 3) throw new ErroCopy("Envie 4 diferenciais (no mínimo 3).");
      if (itens.length !== 4) avisos.push(`Vieram ${itens.length} diferenciais; a estrutura validada usa 4.`);
      conteudo[campo.interno] = itens;
    } else if (campo.tipo === "perguntas") {
      const usados = new Set<string>();
      conteudo[campo.interno] = arranjo(v, "perguntas", LP_LIMITES.perguntas).map((item, i) => {
        const d = obj(item);
        if (!d) throw new ErroCopy(`perguntas[${i}] precisa ser {pergunta, opcoes}.`);
        const pergunta = curto(d.pergunta, `perguntas[${i}].pergunta`, 120);
        if (!pergunta) throw new ErroCopy(`perguntas[${i}] está sem "pergunta".`);
        const opcoes = arranjo(d.opcoes, `perguntas[${i}].opcoes`, LP_LIMITES.opcoes).map((o, k) => curto(o, `perguntas[${i}].opcoes[${k}]`, 60)).filter(Boolean);
        if (opcoes.length < 2) throw new ErroCopy(`perguntas[${i}] precisa de pelo menos 2 opções.`);
        let id = pergunta.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30) || `p${i + 1}`;
        while (usados.has(id)) id = `${id.slice(0, 27)}-${i + 1}`;
        usados.add(id);
        return { id, pergunta, opcoes };
      });
    } else {
      conteudo[campo.interno] = arranjo(v, campo.chave, LP_LIMITES.pontos).map((p, i) => curto(p, `${campo.chave}[${i}]`, 60)).filter(Boolean);
    }
  }
  return { conteudo: conteudo as Partial<LpConteudo>, avisos };
}

/** A copy atual de uma página, nos nomes do guia (para o bot ler antes de ajustar). */
export function copyDoConteudo(c: LpConteudo): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const campo of CAMPOS_COPY) {
    const v = c[campo.interno];
    if (campo.tipo === "perguntas") out[campo.chave] = c.perguntas.map((p) => ({ pergunta: p.pergunta, opcoes: p.opcoes }));
    else if (campo.tipo === "precos") out[campo.chave] = c.precos.map((p) => ({ rotulo: p.rotulo, valor: p.valor }));
    else out[campo.chave] = v;
  }
  return out;
}

/** O guia que o bot lê antes de escrever: estrutura, limites, regras e um exemplo. */
export function guiaDaCopy() {
  const exemplo = copyDoConteudo(LP_MODELOS[0].conteudo);
  return {
    o_que_e:
      "Toda landing page da Genesy tem os mesmos 7 blocos, nesta ordem. A copy é escrita campo a campo, com os nomes abaixo. Não existem outros blocos: não escreva FAQ, depoimentos, sobre a construtora nem contagem regressiva.",
    blocos: BLOCOS_COPY.map((bloco) => ({
      bloco,
      campos: CAMPOS_COPY.filter((f) => f.bloco === bloco).map((f) => ({
        campo: f.chave,
        obrigatorio: Boolean(f.obrigatorio),
        ...(f.ideal ? { ideal_caracteres: f.ideal } : {}),
        ...(f.max ? { limite_caracteres: f.max } : {}),
        como_escrever: f.como,
      })),
    })),
    regras: [
      "Textos curtos: o público vem de Reels e TikTok. Respeite o tamanho ideal de cada campo; passar do limite é erro.",
      "Número no lugar de adjetivo: metragem, quartos, parcela, entrada, distância em minutos, ano de entrega.",
      "Use só fatos do briefing. Sem briefing suficiente, pergunte ao dono (condição comercial, plantas, lazer, endereço, entrega) antes de escrever. Nunca invente preço, prazo, metragem, distância, escassez ou prova social.",
      "A página usa o formulário ou o botão do WhatsApp (campo chamada), nunca os dois. Sem pedido do dono, use o formulário. Com o botão, a subheadline e o texto do bloco 5 não falam em preencher nem em se cadastrar.",
      "O formulário já pede Nome e WhatsApp. As perguntas de qualificação são no máximo 3 e viram listas de escolha.",
      "O botão diz o que a pessoa recebe (tabela, plantas, simulação, visita).",
      "Preço: os dois valores principais vão no campo precos (destaque próprio na página). Na subheadline, se citar preço ou condição, ponha esse trecho em negrito com dois asteriscos de cada lado (**assim**). Negrito só nesse caso; nunca em frase inteira.",
      "O rodapé sempre começa com 'Imagens meramente ilustrativas.'",
      "Frases completas, tom direto, sem ponto de exclamação em série e sem letras maiúsculas para dar ênfase.",
    ],
    icones_dos_diferenciais: LP_ICONES,
    modelos: LP_MODELOS.map((m) => ({ modelo: m.id, nome: m.nome, quando_usar: m.indicado })),
    como_entregar_no_chat: [
      "Mostre a copy ao dono organizada pelos 7 blocos, cada campo numa linha no formato 'Rótulo: texto', com a contagem de caracteres ao lado dos campos que têm tamanho ideal.",
      "Sugira o modelo (lancamento, alto_padrao ou oferta) com uma frase de motivo.",
      "Pergunte se pode criar a página. Só depois do sim, chame criar_landing_page com a copy aprovada. A página nasce em rascunho; publicar é sempre com o dono, no painel.",
      "Depois de criar, mande o link do editor e a lista do que falta: imagem de fundo, fotos da fachada e das áreas comuns, logomarca, pixel e webhook (o que o padrão do cliente não trouxer).",
    ],
    exemplo_de_copy: exemplo,
  };
}
