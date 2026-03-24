/**
 * /api/generate  —  Vercel Serverless Function
 * Proxies requests to Anthropic. API key stays server-side only.
 */

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin',  '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST')   return res.status(405).json({ error: 'Method not allowed' });

  const API_KEY = process.env.ANTHROPIC_API_KEY;
  if (!API_KEY) {
    return res.status(500).json({
      error: 'ANTHROPIC_API_KEY is not configured. Go to Vercel -> Settings -> Environment Variables and add it, then redeploy.',
    });
  }

  const { requirement, pws, type, projectName, existingContent, orgContext } = req.body || {};
  if (!requirement) return res.status(400).json({ error: '"requirement" field is required' });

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
      return res.status(upstream.status).json({ error: errBody });
    }

    const data = await upstream.json();
    const text = (data.content && data.content[0] && data.content[0].text)
      ? data.content[0].text.trim() : '';
    return res.status(200).json({ text, usage: data.usage || {} });

  } catch (err) {
    console.error('generate error:', err);
    return res.status(500).json({ error: err.message });
  }
};

module.exports.config = { maxDuration: 30 };
