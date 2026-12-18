import { create } from "zustand";
import { persist } from "zustand/middleware";
import { Track } from "../types";

interface PlayerState {
  currentTrack: Track | null;
  queue: Track[];
  currentIndex: number;
  isPlaying: boolean;
  volume: number;
  progress: number;
  isRepeating: boolean;
  isShuffling: boolean;
  isLoadingAudio: boolean;
  youtubeUrl: string | null;
  nextYoutubeUrl: string | null; // Pre-fetched URL for the next track
  lastGenre: string | null;
  recentlyPlayed: Track[];
  
  // Actions
  setLastGenre: (genre: string | null) => void;
  addToRecentlyPlayed: (track: Track) => void;
  setQueue: (tracks: Track[], startIndex?: number) => void;
  playTrack: (track: Track, queue?: Track[]) => void;
  togglePlayPause: () => void;
  setIsPlaying: (playing: boolean) => void;
  nextTrack: () => void;
  prevTrack: () => void;
  setVolume: (volume: number) => void;
  setProgress: (progress: number) => void;
  toggleRepeat: () => void;
  toggleShuffle: () => void;
  setLoadingAudio: (loading: boolean) => void;
  setYoutubeUrl: (url: string | null) => void;
  setNextYoutubeUrl: (url: string | null) => void;
  playAlbum: (albumTracks: Track[]) => void;
  searchYoutube: (track: Track) => Promise<string | null>;
  prefetchNextTrack: () => Promise<void>;
  
  // Navigation & Search (Moved here to allow global reset from Sidebar)
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  selectedAlbum: any | null;
  setSelectedAlbum: (album: any | null) => void;
  isSearching: boolean;
  setIsSearching: (searching: boolean) => void;
  searchResults: Track[];
  setSearchResults: (tracks: Track[]) => void;
  artistAlbums: any[];
  setArtistAlbums: (albums: any[]) => void;
  resetHome: () => void;
  closePlayer: () => void;

  // Plan/Skip logic
  plan: 'free' | 'premium';
  setPlan: (plan: 'free' | 'premium') => void;
  skipCount: number;
  lastSkipReset: number;
  canSkip: () => boolean;
  registerSkip: () => void;
}

// Cache das URLs do YouTube já encontradas (id da faixa -> url)
const ytUrlCache = new Map<string, string>();
// URL já conhecida da faixa (ou null: o PlayerBar busca). Ao trocar de faixa o áudio
// SEMPRE acompanha a faixa nova: nunca reaproveita a URL da música anterior.
const urlFor = (track?: Track | null) => (track ? ytUrlCache.get(track.id) ?? null : null);
// No modo aleatório, a próxima faixa é sorteada uma vez só (para o pré-carregamento valer)
let plannedShuffle: { queue: Track[]; from: number; index: number } | null = null;
const pickNextIndex = (queue: Track[], currentIndex: number, isShuffling: boolean, isRepeating: boolean): number | null => {
  if (queue.length === 0) return null;
  if (isShuffling && queue.length > 1) {
    if (plannedShuffle && plannedShuffle.queue === queue && plannedShuffle.from === currentIndex) return plannedShuffle.index;
    let index = Math.floor(Math.random() * queue.length);
    while (index === currentIndex) index = Math.floor(Math.random() * queue.length);
    plannedShuffle = { queue, from: currentIndex, index };
    return index;
  }
  const next = currentIndex + 1;
  if (next >= queue.length) return isRepeating ? 0 : null;
  return next;
};

export const usePlayerStore = create<PlayerState>()(
  persist(
    (set, get) => ({
      currentTrack: null,
      queue: [],
      currentIndex: -1,
      isPlaying: false,
      volume: 0.8,
      progress: 0,
      isRepeating: false,
      isShuffling: false,
      isLoadingAudio: false,
      youtubeUrl: null,
      nextYoutubeUrl: null,
      lastGenre: null,
      recentlyPlayed: [],
      plan: 'premium',
      skipCount: 0,
      lastSkipReset: Date.now(),
      
      searchQuery: "",
      selectedAlbum: null,
      isSearching: false,
      searchResults: [],
      artistAlbums: [],

      setSearchQuery: (query) => set({ searchQuery: query }),
      setSelectedAlbum: (album) => set({ selectedAlbum: album }),
      setIsSearching: (searching) => set({ isSearching: searching }),
      setSearchResults: (tracks) => set({ searchResults: tracks }),
      setArtistAlbums: (albums) => set({ artistAlbums: albums }),
      
      resetHome: () => set({ 
        searchQuery: "", 
        selectedAlbum: null, 
        isSearching: false,
        searchResults: [],
        artistAlbums: []
      }),

      closePlayer: () => set({
        currentTrack: null,
        isPlaying: false,
        youtubeUrl: null,
        queue: [],
        currentIndex: -1,
        progress: 0
      }),

      setQueue: (tracks, startIndex = 0) => {
        set({
          queue: tracks,
          currentIndex: startIndex,
          currentTrack: tracks[startIndex] || null,
          isPlaying: true,
          progress: 0,
          youtubeUrl: urlFor(tracks[startIndex]),
          nextYoutubeUrl: null,
        });
      },

      playTrack: (track, queue) => {
        const state = get();
        const newQueue = queue || state.queue;
        const index = newQueue.findIndex((t) => t.id === track.id);
        
        // Add to recently played and set genre for taste learning
        state.addToRecentlyPlayed(track);
        if (track.genre) state.setLastGenre(track.genre);
        
        const sameTrack = state.currentTrack?.id === track.id;
        set({
          currentTrack: track,
          queue: newQueue.length > 0 ? newQueue : [track],
          currentIndex: index >= 0 ? index : 0,
          isPlaying: true,
          // Faixa diferente: troca o áudio na hora (se for a mesma, só continua tocando)
          ...(sameTrack ? {} : { progress: 0, youtubeUrl: urlFor(track), nextYoutubeUrl: null }),
        });
      },

      addToRecentlyPlayed: (track) => {
        set((state) => {
          const filtered = state.recentlyPlayed.filter((t) => t.id !== track.id);
          return {
            recentlyPlayed: [track, ...filtered].slice(0, 20) // Keep last 20
          };
        });
      },

      togglePlayPause: () => {
        set((state) => ({ isPlaying: !state.isPlaying }));
      },

      setIsPlaying: (playing) => set({ isPlaying: playing }),

      nextTrack: () => {
        const { queue, currentIndex, isRepeating, isShuffling } = get();
        if (queue.length === 0) return;

        const nextIndex = pickNextIndex(queue, currentIndex, isShuffling, isRepeating);
        if (nextIndex === null) {
          // Stop playing at the end of the queue
          set({ isPlaying: false, progress: 0 });
          return;
        }

        set({
          currentIndex: nextIndex,
          currentTrack: queue[nextIndex],
          isPlaying: true,
          progress: 0,
          youtubeUrl: urlFor(queue[nextIndex]), // já pré-carregada, se houver
          nextYoutubeUrl: null
        });
      },

      prevTrack: () => {
        const { queue, currentIndex } = get();
        if (queue.length === 0) return;

        let prevIndex = currentIndex - 1;
        if (prevIndex < 0) {
          prevIndex = queue.length - 1; // Loop to end
        }

        set({
          currentIndex: prevIndex,
          currentTrack: queue[prevIndex],
          isPlaying: true,
          progress: 0,
          youtubeUrl: urlFor(queue[prevIndex]),
          nextYoutubeUrl: null,
        });
      },

      setVolume: (volume) => set({ volume }),
      setProgress: (progress) => set({ progress }),
      toggleRepeat: () => set((state) => ({ isRepeating: !state.isRepeating })),
      toggleShuffle: () => set((state) => ({ isShuffling: !state.isShuffling })),
      setLoadingAudio: (loading) => set({ isLoadingAudio: loading }),
      setYoutubeUrl: (url) => set({ youtubeUrl: url }),
      setNextYoutubeUrl: (url) => set({ nextYoutubeUrl: url }),
      setLastGenre: (genre) => set({ lastGenre: genre }),

      searchYoutube: async (track: Track) => {
        const cached = ytUrlCache.get(track.id);
        if (cached) return cached;
        try {
          const query = `${track.name} ${track.artist} official audio`;
          // Caminho relativo: em dev o Vite encaminha /api para a porta 3001
          const response = await fetch(`/api/search-youtube?q=${encodeURIComponent(query)}`);
          const data = await response.json();
          
          if (data.url) {
            ytUrlCache.set(track.id, data.url);
            return data.url;
          }
          return track.audio || null;
        } catch (error) {
          console.error("Search failed:", error);
          return track.audio || null;
        }
      },

      prefetchNextTrack: async () => {
        const state = get();
        const { queue, currentIndex, isShuffling, isRepeating } = state;
        if (queue.length === 0) return;

        const nextIndex = pickNextIndex(queue, currentIndex, isShuffling, isRepeating);
        if (nextIndex === null) return;

        const nextTrack = queue[nextIndex];
        if (!nextTrack) return;

        // Só aquece o cache: quem decide o áudio é sempre a faixa atual (urlFor)
        await state.searchYoutube(nextTrack);
      },

      playAlbum: (tracks) => {
        if (!tracks || tracks.length === 0) return;
        set({
          queue: tracks,
          currentIndex: 0,
          currentTrack: tracks[0],
          isPlaying: true,
          progress: 0,
          youtubeUrl: urlFor(tracks[0]),
          nextYoutubeUrl: null,
        });
      },

      // Tudo liberado: o plano é sempre premium (sem limite de 1 minuto/skips)
      setPlan: () => set({ plan: 'premium' }),

      canSkip: () => {
        const { plan, skipCount, lastSkipReset } = get();
        if (plan === 'premium') return true;
        
        // Reset check (1 hour)
        const oneHour = 60 * 60 * 1000;
        if (Date.now() - lastSkipReset > oneHour) {
          set({ skipCount: 0, lastSkipReset: Date.now() });
          return true;
        }

        return skipCount < 4;
      },

      registerSkip: () => {
        const { plan, skipCount } = get();
        if (plan === 'premium') return;
        set({ skipCount: skipCount + 1 });
      },
    }),
    {
      name: "PumpBeats-player-storage",
      partialize: (state) => ({
        volume: state.volume,
        isRepeating: state.isRepeating,
        isShuffling: state.isShuffling,
        skipCount: state.skipCount,
        lastSkipReset: state.lastSkipReset,
        lastGenre: state.lastGenre,
        recentlyPlayed: state.recentlyPlayed
      }),
      // Ignora qualquer plano 'free' salvo anteriormente no localStorage
      merge: (persisted: any, current) => ({ ...current, ...persisted, plan: 'premium' }),
    }
  )
);
