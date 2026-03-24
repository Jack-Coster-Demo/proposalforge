/**
 * /api/render-doc  —  Vercel Serverless Function
 *
 * Converts an uploaded file to clean HTML for display in the review pane.
 * - .docx  → mammoth (preserves headings, bold, tables, lists)
 * - .txt   → plain text wrapped in pre tag
 * - .pdf   → extracted text via pdf-parse
 *
 * Body: { filename: string, data: string (base64), mime: string }
 * Response: { html: string, type: 'docx' | 'text' | 'pdf' }
 */

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin',  '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST')   return res.status(405).json({ error: 'Method not allowed' });

  const { filename = '', data, mime = '' } = req.body || {};
  if (!data) return res.status(400).json({ error: '"data" (base64) is required' });

  const buf = Buffer.from(data, 'base64');
  const ext = filename.split('.').pop().toLowerCase();

  try {

    // ── DOCX → rich HTML via mammoth ────────────────────────────────────────
    if (ext === 'docx' || ext === 'doc') {
      const mammoth = require('mammoth');
      const result  = await mammoth.convertToHtml({ buffer: buf }, {
        styleMap: [
          "p[style-name='Heading 1'] => h1:fresh",
          "p[style-name='Heading 2'] => h2:fresh",
          "p[style-name='Heading 3'] => h3:fresh",
          "b => strong",
          "i => em",
          "u => u",
        ],
      });
      // Inject inline styles so it looks good in our dark UI
      let html = result.value
        .replace(/<h1>/g, '<h1 style="font-size:1.2rem;font-weight:700;margin:1.2em 0 .4em;color:#f2ede4;border-bottom:1px solid rgba(200,169,110,.3);padding-bottom:.3em">')
        .replace(/<h2>/g, '<h2 style="font-size:1rem;font-weight:700;margin:1em 0 .3em;color:#e8d5a3">')
        .replace(/<h3>/g, '<h3 style="font-size:.9rem;font-weight:600;margin:.8em 0 .25em;color:#c8a96e">')
        .replace(/<p>/g,  '<p style="margin:.4em 0;line-height:1.7">')
        .replace(/<table>/g, '<table style="border-collapse:collapse;width:100%;margin:.8em 0;font-size:.8rem">')
        .replace(/<td>/g, '<td style="border:1px solid rgba(200,169,110,.2);padding:5px 8px;vertical-align:top">')
        .replace(/<th>/g, '<th style="border:1px solid rgba(200,169,110,.2);padding:5px 8px;background:rgba(200,169,110,.1);font-weight:600">')
        .replace(/<ul>/g, '<ul style="margin:.4em 0 .4em 1.4em;padding:0">')
        .replace(/<ol>/g, '<ol style="margin:.4em 0 .4em 1.4em;padding:0">')
        .replace(/<li>/g, '<li style="margin:.2em 0">');
      return res.status(200).json({ html, type: 'docx' });
    }

    // ── PDF → text via pdf-parse ─────────────────────────────────────────────
    if (ext === 'pdf' || mime === 'application/pdf') {
      try {
        const pdfParse = require('pdf-parse');
        const parsed   = await pdfParse(buf);
        const escaped  = parsed.text
          .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const html = '<pre style="white-space:pre-wrap;word-break:break-word;line-height:1.7;font-family:inherit;font-size:.82rem">' + escaped + '</pre>';
        return res.status(200).json({ html, type: 'pdf' });
      } catch {
        return res.status(200).json({
          html: '<p style="color:#f09090">Could not extract text from this PDF. It may be a scanned image. Try uploading a .docx or .txt version instead.</p>',
          type: 'pdf',
        });
      }
    }

    // ── Plain text ────────────────────────────────────────────────────────────
    if (ext === 'txt' || mime === 'text/plain') {
      const text    = buf.toString('utf-8');
      const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const html    = '<pre style="white-space:pre-wrap;word-break:break-word;line-height:1.7;font-family:inherit;font-size:.82rem">' + escaped + '</pre>';
      return res.status(200).json({ html, type: 'text' });
    }

    return res.status(415).json({ error: 'Unsupported file type: .' + ext });

  } catch (err) {
    console.error('render-doc error:', err);
    return res.status(500).json({ error: err.message });
  }
};

module.exports.config = {
  maxDuration: 30,
  api: { bodyParser: { sizeLimit: '10mb' } },
};
