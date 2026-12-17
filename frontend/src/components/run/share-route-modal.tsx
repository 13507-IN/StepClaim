'use client';

import React, { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Check, Copy, Download, Film, Share2, Smartphone, Square, X } from 'lucide-react';
import { CaptureReplayPlayer } from './capture-replay-player';
import {
  prepareCaptureReplay,
  renderCaptureReplayFrame,
  ReplayFormat,
  ShareRouteStats,
} from '@/lib/captureReplayRenderer';

export type { ShareRouteStats };

interface ShareRouteModalProps {
  open: boolean;
  onClose: () => void;
  stats: ShareRouteStats;
}

function getBestVideoMimeType(): { mimeType: string; extension: string } | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    { mimeType: 'video/mp4;codecs=avc1', extension: 'mp4' },
    { mimeType: 'video/mp4', extension: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9', extension: 'webm' },
    { mimeType: 'video/webm;codecs=vp8', extension: 'webm' },
    { mimeType: 'video/webm', extension: 'webm' },
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return null;
}

export function ShareRouteModal({ open, onClose, stats }: ShareRouteModalProps) {
  const [format, setFormat] = useState<ReplayFormat>('post');
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [exportingVideo, setExportingVideo] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [videoError, setVideoError] = useState<string | null>(null);

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/share/${stats.runId}`
      : `/share/${stats.runId}`;

  const prepared = useMemo(
    () => prepareCaptureReplay(stats, format),
    [stats, format],
  );

  if (!open) return null;

  const generateFinalPngBlob = async (): Promise<{ blob: Blob | null; dataUrl: string }> => {
    const offscreen = document.createElement('canvas');
    renderCaptureReplayFrame(offscreen, stats, prepared, 1, format);
    const dataUrl = offscreen.toDataURL('image/png');
    const blob = await new Promise<Blob | null>((resolve) =>
      offscreen.toBlob((b) => resolve(b), 'image/png'),
    );
    return { blob, dataUrl };
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  const handleDownloadPng = async () => {
    const { dataUrl } = await generateFinalPngBlob();
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `stepclaim-replay-${format}-${stats.runId.slice(0, 8)}.png`;
    link.click();
  };

  const handleNativeSharePng = async () => {
    setSharing(true);
    try {
      const shareText = `Claimed ${prepared.hexEvents.length} hexes across ${stats.distanceKm.toFixed(2)} km (${stats.steps.toLocaleString('en-US')} steps) on StepClaim!`;
      const { blob } = await generateFinalPngBlob();

      if (typeof navigator !== 'undefined' && navigator.share) {
        if (blob) {
          const file = new File([blob], `stepclaim-replay-${stats.runId.slice(0, 8)}.png`, {
            type: 'image/png',
          });
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: `${stats.title} — StepClaim Replay`,
              text: shareText,
              url: shareUrl,
              files: [file],
            });
            return;
          }
        }

        await navigator.share({
          title: `${stats.title} — StepClaim Replay`,
          text: shareText,
          url: shareUrl,
        });
        return;
      }

      await handleCopyLink();
    } catch {
      // User dismissed native share sheet
    } finally {
      setSharing(false);
    }
  };

  const handleExportVideoReplay = async () => {
    setVideoError(null);
    const mime = getBestVideoMimeType();
    if (!mime) {
      setVideoError('Video recording is unavailable in this browser — use Save PNG or Share Card instead.');
      return;
    }

    const offscreen = document.createElement('canvas');
    if (typeof offscreen.captureStream !== 'function') {
      setVideoError('Canvas video capture is unsupported on this browser.');
      return;
    }

    setExportingVideo(true);
    setVideoProgress(0);

    try {
      renderCaptureReplayFrame(offscreen, stats, prepared, 0, format);
      const stream = offscreen.captureStream(30);
      const recorder = new MediaRecorder(stream, {
        mimeType: mime.mimeType,
        videoBitsPerSecond: 3_500_000,
      });

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      const donePromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: mime.mimeType }));
        };
      });

      recorder.start();

      // Render 4.5s animated pass + 0.8s hold at full completion
      const animMs = 4500;
      const holdMs = 800;
      const totalMs = animMs + holdMs;
      const startTs = performance.now();

      await new Promise<void>((resolve) => {
        const step = (now: number) => {
          const elapsed = now - startTs;
          const p = Math.min(1, elapsed / animMs);
          renderCaptureReplayFrame(offscreen, stats, prepared, p, format);
          setVideoProgress(Math.min(99, Math.round((elapsed / totalMs) * 100)));

          if (elapsed < totalMs) {
            requestAnimationFrame(step);
          } else {
            resolve();
          }
        };
        requestAnimationFrame(step);
      });

      recorder.stop();
      const videoBlob = await donePromise;
      setVideoProgress(100);

      const fileName = `stepclaim-replay-${format}-${stats.runId.slice(0, 8)}.${mime.extension}`;
      const videoFile = new File([videoBlob], fileName, { type: mime.mimeType });

      if (
        typeof navigator !== 'undefined' &&
        navigator.share &&
        navigator.canShare &&
        navigator.canShare({ files: [videoFile] })
      ) {
        await navigator.share({
          title: `${stats.title} — StepClaim Capture Replay`,
          text: `Watch my ${stats.distanceKm.toFixed(2)} km capture replay (${prepared.hexEvents.length} hexes claimed) on StepClaim!`,
          files: [videoFile],
        });
      } else {
        const url = URL.createObjectURL(videoBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      }
    } catch (err) {
      console.error('Replay video export error:', err);
      setVideoError('Could not share video file on this device. Try Save PNG instead!');
    } finally {
      setExportingVideo(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-end sm:items-center justify-center bg-black/85 backdrop-blur-md p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Capture Replay & Share"
    >
      <div className="w-full sm:max-w-md bg-[#0f1618] border border-white/15 rounded-t-3xl sm:rounded-3xl p-5 space-y-4 shadow-2xl max-h-[94dvh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-white">Capture Replay &amp; Share</h2>
            <p className="text-xs text-gray-400">
              Animated route + hex flip card for Instagram &amp; WhatsApp.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-gray-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Aspect Format Selector (Post 4:5 vs Story 9:16) */}
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-black/40 p-1 border border-white/10">
          <button
            type="button"
            onClick={() => setFormat('post')}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition ${
              format === 'post'
                ? 'bg-[#2dd4bf] text-[#071011]'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <Square className="w-3.5 h-3.5" />
            Feed Card (4:5)
          </button>
          <button
            type="button"
            onClick={() => setFormat('story')}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition ${
              format === 'story'
                ? 'bg-[#2dd4bf] text-[#071011]'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            Story / Status (9:16)
          </button>
        </div>

        {/* Live Animated Capture Replay Player */}
        <div className={format === 'story' ? 'max-w-[230px] mx-auto' : 'max-w-[290px] mx-auto'}>
          <CaptureReplayPlayer
            stats={stats}
            format={format}
            autoPlay={true}
          />
        </div>

        {videoError && (
          <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-3 py-2">
            {videoError}
          </p>
        )}

        {/* Public Share URL Box */}
        <div className="flex items-center gap-2 bg-black/50 border border-white/10 rounded-xl p-2">
          <input
            type="text"
            readOnly
            value={shareUrl}
            aria-label="Public share link"
            className="flex-1 min-w-0 bg-transparent text-xs text-gray-300 px-2 outline-none font-mono truncate"
          />
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={handleCopyLink}
            className="shrink-0 h-8 px-3 text-xs font-semibold rounded-lg"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 mr-1 text-emerald-400" /> Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 mr-1" /> Copy
              </>
            )}
          </Button>
        </div>

        {/* Action Buttons */}
        <div className="space-y-2 pt-1">
          <Button
            type="button"
            onClick={handleExportVideoReplay}
            disabled={exportingVideo || stats.routePath.length < 2}
            className="w-full h-11 rounded-xl bg-gradient-to-r from-[#2dd4bf] to-[#38bdf8] hover:opacity-95 text-[#071011] font-extrabold text-sm"
          >
            <Film className="w-4 h-4 mr-1.5" />
            {exportingVideo
              ? `Rendering Video Replay (${videoProgress}%)…`
              : 'Share / Download Animated Video'}
          </Button>

          <div className="grid grid-cols-2 gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={handleNativeSharePng}
              disabled={sharing}
              className="h-10 rounded-xl border-white/15 bg-white/5 hover:bg-white/10 text-white font-semibold text-xs"
            >
              <Share2 className="w-3.5 h-3.5 mr-1.5 text-[#2dd4bf]" />
              {sharing ? 'Preparing…' : 'Share PNG Card'}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleDownloadPng}
              className="h-10 rounded-xl border-white/15 bg-white/5 hover:bg-white/10 text-white font-semibold text-xs"
            >
              <Download className="w-3.5 h-3.5 mr-1.5" />
              Save PNG
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
