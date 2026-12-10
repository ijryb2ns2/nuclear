import type { StreamCandidate, Track } from '@nuclearplayer/model';

import { rememberYtdlpSearchResults } from '../ytdlpSearchMetadata';
import { filterAutomaticYoutubeCandidates } from './youtubeMatching';

const track: Track = {
  title: 'Yellow',
  artists: [{ name: 'Coldplay', roles: ['primary'] }],
  durationMs: 240000,
  source: { provider: 'lastfm', id: 'yellow' },
};
const candidate = (
  title: string,
  id = 'matching-01',
  durationMs = 240000,
): StreamCandidate => ({
  id,
  title,
  durationMs,
  failed: false,
  source: { provider: 'youtube', id },
});

const matches = (title: string, expected = track) =>
  filterAutomaticYoutubeCandidates(expected, [candidate(title)], 'YouTube')
    .length > 0;

describe('strict automatic YouTube matching', () => {
  it('keeps the requested song and ignores promotional labels', () => {
    expect(matches('Coldplay - Yellow (Official Video)')).toBe(true);
    expect(matches('Coldplay - Yellow [Official Audio]')).toBe(true);
  });

  it.each([
    'Coldplay - Paradise',
    'Another Artist - Yellow',
    'Coldplay - Yellow and Paradise Compilation',
    'Coldplay - Yellow (Live)',
    'Coldplay - Yellow (Cover)',
    'Coldplay - Yellow (Remix)',
    'Coldplay - Yellow (Instrumental)',
    'Coldplay - Yellow (Karaoke)',
    'Coldplay - Yellow (Sped Up)',
  ])('rejects a different song or unrequested version: %s', (title) => {
    expect(matches(title)).toBe(false);
  });

  it('does not accept a shared word in a different song title', () => {
    expect(matches('Coldplay - Yellow Moon')).toBe(false);
    expect(matches('Coldplay - Mellow Yellow')).toBe(false);
  });

  it('requires artist evidence, not just the same song title', () => {
    expect(matches('Yellow')).toBe(false);
  });

  it('can use the actual YouTube uploader when the video title omits the artist', () => {
    const id = 'uploader001';
    rememberYtdlpSearchResults([
      {
        id,
        title: 'Yellow',
        channel: 'Coldplay - Topic',
        duration: 240,
        thumbnail: null,
      },
    ]);
    expect(
      filterAutomaticYoutubeCandidates(
        track,
        [candidate('Yellow', id)],
        'YouTube',
      ),
    ).toHaveLength(1);
  });

  it('does not treat a fan or cover channel name as the original artist', () => {
    const id = 'coverchan01';
    rememberYtdlpSearchResults([
      {
        id,
        title: 'Yellow',
        channel: 'Coldplay Covers',
        duration: 240,
        thumbnail: null,
      },
    ]);
    expect(
      filterAutomaticYoutubeCandidates(
        track,
        [candidate('Yellow', id)],
        'YouTube',
      ),
    ).toEqual([]);
  });

  it('does not accept only a featured artist as evidence of the main performer', () => {
    expect(
      matches('Guest Artist - Yellow', {
        ...track,
        artists: [...track.artists, { name: 'Guest Artist', roles: [] }],
      }),
    ).toBe(false);
  });

  it('uses raw search metadata instead of a misleading provider-generated title', () => {
    const id = 'wrongraw001';
    rememberYtdlpSearchResults([
      {
        id,
        title: 'Paradise',
        channel: 'Coldplay',
        duration: 240,
        thumbnail: null,
      },
    ]);
    expect(
      filterAutomaticYoutubeCandidates(
        track,
        [candidate('Coldplay - Yellow', id)],
        'YouTube',
      ),
    ).toEqual([]);
  });

  it('rejects a large duration mismatch', () => {
    expect(
      filterAutomaticYoutubeCandidates(
        track,
        [candidate('Coldplay - Yellow', 'too-long', 600000)],
        'YouTube',
      ),
    ).toEqual([]);
  });

  it('supports case, accents, punctuation and Chinese titles without fuzzy substitution', () => {
    expect(
      matches('Beyonce - Halo (Official Video)', {
        ...track,
        title: 'Halo',
        artists: [{ name: 'Beyoncé', roles: [] }],
      }),
    ).toBe(true);
    const chinese = {
      ...track,
      title: '晴天',
      artists: [{ name: '周杰倫', roles: [] }],
    };
    expect(matches('周杰倫 - 晴天 (Official Video)', chinese)).toBe(true);
    expect(matches('周杰倫 - 晴天以後', chinese)).toBe(false);
    expect(matches('周杰倫 - 晴天 (翻唱)', chinese)).toBe(false);
  });

  it('allows an explicitly requested live version but not a studio replacement', () => {
    expect(
      matches('Coldplay - Yellow (Live)', { ...track, title: 'Yellow (Live)' }),
    ).toBe(true);
    expect(
      matches('Coldplay - Yellow', { ...track, title: 'Yellow (Live)' }),
    ).toBe(false);
  });

  it('keeps a directly selected YouTube video by its exact source ID', () => {
    const direct = {
      ...track,
      source: { provider: 'youtube', id: 'direct00001' },
    };
    expect(
      filterAutomaticYoutubeCandidates(
        direct,
        [candidate('A video title', 'direct00001')],
        'YouTube',
      ),
    ).toHaveLength(1);
    expect(
      filterAutomaticYoutubeCandidates(
        direct,
        [candidate('A video title', 'direct00002')],
        'YouTube',
      ),
    ).toEqual([]);
  });

  it('preserves only an explicitly user-confirmed override', () => {
    const chosen = candidate('A version chosen by the user', 'chosen');
    expect(
      filterAutomaticYoutubeCandidates(track, [chosen], 'YouTube'),
    ).toEqual([]);
    expect(
      filterAutomaticYoutubeCandidates(track, [chosen], 'YouTube', 'chosen'),
    ).toEqual([chosen]);
  });

  it('does not change unrelated streaming providers', () => {
    const other = {
      ...candidate('Provider-owned result'),
      source: { provider: 'local', id: 'file' },
    };
    expect(
      filterAutomaticYoutubeCandidates(track, [other], 'Local files'),
    ).toEqual([other]);
  });
});
