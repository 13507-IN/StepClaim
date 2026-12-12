'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Check, Copy, Download, Share2, X } from 'lucide-react';

export interface ShareRouteStats {
  runId: string;
  title: string;
  username: string;
  dateLabel: string;
  distanceKm: number;
  steps: number;
  durationText: string;
  paceText: string;
  calories: number;
  routePath: [number, number][];
}

interface ShareRouteModalProps {
  open: boolean;
  onClose: () => void;
  stats: ShareRouteStats;
}

function drawHexagon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 6;
    const x = cx + radius * Math.cos(angle);
    const y = cy + radius * Math.sin(angle);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function renderRouteCardToCanvas(canvas: HTMLCanvasElement, stats: ShareRouteStats) {
  const W = 1080;
  const H = 1350;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // 1. Deep obsidian backdrop
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#070b0d');
  bg.addColorStop(0.55, '#0b1418');
  bg.addColorStop(1, '#070a0c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle ambient radial glow centered over route canvas
  const glow = ctx.createRadialGradient(W * 0.5, H * 0.44, 40, W * 0.5, H * 0.44, 520);
  glow.addColorStop(0, 'rgba(45, 212, 191, 0.14)');
  glow.addColorStop(0.6, 'rgba(56, 189, 248, 0.05)');
  glow.addColorStop(1, 'rgba(7, 11, 13, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Subtle tactical dot matrix
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  for (let x = 60; x < W - 40; x += 48) {
    for (let y = 180; y < 860; y += 48) {
      ctx.beginPath();
      ctx.arc(x, y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Subtle hexagon motif in backdrop
  ctx.save();
  ctx.strokeStyle = 'rgba(45, 212, 191, 0.09)';
  ctx.lineWidth = 2;
  drawHexagon(ctx, W * 0.5, 515, 270);
  ctx.stroke();
  drawHexagon(ctx, W * 0.5, 515, 190);
  ctx.stroke();
  ctx.restore();

  // Outer sleek frame
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 3;
  ctx.strokeRect(36, 36, W - 72, H - 72);

  // 2. Brand header
  ctx.save();
  ctx.fillStyle = '#2dd4bf';
  drawHexagon(ctx, 108, 114, 28);
  ctx.fill();
  ctx.strokeStyle = '#071011';
  ctx.lineWidth = 5;
  drawHexagon(ctx, 108, 114, 14);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 36px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('StepClaim', 154, 126);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 22px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`@${stats.username}`, W - 82, 112);
  ctx.fillStyle = '#64748b';
  ctx.font = '500 20px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(stats.dateLabel, W - 82, 142);
  ctx.textAlign = 'left';

  // Activity Title
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 40px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(stats.title, 82, 210);

  // 3. Normalized Route Polyline
  const boxX = 110;
  const boxY = 265;
  const boxW = W - 220;
  const boxH = 520;

  if (stats.routePath.length >= 2) {
    const lats = stats.routePath.map((p) => p[0]);
    const lngs = stats.routePath.map((p) => p[1]);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);

    const midLatRad = ((minLat + maxLat) / 2) * (Math.PI / 180);
    const cosLat = Math.max(0.2, Math.cos(midLatRad));
    const spanLng = Math.max((maxLng - minLng) * cosLat, 0.0005);
    const spanLat = Math.max(maxLat - minLat, 0.0005);

    const scale = Math.min(boxW / spanLng, boxH / spanLat) * 0.84;
    const drawW = spanLng * scale;
    const drawH = spanLat * scale;
    const offsetX = boxX + (boxW - drawW) / 2;
    const offsetY = boxY + (boxH - drawH) / 2;

    const projected = stats.routePath.map(([lat, lng]) => {
      const px = offsetX + (lng - minLng) * cosLat * scale;
      const py = offsetY + (maxLat - lat) * scale;
      return [px, py] as [number, number];
    });

    // Outer ambient route glow
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    projected.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.22)';
    ctx.lineWidth = 26;
    ctx.stroke();

    // Inner route gradient stroke
    const routeGrad = ctx.createLinearGradient(
      projected[0][0],
      projected[0][1],
      projected[projected.length - 1][0],
      projected[projected.length - 1][1],
    );
    routeGrad.addColorStop(0, '#34d399');
    routeGrad.addColorStop(0.55, '#2dd4bf');
    routeGrad.addColorStop(1, '#38bdf8');
    ctx.strokeStyle = routeGrad;
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.restore();

    // Start Marker
    const [sx, sy] = projected[0];
    ctx.beginPath();
    ctx.arc(sx, sy, 13, 0, Math.PI * 2);
    ctx.fillStyle = '#22c55e';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    // Finish Marker
    const [ex, ey] = projected[projected.length - 1];
    ctx.beginPath();
    ctx.arc(ex, ey, 22, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex, ey, 12, 0, Math.PI * 2);
    ctx.fillStyle = '#38bdf8';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  } else {
    ctx.fillStyle = '#64748b';
    ctx.font = '600 28px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Stationary / Short Indoor Session', W / 2, boxY + boxH / 2);
    ctx.textAlign = 'left';
  }

  // 4. Stats Card Container
  ctx.fillStyle = 'rgba(18, 25, 29, 0.92)';
  ctx.strokeStyle = 'rgba(45, 212, 191, 0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(76, 840, W - 152, 345, 28);
  ctx.fill();
  ctx.stroke();

  const metrics = [
    { label: 'DISTANCE', value: `${stats.distanceKm.toFixed(2)} km`, accent: '#2dd4bf' },
    { label: 'FOOTSTEPS', value: stats.steps.toLocaleString('en-US'), accent: '#fbbf24' },
    { label: 'TIME', value: stats.durationText, accent: '#f8fafc' },
    { label: 'AVG PACE', value: stats.paceText, accent: '#38bdf8' },
  ];

  metrics.forEach((m, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 122 + col * 465;
    const y = 910 + row * 145;

    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 22px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(m.label, x, y);

    ctx.fillStyle = m.accent;
    ctx.font = '900 56px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(m.value, x, y + 62);
  });

  // 5. Footer Strip
  ctx.fillStyle = '#64748b';
  ctx.font = '600 22px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(`${stats.calories} kcal burned  •  Verified GPS Route`, 82, 1265);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#2dd4bf';
  ctx.font = '700 22px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('stepclaim.app', W - 82, 1265);
  ctx.textAlign = 'left';
}

export function ShareRouteModal({ open, onClose, stats }: ShareRouteModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/share/${stats.runId}`
      : `/share/${stats.runId}`;

  useEffect(() => {
    if (!open || !canvasRef.current) return;
    renderRouteCardToCanvas(canvasRef.current, stats);
    setPreviewUrl(canvasRef.current.toDataURL('image/png'));
  }, [open, stats]);

  if (!open) return null;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  const handleDownloadPng = () => {
    if (!previewUrl) return;
    const link = document.createElement('a');
    link.href = previewUrl;
    link.download = `stepclaim-route-${stats.runId.slice(0, 8)}.png`;
    link.click();
  };

  const handleNativeShare = async () => {
    if (!canvasRef.current) return;
    setSharing(true);
    try {
      const shareText = `Covered ${stats.distanceKm.toFixed(2)} km (${stats.steps.toLocaleString('en-US')} steps) in ${stats.durationText} on StepClaim!`;

      if (typeof navigator !== 'undefined' && navigator.share) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvasRef.current?.toBlob((b) => resolve(b), 'image/png'),
        );

        if (blob) {
          const file = new File([blob], `stepclaim-route-${stats.runId.slice(0, 8)}.png`, {
            type: 'image/png',
          });
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: `${stats.title} — StepClaim`,
              text: shareText,
              url: shareUrl,
              files: [file],
            });
            return;
          }
        }

        await navigator.share({
          title: `${stats.title} — StepClaim`,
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

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-md p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Share route"
    >
      <div className="w-full sm:max-w-md bg-[#0f1618] border border-white/15 rounded-t-3xl sm:rounded-3xl p-5 space-y-4 shadow-2xl max-h-[92dvh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-white">Share Your Route</h2>
            <p className="text-xs text-gray-400">
              Send your GPS route card or public link anywhere.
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

        {/* Hidden canvas generating high-res PNG */}
        <canvas ref={canvasRef} className="hidden" />

        {/* Live Card Preview */}
        {previewUrl && (
          <div className="rounded-2xl overflow-hidden border border-white/10 bg-black/60 mx-auto max-w-[280px] sm:max-w-[300px] shadow-xl">
            <img
              src={previewUrl}
              alt="Shareable StepClaim route card"
              className="w-full h-auto block"
            />
          </div>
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
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <Button
            type="button"
            onClick={handleNativeShare}
            disabled={sharing}
            className="h-11 rounded-xl bg-[#2dd4bf] hover:bg-[#14b8a6] text-[#071011] font-bold text-sm"
          >
            <Share2 className="w-4 h-4 mr-1.5" />
            {sharing ? 'Preparing…' : 'Share Route'}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={handleDownloadPng}
            className="h-11 rounded-xl border-white/15 bg-white/5 hover:bg-white/10 text-white font-semibold text-sm"
          >
            <Download className="w-4 h-4 mr-1.5" />
            Save Card
          </Button>
        </div>
      </div>
    </div>
  );
}
