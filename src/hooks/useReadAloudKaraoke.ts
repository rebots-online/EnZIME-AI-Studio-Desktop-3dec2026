import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  KokoroAudioChunk,
  KokoroEngineStatus,
  kokoroTts,
} from '../lib/kokoroClient';
import { ArticleBlock } from '../types/enzime';

export interface KaraokeToken {
  text: string;
  start: number;
  end: number;
  isWord: boolean;
  wordIdx: number;
}

export function tokenizeForKaraoke(text: string): KaraokeToken[] {
  const tokens: KaraokeToken[] = [];
  const regex = /(\S+|\s+)/g;
  let match: RegExpExecArray | null;
  let wordCounter = 0;

  while ((match = regex.exec(text)) !== null) {
    const piece = match[0];
    const isWord = /\S/.test(piece);
    tokens.push({
      text: piece,
      start: match.index,
      end: match.index + piece.length,
      isWord,
      wordIdx: isWord ? wordCounter++ : -1,
    });
  }
  return tokens;
}

/**
 * Relative speaking duration weight for each word token so the glowing karaoke
 * beam tracks natural Kokoro-82M prosody and punctuation pauses accurately.
 */
function estimateWordWeight(word: string): number {
  const cleanLen = word.replace(/[^a-zA-Z0-9]/g, '').length;
  const base = Math.max(2.2, Math.min(14, cleanLen + 1.4));
  let pause = 0;
  if (/[.!?]["')\]]*$/.test(word)) pause = 4.2;
  else if (/[,;:—–-]["')\]]*$/.test(word)) pause = 2.0;
  return base + pause;
}

function buildCumulativeWordFractions(words: KaraokeToken[]): number[] {
  if (words.length === 0) return [];
  const weights = words.map((w) => estimateWordWeight(w.text));
  const total = weights.reduce((acc, w) => acc + w, 0) || 1;
  let running = 0;
  return weights.map((w) => {
    running += w;
    return running / total;
  });
}

export interface UseReadAloudOptions {
  articleId: string;
  blocks: ArticleBlock[];
  kokoroVoice: string;
  rate: number;
  volume: number;
  continuous: boolean;
  onArticleFinished?: () => void;
}

export interface ReadAloudState {
  isPlaying: boolean;
  isPaused: boolean;
  isSynthesizing: boolean;
  activeBlockIndex: number;
  activeBlockId: string | null;
  activeWordIndex: number;
  totalWordsInBlock: number;
  kokoroStatus: KokoroEngineStatus;
  audioError: string | null;
  startFromBlock: (blockIndex?: number, wordIndex?: number) => void;
  togglePlayPause: () => void;
  stop: () => void;
  prevBlock: () => void;
  nextBlock: () => void;
}

interface ActivePlayback {
  blockIdx: number;
  startWordIdx: number;
  buffer: AudioBuffer;
  wordEndFractions: number[];
  source: AudioBufferSourceNode | null;
  gain: GainNode | null;
  startedAtCtxTime: number;
  baseOffsetSec: number;
  pausedOffsetSec: number;
}

export function useReadAloudKaraoke({
  articleId,
  blocks,
  kokoroVoice,
  rate,
  volume,
  continuous,
  onArticleFinished,
}: UseReadAloudOptions): ReadAloudState {
  const [kokoroStatus, setKokoroStatus] = useState<KokoroEngineStatus>(() =>
    kokoroTts.getStatus()
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [activeBlockIndex, setActiveBlockIndex] = useState<number>(-1);
  const [activeWordIndex, setActiveWordIndex] = useState<number>(-1);
  const [audioError, setAudioError] = useState<string | null>(null);

  const sessionIdRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const playbackRef = useRef<ActivePlayback | null>(null);
  const prefetchCacheRef = useRef<Map<string, Promise<KokoroAudioChunk>>>(new Map());

  const voiceRef = useRef(kokoroVoice);
  const rateRef = useRef(rate);
  const volumeRef = useRef(volume);
  const continuousRef = useRef(continuous);
  const blocksRef = useRef(blocks);
  const articleIdRef = useRef(articleId);
  const onArticleFinishedRef = useRef(onArticleFinished);

  voiceRef.current = kokoroVoice || 'af_heart';
  rateRef.current = Math.max(0.5, Math.min(2.0, rate || 1.0));
  volumeRef.current = Math.max(0, Math.min(1, volume ?? 1.0));
  continuousRef.current = continuous;
  blocksRef.current = blocks;
  articleIdRef.current = articleId;
  onArticleFinishedRef.current = onArticleFinished;

  useEffect(() => {
    return kokoroTts.subscribe(setKokoroStatus);
  }, []);

  // Live volume update without interrupting or re-synthesizing current speech
  useEffect(() => {
    const active = playbackRef.current;
    if (active?.gain) {
      try {
        active.gain.gain.setTargetAtTime(
          volumeRef.current,
          active.gain.context.currentTime,
          0.02
        );
      } catch {
        active.gain.gain.value = volumeRef.current;
      }
    }
  }, [volume]);

  const cancelRaf = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const teardownSource = useCallback(() => {
    cancelRaf();
    const active = playbackRef.current;
    if (active?.source) {
      try {
        active.source.onended = null;
        active.source.stop();
        active.source.disconnect();
      } catch {
        // already stopped
      }
      active.source = null;
    }
    if (active?.gain) {
      try {
        active.gain.disconnect();
      } catch {
        // ignore
      }
      active.gain = null;
    }
  }, [cancelRaf]);

  const stop = useCallback(() => {
    sessionIdRef.current += 1;
    teardownSource();
    playbackRef.current = null;
    setIsPlaying(false);
    setIsPaused(false);
    setIsSynthesizing(false);
    setActiveBlockIndex(-1);
    setActiveWordIndex(-1);
    setAudioError(null);
  }, [teardownSource]);

  // Stop cleanly when switching articles or unmounting
  useEffect(() => {
    prefetchCacheRef.current.clear();
    stop();
    return () => {
      stop();
    };
  }, [articleId, stop]);

  const getOrGenerateChunk = useCallback(
    (blockIdx: number, startWordIdx: number, sliceText: string, voice: string, speed: number) => {
      const key = `${articleIdRef.current}:${blockIdx}:${startWordIdx}:${voice}:${speed}`;
      const existing = prefetchCacheRef.current.get(key);
      if (existing) return existing;

      // Bound cache size to keep RAM tidy
      if (prefetchCacheRef.current.size >= 4) {
        const oldestKey = prefetchCacheRef.current.keys().next().value;
        if (oldestKey) prefetchCacheRef.current.delete(oldestKey);
      }

      const promise = kokoroTts.generate(sliceText, voice, speed).catch((err) => {
        prefetchCacheRef.current.delete(key);
        throw err;
      });
      prefetchCacheRef.current.set(key, promise);
      return promise;
    },
    []
  );

  const startBufferPlayback = useCallback(
    (
      pb: ActivePlayback,
      offsetSec: number,
      mySession: number,
      onComplete: () => void
    ) => {
      teardownSource();
      const ctx = kokoroTts.getAudioContext();
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }

      const safeOffset = Math.max(0, Math.min(Math.max(0, pb.buffer.duration - 0.02), offsetSec));
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      gain.gain.value = volumeRef.current;

      source.buffer = pb.buffer;
      source.connect(gain);
      gain.connect(ctx.destination);

      pb.source = source;
      pb.gain = gain;
      pb.baseOffsetSec = safeOffset;
      pb.pausedOffsetSec = safeOffset;
      pb.startedAtCtxTime = ctx.currentTime;
      playbackRef.current = pb;

      source.onended = () => {
        if (sessionIdRef.current !== mySession) return;
        cancelRaf();
        if (playbackRef.current === pb) {
          pb.source = null;
          pb.gain = null;
        }
        onComplete();
      };

      source.start(0, safeOffset);

      // Drive word-by-word karaoke highlight locked to AudioContext hardware clock
      const tick = () => {
        if (sessionIdRef.current !== mySession || playbackRef.current !== pb || !pb.source) {
          return;
        }
        const elapsed = pb.baseOffsetSec + (ctx.currentTime - pb.startedAtCtxTime);
        const fraction = pb.buffer.duration > 0 ? Math.max(0, Math.min(1, elapsed / pb.buffer.duration)) : 1;

        const fracs = pb.wordEndFractions;
        let offsetWord = 0;
        for (let i = 0; i < fracs.length; i++) {
          if (fraction <= fracs[i]) {
            offsetWord = i;
            break;
          }
          offsetWord = i;
        }
        const targetWord = pb.startWordIdx + offsetWord;
        setActiveWordIndex((prev) => (prev === targetWord ? prev : targetWord));

        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);
    },
    [cancelRaf, teardownSource]
  );

  const playBlockInternal = useCallback(
    async (blockIdx: number, startWordIdx: number, mySession: number) => {
      if (sessionIdRef.current !== mySession) return;
      const list = blocksRef.current;

      if (blockIdx < 0 || blockIdx >= list.length) {
        teardownSource();
        playbackRef.current = null;
        setIsPlaying(false);
        setIsPaused(false);
        setIsSynthesizing(false);
        setActiveBlockIndex(-1);
        setActiveWordIndex(-1);
        if (continuousRef.current && onArticleFinishedRef.current) {
          onArticleFinishedRef.current();
        }
        return;
      }

      const block = list[blockIdx];
      const tokens = tokenizeForKaraoke(block.content);
      const wordTokens = tokens.filter((t) => t.isWord);

      if (wordTokens.length === 0) {
        void playBlockInternal(blockIdx + 1, 0, mySession);
        return;
      }

      const clampedStartWord = Math.max(0, Math.min(wordTokens.length - 1, startWordIdx));
      const charOffset = wordTokens[clampedStartWord].start;
      const sliceText = block.content.slice(charOffset).trim();

      if (!sliceText) {
        void playBlockInternal(blockIdx + 1, 0, mySession);
        return;
      }

      teardownSource();
      setActiveBlockIndex(blockIdx);
      setActiveWordIndex(clampedStartWord);
      setIsPlaying(true);
      setIsPaused(false);
      setIsSynthesizing(true);
      setAudioError(null);

      const activeVoice = voiceRef.current;
      const activeRate = rateRef.current;

      try {
        const chunk = await getOrGenerateChunk(
          blockIdx,
          clampedStartWord,
          sliceText,
          activeVoice,
          activeRate
        );

        if (sessionIdRef.current !== mySession) return;

        // Pre-synthesize the next passage in the background for seamless continuous playback
        const nextBlock = list[blockIdx + 1];
        if (nextBlock) {
          const nextWords = tokenizeForKaraoke(nextBlock.content).filter((t) => t.isWord);
          if (nextWords.length > 0) {
            const nextText = nextBlock.content.slice(nextWords[0].start).trim();
            if (nextText) {
              void getOrGenerateChunk(blockIdx + 1, 0, nextText, activeVoice, activeRate).catch(
                () => {
                  // non-fatal prefetch failure
                }
              );
            }
          }
        }

        const ctx = kokoroTts.getAudioContext();
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }

        if (sessionIdRef.current !== mySession) return;

        const buffer = ctx.createBuffer(1, chunk.pcm.length, chunk.samplingRate);
        buffer.getChannelData(0).set(chunk.pcm);

        const spokenSliceWords = wordTokens.slice(clampedStartWord);
        const wordEndFractions = buildCumulativeWordFractions(spokenSliceWords);

        setIsSynthesizing(false);

        const pb: ActivePlayback = {
          blockIdx,
          startWordIdx: clampedStartWord,
          buffer,
          wordEndFractions,
          source: null,
          gain: null,
          startedAtCtxTime: 0,
          baseOffsetSec: 0,
          pausedOffsetSec: 0,
        };

        startBufferPlayback(pb, 0, mySession, () => {
          void playBlockInternal(blockIdx + 1, 0, mySession);
        });
      } catch (err) {
        if (sessionIdRef.current !== mySession) return;
        setIsSynthesizing(false);
        setIsPlaying(false);
        setIsPaused(false);
        setAudioError(
          err instanceof Error
            ? err.message
            : 'Unable to synthesize Kokoro-82M neural audio. Check connection on first load so the voice model can cache offline.'
        );
      }
    },
    [getOrGenerateChunk, startBufferPlayback, teardownSource]
  );

  const startFromBlock = useCallback(
    (blockIndex = 0, wordIndex = 0) => {
      kokoroTts.unlockAudio();
      sessionIdRef.current += 1;
      const mySession = sessionIdRef.current;
      void playBlockInternal(blockIndex, wordIndex, mySession);
    },
    [playBlockInternal]
  );

  const togglePlayPause = useCallback(() => {
    kokoroTts.unlockAudio();

    if (!isPlaying && !isPaused) {
      startFromBlock(activeBlockIndex >= 0 ? activeBlockIndex : 0, 0);
      return;
    }

    if (isPlaying && !isPaused) {
      // Pause: record exact offset and stop current AudioBufferSourceNode cleanly
      const pb = playbackRef.current;
      if (pb && pb.source) {
        const ctx = kokoroTts.getAudioContext();
        pb.pausedOffsetSec = Math.max(
          0,
          Math.min(pb.buffer.duration, pb.baseOffsetSec + (ctx.currentTime - pb.startedAtCtxTime))
        );
      }
      sessionIdRef.current += 1;
      teardownSource();
      setIsSynthesizing(false);
      setIsPaused(true);
      setIsPlaying(false);
      return;
    }

    // Resume: instantaneously continue from cached AudioBuffer at pausedOffsetSec
    if (isPaused) {
      const pb = playbackRef.current;
      if (pb && pb.buffer && pb.blockIdx === activeBlockIndex) {
        sessionIdRef.current += 1;
        const mySession = sessionIdRef.current;
        setIsPaused(false);
        setIsPlaying(true);
        startBufferPlayback(pb, pb.pausedOffsetSec, mySession, () => {
          void playBlockInternal(pb.blockIdx + 1, 0, mySession);
        });
        return;
      }
      startFromBlock(Math.max(0, activeBlockIndex), Math.max(0, activeWordIndex));
    }
  }, [
    activeBlockIndex,
    activeWordIndex,
    isPaused,
    isPlaying,
    playBlockInternal,
    startBufferPlayback,
    startFromBlock,
    teardownSource,
  ]);

  const prevBlock = useCallback(() => {
    const next = Math.max(0, (activeBlockIndex >= 0 ? activeBlockIndex : 0) - 1);
    startFromBlock(next, 0);
  }, [activeBlockIndex, startFromBlock]);

  const nextBlock = useCallback(() => {
    const next = Math.min(blocks.length - 1, (activeBlockIndex >= 0 ? activeBlockIndex : 0) + 1);
    startFromBlock(next, 0);
  }, [activeBlockIndex, blocks.length, startFromBlock]);

  const activeBlockId =
    activeBlockIndex >= 0 && activeBlockIndex < blocks.length ? blocks[activeBlockIndex].id : null;

  const totalWordsInBlock = useMemo(() => {
    if (activeBlockIndex < 0 || activeBlockIndex >= blocks.length) return 0;
    return tokenizeForKaraoke(blocks[activeBlockIndex].content).filter((t) => t.isWord).length;
  }, [activeBlockIndex, blocks]);

  return {
    isPlaying,
    isPaused,
    isSynthesizing,
    activeBlockIndex,
    activeBlockId,
    activeWordIndex,
    totalWordsInBlock,
    kokoroStatus,
    audioError,
    startFromBlock,
    togglePlayPause,
    stop,
    prevBlock,
    nextBlock,
  };
}
