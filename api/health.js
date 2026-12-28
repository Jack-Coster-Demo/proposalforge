module.exports = function handler(req, res) {
  res.status(200).json({ status: 'ok', keySet: !!process.env.ANTHROPIC_API_KEY });
};
