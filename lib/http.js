/** Shared checks for the /api functions. */

// Public values, the same ones the browser uses.
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://vqoghjtwmnekxivwyvbg.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_TnAfaibMn2aOUDu2BVwAcw_8r4Ni3xp';

/** Accepts only POST. Returns false after answering anything else. */
function requirePost(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'POST') return true;
  res.setHeader('Allow', 'POST');
  res.status(405).json({ error: 'Method not allowed' });
  return false;
}

/** Returns the signed-in user, or answers 401 (or 503) and returns null. */
async function requireUser(req, res) {
  const token = /^Bearer (\S+)$/.exec(req.headers.authorization || '')?.[1];
  if (!token) {
    res.status(401).json({ error: 'Sign in to use AI writing.' });
    return null;
  }
  let answer;
  try {
    answer = await fetch(SUPABASE_URL + '/auth/v1/user', {
      headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + token },
      signal: AbortSignal.timeout(8000),
    });
  } catch (err) {
    console.error('Sign-in check failed:', err);
    res.status(503).json({ error: 'Sign-in could not be checked. Try again in a moment.' });
    return null;
  }
  if (!answer.ok) {
    res.status(401).json({ error: 'Your session has ended. Sign in again.' });
    return null;
  }
  return answer.json();
}

module.exports = { requirePost, requireUser };
