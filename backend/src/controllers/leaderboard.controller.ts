import { FastifyRequest, FastifyReply } from 'fastify';
import { LeaderboardService } from '../services/leaderboard.service.js';
import { successResponse, errorResponse } from '../utils/response.js';
import type { GetLeaderboardInput } from '../validators/leaderboard.validator.js';

export class LeaderboardController {
  private leaderboardService = new LeaderboardService();

  /**
   * Get leaderboard rankings based on parameters.
   */
  getRanking = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    try {
      const userId = request.user?.userId;
      if (!userId) {
        reply.status(401).send(errorResponse('Unauthorized'));
        return;
      }

      const { type, period, page, limit } = request.query as GetLeaderboardInput;
      const rankings = await this.leaderboardService.getLeaderboard(userId, type, period, limit, page);

      reply.status(200).send(
        successResponse({
          rankings, type, period, page, limit,
        }, 'Leaderboard rankings retrieved successfully'),
      );
    } catch (error: any) {
      reply.status(500).send(errorResponse(error.message));
    }
  };
}
