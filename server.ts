import express from "express";
import cors from "cors";
import yts from "yt-search";

const app = express();
const PORT = 3001;

app.use(cors());

// Cache em memória: a mesma música não é buscada duas vezes no YouTube
type YtResult = { url: string; videoId: string; duration: number; title: string };
const ytCache = new Map<string, Promise<YtResult | null>>();

function findVideo(q: string): Promise<YtResult | null> {
  const key = q.trim().toLowerCase();
  let p = ytCache.get(key);
  if (!p) {
    p = yts(q)
      .then((results) => {
        const video = results.videos[0];
        return video
          ? { url: video.url, videoId: video.videoId, duration: video.seconds, title: video.title }
          : null;
      })
      .catch((err) => {
        ytCache.delete(key); // não guarda falhas
        throw err;
      });
    ytCache.set(key, p);
    if (ytCache.size > 500) ytCache.delete(ytCache.keys().next().value as string);
  }
  return p;
}

// Route to find the best YouTube Video ID for a track
app.get("/api/search-youtube", async (req, res) => {
  try {
    const { q } = req.query;
    if (!q) return res.status(400).json({ error: "Missing query" });

    const video = await findVideo(q as string);
    if (!video) return res.status(404).json({ error: "No video found" });

    // Return the YouTube Watch URL (ReactPlayer can play this!)
    res.json(video);
  } catch (error) {
    console.error("Search error:", error);
    res.status(500).json({ error: "Search failed" });
  }
});

// Proxy do iTunes: evita o redirecionamento "musics://" que a Apple faz para
// navegadores de celular/iPhone (bloqueado por CORS) e qualquer problema de CORS.
app.get("/api/itunes", async (req, res) => {
  try {
    const { endpoint, ...params } = req.query as Record<string, string>;
    if (endpoint !== "search" && endpoint !== "lookup") {
      return res.status(400).json({ error: "Invalid endpoint" });
    }
    const qs = new URLSearchParams(params).toString();
    const response = await fetch(`https://itunes.apple.com/${endpoint}?${qs}`, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36" },
    });
    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error("iTunes proxy error:", error);
    res.status(500).json({ error: "iTunes request failed" });
  }
});

app.listen(PORT, () => {
  console.log(`Audio Search Server running on http://localhost:${PORT}`);
});
