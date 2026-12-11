import type {
  CommunityReview,
  CommunityReviewInput,
  CommunityReviewsResponse,
} from '@annaconnect/shared';
import { AppError } from '../errors';

export interface ReviewStore {
  list(): Promise<CommunityReviewsResponse>;
  findByUser(userId: string): Promise<CommunityReview | null>;
  isActiveUser(userId: string): Promise<boolean>;
  save(userId: string, input: CommunityReviewInput): Promise<CommunityReview>;
}

export function createReviewService(store: ReviewStore) {
  return {
    list: () => store.list(),
    mine: (userId: string) => store.findByUser(userId),
    async save(userId: string, input: CommunityReviewInput) {
      if (!(await store.isActiveUser(userId))) {
        throw new AppError(
          403,
          'ACCOUNT_INACTIVE',
          'An active account is required to post a review.',
        );
      }
      return store.save(userId, input);
    },
  };
}
export type ReviewService = ReturnType<typeof createReviewService>;
