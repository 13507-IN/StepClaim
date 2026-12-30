import { FastifyRequest, FastifyReply } from 'fastify';
import { RunService } from '../services/run.service.js';
import { RunRepository } from '../repositories/run.repository.js';
import { GpsService } from '../services/gps.service.js';
import { successResponse, errorResponse } from '../utils/response.js';
import type { RunHistoryQuery } from '../validators/run.validator.js';

export class RunController {
  private runService = new RunService();
  private runRepo = new RunRepository();
  private gpsService = new GpsService();

  /**
   * Start a run tracking session.
   */
  start = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    try {
      const userId = request.user?.userId;
      if (!userId) {
        reply.status(401).send(errorResponse('Unauthorized'));
        return;
      }

      const run = await this.runService.startRun(userId);
      reply.status(201).send(successResponse(run, 'Run started successfully'));
    } catch (error: any) {
      reply.status(400).send(errorResponse(error.message));
    }
  };

  /**
   * End and commit an active run tracking session.
   */
  end = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    try {
      const userId = request.user?.userId;
      if (!userId) {
        reply.status(401).send(errorResponse('Unauthorized'));
        return;
      }

      const { runId, activityType } = request.body as {
        runId: string;
        activityType: 'WALKING' | 'RUNNING' | 'CYCLING';
      };

      const result = await this.runService.endRun(runId, userId, activityType);
      reply.status(200).send(successResponse(result, 'Run ended successfully'));
    } catch (error: any) {
      reply.status(400).send(errorResponse(error.message));
    }
  };

  /**
   * Get paginated run history logs for the current user.
   */
  history = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    try {
      const userId = request.user?.userId;
      if (!userId) {
        reply.status(401).send(errorResponse('Unauthorized'));
        return;
      }

      const { limit, page } = request.query as RunHistoryQuery;
      const runs = await this.runRepo.findByUserId(userId, limit, (page - 1) * limit);
      reply.status(200).send(successResponse({ runs, page, limit }, 'Run history retrieved successfully'));
    } catch (error: any) {
      reply.status(500).send(errorResponse(error.message));
    }
  };

  /**
   * Get detailed info of a specific run (including geolocations list).
   */
  details = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    try {
      const userId = request.user?.userId;
      const { id } = request.params as { id: string };

      if (!userId) {
        reply.status(401).send(errorResponse('Unauthorized'));
        return;
      }

      const run = await this.runRepo.findById(id);
      if (!run) {
        reply.status(404).send(errorResponse('Run not found'));
        return;
      }

      if (run.userId !== userId) {
        reply.status(403).send(errorResponse('Forbidden'));
        return;
      }

      reply.status(200).send(successResponse(run, 'Run details retrieved successfully'));
    } catch (error: any) {
      reply.status(500).send(errorResponse(error.message));
    }
  };

  /**
   * Public shareable run summary and sanitized GPS trackpoints (no PII).
   */
  publicDetails = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    try {
      const { id } = request.params as { id: string };
      const run = await this.runRepo.findPublicById(id);

      if (!run) {
        reply.status(404).send(errorResponse('Run not found'));
        return;
      }

      const publicPayload = {
        id: run.id,
        startTime: run.startTime,
        endTime: run.endTime,
        distance: run.distance,
        duration: run.duration,
        averageSpeed: run.averageSpeed,
        xpGained: run.xpGained,
        capturedHexes: run.capturedHexes || [],
        username: run.user.username,
        userLevel: run.user.level,
        locations: run.locations,
      };

      reply.status(200).send(successResponse(publicPayload, 'Public run details retrieved successfully'));
    } catch (error: any) {
      reply.status(500).send(errorResponse(error.message));
    }
  };

  /**
   * Log a location trackpoint update via HTTP REST.
   */
  trackpoint = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    try {
      const userId = request.user?.userId;
      if (!userId) {
        reply.status(401).send(errorResponse('Unauthorized'));
        return;
      }

      const { latitude, longitude, speed, activityType, runId, accuracy } = request.body as {
        latitude: number;
        longitude: number;
        speed: number;
        accuracy: number;
        activityType: 'WALKING' | 'RUNNING' | 'CYCLING';
        runId: string;
      };

      const result = await this.gpsService.processLocationUpdate(
        userId,
        runId,
        latitude,
        longitude,
        speed,
        activityType,
        accuracy,
      );

      reply.status(200).send(successResponse(result, 'Location processed successfully'));
    } catch (error: any) {
      reply.status(400).send(errorResponse(error.message));
    }
  };
}
