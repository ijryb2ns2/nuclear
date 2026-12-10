import { formatArtistNames } from '@nuclearplayer/model';

import { useQueueStore } from '../stores/queue/queueStore';
import { useSoundStore } from '../stores/soundStore';
import { Logger } from './logger';

export const initMediaSessionHandler = (): (() => void) | undefined => {
  if (typeof window === 'undefined' || !('mediaSession' in navigator)) {
    return undefined;
  }

  const { mediaSession } = navigator;

  try {
    mediaSession.setActionHandler('play', () => {
      useSoundStore.getState().play();
    });

    mediaSession.setActionHandler('pause', () => {
      useSoundStore.getState().pause();
    });

    mediaSession.setActionHandler('previoustrack', () => {
      useQueueStore.getState().goToPrevious();
    });

    mediaSession.setActionHandler('nexttrack', () => {
      useQueueStore.getState().goToNext();
    });

    mediaSession.setActionHandler('seekto', (details) => {
      if (details.seekTime != null) {
        useSoundStore.getState().seekTo(details.seekTime);
      }
    });
  } catch (error) {
    Logger.playback.warn(
      `Failed to set mediaSession action handlers: ${error}`,
    );
  }

  let previousItemId: string | undefined;

  const unsubscribeQueue = useQueueStore.subscribe((state) => {
    const currentItem = state.getCurrentItem();
    if (!currentItem) {
      mediaSession.metadata = null;
      previousItemId = undefined;
      return;
    }

    if (currentItem.id !== previousItemId) {
      previousItemId = currentItem.id;
      const { track } = currentItem;
      const artwork =
        track.artwork?.items?.map((item) => ({
          src: item.url,
          sizes:
            item.width && item.height
              ? `${item.width}x${item.height}`
              : undefined,
        })) ?? [];

      mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: formatArtistNames(track.artists),
        album: track.album?.title,
        artwork,
      });
    }
  });

  const unsubscribeSound = useSoundStore.subscribe((state) => {
    const playbackState =
      state.status === 'playing'
        ? 'playing'
        : state.status === 'paused'
          ? 'paused'
          : 'none';

    mediaSession.playbackState = playbackState;

    if ('setPositionState' in mediaSession && state.duration > 0) {
      try {
        mediaSession.setPositionState({
          duration: Math.max(state.duration, 0),
          playbackRate: 1,
          position: Math.min(Math.max(state.seek, 0), state.duration),
        });
      } catch {
        // May fail if seek is out of range during track transitions
      }
    }
  });

  return () => {
    unsubscribeQueue();
    unsubscribeSound();
  };
};
