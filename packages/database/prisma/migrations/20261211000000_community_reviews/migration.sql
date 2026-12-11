CREATE TABLE "community_reviews" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "rating" INTEGER NOT NULL,
  "comment" VARCHAR(1000) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "community_reviews_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "community_reviews_rating_check" CHECK ("rating" BETWEEN 1 AND 5),
  CONSTRAINT "community_reviews_comment_check" CHECK (char_length(btrim("comment")) BETWEEN 10 AND 1000)
);
CREATE UNIQUE INDEX "community_reviews_userId_key" ON "community_reviews"("userId");
CREATE INDEX "community_reviews_createdAt_idx" ON "community_reviews"("createdAt");
ALTER TABLE "community_reviews" ADD CONSTRAINT "community_reviews_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
