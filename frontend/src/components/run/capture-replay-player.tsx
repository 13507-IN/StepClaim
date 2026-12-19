'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Play, Pause, RotateCcw, Hexagon } from 'lucide-react';
import {
  prepareCaptureReplay,
  renderCaptureReplayFrame,
  ReplayFormat,
  ShareRouteStats,
} from '@/lib/captureReplayRenderer';

interface CaptureReplayPlayerProps {
  stats: ShareRouteStats;
  format?: ReplayFormat;
  autoPlay?: boolean;
  onCanvasReady?: (canvas: HTMLCanvasElement | null) => void;
  className?: string;
}

export function CaptureReplayPlayer({
  stats,
  format = 'post',
  autoPlay = true,
  onCanvasReady,
  className = '',
}: CaptureReplayPlayerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [progress, setProgress] = useState(stats.routePath.length >= 2 && autoPlay ? 0 : 1);
  const [playing, setPlaying] = useState(stats.routePath.length >= 2 && autoPlay);

  const prepared = useMemo(
    () => prepareCaptureReplay(stats, format),
    [stats, format],
  );

  useEffect(() => {
    onCanvasReady?.(canvasRef.current);
  }, [onCanvasReady]);

  // Reset replay when format or run changes
  const replayKey = JSON.stringify([stats.runId, format, autoPlay, stats.routePath.length]);
  const [previousReplayKey, setPreviousReplayKey] = useState(replayKey);
  if (previousReplayKey !== replayKey) {
    setPreviousReplayKey(replayKey);
    if (stats.routePath.length >= 2 && autoPlay) {
      setProgress(0);
      setPlaying(true);
    } else {
      setProgress(1);
      setPlaying(false);
    }
  }

  // Render frame whenever progress or prepared geometry updates
  useEffect(() => {
    if (!canvasRef.current) return;
    renderCaptureReplayFrame(canvasRef.current, stats, prepared, progress, format);
  }, [stats, prepared, progress, format]);

  // Smooth 60fps animation loop (~5.2 seconds per pass, pauses briefly at end)
  useEffect(() => {
    if (!playing) return;
    let rafId = 0;
    let lastTs = performance.now();
    const durationMs = 5200;

    const tick = (now: number) => {
      const dt = now - lastTs;
      lastTs = now;

      setProgress((prev) => {
        const next = prev + dt / durationMs;
        if (next >= 1) {
          setPlaying(false);
          return 1;
        }
        return next;
      });

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing]);

  const handleTogglePlay = () => {
    if (progress >= 1) {
      setProgress(0);
      setPlaying(true);
    } else {
      setPlaying((prev) => !prev);
    }
  };

  const handleRestart = () => {
    setProgress(0);
    setPlaying(true);
  };

  return (
    <div className={`space-y-3 ${className}`}>
      <div className="relative mx-auto overflow-hidden rounded-2xl border border-white/15 bg-black/70 shadow-2xl">
        <canvas
          ref={canvasRef}
          className="w-full h-auto block"
          style={{
            aspectRatio: format === 'story' ? '9 / 16' : '4 / 5',
          }}
        />
        <div className="absolute top-3 left-3 flex items-center gap-1.5 rounded-full bg-black/75 border border-[#2dd4bf]/30 px-2.5 py-1 text-[10px] font-bold text-[#2dd4bf] backdrop-blur-md">
          <Hexagon className="w-3 h-3" />
          Capture Replay • {prepared.hexEvents.length} hexes
        </div>
      </div>

      {stats.routePath.length >= 2 && (
        <div className="flex items-center gap-2 rounded-xl bg-black/40 border border-white/10 px-3 py-2">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={handleTogglePlay}
            className="h-7 px-2 text-xs text-[#2dd4bf] hover:text-white"
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </Button>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(progress * 100)}
            onChange={(e) => {
              setPlaying(false);
              setProgress(Number(e.target.value) / 100);
            }}
            aria-label="Replay timeline"
            className="flex-1 accent-[#2dd4bf] cursor-pointer h-1.5"
          />
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={handleRestart}
            title="Replay from start"
            className="h-7 px-2 text-xs text-gray-300 hover:text-white"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </Button>
        </div>
      )}
    </div>
  );
}
