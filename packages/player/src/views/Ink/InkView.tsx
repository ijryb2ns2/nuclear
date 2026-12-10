import { CopyIcon, PlayIcon, ShuffleIcon } from 'lucide-react';
import { FC, useState } from 'react';
import { toast } from 'sonner';

import type { Track } from '@nuclearplayer/model';

import { playbackManager } from '../../services/playback';

interface InkTrackItem {
  id: string;
  num: string;
  title: string;
  artist: string;
  duration: string;
  durationSec: number;
  coverBg: string;
}

const INK_TRACKS: InkTrackItem[] = [
  {
    id: '1',
    num: '01',
    title: 'YOU COULD HAVE IT',
    artist: 'HORSE VISION',
    duration: '2:48',
    durationSec: 168,
    coverBg: '#e2e8f0',
  },
  {
    id: '2',
    num: '02',
    title: 'SHUT UP!',
    artist: 'EILISH CONSTANCE',
    duration: '3:23',
    durationSec: 203,
    coverBg: '#86efac',
  },
  {
    id: '3',
    num: '03',
    title: 'OUT OF MY BAG',
    artist: 'TV STAR',
    duration: '4:24',
    durationSec: 264,
    coverBg: '#93c5fd',
  },
  {
    id: '4',
    num: '04',
    title: 'THE UGLIEST GIRL ON THE BE...',
    artist: 'VICTORYLAND',
    duration: '2:27',
    durationSec: 147,
    coverBg: '#fed7aa',
  },
  {
    id: '5',
    num: '05',
    title: 'GRACE TALK',
    artist: 'VICTORYLAND',
    duration: '3:15',
    durationSec: 195,
    coverBg: '#fbcfe8',
  },
  {
    id: '6',
    num: '06',
    title: 'MANMADE MANMAID',
    artist: 'THE SOUND CHALK MAKES',
    duration: '2:41',
    durationSec: 161,
    coverBg: '#f8fafc',
  },
  {
    id: '7',
    num: '07',
    title: 'CSM FOR BULLSHIT',
    artist: 'THE SOUND CHALK MAKES',
    duration: '1:43',
    durationSec: 103,
    coverBg: '#c7d2fe',
  },
  {
    id: '8',
    num: '08',
    title: "MARIE'S MOON",
    artist: 'HANS WILLIAMS',
    duration: '5:02',
    durationSec: 302,
    coverBg: '#fef08a',
  },
  {
    id: '9',
    num: '09',
    title: 'COLTRANE',
    artist: 'TUTANKHAMUN',
    duration: '4:13',
    durationSec: 253,
    coverBg: '#f97316',
  },
  {
    id: '10',
    num: '10',
    title: 'SOMETIMES I RUSH',
    artist: 'TUTANKHAMUN',
    duration: '3:30',
    durationSec: 210,
    coverBg: '#fdba74',
  },
  {
    id: '11',
    num: '11',
    title: 'SIDE OF THE ROAD',
    artist: 'TARANTULA',
    duration: '2:34',
    durationSec: 154,
    coverBg: '#64748b',
  },
  {
    id: '12',
    num: '12',
    title: 'ALRIGHT OK',
    artist: 'THE SEWING CLUB',
    duration: '3:07',
    durationSec: 187,
    coverBg: '#f43f5e',
  },
  {
    id: '13',
    num: '13',
    title: 'JAVELINA',
    artist: 'TWISTED TEENS',
    duration: '2:50',
    durationSec: 170,
    coverBg: '#38bdf8',
  },
  {
    id: '14',
    num: '14',
    title: 'PANTHÈRE',
    artist: 'B77',
    duration: '4:10',
    durationSec: 250,
    coverBg: '#a855f7',
  },
  {
    id: '15',
    num: '15',
    title: 'NEON SKYLINE',
    artist: 'ANDY SHAUF',
    duration: '3:38',
    durationSec: 218,
    coverBg: '#4ade80',
  },
];

const toTrackModel = (item: InkTrackItem): Track => ({
  title: item.title,
  artists: [{ name: item.artist, roles: [] }],
  durationMs: item.durationSec * 1000,
  source: { provider: 'ink-weekly', id: item.id },
});

export const InkView: FC = () => {
  const [copied, setCopied] = useState(false);

  const playAll = () => {
    const tracks = INK_TRACKS.map(toTrackModel);
    playbackManager.playTracks(tracks);
    toast.success('Playing INK Weekly Vol 4');
  };

  const shufflePlay = () => {
    const shuffled = [...INK_TRACKS]
      .sort(() => Math.random() - 0.5)
      .map(toTrackModel);
    playbackManager.playTracks(shuffled);
    toast.success('Shuffle playing INK Weekly Vol 4');
  };

  const playSingle = (item: InkTrackItem) => {
    const track = toTrackModel(item);
    playbackManager.playTracks([track]);
    toast.info(`Playing: ${item.title}`);
  };

  const copyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    toast.success('Copied link to clipboard');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto bg-black p-4 font-mono text-white select-none md:p-8">
      {/* Top Editorial Bar */}
      <div className="flex items-center justify-between border-b border-neutral-800 pb-3 text-xs tracking-wider text-neutral-400">
        <div>NO. 46 THURSDAY 10 DECEMBER</div>
        <div className="hidden text-[11px] text-neutral-500 uppercase sm:block">
          4 CRITICS AGREE ON STARS REVENGE'S STAR'S REVENGE II.
        </div>
      </div>

      {/* Hero Section */}
      <div className="grid grid-cols-1 items-center gap-8 py-6 md:grid-cols-[200px_1fr]">
        {/* Mosaic Pixel Art Cover */}
        <div className="mx-auto grid h-48 w-48 grid-cols-12 grid-rows-12 gap-0.5 border-2 border-neutral-800 bg-neutral-950 p-1 shadow-2xl md:mx-0">
          {Array.from({ length: 144 }).map((_, i) => {
            const row = Math.floor(i / 12);
            const col = i % 12;
            const isLight = (row < 6 && col < 6) || (row >= 6 && col >= 6);
            const shades = [
              '#ffffff',
              '#e2e8f0',
              '#cbd5e1',
              '#94a3b8',
              '#64748b',
              '#475569',
              '#334155',
              '#1e293b',
              '#0f172a',
            ];
            const color = isLight ? shades[i % 4] : shades[4 + (i % 5)];
            return (
              <div
                key={i}
                style={{ backgroundColor: color }}
                className="h-full w-full"
              />
            );
          })}
        </div>

        {/* Right Info & Actions */}
        <div className="flex flex-col justify-center">
          <div className="text-xs font-bold tracking-widest text-neutral-400 uppercase">
            INK WEEKLY{' '}
            <span className="mx-2 text-neutral-600">
              VOL 4 • 9 DECEMBER • THIS WEEK
            </span>
          </div>

          <h1 className="my-2 text-5xl font-black tracking-tighter text-white uppercase md:text-7xl">
            VOL 4
          </h1>

          <p className="max-w-xl text-xs tracking-wider text-neutral-400 uppercase">
            WHAT WE'RE LISTENING TO AT INK, CURATED WEEKLY BY REAL PEOPLE.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-4">
            <button
              onClick={playAll}
              className="flex cursor-pointer items-center gap-2 bg-white px-4 py-2 text-xs font-extrabold tracking-wider text-black uppercase transition-colors hover:bg-neutral-200"
            >
              <PlayIcon size={14} className="fill-black" />
              PLAY THE WEEK
            </button>
            <button
              onClick={shufflePlay}
              className="flex cursor-pointer items-center gap-1.5 text-xs font-bold tracking-wider text-neutral-300 uppercase transition-colors hover:text-white"
            >
              <ShuffleIcon size={14} />
              SHUFFLE
            </button>
            <span className="text-neutral-600">|</span>
            <button
              onClick={copyLink}
              className="flex cursor-pointer items-center gap-1.5 text-xs font-bold tracking-wider text-neutral-300 uppercase transition-colors hover:text-white"
            >
              <CopyIcon size={14} />
              {copied ? 'COPIED' : 'COPY LINK'}
            </button>
            <span className="ml-auto text-xs text-neutral-500">
              15 SONGS • 49 MIN
            </span>
          </div>
        </div>
      </div>

      {/* Giant Ticker Marquee */}
      <div className="relative my-4 w-full overflow-hidden border-y border-neutral-800 bg-neutral-950 py-3">
        <div className="animate-marquee inline-block whitespace-nowrap">
          <span className="mr-8 text-3xl font-black tracking-tight text-white/90 uppercase md:text-5xl">
            RYLAND • THE SOUND CHALK MAKES • THE • INK WEEKLY • VOL 4 •
            VICTORYLAND •
          </span>
        </div>
      </div>

      {/* 3-Column Tracklist */}
      <div className="grid flex-1 grid-cols-1 gap-6 py-4 md:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((colIndex) => {
          const colTracks = INK_TRACKS.slice(colIndex * 5, colIndex * 5 + 5);
          return (
            <div key={colIndex} className="space-y-4">
              {colTracks.map((item) => (
                <div
                  key={item.id}
                  onClick={() => playSingle(item)}
                  className="group flex cursor-pointer items-center justify-between gap-3 rounded border border-transparent p-2 transition-all hover:border-neutral-800 hover:bg-neutral-900/60"
                >
                  <span className="w-5 text-xs font-bold text-neutral-500">
                    {item.num}
                  </span>
                  <div
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm text-[10px] font-bold text-black shadow"
                    style={{ backgroundColor: item.coverBg }}
                  >
                    ♪
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-bold tracking-tight text-white uppercase transition-colors group-hover:text-orange-400">
                      {item.title}
                    </div>
                    <div className="truncate text-[10px] text-neutral-500 uppercase">
                      {item.artist}
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-xs text-neutral-500">
                    {item.duration}
                  </span>
                </div>
              ))}
            </div>
          );
        })}
      </div>

      {/* Bottom Status Ticker */}
      <div className="flex items-center justify-between border-t border-neutral-900 pt-3 text-[11px] text-neutral-500">
        <div>1:40</div>
        <div className="flex items-center gap-2">
          <span className="text-orange-500">■■■■ 126 BPM</span>
          <span>•</span>
          <span className="rounded bg-neutral-900 px-1 py-0.5 text-neutral-300">
            11A
          </span>
        </div>
        <div>-2:56</div>
      </div>
    </div>
  );
};
