import { downloadBlob } from './download'

/**
 * How the document goes onto A4: `one-page` always fits it on one page, shrinking it if it must;
 * `auto` shrinks a document that is a little too tall onto one page and runs a long one onto more.
 */
export type PdfFit = 'one-page' | 'auto'

/** CSS pixels across an A4 page at 96 dpi: the width the document is laid out at. */
const A4_CSS_WIDTH = 794
/** A4 in points, and the margin around the document. */
const PAGE_W = 595.28
const PAGE_H = 841.89
const MARGIN = 24
/** Up to this many pages tall, `auto` still shrinks the document onto one page. */
const SHRINK_LIMIT = 1.35

async function settle(doc: Document): Promise<void> {
  await doc.fonts?.ready
  await Promise.all(
    Array.from(doc.images, (img) =>
      img.complete
        ? undefined
        : new Promise<void>((done) => {
            img.addEventListener('load', () => done(), { once: true })
            img.addEventListener('error', () => done(), { once: true })
          }),
    ),
  )
}

/** Lays the HTML out off screen at A4 width and hands back its frame. The caller removes it. */
async function layOut(html: string): Promise<HTMLIFrameElement> {
  const frame = document.createElement('iframe')
  frame.setAttribute('aria-hidden', 'true')
  frame.tabIndex = -1
  Object.assign(frame.style, {
    position: 'fixed',
    left: '-10000px',
    top: '0',
    width: `${A4_CSS_WIDTH}px`,
    height: '10px', // grown to the document's own height before the picture is taken
    border: '0',
  })
  const loaded = new Promise<void>((done) => frame.addEventListener('load', () => done()))
  frame.srcdoc = html
  document.body.appendChild(frame)
  await loaded
  return frame
}

/**
 * Saves the HTML document as a PDF file, as it looks on screen, without the browser's print
 * dialog. The pages are pictures of the document, so its look is kept exactly.
 */
export async function downloadHtmlAsPdf(
  html: string,
  filename: string,
  fit: PdfFit,
): Promise<void> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import('html2canvas'),
    import('jspdf'),
  ])
  const frame = await layOut(html)
  try {
    const doc = frame.contentDocument
    if (!doc?.body) throw new Error('The document could not be prepared.')
    await settle(doc)
    // The frame grows to the whole document first, or what is below its fold is cut off.
    // A little room below, so the last line's descenders are never cut off.
    const height = () => Math.ceil(doc.documentElement.scrollHeight) + 12
    frame.style.height = `${height()}px`
    const canvas = await html2canvas(doc.documentElement, {
      scale: 2,
      backgroundColor: '#ffffff',
      useCORS: true,
      logging: false,
      windowWidth: A4_CSS_WIDTH,
      windowHeight: height(),
      width: A4_CSS_WIDTH,
      height: height(),
    })

    const pdf = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait', compress: true })
    const boxW = PAGE_W - 2 * MARGIN
    const boxH = PAGE_H - 2 * MARGIN
    const fullHeight = (canvas.height * boxW) / canvas.width // at the full width of the page

    if (fit === 'one-page' || fullHeight <= boxH * SHRINK_LIMIT) {
      const scale = Math.min(boxW / canvas.width, boxH / canvas.height)
      const w = canvas.width * scale
      pdf.addImage(canvas, 'JPEG', MARGIN + (boxW - w) / 2, MARGIN, w, canvas.height * scale)
    } else {
      // A long document runs on at full width, a page-high slice of it on each page.
      const sliceRows = Math.floor((boxH * canvas.width) / boxW)
      for (let top = 0, page = 0; top < canvas.height; top += sliceRows, page += 1) {
        const rows = Math.min(sliceRows, canvas.height - top)
        const slice = document.createElement('canvas')
        slice.width = canvas.width
        slice.height = rows
        slice
          .getContext('2d')
          ?.drawImage(canvas, 0, top, canvas.width, rows, 0, 0, canvas.width, rows)
        if (page > 0) pdf.addPage()
        pdf.addImage(slice, 'JPEG', MARGIN, MARGIN, boxW, (rows * boxW) / canvas.width)
      }
    }
    downloadBlob(filename.endsWith('.pdf') ? filename : `${filename}.pdf`, pdf.output('blob'))
  } finally {
    frame.remove()
  }
}
