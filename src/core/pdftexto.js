/**
 * Texto de um PDF na ordem de leitura.
 *
 * O PDF não guarda "linhas", só pedaços de texto com posição. Listas de
 * escola costumam vir em duas ou três colunas: lido de cima para baixo, o
 * texto mistura as colunas ("01 tela 15x20   Tinta guache em bastão").
 * Aqui as colunas são achadas pelo vão vertical que nenhum pedaço atravessa,
 * e cada coluna é lida inteira antes da próxima.
 *
 * Página: { largura, itens: [{ x, y, w, str }] } — y cresce para cima (como no PDF).
 */

const VAO_MINIMO = 20; // pontos: espaço vazio que separa duas colunas (o recuo depois do "-" é menor)
const MESMA_LINHA = 3; // pontos de diferença em y que ainda contam como a mesma linha

/** Faixas de x sem texto, entre a margem esquerda e a direita: os vãos entre colunas. */
export function acharVaos(itens) {
  const blocos = itens.filter((i) => i.str.trim() && i.w > 0);
  if (blocos.length < 6) return [];
  const passo = 2;
  const min = Math.min(...blocos.map((i) => i.x));
  const max = Math.max(...blocos.map((i) => i.x + i.w));
  const cobertura = new Array(Math.ceil((max - min) / passo) + 1).fill(0);
  for (const i of blocos) {
    for (let k = Math.floor((i.x - min) / passo); k <= Math.floor((i.x + i.w - min) / passo); k++) cobertura[k]++;
  }
  // O título centralizado atravessa o vão: tolera uns poucos pedaços em cima dele.
  const tolerancia = Math.max(1, Math.round(blocos.length * 0.02));
  const vaos = [];
  let inicio = null;
  cobertura.forEach((c, k) => {
    if (c <= tolerancia) { if (inicio == null) inicio = k; return; }
    if (inicio != null && (k - inicio) * passo >= VAO_MINIMO) vaos.push(min + ((inicio + k) / 2) * passo);
    inicio = null;
  });
  // Um "vão" só vale se tem texto dos dois lados em boa quantidade (não é só um recuo).
  const letras = (lista) => lista.reduce((n, i) => n + i.str.trim().length, 0);
  return vaos.filter((v) => letras(blocos.filter((i) => i.x + i.w <= v)) >= 40 && letras(blocos.filter((i) => i.x >= v)) >= 40);
}

function linhas(itens) {
  const ordenados = [...itens].sort((a, b) => b.y - a.y || a.x - b.x);
  const grupos = [];
  for (const i of ordenados) {
    const g = grupos[grupos.length - 1];
    if (g && Math.abs(g.y - i.y) <= MESMA_LINHA) g.itens.push(i);
    else grupos.push({ y: i.y, itens: [i] });
  }
  return grupos.map((g) => {
    const ps = g.itens.sort((a, b) => a.x - b.x);
    let s = '';
    ps.forEach((p, k) => {
      const ant = ps[k - 1];
      s += k && p.x - (ant.x + ant.w) > 1 && !/\s$/.test(s) && !/^\s/.test(p.str) ? ' ' + p.str : p.str;
    });
    return s.replace(/\s+/g, ' ').trim();
  }).filter(Boolean);
}

/** Uma página em texto, coluna por coluna. */
export function textoDaPagina(pagina) {
  const itens = pagina.itens.filter((i) => i.str && i.str.trim());
  const vaos = acharVaos(itens);
  const colunas = Array.from({ length: vaos.length + 1 }, () => []);
  // Quem atravessa um vão (o título centralizado) fica na primeira coluna,
  // junto com o resto da mesma linha ("LISTA DE MATERIAIS – 2026").
  const alturasInteiras = itens.filter((i) => vaos.some((v) => i.x < v && i.x + i.w > v)).map((i) => i.y);
  for (const i of itens) {
    const inteira = alturasInteiras.some((y) => Math.abs(y - i.y) <= MESMA_LINHA);
    colunas[inteira ? 0 : vaos.filter((v) => i.x >= v).length].push(i);
  }
  return colunas.map(linhas).filter((l) => l.length).map((l) => l.join('\n')).join('\n\n');
}

export const textoDasPaginas = (paginas) => paginas.map(textoDaPagina).join('\n\n').trim();
