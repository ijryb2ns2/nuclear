import { invoke } from '@tauri-apps/api/core';
import { z } from 'zod';

import type {
  HttpResponseData,
  YtdlpPlaylistInfo,
  YtdlpSearchResult,
  YtdlpStreamInfo,
} from '@nuclearplayer/plugin-sdk';

import { getSetting } from '../stores/settingsStore';
import { Logger } from './logger';

const PIPED_INSTANCES = [
  'https://pipedapi.kavin.rocks',
  'https://api.piped.private.coffee',
  'https://pipedapi.leptons.xyz',
];
const REQUEST_TIMEOUT_MS = 6000;

const nullableString = z.string().nullish();
const nullableNumber = z.number().finite().nullish();
const itemSchema = z.object({
  url: z.string(),
  title: z.string().min(1),
  duration: nullableNumber,
  thumbnail: nullableString,
  uploaderName: nullableString,
});
const searchSchema = z.object({ items: z.array(z.unknown()) });
const playlistSchema = z.object({
  name: nullableString,
  relatedStreams: z.array(z.unknown()),
});
const audioSchema = z.object({
  url: z.url().refine((url) => url.startsWith('https://')),
  mimeType: nullableString,
  container: nullableString,
  codec: nullableString,
  bitrate: nullableNumber,
});
const streamSchema = z.object({
  audioStreams: z.array(z.unknown()),
  title: nullableString,
  duration: nullableNumber,
  uploader: nullableString,
  uploadDate: nullableString,
});

class EmptySearchResult extends Error {}

const videoIdFrom = (input: string): string => {
  if (/^[\w-]{11}$/.test(input)) {
    return input;
  }
  const url = new URL(input, 'https://www.youtube.com');
  if (!['https:', 'http:'].includes(url.protocol)) {
    throw new Error('Invalid YouTube video URL');
  }
  const host = url.hostname;
  let id: string | null = null;
  if (host === 'youtu.be') {
    id = url.pathname.slice(1);
  } else if (
    host === 'youtube.com' ||
    host.endsWith('.youtube.com') ||
    host === 'www.youtube-nocookie.com'
  ) {
    id =
      url.pathname === '/watch'
        ? url.searchParams.get('v')
        : (url.pathname.match(/^\/(?:embed|shorts|v)\/([\w-]{11})\/?$/)?.[1] ??
          null);
  }
  if (!id || !/^[\w-]{11}$/.test(id)) {
    throw new Error('Invalid YouTube video URL');
  }
  return id;
};

const requestJson = async <T>(
  url: string,
  schema: z.ZodType<T>,
): Promise<T> => {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const response = await Promise.race([
      invoke<HttpResponseData>('http_fetch', {
        request: { url, method: 'GET', timeout_ms: REQUEST_TIMEOUT_MS },
      }),
      new Promise<never>((_resolve, reject) => {
        timeout = setTimeout(
          () => reject(new Error('Request timed out')),
          REQUEST_TIMEOUT_MS + 1000,
        );
      }),
    ]);
    if (response.status < 200 || response.status >= 300) {
      throw new Error(`HTTP ${response.status}`);
    }
    return schema.parse(JSON.parse(response.body));
  } finally {
    clearTimeout(timeout);
  }
};

const configuredInstance = (): string | undefined => {
  const value = getSetting('core.playback.remoteStreamApiUrl');
  if (typeof value !== 'string' || !value.trim()) {
    return undefined;
  }
  try {
    const url = new URL(value.trim());
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      throw new Error(
        'Expected an HTTPS API base URL without credentials or query parameters',
      );
    }
    return url.href.replace(/\/+$/, '');
  } catch {
    void Logger.streaming.warn(
      'Invalid custom remote stream API URL; using public instances',
    );
    return undefined;
  }
};

const withInstances = async <T>(
  operation: (instance: string) => Promise<T>,
  label: string,
): Promise<T> => {
  const failures: unknown[] = [];
  const attempt = async (instance: string) => {
    try {
      return await operation(instance);
    } catch (error) {
      failures.push(error);
      const reason =
        error instanceof EmptySearchResult
          ? 'no matching videos'
          : 'request failed or no compatible response';
      void Logger.streaming.warn(
        `Remote YouTube ${label}: ${new URL(instance).host}: ${reason}`,
      );
      throw error;
    }
  };
  const custom = configuredInstance();
  if (custom) {
    try {
      return await attempt(custom);
    } catch {
      void Logger.streaming.warn(
        'Custom remote stream API did not resolve the request; trying public instances',
      );
    }
  }
  try {
    return await Promise.any(
      PIPED_INSTANCES.filter((instance) => instance !== custom).map(attempt),
    );
  } catch {
    throw new AggregateError(
      failures,
      `Remote YouTube ${label} unavailable. Check your connection or configure a working Piped API in Playback settings.`,
    );
  }
};

const parseItems = (items: unknown[]): YtdlpSearchResult[] =>
  items.flatMap((item) => {
    const parsed = itemSchema.safeParse(item);
    if (!parsed.success) {
      return [];
    }
    try {
      const data = parsed.data;
      return [
        {
          id: videoIdFrom(data.url),
          title: data.title,
          duration: data.duration ?? null,
          thumbnail: data.thumbnail ?? null,
          channel: data.uploaderName ?? null,
        },
      ];
    } catch {
      return [];
    }
  });

export const fetchRemoteSearch = async (
  query: string,
  maxResults = 10,
): Promise<YtdlpSearchResult[]> => {
  const limit = Math.max(0, Math.min(100, Math.floor(maxResults)));
  if (!query.trim() || !Number.isFinite(limit) || limit === 0) {
    return [];
  }
  try {
    return await withInstances(async (instance) => {
      let answeredEmpty = false;
      for (const filter of ['music_songs', 'videos']) {
        try {
          const data = await requestJson(
            `${instance}/search?q=${encodeURIComponent(query)}&filter=${filter}`,
            searchSchema,
          );
          const results = parseItems(data.items).slice(0, limit);
          if (results.length) {
            return results;
          }
          answeredEmpty ||= data.items.length === 0;
        } catch {
          void Logger.streaming.debug(
            `Remote YouTube ${filter} search failed at ${new URL(instance).host}`,
          );
        }
      }
      if (answeredEmpty) {
        throw new EmptySearchResult();
      }
      throw new Error('No valid search response');
    }, 'search');
  } catch (error) {
    if (
      error instanceof AggregateError &&
      error.errors.some((failure) => failure instanceof EmptySearchResult)
    ) {
      return [];
    }
    throw error;
  }
};

const playableAudio = (streams: unknown[]) => {
  const audio = document.createElement('audio');
  return streams
    .flatMap((stream) => {
      const parsed = audioSchema.safeParse(stream);
      if (!parsed.success) {
        return [];
      }
      const data = parsed.data;
      const container = data.container?.toLowerCase();
      const mimeType =
        data.mimeType?.split(';')[0].trim().toLowerCase() ??
        (container === 'm4a' || container === 'mp4'
          ? 'audio/mp4'
          : container === 'webm'
            ? 'audio/webm'
            : container === 'ogg'
              ? 'audio/ogg'
              : undefined);
      if (!mimeType?.startsWith('audio/')) {
        return [];
      }
      const codec = data.codec === 'aac' ? 'mp4a.40.2' : data.codec;
      const type = codec ? `${mimeType}; codecs="${codec}"` : mimeType;
      if (!audio.canPlayType(type)) {
        return [];
      }
      return [
        {
          ...data,
          codec: codec ?? null,
          container: mimeType === 'audio/mp4' ? 'm4a' : (container ?? null),
          preferred: mimeType === 'audio/mp4',
        },
      ];
    })
    .sort(
      (left, right) =>
        Number(right.preferred) - Number(left.preferred) ||
        (right.bitrate ?? 0) - (left.bitrate ?? 0),
    )[0];
};

export const fetchRemoteStream = async (
  url: string,
): Promise<YtdlpStreamInfo> => {
  const videoId = videoIdFrom(url);
  return withInstances(async (instance) => {
    const data = await requestJson(
      `${instance}/streams/${videoId}`,
      streamSchema,
    );
    const bestAudio = playableAudio(data.audioStreams);
    if (!bestAudio) {
      throw new Error('No audio format supported by this device');
    }
    return {
      stream_url: bestAudio.url,
      duration: data.duration ?? null,
      title: data.title ?? null,
      container: bestAudio.container,
      codec: bestAudio.codec,
      album: null,
      artists: data.uploader ? [data.uploader] : [],
      album_artists: [],
      upload_date: data.uploadDate ?? null,
    };
  }, 'stream');
};

export const fetchRemotePlaylist = async (
  url: string,
): Promise<YtdlpPlaylistInfo> => {
  const playlistId = /^[\w-]+$/.test(url)
    ? url
    : new URL(url).searchParams.get('list');
  if (!playlistId || !/^[\w-]+$/.test(playlistId)) {
    throw new Error('Invalid YouTube playlist URL');
  }
  return withInstances(async (instance) => {
    const data = await requestJson(
      `${instance}/playlists/${playlistId}`,
      playlistSchema,
    );
    return {
      id: playlistId,
      title: data.name ?? 'Playlist',
      entries: parseItems(data.relatedStreams).map((entry) => ({
        id: entry.id,
        title: entry.title,
        duration: entry.duration,
        thumbnails: entry.thumbnail
          ? [{ url: entry.thumbnail, width: null, height: null }]
          : [],
        channel: entry.channel,
      })),
    };
  }, 'playlist');
};
