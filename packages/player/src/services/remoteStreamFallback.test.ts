import { invoke } from '@tauri-apps/api/core';

import { getSetting } from '../stores/settingsStore';
import {
  fetchRemotePlaylist,
  fetchRemoteSearch,
  fetchRemoteStream,
} from './remoteStreamFallback';
import { ytdlpHost } from './ytdlpHost';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));
vi.mock('../stores/settingsStore', () => ({ getSetting: vi.fn() }));

const VIDEO_ID = 'abcdefghijk';
const searchItem = {
  url: `/watch?v=${VIDEO_ID}`,
  title: 'Artist - Song',
  duration: 180,
};
const response = (body: unknown, status = 200) => ({
  status,
  headers: {},
  body: JSON.stringify(body),
});

type NativeRequest = { request: { url: string; timeout_ms: number } };

const respondWith = (handler: (url: URL) => ReturnType<typeof response>) => {
  vi.mocked(invoke).mockImplementation(async (_command, args) =>
    handler(new URL((args as NativeRequest).request.url)),
  );
};

describe('remote YouTube fallback', () => {
  beforeEach(() => {
    vi.mocked(getSetting).mockReturnValue('');
    vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockImplementation(
      (mime) => (mime.includes('audio/mp4') ? 'probably' : ''),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('keeps successful local yt-dlp searches local', async () => {
    const local = [
      {
        id: VIDEO_ID,
        title: 'Song',
        duration: 180,
        channel: null,
        thumbnail: null,
      },
    ];
    vi.mocked(invoke).mockResolvedValue(local);
    await expect(ytdlpHost.search('Song')).resolves.toEqual(local);
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith('ytdlp_search', {
      query: 'Song',
      maxResults: 10,
    });
  });

  it.each([false, true])(
    'uses remote search when native yt-dlp is empty or unavailable (%s)',
    async (unavailable) => {
      vi.mocked(invoke).mockImplementation(async (command) => {
        if (command === 'ytdlp_search') {
          if (unavailable) {
            throw new Error('yt-dlp subprocess is not supported on mobile');
          }
          return [];
        }
        return response({ items: [searchItem] });
      });
      await expect(ytdlpHost.search('Song')).resolves.toEqual([
        expect.objectContaining({ id: VIDEO_ID }),
      ]);
    },
  );

  it('searches regular videos when music search is empty', async () => {
    respondWith((url) =>
      response({
        items: url.searchParams.get('filter') === 'videos' ? [searchItem] : [],
      }),
    );

    await expect(fetchRemoteSearch('Artist Song')).resolves.toEqual([
      {
        id: VIDEO_ID,
        title: searchItem.title,
        duration: 180,
        thumbnail: null,
        channel: null,
      },
    ]);
    expect(invoke).toHaveBeenCalledWith('http_fetch', {
      request: expect.objectContaining({ method: 'GET', timeout_ms: 6000 }),
    });
  });

  it('does not stop when the first instance returns an empty result', async () => {
    respondWith((url) =>
      response({
        items: url.hostname === 'pipedapi.kavin.rocks' ? [] : [searchItem],
      }),
    );
    await expect(fetchRemoteSearch('Song')).resolves.toHaveLength(1);
  });

  it('ignores malformed entries and non-video results and applies the result limit', async () => {
    respondWith(() =>
      response({
        items: [
          { title: 'Invalid', url: 'https://example.com/watch?v=abcdefghijk' },
          { title: 'Channel', url: '/channel/abcdefghijk' },
          { url: '/watch?v=abcdefghijk' },
          searchItem,
          { ...searchItem, url: '/watch?v=lmnopqrstuv' },
        ],
      }),
    );
    await expect(fetchRemoteSearch('Song', 1)).resolves.toEqual([
      expect.objectContaining({ id: VIDEO_ID }),
    ]);
  });

  it('reports service failure instead of pretending there are no songs', async () => {
    respondWith(() => response({ error: 'Unavailable' }, 503));
    await expect(fetchRemoteSearch('Song')).rejects.toThrow(
      'Remote YouTube search unavailable',
    );
  });

  it('returns no matches only when a service actually answered with no matches', async () => {
    respondWith(() => response({ items: [] }));
    await expect(fetchRemoteSearch('Song')).resolves.toEqual([]);
  });

  it('moves past an instance that never responds', async () => {
    vi.useFakeTimers();
    vi.mocked(invoke).mockImplementation(async (_command, args) => {
      const url = new URL((args as NativeRequest).request.url);
      if (url.hostname === 'pipedapi.kavin.rocks') {
        return new Promise(() => {});
      }
      return response({ items: [searchItem] });
    });
    await expect(fetchRemoteSearch('Song')).resolves.toHaveLength(1);
    await vi.runAllTimersAsync();
  });

  it('bounds the wait when every instance hangs', async () => {
    vi.useFakeTimers();
    vi.mocked(invoke).mockImplementation(() => new Promise(() => {}));
    const result = expect(fetchRemoteSearch('Song')).rejects.toThrow(
      'Remote YouTube search unavailable',
    );
    await vi.runAllTimersAsync();
    await result;
  });

  it('uses a configured Piped API before public instances', async () => {
    vi.mocked(getSetting).mockReturnValue('https://resolver.example/api/');
    respondWith(() => response({ items: [searchItem] }));
    await fetchRemoteSearch('Song');
    expect(invoke).toHaveBeenCalledWith('http_fetch', {
      request: expect.objectContaining({
        url: 'https://resolver.example/api/search?q=Song&filter=music_songs',
      }),
    });
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it('falls back to public instances when the configured API fails', async () => {
    vi.mocked(getSetting).mockReturnValue('https://resolver.example');
    respondWith((url) =>
      url.hostname === 'resolver.example'
        ? response({}, 503)
        : response({ items: [searchItem] }),
    );
    await expect(fetchRemoteSearch('Song')).resolves.toHaveLength(1);
  });

  it('selects AAC instead of blindly taking the last audio stream', async () => {
    respondWith(() =>
      response({
        title: 'Song',
        duration: 180,
        audioStreams: [
          {
            url: 'https://media.example/aac',
            mimeType: 'audio/mp4',
            codec: 'mp4a.40.2',
            bitrate: 128000,
          },
          {
            url: 'https://media.example/opus',
            mimeType: 'audio/webm',
            codec: 'opus',
            bitrate: 160000,
          },
        ],
      }),
    );
    await expect(
      fetchRemoteStream(`https://youtu.be/${VIDEO_ID}?t=5`),
    ).resolves.toMatchObject({
      stream_url: 'https://media.example/aac',
      container: 'm4a',
      codec: 'mp4a.40.2',
    });
  });

  it('tries another instance when one offers only unsupported audio', async () => {
    respondWith((url) =>
      response({
        audioStreams: [
          url.hostname === 'pipedapi.kavin.rocks'
            ? {
                url: 'https://media.example/opus',
                mimeType: 'audio/webm',
                codec: 'opus',
              }
            : {
                url: 'https://media.example/aac',
                container: 'M4A',
                codec: 'mp4a.40.2',
              },
        ],
      }),
    );
    await expect(fetchRemoteStream(VIDEO_ID)).resolves.toMatchObject({
      stream_url: 'https://media.example/aac',
      container: 'm4a',
    });
  });

  it('rejects invalid video input without making a request', async () => {
    await expect(
      fetchRemoteStream('https://evil.example/watch?v=abcdefghijk'),
    ).rejects.toThrow('Invalid YouTube video');
    expect(invoke).not.toHaveBeenCalled();
  });

  it('rejects invalid audio URLs and reports unavailable streams', async () => {
    respondWith(() =>
      response({
        audioStreams: [
          { url: 'javascript:alert(1)', container: 'm4a', codec: 'mp4a.40.2' },
        ],
      }),
    );
    await expect(fetchRemoteStream(VIDEO_ID)).rejects.toThrow(
      'Remote YouTube stream unavailable',
    );
  });

  it('parses playlist links and skips malformed entries', async () => {
    respondWith(() =>
      response({
        name: 'My playlist',
        relatedStreams: [searchItem, { url: '/channel/no' }],
      }),
    );
    await expect(
      fetchRemotePlaylist('https://youtube.com/playlist?list=PL_123&index=2'),
    ).resolves.toMatchObject({
      id: 'PL_123',
      title: 'My playlist',
      entries: [expect.objectContaining({ id: VIDEO_ID })],
    });
  });
});
