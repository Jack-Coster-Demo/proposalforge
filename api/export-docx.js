/**
 * /api/export-docx  —  Vercel Serverless Function
 * Generates a fully-formatted .docx and streams it as a file download.
 */

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin',  '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST')   return res.status(405).json({ error: 'Method not allowed' });

  const { projectName, orgName, sections } = req.body || {};
  if (!sections || !Array.isArray(sections))
    return res.status(400).json({ error: '"sections" array is required' });

  try {
    const {
      Document, Packer, Paragraph, TextRun,
      HeadingLevel, AlignmentType, BorderStyle, Footer, PageNumber,
    } = require('docx');

    const today      = new Date().toLocaleDateString('en-US', { year:'numeric', month:'long', day:'numeric' });
    const orgDisplay = orgName     || 'Your Organisation';
    const projDisp   = projectName || 'Technical Approach';
    const children   = [];

    // Cover page
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER, spacing: { before: 3600, after: 280 },
      children: [new TextRun({ text: projDisp, bold: true, size: 56, font: 'Arial', color: '1A2D42' })],
    }));
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER, spacing: { after: 200 },
      children: [new TextRun({ text: 'Volume 1 — Technical Approach', size: 34, font: 'Arial', color: '2E4A6B' })],
    }));
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER, spacing: { after: 160 },
      children: [new TextRun({ text: 'Submitted by: ' + orgDisplay, size: 24, font: 'Arial', color: '555555' })],
    }));
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER, spacing: { after: 160 },
      children: [new TextRun({ text: today, size: 22, font: 'Arial', color: '777777' })],
    }));
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER, spacing: { before: 2800, after: 0 },
      children: [new TextRun({
        text: 'The data furnished in connection with this proposal shall not be disclosed outside the Government.',
        size: 16, font: 'Arial', color: '888888', italics: true,
      })],
    }));
    children.push(new Paragraph({ pageBreakBefore: true, children: [] }));

    // TOC placeholder
    children.push(new Paragraph({
      heading: HeadingLevel.HEADING_1, spacing: { before: 240, after: 200 },
      children: [new TextRun({ text: 'Table of Contents', font: 'Arial', size: 32, bold: true })],
    }));
    sections.forEach(function(sec, i) {
      const drafted = (sec.requirements || []).filter(function(r) { return r.aiContent && r.aiContent.trim(); }).length;
      children.push(new Paragraph({
        spacing: { after: 80 },
        children: [
          new TextRun({ text: (i + 1) + '.  ' + sec.title, size: 22, font: 'Arial' }),
          new TextRun({ text: '   (' + drafted + ' / ' + (sec.requirements ? sec.requirements.length : 0) + ' responses)', size: 20, font: 'Arial', color: '888888', italics: true }),
        ],
      }));
    });
    children.push(new Paragraph({ pageBreakBefore: true, children: [] }));

    // Sections
    for (var si = 0; si < sections.length; si++) {
      var sec = sections[si];
      children.push(new Paragraph({
        heading: HeadingLevel.HEADING_1, spacing: { before: 400, after: 200 },
        children: [new TextRun({ text: sec.title, font: 'Arial', size: 32, bold: true })],
      }));
      if (sec.desc) {
        children.push(new Paragraph({
          spacing: { after: 200 },
          children: [new TextRun({ text: sec.desc, size: 20, font: 'Arial', color: '666666', italics: true })],
        }));
      }
      var reqs = sec.requirements || [];
      for (var ri = 0; ri < reqs.length; ri++) {
        var req = reqs[ri];
        if (!req.aiContent || !req.aiContent.trim()) continue;

        // Sub-heading
        children.push(new Paragraph({
          heading: HeadingLevel.HEADING_2, spacing: { before: 320, after: 120 },
          children: [new TextRun({
            text: req.pws + '  ·  ' + req.type.toUpperCase() + ' Requirement',
            bold: true, size: 26, font: 'Arial',
          })],
        }));

        // RFP source callout
        if (req.text) {
          var excerpt = req.text.length > 260 ? req.text.slice(0, 260) + '…' : req.text;
          children.push(new Paragraph({
            spacing: { after: 160 }, indent: { left: 400 },
            border: { left: { style: BorderStyle.SINGLE, size: 12, color: 'C8A96E', space: 10 } },
            children: [new TextRun({ text: excerpt, size: 19, font: 'Arial', color: '8B7355', italics: true })],
          }));
        }

        // Response body
        var paras = req.aiContent.split(/\n+/).filter(function(p) { return p.trim(); });
        for (var pi = 0; pi < paras.length; pi++) {
          children.push(new Paragraph({
            spacing: { after: 160 },
            children: [new TextRun({ text: paras[pi].trim(), size: 22, font: 'Arial' })],
          }));
        }

        // Unresolved comments note
        var openC = (req.comments || []).filter(function(c) { return !c.resolved; });
        if (openC.length > 0) {
          children.push(new Paragraph({
            spacing: { after: 120 },
            children: [new TextRun({
              text: '\u26a0  ' + openC.length + ' unresolved review comment(s) — address before submission.',
              size: 18, font: 'Arial', color: 'C8A96E', italics: true,
            })],
          }));
        }
      }
    }

    var doc = new Document({
      creator: orgDisplay, title: projDisp, subject: 'Technical Approach — Volume 1',
      styles: {
        default: { document: { run: { font: 'Arial', size: 22 } } },
        paragraphStyles: [
          {
            id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true,
            run: { size: 32, bold: true, font: 'Arial', color: '1A2D42' },
            paragraph: {
              spacing: { before: 360, after: 180 }, outlineLevel: 0,
              border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: 'C8A96E' } },
            },
          },
          {
            id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true,
            run: { size: 26, bold: true, font: 'Arial', color: '2E4A6B' },
            paragraph: { spacing: { before: 240, after: 100 }, outlineLevel: 1 },
          },
        ],
      },
      sections: [{
        properties: {
          page: {
            size  : { width: 12240, height: 15840 },
            margin: { top: 1440, right: 1260, bottom: 1440, left: 1260 },
          },
        },
        footers: {
          default: new Footer({
            children: [new Paragraph({
              children: [
                new TextRun({ text: projDisp + '  |  ' + orgDisplay + '  |  Page ', size: 16, font: 'Arial', color: '888888' }),
                new TextRun({ children: [PageNumber.CURRENT], size: 16, font: 'Arial', color: '888888' }),
              ],
            })],
          }),
        },
        children: children,
      }],
    });

    var buffer = await Packer.toBuffer(doc);
    var safeName = (projectName || 'technical_approach')
      .replace(/[^a-z0-9_\- ]/gi, '').trim().replace(/\s+/g, '_').toLowerCase().slice(0, 60);

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', 'attachment; filename="' + safeName + '_technical_approach.docx"');
    res.setHeader('Content-Length', buffer.length);
    return res.status(200).send(buffer);

  } catch (err) {
    console.error('export-docx error:', err);
    return res.status(500).json({ error: err.message });
  }
};

module.exports.config = { maxDuration: 30 };
