import type {
  YtdlpPlaylistInfo,
  YtdlpSearchResult,
  YtdlpStreamInfo,
} from '@nuclearplayer/plugin-sdk';

import { Logger } from './logger';

const PIPED_INSTANCES = [
  'https://pipedapi.kavin.rocks',
  'https://api.piped.private.coffee',
  'https://pipedapi.leptons.xyz',
];

const extractVideoId = (url: string): string => {
  const match = url.match(
    /(?:v=|\/v\/|youtu\.be\/|\/embed\/|\/shorts\/|^)([a-zA-Z0-9_-]{11})/,
  );
  return match ? match[1] : url;
};

export const fetchRemoteSearch = async (
  query: string,
  maxResults = 10,
): Promise<YtdlpSearchResult[]> => {
  for (const instance of PIPED_INSTANCES) {
    try {
      const response = await fetch(
        `${instance}/search?q=${encodeURIComponent(query)}&filter=music_songs`,
      );
      if (!response.ok) {
        continue;
      }
      const data = await response.json();
      if (!Array.isArray(data.items)) {
        continue;
      }

      return data.items
        .slice(0, maxResults)
        .map(
          (item: {
            url: string;
            title: string;
            duration?: number;
            thumbnail?: string;
            uploaderName?: string;
          }) => ({
            id: extractVideoId(item.url),
            title: item.title,
            duration: item.duration ?? null,
            thumbnail: item.thumbnail ?? null,
            channel: item.uploaderName ?? null,
          }),
        );
    } catch {
      // Try next instance
    }
  }

  Logger.streaming.warn('All remote search instances failed');
  return [];
};

export const fetchRemoteStream = async (
  url: string,
): Promise<YtdlpStreamInfo> => {
  const videoId = extractVideoId(url);

  for (const instance of PIPED_INSTANCES) {
    try {
      const response = await fetch(`${instance}/streams/${videoId}`);
      if (!response.ok) {
        continue;
      }
      const data = await response.json();
      const audioStreams = data.audioStreams || [];
      const bestAudio = audioStreams[audioStreams.length - 1];
      if (!bestAudio?.url) {
        continue;
      }

      return {
        stream_url: bestAudio.url,
        duration: data.duration ?? null,
        title: data.title ?? null,
        container: bestAudio.container ?? null,
        codec: bestAudio.codec ?? null,
        album: null,
        artists: data.uploader ? [data.uploader] : [],
        album_artists: [],
        upload_date: data.uploadDate ?? null,
      };
    } catch {
      // Try next instance
    }
  }

  throw new Error(`Failed to resolve stream for ${url} via remote fallback`);
};

export const fetchRemotePlaylist = async (
  url: string,
): Promise<YtdlpPlaylistInfo> => {
  const playlistId = url.replace(/.*list=/, '').split('&')[0];

  for (const instance of PIPED_INSTANCES) {
    try {
      const response = await fetch(`${instance}/playlists/${playlistId}`);
      if (!response.ok) {
        continue;
      }
      const data = await response.json();

      return {
        id: playlistId,
        title: data.name ?? 'Playlist',
        entries: (data.relatedStreams ?? []).map(
          (entry: {
            url: string;
            title: string;
            duration?: number;
            thumbnail?: string;
            uploaderName?: string;
          }) => ({
            id: extractVideoId(entry.url),
            title: entry.title,
            duration: entry.duration ?? null,
            thumbnails: entry.thumbnail
              ? [{ url: entry.thumbnail, width: null, height: null }]
              : [],
            channel: entry.uploaderName ?? null,
          }),
        ),
      };
    } catch {
      // Try next instance
    }
  }

  throw new Error(`Failed to resolve playlist for ${url} via remote fallback`);
};
