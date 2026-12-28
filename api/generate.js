/**
 * /api/generate  —  Vercel Serverless Function
 * Proxies requests to Anthropic. API key stays server-side only.
 */

const { requirePost, requireUser } = require('../lib/http');

const MAX_INPUT_CHARS = 40000;

module.exports = async function handler(req, res) {
  if (!requirePost(req, res)) return;
  if (!(await requireUser(req, res))) return;

  const API_KEY = process.env.ANTHROPIC_API_KEY;
  if (!API_KEY) {
    return res.status(500).json({
      error: 'ANTHROPIC_API_KEY is not configured. Go to Vercel -> Settings -> Environment Variables and add it, then redeploy.',
    });
  }

  const { requirement, pws, type, projectName, existingContent, orgContext } = req.body || {};
  if (!requirement) return res.status(400).json({ error: '"requirement" field is required' });
  const fields = [requirement, pws, type, projectName, existingContent, orgContext];
  if (fields.some(f => f != null && typeof f !== 'string')) {
    return res.status(400).json({ error: 'Every field must be text' });
  }
  if (fields.reduce((sum, f) => sum + (f || '').length, 0) > MAX_INPUT_CHARS) {
    return res.status(413).json({ error: 'That is too much text for one response. Shorten it and try again.' });
  }

  const system = [
    'You are an expert government proposal writer specialising in federal contracting Technical Approach volumes (Volume 1).',
    '',
    'WRITING RULES:',
    '- Flowing paragraphs only — NO bullets, NO numbered lists, NO headers',
    '- Active voice — the offeror acts, not passive constructions',
    '- 160-220 words per response',
    '- Never copy requirement language verbatim — rephrase from the offeror perspective',
    '- Reference specific processes, tools, methodologies, certifications, or measurable outcomes',
    '- Avoid filler phrases: "we are committed to", "we will leverage our expertise", "we understand the importance of"',
    '- End with a concrete performance outcome, metric, or quality standard',
    '- Output the response text only — no preamble, no labels, no headings',
    orgContext ? ('\nORGANISATION CONTEXT (weave naturally into the response):\n' + orgContext) : '',
  ].filter(l => l !== null).join('\n');

  const userMsg = [
    'Write a technical approach proposal response.',
    '',
    'Project: ' + (projectName || 'Federal Contract'),
    'PWS Reference: ' + (pws || 'N/A'),
    'Requirement Type: ' + (type || 'shall').toUpperCase(),
    '',
    'Requirement:',
    '"' + requirement + '"',
    (existingContent && !existingContent.startsWith('\u26a0'))
      ? ('\nImprove this existing draft:\n"' + existingContent + '"')
      : '',
    '',
    'Response:',
  ].join('\n');

  try {
    const upstream = await fetch('https://api.anthropic.com/v1/messages', {
      method : 'POST',
      headers: {
        'Content-Type'     : 'application/json',
        'x-api-key'        : API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model     : 'claude-sonnet-4-20250514',
        max_tokens: 1024,
        system,
        messages  : [{ role: 'user', content: userMsg }],
      }),
    });

    if (!upstream.ok) {
      const errBody = await upstream.text();
      console.error('Anthropic ' + upstream.status + ':', errBody);
      return res.status(502).json({ error: 'AI writing is not available right now. Try again in a moment.' });
    }

    const data = await upstream.json();
    const text = (data.content && data.content[0] && data.content[0].text)
      ? data.content[0].text.trim() : '';
    return res.status(200).json({ text, usage: data.usage || {} });

  } catch (err) {
    console.error('generate error:', err);
    return res.status(500).json({ error: 'Something went wrong. Try again in a moment.' });
  }
};

module.exports.config = { maxDuration: 30 };
