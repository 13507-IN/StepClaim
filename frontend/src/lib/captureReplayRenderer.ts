import { cellToBoundary, cellToLatLng, getResolution, isValidCell, latLngToCell } from 'h3-js';

const H3_RESOLUTION = 10;

export type ReplayFormat = 'post' | 'story';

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
  capturedHexes?: string[];
  xpGained?: number;
}

interface HexEvent {
  gridId: string;
  boundary: [number, number][];
  center: [number, number];
  flipProgress: number;
}

export interface PreparedReplay {
  hexEvents: HexEvent[];
  projectPoint: (lat: number, lng: number) => [number, number];
  projectedRoute: [number, number][];
  projectedHexes: {
    gridId: string;
    points: [number, number][];
    center: [number, number];
    flipProgress: number;
  }[];
  width: number;
  height: number;
}

function easeOutBack(x: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

/**
 * Extracts ordered H3 hex flip events along the recorded GPS route (plus any
 * enclosed loop hexes captured on completion) and computes Canvas projection.
 */
export function prepareCaptureReplay(
  stats: ShareRouteStats,
  format: ReplayFormat = 'post',
): PreparedReplay {
  const width = 1080;
  const height = format === 'story' ? 1920 : 1350;

  const boxX = 90;
  const boxY = format === 'story' ? 350 : 255;
  const boxW = width - 180;
  const boxH = format === 'story' ? 930 : 530;

  const route = stats.routePath || [];
  const seenHex = new Set<string>();
  const hexEvents: HexEvent[] = [];

  if (route.length >= 1) {
    const denom = Math.max(1, route.length - 1);
    for (let i = 0; i < route.length; i++) {
      const [lat, lng] = route[i];
      try {
        const gridId = latLngToCell(lat, lng, H3_RESOLUTION);
        if (!seenHex.has(gridId)) {
          seenHex.add(gridId);
          hexEvents.push({
            gridId,
            boundary: cellToBoundary(gridId),
            center: cellToLatLng(gridId),
            flipProgress: route.length === 1 ? 0.1 : (i / denom) * 0.9,
          });
        }
      } catch {
        // Ignore invalid coordinate
      }
    }
  }

  // Include any additional enclosed / server-recorded Res-10 hexes not directly under a point
  if (stats.capturedHexes && stats.capturedHexes.length > 0) {
    const extra = stats.capturedHexes.filter(
      (g) => g && isValidCell(g) && getResolution(g) === H3_RESOLUTION && !seenHex.has(g),
    );
    extra.slice(0, 60).forEach((gridId, idx) => {
      try {
        seenHex.add(gridId);
        hexEvents.push({
          gridId,
          boundary: cellToBoundary(gridId),
          center: cellToLatLng(gridId),
          flipProgress: 0.72 + (idx / Math.max(1, extra.length)) * 0.24,
        });
      } catch {
        // Ignore invalid gridId
      }
    });
  }

  // Compute bounding box spanning both route points and hex vertices
  const allLats: number[] = route.map((p) => p[0]);
  const allLngs: number[] = route.map((p) => p[1]);
  for (const h of hexEvents) {
    for (const [lat, lng] of h.boundary) {
      allLats.push(lat);
      allLngs.push(lng);
    }
  }

  let projectPoint: (lat: number, lng: number) => [number, number] = () => [
    width / 2,
    boxY + boxH / 2,
  ];

  if (allLats.length > 0 && allLngs.length > 0) {
    const minLat = Math.min(...allLats);
    const maxLat = Math.max(...allLats);
    const minLng = Math.min(...allLngs);
    const maxLng = Math.max(...allLngs);

    const midLatRad = ((minLat + maxLat) / 2) * (Math.PI / 180);
    const cosLat = Math.max(0.2, Math.cos(midLatRad));
    const spanLng = Math.max((maxLng - minLng) * cosLat, 0.0012);
    const spanLat = Math.max(maxLat - minLat, 0.0012);

    const scale = Math.min(boxW / spanLng, boxH / spanLat) * 0.86;
    const drawW = spanLng * scale;
    const drawH = spanLat * scale;
    const offsetX = boxX + (boxW - drawW) / 2;
    const offsetY = boxY + (boxH - drawH) / 2;

    projectPoint = (lat: number, lng: number) => [
      offsetX + (lng - minLng) * cosLat * scale,
      offsetY + (maxLat - lat) * scale,
    ];
  }

  const projectedRoute = route.map(([lat, lng]) => projectPoint(lat, lng));
  const projectedHexes = hexEvents.map((h) => ({
    gridId: h.gridId,
    points: h.boundary.map(([lat, lng]) => projectPoint(lat, lng)),
    center: projectPoint(h.center[0], h.center[1]),
    flipProgress: h.flipProgress,
  }));

  return {
    hexEvents,
    projectPoint,
    projectedRoute,
    projectedHexes,
    width,
    height,
  };
}

/**
 * Renders a single frame (0..1) of the Strava-style animated Route + Hex Flip Capture Replay card.
 */
export function renderCaptureReplayFrame(
  canvas: HTMLCanvasElement,
  stats: ShareRouteStats,
  prepared: PreparedReplay,
  progress: number,
  format: ReplayFormat = 'post',
) {
  const p = Math.min(1, Math.max(0, progress));
  const { width: W, height: H, projectedRoute, projectedHexes } = prepared;

  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const isStory = format === 'story';

  // 1. Deep obsidian backdrop
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#060a0d');
  bg.addColorStop(0.5, '#0b1418');
  bg.addColorStop(1, '#070a0d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle tactical dot matrix
  ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
  const gridBottom = isStory ? 1310 : 835;
  for (let x = 60; x < W - 40; x += 48) {
    for (let y = isStory ? 260 : 190; y < gridBottom; y += 48) {
      ctx.beginPath();
      ctx.arc(x, y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Outer sleek frame
  ctx.strokeStyle = 'rgba(45, 212, 191, 0.16)';
  ctx.lineWidth = 3;
  ctx.strokeRect(32, 32, W - 64, H - 64);

  // 2. Brand header
  const topOffset = isStory ? 60 : 0;
  ctx.save();
  const markScale = 1.45;
  ctx.translate(78, 81 + topOffset);
  ctx.scale(markScale, markScale);
  ctx.fillStyle = '#dcfa79';
  ctx.fill(
    new Path2D(
      'M18.3 3.05a3.4 3.4 0 0 1 3.4 0l12.12 7a3.4 3.4 0 0 1 1.7 2.94v14.02a3.4 3.4 0 0 1-1.7 2.94l-12.12 7a3.4 3.4 0 0 1-3.4 0l-12.12-7a3.4 3.4 0 0 1-1.7-2.94V12.99a3.4 3.4 0 0 1 1.7-2.94l12.12-7Z',
    ),
  );
  ctx.fillStyle = '#071011';
  ctx.fill(
    new Path2D(
      'M20 9.0L28.8 14.08V17.95L20 12.87L15.6 15.41L28.8 23.03V25.92L20 31.0L11.2 25.92V22.05L20 27.13L24.4 24.59L11.2 16.97V14.08L20 9.0Z',
    ),
  );
  ctx.restore();

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 36px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('StepClaim', 152, 122 + topOffset);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 22px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`@${stats.username}`, W - 78, 108 + topOffset);
  ctx.fillStyle = '#64748b';
  ctx.font = '500 20px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(stats.dateLabel, W - 78, 138 + topOffset);
  ctx.textAlign = 'left';

  // Title + Replay Pill
  ctx.fillStyle = '#f1f5f9';
  ctx.font = '800 40px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(stats.title, 78, 206 + topOffset);

  // Count flipped hexes at current progress
  let flippedCount = 0;
  for (const h of projectedHexes) {
    if (p >= h.flipProgress) flippedCount += 1;
  }

  // Hexes claimed pill on top right under header
  const badgeText = `${flippedCount} HEX${flippedCount === 1 ? '' : 'ES'} CLAIMED`;
  ctx.font = '800 18px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  const badgeW = ctx.measureText(badgeText).width + 36;
  const badgeX = W - 78 - badgeW;
  const badgeY = 176 + topOffset;
  ctx.fillStyle = 'rgba(45, 212, 191, 0.14)';
  ctx.strokeStyle = 'rgba(45, 212, 191, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(badgeX, badgeY, badgeW, 38, 19);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#2dd4bf';
  ctx.fillText(badgeText, badgeX + 18, badgeY + 25);

  // 3. Render H3 Hexagons (unclaimed ghost outline -> animated flip pop!)
  for (const hex of projectedHexes) {
    if (hex.points.length < 3) continue;

    // Ghost outline before flip
    ctx.beginPath();
    hex.points.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.08)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    if (p >= hex.flipProgress) {
      const age = p - hex.flipProgress;
      const popT = Math.min(1, age / 0.1);
      const scale = popT < 1 ? 0.55 + 0.45 * easeOutBack(popT) : 1;

      ctx.save();
      ctx.translate(hex.center[0], hex.center[1]);
      ctx.scale(scale, scale);
      ctx.translate(-hex.center[0], -hex.center[1]);

      ctx.beginPath();
      hex.points.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.closePath();

      // Flash brighter right on flip, then settle into crisp glowing teal
      const flashAlpha = Math.max(0, 1 - age / 0.18);
      ctx.fillStyle = `rgba(45, 212, 191, ${0.22 + flashAlpha * 0.35})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(94, 234, 212, ${0.65 + flashAlpha * 0.35})`;
      ctx.lineWidth = 2.5 + flashAlpha * 2;
      ctx.stroke();
      ctx.restore();

      // Shockwave ring right after flip
      if (age < 0.16) {
        const waveT = age / 0.16;
        ctx.save();
        ctx.beginPath();
        ctx.arc(hex.center[0], hex.center[1], 14 + waveT * 46, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(45, 212, 191, ${(1 - waveT) * 0.7})`;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // 4. Render Animated Route Trail up to progress `p`
  if (projectedRoute.length >= 2) {
    const exactIdx = p * (projectedRoute.length - 1);
    const maxWhole = Math.floor(exactIdx);
    const frac = exactIdx - maxWhole;

    const visiblePoints: [number, number][] = projectedRoute.slice(0, maxWhole + 1);
    if (maxWhole < projectedRoute.length - 1) {
      const [x1, y1] = projectedRoute[maxWhole];
      const [x2, y2] = projectedRoute[maxWhole + 1];
      visiblePoints.push([x1 + (x2 - x1) * frac, y1 + (y2 - y1) * frac]);
    }

    if (visiblePoints.length >= 2) {
      const tip = visiblePoints[visiblePoints.length - 1];

      // Ambient glow following runner tip
      const tipGlow = ctx.createRadialGradient(tip[0], tip[1], 8, tip[0], tip[1], 240);
      tipGlow.addColorStop(0, 'rgba(45, 212, 191, 0.22)');
      tipGlow.addColorStop(1, 'rgba(45, 212, 191, 0)');
      ctx.fillStyle = tipGlow;
      ctx.fillRect(0, 0, W, H);

      // Route outer glow
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      visiblePoints.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.28)';
      ctx.lineWidth = 24;
      ctx.stroke();

      // Core gradient stroke
      const routeGrad = ctx.createLinearGradient(
        visiblePoints[0][0],
        visiblePoints[0][1],
        tip[0],
        tip[1],
      );
      routeGrad.addColorStop(0, '#34d399');
      routeGrad.addColorStop(0.55, '#2dd4bf');
      routeGrad.addColorStop(1, '#38bdf8');
      ctx.strokeStyle = routeGrad;
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.restore();

      // Start Marker
      const [sx, sy] = visiblePoints[0];
      ctx.beginPath();
      ctx.arc(sx, sy, 12, 0, Math.PI * 2);
      ctx.fillStyle = '#22c55e';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      // Active Runner Tip / Finish Marker
      ctx.beginPath();
      ctx.arc(tip[0], tip[1], 22, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.3)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(tip[0], tip[1], 11, 0, Math.PI * 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#64748b';
    ctx.font = '600 28px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Stationary / Short Indoor Session', W / 2, isStory ? 790 : 520);
    ctx.textAlign = 'left';
  }

  // 5. Stats Card Container (ticks up cleanly during replay!)
  const statsY = isStory ? 1360 : 840;
  ctx.fillStyle = 'rgba(15, 22, 26, 0.94)';
  ctx.strokeStyle = 'rgba(45, 212, 191, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(72, statsY, W - 144, 355, 28);
  ctx.fill();
  ctx.stroke();

  const animatedDistance = (stats.distanceKm * p).toFixed(2);
  const animatedSteps = Math.round(stats.steps * p).toLocaleString('en-US');
  const animatedXp = (stats.xpGained ?? flippedCount * 40);

  const metrics = [
    { label: 'DISTANCE', value: `${animatedDistance} km`, accent: '#2dd4bf' },
    { label: 'HEXES FLIPPED', value: `${flippedCount}`, accent: '#38bdf8' },
    { label: 'FOOTSTEPS', value: animatedSteps, accent: '#fbbf24' },
    {
      label: p >= 0.99 ? 'AVG PACE' : 'TIME',
      value: p >= 0.99 ? stats.paceText : stats.durationText,
      accent: '#f8fafc',
    },
  ];

  metrics.forEach((m, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 118 + col * 465;
    const y = statsY + 72 + row * 148;

    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 22px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(m.label, x, y);

    ctx.fillStyle = m.accent;
    ctx.font = '900 54px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(m.value, x, y + 60);
  });

  // 6. Footer Strip
  const footerY = isStory ? H - 90 : H - 72;
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 22px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(
    `${stats.durationText}  •  ${stats.calories} kcal  •  +${animatedXp} XP`,
    76,
    footerY,
  );

  ctx.textAlign = 'right';
  ctx.fillStyle = '#2dd4bf';
  ctx.font = '800 22px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('stepclaim.cv', W - 76, footerY);
  ctx.textAlign = 'left';
}
