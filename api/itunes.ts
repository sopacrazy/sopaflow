import type { VercelRequest, VercelResponse } from '@vercel/node';

// Proxy do iTunes (mesma rota do server.ts em desenvolvimento)
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  try {
    const { endpoint, ...params } = req.query as Record<string, string>;
    if (endpoint !== 'search' && endpoint !== 'lookup') {
      return res.status(400).json({ error: 'Invalid endpoint' });
    }
    const qs = new URLSearchParams(params).toString();
    const response = await fetch(`https://itunes.apple.com/${endpoint}?${qs}`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36' },
    });
    const data = await response.json();
    return res.status(200).json(data);
  } catch (error) {
    console.error('iTunes proxy error:', error);
    return res.status(500).json({ error: 'iTunes request failed' });
  }
}
