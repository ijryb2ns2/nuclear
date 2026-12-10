import { invoke } from '@tauri-apps/api/core';

import type {
  YtdlpHost,
  YtdlpPlaylistInfo,
  YtdlpSearchResult,
  YtdlpStreamInfo,
} from '@nuclearplayer/plugin-sdk';

import {
  fetchRemotePlaylist,
  fetchRemoteSearch,
  fetchRemoteStream,
} from './remoteStreamFallback';
import { rememberYtdlpSearchResults } from './ytdlpSearchMetadata';

const remoteSearch = async (query: string, maxResults: number) =>
  rememberYtdlpSearchResults(await fetchRemoteSearch(query, maxResults));

export const ytdlpHost: YtdlpHost = {
  search: async (
    query: string,
    maxResults?: number,
  ): Promise<YtdlpSearchResult[]> => {
    try {
      const results = await invoke<YtdlpSearchResult[]>('ytdlp_search', {
        query,
        maxResults: maxResults ?? 10,
      });
      if (results.length) {
        return rememberYtdlpSearchResults(results);
      }
    } catch {
      return remoteSearch(query, maxResults ?? 10);
    }
    return remoteSearch(query, maxResults ?? 10);
  },

  getStream: async (url: string): Promise<YtdlpStreamInfo> => {
    try {
      return await invoke<YtdlpStreamInfo>('ytdlp_get_stream', { url });
    } catch {
      return fetchRemoteStream(url);
    }
  },

  getPlaylist: async (url: string): Promise<YtdlpPlaylistInfo> => {
    try {
      return await invoke<YtdlpPlaylistInfo>('ytdlp_get_playlist', { url });
    } catch {
      return fetchRemotePlaylist(url);
    }
  },
};
