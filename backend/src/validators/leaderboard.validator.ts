import { z } from 'zod';
import { PAGINATION } from '../config/constants.js';

const size = z.coerce.number().int().min(1).max(PAGINATION.MAX_PAGE_SIZE);
const uppercase = z.string().trim().toUpperCase();

// Accept the original all/pageSize parameters as well as GLOBAL/limit.
export const getLeaderboardSchema = z.object({
  type: uppercase.pipe(z.enum(['XP', 'DISTANCE', 'TERRITORIES'])).default('XP'),
  period: uppercase.pipe(z.enum(['ALL', 'GLOBAL', 'WEEKLY', 'MONTHLY', 'FRIENDS'])).default('GLOBAL'),
  page: z.coerce.number().int().min(1).max(PAGINATION.MAX_PAGE).default(1),
  pageSize: size.optional(),
  limit: size.optional(),
}).transform(({ type, period, page, pageSize, limit }) => ({
  type,
  period: period === 'ALL' ? 'GLOBAL' as const : period,
  page,
  limit: limit ?? pageSize ?? PAGINATION.DEFAULT_PAGE_SIZE,
}));

export type GetLeaderboardInput = z.infer<typeof getLeaderboardSchema>;
