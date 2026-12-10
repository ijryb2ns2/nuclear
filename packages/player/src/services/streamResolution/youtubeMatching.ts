import type { StreamCandidate, Track } from '@nuclearplayer/model';

import { getYtdlpSearchResult } from '../ytdlpSearchMetadata';

const youtubeProvider = /youtube|yt[-_ ]?dlp/i;
const promotional =
  /^(?:official(?: music)?(?: video| audio)?|lyrics?(?: video)?|visualizer|hd|4k)$/i;

const normalize = (value: string) =>
  value
    .replace(/[\[(【]([^\])】]*)[\])】]/g, (original, contents: string) =>
      promotional.test(contents.trim()) ? ' ' : original,
    )
    .replace(
      /\s+(?:official(?: music)? (?:video|audio)|lyric video|lyrics|visualizer)\s*$/i,
      '',
    )
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

const containsPhrase = (value: string, phrase: string) =>
  Boolean(phrase) && ` ${value} `.includes(` ${phrase} `);

const videoId = (value: string) => {
  if (/^[\w-]{11}$/.test(value)) {
    return value;
  }
  try {
    const url = new URL(value);
    if (url.hostname === 'youtu.be') {
      return url.pathname.slice(1);
    }
    if (
      url.hostname === 'youtube.com' ||
      url.hostname.endsWith('.youtube.com')
    ) {
      return (
        url.searchParams.get('v') ??
        url.pathname.match(/^\/(?:shorts|embed)\/([\w-]{11})$/)?.[1]
      );
    }
  } catch {
    return undefined;
  }
  return undefined;
};

export const filterAutomaticYoutubeCandidates = (
  track: Track,
  candidates: StreamCandidate[],
  provider: string,
  confirmedId?: string,
): StreamCandidate[] =>
  candidates.filter((candidate) => {
    const id = videoId(candidate.source.id) ?? videoId(candidate.id);
    const metadata = id ? getYtdlpSearchResult(id) : undefined;
    if (
      !youtubeProvider.test(`${provider} ${candidate.source.provider}`) &&
      !metadata
    ) {
      return true;
    }
    if (candidate.id === confirmedId) {
      return true;
    }
    if (
      id &&
      youtubeProvider.test(track.source.provider) &&
      videoId(track.source.id) === id
    ) {
      return true;
    }

    const expectedTitle = normalize(track.title);
    const title = normalize(metadata?.title ?? candidate.title);
    const channel = normalize(
      (metadata?.channel ?? '').replace(
        /(?:vevo|\s+-\s+topic|\s+official)$/i,
        '',
      ),
    );
    const artists = track.artists
      .map((artist) => normalize(artist.name))
      .filter(Boolean);
    if (!expectedTitle || !artists.length) {
      return false;
    }
    if (!containsPhrase(title, artists[0]) && channel !== artists[0]) {
      return false;
    }

    let songTitle = title;
    if (songTitle !== expectedTitle) {
      songTitle = ` ${songTitle} `;
      for (const artist of artists) {
        songTitle = songTitle.replaceAll(` ${artist} `, ' ');
      }
      songTitle = songTitle.trim();
    }
    if (songTitle !== expectedTitle) {
      return false;
    }

    const durationMs = metadata?.duration
      ? metadata.duration * 1000
      : candidate.durationMs;
    if (
      track.durationMs &&
      durationMs &&
      Math.abs(track.durationMs - durationMs) >
        Math.max(10000, track.durationMs * 0.05)
    ) {
      return false;
    }
    return true;
  });
