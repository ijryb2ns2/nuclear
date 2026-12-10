import { Maximize2Icon, Minimize2Icon, RadioIcon } from 'lucide-react';
import { FC, useState } from 'react';

import {
  formatArtistNames,
  type LineSyncedLyrics,
  type QueueItem,
} from '@nuclearplayer/model';

import { usePlaybackPositionMs } from '../../../hooks/usePlaybackPositionMs';
import { playbackManager } from '../../../services/playback';
import { useQueueStore } from '../../../stores/queue/queueStore';
import { useSoundStore } from '../../../stores/soundStore';

type BrutalistLyricsViewProps = {
  currentItem: QueueItem | undefined;
  lyrics?: LineSyncedLyrics;
  offsetMs?: number;
  onToggleMode?: () => void;
};

const formatTime = (seconds: number): string => {
  const s = Math.floor(Math.max(0, seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
};

export const BrutalistLyricsView: FC<BrutalistLyricsViewProps> = ({
  currentItem,
  lyrics,
  offsetMs = 0,
  onToggleMode,
}) => {
  const [activeTab, setActiveTab] = useState<
    'RECORD' | 'LYRICS' | 'UP NEXT' | 'NOTES'
  >('LYRICS');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const seek = useSoundStore((state) => state.seek);
  const duration = useSoundStore((state) => state.duration);
  const isPlaying = useSoundStore((state) => state.status === 'playing');
  const seekTo = useSoundStore((state) => state.seekTo);
  const queueItems = useQueueStore((state) => state.items);

  const positionMs = usePlaybackPositionMs(seek, isPlaying);
  const currentPos = positionMs - offsetMs;

  const track = currentItem?.track;
  const title = track?.title ?? 'NO TRACK SELECTED';
  const artist = track ? formatArtistNames(track.artists) : 'UNKNOWN ARTIST';
  const coverUrl = track?.artwork?.items?.[0]?.url;

  // Flatten synced lines
  const lines =
    lyrics?.sections?.flatMap((section) =>
      section.lines.map((l) => ({
        startMs: l.startMs,
        text: l.segments.map((s) => s.text).join(''),
      })),
    ) ?? [];

  const currentLineIndex = lines.findIndex((line, index) => {
    const nextLine = lines[index + 1];
    if (nextLine) {
      return currentPos >= line.startMs && currentPos < nextLine.startMs;
    }
    return currentPos >= line.startMs;
  });

  const activeIndex = currentLineIndex !== -1 ? currentLineIndex : 0;
  const prevLine = lines[activeIndex - 1];
  const activeLine = lines[activeIndex];
  const nextLines = lines.slice(activeIndex + 1, activeIndex + 7);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-black p-4 font-mono text-white select-none md:p-6">
      {/* Top Status Bar */}
      <div className="flex items-center justify-between border-b border-neutral-800 pb-3 text-xs tracking-widest text-neutral-400">
        <div className="w-16">{formatTime(seek)}</div>
        <div className="flex items-center gap-4 text-center">
          <span className="font-bold text-neutral-200">OPUS 136</span>
          <span className="text-orange-500">■■■■ 126 BPM</span>
          <span className="rounded bg-neutral-800 px-1.5 py-0.5 text-neutral-300">
            11A
          </span>
        </div>
        <div className="flex items-center gap-4">
          <span>-{formatTime(Math.max(0, duration - seek))}</span>
          <button
            onClick={toggleFullscreen}
            className="cursor-pointer transition-colors hover:text-white"
            title="Toggle Fullscreen"
          >
            {isFullscreen ? (
              <Minimize2Icon size={16} />
            ) : (
              <Maximize2Icon size={16} />
            )}
          </button>
          {onToggleMode && (
            <button
              onClick={onToggleMode}
              className="cursor-pointer rounded border border-neutral-700 bg-neutral-900 px-2 py-0.5 text-[10px] text-neutral-300 hover:border-neutral-500 hover:text-white"
            >
              CLASSIC VIEW
            </button>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="grid flex-1 grid-cols-1 items-center gap-8 overflow-hidden py-6 md:grid-cols-[auto_1fr]">
        {/* Left Column: Album Art with Halftone Frame */}
        <div className="relative mx-auto flex items-center justify-center">
          <div
            className="relative h-64 w-64 p-3 md:h-80 md:w-80"
            style={{
              backgroundImage:
                'radial-gradient(circle, #ea580c 2px, transparent 2px)',
              backgroundSize: '10px 10px',
            }}
          >
            <div className="relative h-full w-full overflow-hidden rounded bg-neutral-900 shadow-2xl">
              {coverUrl ? (
                <img
                  src={coverUrl}
                  alt={title}
                  className="h-full w-full object-cover shadow-inner transition-transform duration-700 hover:scale-105"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-neutral-900 text-neutral-600">
                  <RadioIcon size={48} />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Title, Artist, Tabs, Synced Lyrics */}
        <div className="flex h-full flex-col justify-between overflow-hidden">
          {/* Header Info */}
          <div>
            <div className="flex items-baseline justify-between gap-4">
              <h1 className="truncate text-2xl font-extrabold tracking-tight text-white uppercase md:text-4xl">
                {title} <span className="text-neutral-500">♥</span>
              </h1>
            </div>
            <h2 className="mt-1 text-sm font-semibold tracking-wider text-neutral-400 uppercase md:text-base">
              {artist}
            </h2>

            {/* Submenu Tabs */}
            <div className="mt-4 flex flex-wrap items-center justify-between border-b border-neutral-900 pb-2 text-[11px] font-bold tracking-wider text-neutral-500">
              <div className="flex gap-4">
                {(['RECORD', 'LYRICS', 'UP NEXT', 'NOTES'] as const).map(
                  (tab) => (
                    <button
                      key={tab}
                      onClick={() => setActiveTab(tab)}
                      className={`cursor-pointer transition-colors ${
                        activeTab === tab
                          ? 'border-b-2 border-white pb-1 text-white'
                          : 'hover:text-neutral-300'
                      }`}
                    >
                      {tab}
                    </button>
                  ),
                )}
              </div>
              <div className="flex gap-4 text-neutral-600">
                <button
                  onClick={() => playbackManager.toggle()}
                  className="cursor-pointer hover:text-neutral-300"
                >
                  PLAYLIST
                </button>
                <button className="cursor-pointer hover:text-neutral-300">
                  SLEEP
                </button>
                <button
                  onClick={() => useSoundStore.getState().stop()}
                  className="cursor-pointer text-red-500/80 hover:text-neutral-300"
                >
                  STOP
                </button>
              </div>
            </div>
          </div>

          {/* Dynamic Content: Lyrics / Up Next */}
          <div className="my-4 flex flex-1 flex-col justify-center overflow-hidden">
            {activeTab === 'LYRICS' && (
              <div className="space-y-4">
                {/* Previous Line */}
                {prevLine && (
                  <p
                    onClick={() => seekTo(prevLine.startMs / 1000)}
                    className="line-clamp-1 cursor-pointer text-base font-bold text-neutral-600 uppercase transition-colors hover:text-neutral-400 md:text-lg"
                  >
                    {prevLine.text}
                  </p>
                )}

                {/* Active Line (Giant Bold Typography) */}
                <p className="text-3xl leading-tight font-black tracking-tight text-white uppercase drop-shadow-md md:text-5xl">
                  {activeLine?.text ||
                    (lines.length > 0
                      ? lines[0]?.text
                      : 'INSTRUMENTAL / NO LYRICS')}
                </p>

                {/* Upcoming Lines */}
                <div className="space-y-2 pt-2">
                  {nextLines.map((line, idx) => (
                    <p
                      key={idx}
                      onClick={() => seekTo(line.startMs / 1000)}
                      className="line-clamp-1 cursor-pointer text-sm font-bold text-neutral-600 uppercase transition-colors hover:text-neutral-400 md:text-base"
                    >
                      {line.text}
                    </p>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'UP NEXT' && (
              <div className="max-h-60 space-y-2 overflow-y-auto pr-2">
                {queueItems.slice(0, 8).map((item, idx) => (
                  <div
                    key={item.id}
                    onClick={() => useQueueStore.getState().goToId(item.id)}
                    className="flex cursor-pointer items-center justify-between border-b border-neutral-900 py-1.5 text-xs hover:text-orange-400"
                  >
                    <span className="w-6 font-bold text-neutral-500">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="flex-1 truncate px-2 font-bold">
                      {item.track.title}
                    </span>
                    <span className="truncate text-neutral-500">
                      {formatArtistNames(item.track.artists)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Giant Running Marquee Ticker */}
      <div className="relative w-full overflow-hidden border-t border-neutral-900 pt-2 pb-1">
        <div className="animate-marquee inline-block whitespace-nowrap">
          <span className="mr-8 text-4xl font-black tracking-tighter text-white/90 uppercase md:text-7xl">
            {artist} • {title} • {artist} • {title} • {artist} • {title}
          </span>
        </div>
      </div>
    </div>
  );
};
