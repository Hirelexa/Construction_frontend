/**
 * Keeps the demand letter on one page (A4 or Letter), with room for GST, joint buyers and long
 * names: on paper there is no grey border or card around it, and the text is set a little tighter.
 * An invoice with many payments still runs on, but never splits its signature block.
 * The selectors follow `letter_html` in the backend's finance/demand.py and `invoiceHtml`: one card
 * in the body, with the signature block last.
 */
const PRINT_STYLE = `<style>@media print {
  body { padding: 0 !important; background: #ffffff !important; line-height: 1.35 !important; }
  body > div { max-width: none !important; border: 0 !important; padding: 0 !important; zoom: 0.92; }
  body > div > div:last-child { break-inside: avoid; }
}</style>`

/** The document as the preview frame shows and prints it. */
export function withPrintStyle(html: string): string {
  return html.replace('</head>', `${PRINT_STYLE}</head>`)
}

/**
 * The paper look for the PDF download, which is a picture of the screen: no media query, no zoom.
 * Tables keep separate borders because the picture puts collapsed ones in the wrong place.
 */
const PDF_STYLE = `<style>
  body { margin: 0 !important; padding: 0 0 8px !important; background: #ffffff !important; line-height: 1.35 !important; }
  body > div { max-width: none !important; border: 0 !important; padding: 0 !important; margin: 0 !important; box-shadow: none !important; }
  table { border-collapse: separate !important; border-spacing: 0 !important; }
</style>`

/** The document as the PDF download has it. */
export function withPdfStyle(html: string): string {
  return html.replace('</head>', `${PDF_STYLE}</head>`)
}

/** Word takes its paper and margins only from a named page, and the outer `div` has to ask for it. */
const WORD_STYLE =
  '<style>@page Sheet { size: 595.3pt 841.9pt; margin: 24pt 36pt; } div.sheet { page: Sheet; }</style>'

/** The document as the Word download has it: A4 with narrow margins, to stay on one page too. */
export function withWordStyle(html: string): string {
  return html
    .replace('</head>', `${WORD_STYLE}</head>`)
    .replace(/<body[^>]*>\s*<div/, (start) => `${start} class="sheet"`)
}
