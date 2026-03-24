module.exports = function handler(req, res) {
  const keySet = !!process.env.ANTHROPIC_API_KEY;
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.status(200).json({
    status : 'ok',
    keySet,
    keyHint: keySet
      ? process.env.ANTHROPIC_API_KEY.slice(0, 14) + '...'
      : 'NOT SET — add ANTHROPIC_API_KEY in Vercel -> Settings -> Environment Variables',
  });
};
