import type { VercelRequest, VercelResponse } from '@vercel/node';
import yts from 'yt-search';

// Cache em memória (vale enquanto a instância serverless estiver "quente")
const ytCache = new Map<string, { url: string; videoId: string; duration: number; title: string } | null>();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // CORS configuration
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  try {
    const { q } = req.query;
    if (!q) return res.status(400).json({ error: "Missing query" });
    
    const key = (q as string).trim().toLowerCase();
    let found = ytCache.get(key);
    if (!found) {
      // Search on YouTube for the audio/video
      const results = await yts(q as string);
      const video = results.videos[0];
      if (!video) return res.status(404).json({ error: "No video found" });
      found = { url: video.url, videoId: video.videoId, duration: video.seconds, title: video.title };
      ytCache.set(key, found);
      if (ytCache.size > 300) ytCache.delete(ytCache.keys().next().value as string);
    }

    res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate');
    return res.status(200).json(found);
  } catch (error) {
    console.error("Search error:", error);
    return res.status(500).json({ error: "Search failed" });
  }
}
