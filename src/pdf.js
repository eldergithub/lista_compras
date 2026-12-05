/**
 * Ler um PDF no próprio aparelho (pdf.js). Só é baixado quando a pessoa
 * escolhe um PDF: quem nunca usa não paga pelo peso.
 */

import { textoDasPaginas } from './core/pdftexto.js';

const MAX_PAGINAS = 6;

async function abrir(arquivo) {
  const [pdfjs, { default: urlDoWorker }] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = urlDoWorker;
  const tarefa = pdfjs.getDocument({ data: new Uint8Array(await arquivo.arrayBuffer()) });
  const doc = await tarefa.promise;
  return { doc, fechar: () => tarefa.destroy?.() };
}

/**
 * Texto do PDF na ordem de leitura (coluna por coluna) e, se o PDF for
 * escaneado (sem texto), as páginas como imagem JPEG para a IA ler.
 * Devolve { texto, imagens: [dataURL] }.
 */
export async function lerPdf(arquivo) {
  const { doc, fechar } = await abrir(arquivo);
  const paginas = [];
  const total = Math.min(doc.numPages, MAX_PAGINAS);
  for (let p = 1; p <= total; p++) {
    const pagina = await doc.getPage(p);
    const { items } = await pagina.getTextContent();
    paginas.push({
      largura: pagina.getViewport({ scale: 1 }).width,
      itens: items.filter((i) => 'str' in i).map((i) => ({ x: i.transform[4], y: i.transform[5], w: i.width, str: i.str })),
    });
  }
  const texto = textoDasPaginas(paginas);
  if (texto.replace(/\s/g, '').length >= 40) { fechar(); return { texto, imagens: [] }; }

  // Sem texto: é uma imagem dentro do PDF (lista escaneada). Vira foto, página por página.
  const imagens = [];
  for (let p = 1; p <= Math.min(total, 3); p++) {
    const pagina = await doc.getPage(p);
    const base = pagina.getViewport({ scale: 1 });
    const viewport = pagina.getViewport({ scale: Math.min(2.5, 1600 / Math.max(base.width, base.height)) });
    const tela = document.createElement('canvas');
    tela.width = Math.round(viewport.width); tela.height = Math.round(viewport.height);
    await pagina.render({ canvas: tela, canvasContext: tela.getContext('2d'), viewport }).promise;
    imagens.push(tela.toDataURL('image/jpeg', 0.85));
  }
  fechar();
  return { texto: '', imagens };
}
