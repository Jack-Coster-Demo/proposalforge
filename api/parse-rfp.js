/**
 * /api/parse-rfp  —  Vercel Serverless Function
 * Accepts a base64-encoded file and returns extracted plain text.
 * Handles .txt, .pdf, and .docx server-side.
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
    var text = '';

    if (ext === 'txt' || mime === 'text/plain') {
      text = buf.toString('utf-8');
    }

    else if (ext === 'docx' || ext === 'doc') {
      const JSZip = require('jszip');
      const zip   = await JSZip.loadAsync(buf);
      const xmlFile = zip.file('word/document.xml');
      if (!xmlFile) throw new Error('Invalid .docx — word/document.xml not found');
      const xml = await xmlFile.async('string');
      text = xml
        .replace(/<w:p[ >]/g, '\n<w:p ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#xA;/g, '\n')
        .replace(/[ \t]+/g, ' ')
        .replace(/\n +/g, '\n')
        .trim();
    }

    else if (ext === 'pdf' || mime === 'application/pdf') {
      try {
        const pdfParse = require('pdf-parse');
        const parsed   = await pdfParse(buf);
        text = parsed.text;
      } catch (pdfErr) {
        // Fallback: BT/ET text block extraction
        const raw   = buf.toString('binary');
        const parts = [];
        const btEt  = raw.match(/BT[\s\S]*?ET/g) || [];
        btEt.forEach(function(block) {
          const strings = block.match(/\((?:[^()\\]|\\.)*\)\s*T[jJ]/g) || [];
          strings.forEach(function(s) {
            const m = s.match(/\((?:[^()\\]|\\.)*\)/);
            if (m) parts.push(m[0].slice(1,-1).replace(/\\n/g,'\n').replace(/\\\(/g,'(').replace(/\\\)/g,')'));
          });
        });
        text = parts.join(' ');
        // Final ASCII fallback
        if (!text.trim()) {
          var ascii = '';
          for (var i = 0; i < buf.length; i++) {
            var c = buf[i];
            if (c >= 32 && c < 127) ascii += String.fromCharCode(c);
            else if (c === 10 || c === 13) ascii += '\n';
            else ascii += ' ';
          }
          text = ascii;
        }
      }
    }

    else {
      return res.status(415).json({ error: 'Unsupported file type: .' + ext });
    }

    text = text
      .replace(/\r\n/g, '\n').replace(/\r/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();

    const wordCount = text.split(/\s+/).filter(Boolean).length;
    return res.status(200).json({ text, wordCount });

  } catch (err) {
    console.error('parse-rfp error:', err);
    return res.status(500).json({ error: err.message });
  }
};

module.exports.config = {
  maxDuration: 30,
  api: { bodyParser: { sizeLimit: '10mb' } },
};
