/**
 * Lista de material escolar: o que a IA devolve vira itens da lista.
 *
 * A IA organiza o PDF (ou a foto) da escola neste formato:
 *
 *   *Arte e artesanato*
 *   - Tinta guache — 4 un (tubo grande; amarelo, azul, vermelho e verde)
 *   - [opcional] Perfume (se necessário)
 *
 * "[opcional]" marca o que a escola pede só em alguns casos ("se a criança
 * ainda usar", "sugestões", "apenas para quem almoça na escola"): esses
 * itens chegam desmarcados na conferência e só entram se a pessoa tocar.
 */

import { CATEGORIAS, UNIDADES, categoriaNoTipo, categoriaCanonica, nomeValido } from './categorias.js';
import { lerTexto } from './texto.js';
import { criarItem } from './lista.js';

// A linha no formato que a IA devolve: "- Nome — 4 un (observação)". O nome vem
// como está ("Um balão flutua até a lua" é um livro, não 1 "balão…").
const LINHA_DA_IA = /^(.+?)(?:\s+[—–]\s+(\d+(?:[.,]\d+)?)\s*([A-Za-z]+)?)?(?:\s+\((.*)\))?\s*$/;

function itemDaIA(linha, cat) {
  const m = linha.match(LINHA_DA_IA);
  if (!m || !cat || !nomeValido(m[1])) return null;
  const nome = m[1].trim().replace(/^\S/, (l) => l.toUpperCase());
  const un = UNIDADES.find((u) => u.toLowerCase() === (m[3] || 'un').toLowerCase()) || 'un';
  const item = criarItem(nome.slice(0, 120), cat, m[2] ? Number(m[2].replace(',', '.')) : null, un);
  if (m[4]?.trim()) item.obs = m[4].trim().slice(0, 120);
  return item;
}

const OPCIONAL = /^([-•*·]\s*)?\[\s*opcional\s*\]\s*/i;

/** Itens da lista escolar, cada um com `opcional: true` quando a escola não exige. */
export function lerListaEscolar(texto) {
  const itens = [];
  let cat = null;
  for (const bruta of String(texto || '').split(/\r?\n/)) {
    const s = bruta.trim();
    if (!s || /^NENHUM$/i.test(s)) continue;
    const cabecalho = s.match(/^\*([^*]+)\*$/) || s.match(/^#+\s*(.+)$/);
    if (cabecalho) { cat = categoriaCanonica(cabecalho[1].replace(/:$/, '')); continue; }
    const opcional = OPCIONAL.test(s.replace(/^[-•*·]\s*/, '')) || OPCIONAL.test(s);
    const conteudo = s.replace(/^[-•*·]\s*/, '').replace(OPCIONAL, '');
    const daIA = itemDaIA(conteudo, cat);
    for (const item of daIA ? [daIA] : lerTexto(cat ? `*${cat}*\n- ${conteudo}` : `- ${conteudo}`)) {
      item.cat = categoriaNoTipo(item.nome, item.cat, 'escolar');
      if (!CATEGORIAS.includes(item.cat) && !cat) item.cat = 'Outros';
      if (opcional) item.opcional = true;
      itens.push(item);
    }
  }
  return itens;
}

/** Nome da lista a partir do título do PDF ("LISTA DE MATERIAIS DO INFANTIL II – 2026" → "Material Infantil II 2026"). */
export function nomeDaListaEscolar(texto) {
  const primeira = String(texto || '').split(/\r?\n/).map((l) => l.trim()).find((l) => /lista|material|materiais/i.test(l));
  if (!primeira) return 'Material escolar';
  const turma = primeira
    .replace(/lista\s+(de\s+)?materia(l|is)(\s+escola(r|res))?(\s+d[oa]s?)?/i, '')
    .replace(/[–—-]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!turma || turma.length > 40) return 'Material escolar';
  const bonito = turma.toLowerCase().replace(/(^|\s)(\S)/g, (_, e, l) => e + l.toUpperCase()).replace(/\b(Ii|Iii|Iv|Vi|Vii)\b/g, (r) => r.toUpperCase());
  return `Material ${bonito}`.slice(0, 60);
}

/**
 * Sem IA: arruma o texto do PDF para o leitor de sempre. Junta a linha que
 * continua a anterior ("(amarelo," + "azul e verde)"), tira títulos em
 * maiúsculas (INDIVIDUAL, COLETIVO) e avisos que começam com "*".
 */
export function textoDoPdfParaLista(texto) {
  const saida = [];
  for (const bruta of String(texto || '').split(/\r?\n/)) {
    const s = bruta.trim();
    if (!s) continue;
    const anterior = saida[saida.length - 1];
    const abertos = anterior ? (anterior.match(/\(/g) || []).length - (anterior.match(/\)/g) || []).length : 0;
    const novoItem = /^([-•*·]|\d|O\d)/.test(s);
    const continua = anterior && !novoItem && (/^[a-zà-ú(]/.test(s) || abertos > 0 || /[,(]$|\s(de|da|do|para|com|e|a)$/i.test(anterior));
    if (continua) { saida[saida.length - 1] = `${anterior} ${s}`; continue; }
    if (s === s.toUpperCase() && /[A-ZÀ-Ú]{3}/.test(s) && !/\d/.test(s)) continue; // título de seção
    if (/^\*/.test(s) || /^lista de materia/i.test(s) || /^valor/i.test(s)) continue;
    saida.push(s);
  }
  // Uma linha por item: vírgulas dentro da linha são cores, não itens separados.
  return saida.map((l) => l.replace(/^[-•*·]?\s*/, '- ').replace(/^- O(\d)/, '- 0$1')
    // "04 papel kraft 40kg": com a quantidade no começo, a medida do fim é observação.
    .replace(/^(- \d+\s.+?)\s+(\d+(?:[.,]\d+)?\s?(?:kg|g|cm|ml|mm))\s*$/i, '$1 ($2)')).join('\n');
}
