import { database } from '@annaconnect/database';
import type { CommunityReview } from '@annaconnect/shared';
import type { ReviewStore } from './reviews';

const authorInclude = {
  user: { select: { profile: { select: { displayName: true } } } },
} as const;
function toReview(row: {
  id: string;
  rating: number;
  comment: string;
  createdAt: Date;
  user: { profile: { displayName: string } | null };
}): CommunityReview {
  return {
    id: row.id,
    rating: row.rating,
    comment: row.comment,
    createdAt: row.createdAt.toISOString(),
    author: row.user.profile?.displayName ?? 'Community member',
  };
}
export function createPrismaReviewStore(): ReviewStore {
  return {
    async list() {
      const where = { user: { status: 'ACTIVE' as const } };
      const [rows, stats] = await database.$transaction([
        database.communityReview.findMany({
          where,
          include: authorInclude,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: 12,
        }),
        database.communityReview.aggregate({
          where,
          _avg: { rating: true },
          _count: true,
        }),
      ]);
      return {
        reviews: rows.map(toReview),
        total: stats._count,
        averageRating: stats._avg.rating,
      };
    },
    async findByUser(userId) {
      const row = await database.communityReview.findUnique({
        where: { userId },
        include: authorInclude,
      });
      return row ? toReview(row) : null;
    },
    async isActiveUser(userId) {
      return Boolean(
        await database.user.findFirst({
          where: { id: userId, status: 'ACTIVE' },
          select: { id: true },
        }),
      );
    },
    async save(userId, input) {
      return toReview(
        await database.communityReview.upsert({
          where: { userId },
          create: { userId, ...input },
          update: input,
          include: authorInclude,
        }),
      );
    },
  };
}
