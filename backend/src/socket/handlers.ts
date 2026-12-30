import { Socket } from 'socket.io';
import * as h3 from 'h3-js';
import { GpsService } from '../services/gps.service.js';
import { io } from './index.js';
import { locationUpdateSchema } from '../validators/run.validator.js';
import { redis } from '../config/redis.js';
import { H3_RESOLUTION } from '../config/constants.js';
import { prisma } from '../config/database.js';

// Defensive H3 compatibility wrappers
const latLngToCell = h3.latLngToCell || (h3 as any).geoToH3;
const cellToParent = h3.cellToParent || (h3 as any).h3ToParent;

let gpsServiceInstance: GpsService | null = null;
function getGpsService(): GpsService {
  if (!gpsServiceInstance) {
    gpsServiceInstance = new GpsService();
  }
  return gpsServiceInstance;
}

interface PresenceState {
  userId: string;
  username: string;
  latitude: number;
  longitude: number;
  speed: number;
  room: string;
  updatedAt: number;
}

const livePresenceByUserId = new Map<string, PresenceState>();
const presenceByRoom = new Map<string, Set<string>>();
const lastLocationUpdateByUserId = new Map<string, number>();
const connectedSocketsByUserId = new Map<string, number>();

function removePresenceFromRoom(userId: string, room: string): void {
  const roomMembers = presenceByRoom.get(room);
  if (!roomMembers) return;
  roomMembers.delete(userId);
  if (roomMembers.size === 0) presenceByRoom.delete(room);
}

/**
 * Returns the exact number of unique authenticated users currently online via Socket.IO
 * or actively transmitting GPS coordinates within the last 2 minutes.
 */
export function getOnlineUserCount(): number {
  const now = Date.now();
  const activeIds = new Set<string>();
  for (const [uid, count] of connectedSocketsByUserId.entries()) {
    if (count > 0) activeIds.add(uid);
  }
  for (const [uid, presence] of livePresenceByUserId.entries()) {
    if (now - presence.updatedAt <= 120_000) activeIds.add(uid);
  }
  return activeIds.size;
}

/**
 * Register gameplay event listeners for a newly connected Socket.IO client.
 */
export function registerSocketHandlers(socket: Socket): void {
  const userId = socket.data.userId;
  const username = socket.data.username;

  // Join personal notification room and track active online count
  if (userId) {
    socket.join(`user:${userId}`);
    connectedSocketsByUserId.set(userId, (connectedSocketsByUserId.get(userId) ?? 0) + 1);
  }

  // Active track user's current spatial H3 room to optimize socket broadcasts
  let currentParentCellRoom: string | null = null;

  // ─── Location Updates ──────────────────────────────────────────────────────

  socket.on(
    'LOCATION_UPDATED',
    async (
      payload: {
        latitude: number;
        longitude: number;
        speed: number;
        accuracy: number;
        activityType: 'WALKING' | 'RUNNING' | 'CYCLING';
        runId: string;
      },
      ack?: (response: { ok: boolean; reason?: string }) => void,
    ) => {
      try {
        const parsed = locationUpdateSchema.safeParse(payload);
        if (!parsed.success) {
          socket.emit('LOCATION_REJECTED', { reason: 'invalid_payload' });
          ack?.({ ok: false, reason: 'invalid_payload' });
          return;
        }
        const { latitude, longitude, speed, accuracy, activityType, runId } = parsed.data;

        const now = Date.now();
        let updateAllowed = false;
        try {
          updateAllowed = (await redis.set(
            `gps-update-rate:${userId}`,
            String(now),
            'PX',
            750,
            'NX',
          )) === 'OK';
        } catch {
          const previousUpdateAt = lastLocationUpdateByUserId.get(userId) ?? 0;
          updateAllowed = now - previousUpdateAt >= 750;
        }
        if (!socket.connected) return;
        if (!updateAllowed) {
          ack?.({ ok: true });
          return;
        }
        lastLocationUpdateByUserId.set(userId, now);

        // Process location through GPS service (coordinates filter + speed limit validation)
        const result = await getGpsService().processLocationUpdate(
          userId,
          runId,
          latitude,
          longitude,
          speed,
          activityType,
          accuracy,
        );

        if (!result.processed) {
          socket.emit('LOCATION_REJECTED', { reason: result.reason });
          ack?.({ ok: result.reason === 'jitter', reason: result.reason });
          return;
        }

        ack?.({ ok: true });

        // The client may have disconnected while its GPS update was in flight.
        if (!socket.connected) return;

        // Spatial H3 Room Management: Partition users into Resolution 6 parent rooms (~36km²)
        const currentCell = latLngToCell(latitude, longitude, H3_RESOLUTION);
        const parentCell = cellToParent(currentCell, 6);
        const newRoomName = `h3_room:${parentCell}`;

        if (currentParentCellRoom !== newRoomName) {
          // Dynamically transition socket rooms
          if (currentParentCellRoom) {
            socket.leave(currentParentCellRoom);
          }
          socket.join(newRoomName);
          currentParentCellRoom = newRoomName;
        }

        const presence: PresenceState = {
          userId,
          username,
          latitude,
          longitude,
          speed: result.speed ?? speed,
          room: newRoomName,
          updatedAt: now,
        };
        const previousPresence = livePresenceByUserId.get(userId);
        if (previousPresence && previousPresence.room !== newRoomName) {
          removePresenceFromRoom(userId, previousPresence.room);
        }
        livePresenceByUserId.set(userId, presence);
        let roomMembers = presenceByRoom.get(newRoomName);
        if (!roomMembers) {
          roomMembers = new Set();
          presenceByRoom.set(newRoomName, roomMembers);
        }
        roomMembers.add(userId);

        const nearbyPlayers: Omit<PresenceState, 'room' | 'updatedAt'>[] = [];
        for (const memberId of roomMembers) {
          if (memberId === userId) continue;
          const p = livePresenceByUserId.get(memberId);
          if (!p || now - p.updatedAt > 120000) continue;
          const { room: _room, updatedAt: _updatedAt, ...player } = p;
          nearbyPlayers.push(player);
        }

        // Give the sender a snapshot so map markers can render immediately.
        socket.emit('NEARBY_PLAYERS', { players: nearbyPlayers });

        // Broadcast current location to other online players inside the same spatial room
        socket.to(newRoomName).emit('LOCATION_SHARED', {
          userId,
          username,
          latitude,
          longitude,
          speed: presence.speed,
        });

        // ─── Capture Event Triggered ───────────────────────────────────────────
        if (result.captureResult?.captured) {
          const cap = result.captureResult;
          
          // Broadcast capture updates globally to make the game feel active
          io?.emit('TERRITORY_CAPTURED', {
            gridId: cap.gridId,
            gridIds: cap.gridIds ?? (cap.gridId ? [cap.gridId] : []),
            ownerId: userId,
            username: username,
            status: cap.status, // 'claimed', 'recaptured', or 'reclaimed'
            reclaimedCount: cap.reclaimedCount ?? 0,
            xpGained: cap.xpGained ?? 0,
          });

          // Fetch fresh user data to push stats back
          const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { xp: true, level: true },
          });

          if (user) {
            socket.emit('XP_UPDATED', {
              xp: user.xp,
              level: user.level,
              xpGained: cap.xpGained,
              captureSuccess: true,
            });
          }
        }
      } catch (error) {
        console.error(`Error processing LOCATION_UPDATED for user ${userId}:`, error);
      }
    },
  );

  // ─── Run Session States ────────────────────────────────────────────────────

  socket.on('RUN_STARTED', (payload: { runId: string }) => {
    console.log(`🏃 Player ${username} started running session: ${payload.runId}`);
    socket.broadcast.emit('RUN_STARTED', {
      userId,
      username,
      runId: payload.runId,
    });
  });

  socket.on('RUN_ENDED', (payload: { runId: string }) => {
    console.log(`🏁 Player ${username} ended running session: ${payload.runId}`);
    socket.broadcast.emit('RUN_ENDED', {
      userId,
      username,
      runId: payload.runId,
    });
  });

  socket.on('disconnect', () => {
    if (userId) {
      const nextCount = (connectedSocketsByUserId.get(userId) ?? 1) - 1;
      if (nextCount <= 0) {
        connectedSocketsByUserId.delete(userId);
      } else {
        connectedSocketsByUserId.set(userId, nextCount);
        return;
      }
    }
    const presence = livePresenceByUserId.get(userId);
    if (presence) {
      removePresenceFromRoom(userId, presence.room);
      livePresenceByUserId.delete(userId);
    }
    lastLocationUpdateByUserId.delete(userId);
    socket.broadcast.emit('USER_DISCONNECTED', { userId });
  });
}
