import type { YtdlpSearchResult } from '@nuclearplayer/plugin-sdk';

const resultsById = new Map<string, YtdlpSearchResult>();

export const rememberYtdlpSearchResults = (results: YtdlpSearchResult[]) => {
  for (const result of results) {
    resultsById.delete(result.id);
    resultsById.set(result.id, { ...result });
  }
  while (resultsById.size > 1000) {
    resultsById.delete(resultsById.keys().next().value!);
  }
  return results;
};

export const getYtdlpSearchResult = (id: string) => resultsById.get(id);
