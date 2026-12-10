import without from 'lodash-es/without';

import type { StreamCandidate, Track } from '@nuclearplayer/model';
import type { StreamingProvider } from '@nuclearplayer/plugin-sdk';

import { providersHost } from '../providersHost';
import { isStreamExpired, streamingHost } from '../streamingHost';
import { streamVerification } from '../streamVerification';
import { filterAutomaticYoutubeCandidates } from './youtubeMatching';

export const candidatesForTrack = async (
  track: Track,
): Promise<StreamCandidate[] | undefined> => {
  const active = providersHost.getActive('streaming');
  const descriptor = providersHost.get<StreamingProvider>(active, 'streaming');
  const provider = `${active ?? ''} ${descriptor?.name ?? ''}`;
  const cached = filterAutomaticYoutubeCandidates(
    track,
    track.streamCandidates ?? [],
    provider,
  );
  if (cached.length && !cached.some(isStreamExpired)) {
    return cached;
  }
  const [result, verifiedStream] = await Promise.all([
    streamingHost.resolveCandidatesForTrack(track),
    streamVerification.getVerifiedStream(track),
  ]);

  if (!result.success) {
    return undefined;
  }

  if (!verifiedStream) {
    return filterAutomaticYoutubeCandidates(track, result.candidates, provider);
  }

  const verified = result.candidates.find(
    (candidate) => candidate.id === verifiedStream.streamId,
  ) ?? {
    id: verifiedStream.streamId,
    title: track.title,
    failed: false,
    source: {
      provider: providersHost.getActive('streaming')!,
      id: verifiedStream.streamId,
    },
  };

  return filterAutomaticYoutubeCandidates(
    track,
    [verified, ...without(result.candidates, verified)],
    provider,
    verifiedStream.status === 'verifiedByUser'
      ? verifiedStream.streamId
      : undefined,
  );
};
