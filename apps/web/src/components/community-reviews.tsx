'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  communityReviewInputSchema,
  communityReviewSchema,
  communityReviewsResponseSchema,
} from '@annaconnect/shared';
import { fetchCurrentUser } from '@/lib/auth-client';

async function readJson(path: string) {
  const response = await fetch(path, {
    cache: 'no-store',
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok)
    throw new Error('Unable to load reviews. Please try again.');
  return response.json();
}

export function CommunityReviews() {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <ReviewsContent />
    </QueryClientProvider>
  );
}

function ReviewsContent() {
  const client = useQueryClient();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const user = useQuery({
    queryKey: ['review-user'],
    queryFn: fetchCurrentUser,
    retry: false,
  });
  const reviews = useQuery({
    queryKey: ['community-reviews'],
    queryFn: async () =>
      communityReviewsResponseSchema.parse(
        (await readJson('/api/reviews')).data,
      ),
    retry: false,
  });
  const mine = useQuery({
    queryKey: ['my-community-review', user.data?.id],
    queryFn: async () =>
      communityReviewSchema
        .nullable()
        .parse((await readJson('/api/reviews/mine')).data.review),
    enabled: Boolean(user.data),
    retry: false,
  });
  const currentRating = editing ? rating : (mine.data?.rating ?? rating);
  const currentComment = editing ? comment : (mine.data?.comment ?? comment);
  function startEditing() {
    if (!editing) {
      setRating(mine.data?.rating ?? rating);
      setComment(mine.data?.comment ?? comment);
      setEditing(true);
    }
    setNotice(null);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const parsed = communityReviewInputSchema.safeParse({
      rating: currentRating,
      comment: currentComment,
    });
    if (!parsed.success) {
      setError(
        currentRating === 0
          ? 'Choose a star rating first.'
          : (parsed.error.issues[0]?.message ?? 'Please check your review.'),
      );
      return;
    }
    setSaving(true);
    try {
      const response = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
        signal: AbortSignal.timeout(15000),
      });
      const body = await response.json();
      if (!response.ok)
        throw new Error(body.error?.message ?? 'Unable to save your review.');
      const saved = communityReviewSchema.parse(body.data.review);
      client.setQueryData(['my-community-review', user.data?.id], saved);
      setRating(saved.rating);
      setComment(saved.comment);
      setEditing(false);
      await client.invalidateQueries({ queryKey: ['community-reviews'] });
      setNotice('Thank you! Your review has been shared with the community.');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to save your review. Please try again.',
      );
    } finally {
      setSaving(false);
    }
  }
  const data = reviews.data;
  return (
    <section
      className="community-reviews-section"
      id="reviews"
      aria-labelledby="reviews-heading"
    >
      <div className="section-heading">
        <div>
          <p className="eyebrow">YOUR VOICE MATTERS</p>
          <h2 id="reviews-heading">
            From our community,
            <br />
            <em>with love.</em>
          </h2>
        </div>
        <p>
          Had a meal, hosted a gathering, or found a little kindness?
          <br />
          Tell us about your AnnaConnect experience.
        </p>
      </div>
      <div className="reviews-layout">
        <div className="reviews-list" aria-live="polite">
          {data && data.total > 0 && (
            <div className="review-summary">
              <strong>{data.averageRating?.toFixed(1)}</strong>
              <div>
                <span className="review-stars" aria-hidden="true">
                  ★
                </span>
                <span>
                  {' '}
                  out of 5 · {data.total}{' '}
                  {data.total === 1 ? 'review' : 'reviews'}
                </span>
                <small>One voice. One experience. Every review counts.</small>
              </div>
            </div>
          )}
          {reviews.isPending && (
            <p className="quiet">Loading community stories…</p>
          )}
          {reviews.isError && (
            <div className="auth-error" role="alert">
              We couldn&apos;t load reviews.{' '}
              <button
                type="button"
                className="review-retry"
                onClick={() => void reviews.refetch()}
              >
                Try again
              </button>
            </div>
          )}
          {data?.total === 0 && (
            <div className="reviews-empty">
              <span aria-hidden="true">“</span>
              <h3>Every story starts with someone.</h3>
              <p>
                Be the first to share your experience. Your words could help
                someone feel welcome.
              </p>
              <a href="#review-form" className="text-link">
                Write the first review ↗
              </a>
            </div>
          )}
          {data?.reviews.map((review) => (
            <article className="community-review-card" key={review.id}>
              <div className="review-card-top">
                <span className="review-avatar" aria-hidden="true">
                  {review.author.charAt(0).toUpperCase()}
                </span>
                <div>
                  <strong>{review.author}</strong>
                  <time dateTime={review.createdAt}>
                    {new Date(review.createdAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                      timeZone: 'Asia/Kolkata',
                    })}
                  </time>
                </div>
                <span
                  className="review-stars"
                  aria-label={`${review.rating} out of 5 stars`}
                >
                  {'★'.repeat(review.rating)}
                  <span className="empty-stars">
                    {'☆'.repeat(5 - review.rating)}
                  </span>
                </span>
              </div>
              <p>{review.comment}</p>
            </article>
          ))}
          {data && data.total > 12 && (
            <p className="quiet">
              Showing the 12 most recent community reviews.
            </p>
          )}
        </div>
        <div className="review-form-card" id="review-form">
          <p className="eyebrow">A FEW WORDS CAN MAKE A DIFFERENCE</p>
          <h3>
            {mine.data ? 'Your community story' : 'Share your experience.'}
          </h3>
          {user.isPending ? (
            <p className="quiet">Checking your session…</p>
          ) : user.isError ? (
            <p className="auth-error">
              We couldn&apos;t check your account.{' '}
              <button
                className="review-retry"
                onClick={() => void user.refetch()}
              >
                Try again
              </button>
            </p>
          ) : !user.data ? (
            <div className="review-signin">
              <p>
                Sign in to leave a rating and review. Your experience matters,
                and we&apos;d love to hear it.
              </p>
              <Link href="/login?next=%2F%23reviews" className="primary">
                Sign in to write a review ↗
              </Link>
              <p>
                New here?{' '}
                <Link href="/register?next=%2F%23reviews">
                  Join our community
                </Link>
              </p>
            </div>
          ) : mine.isPending ? (
            <p className="quiet">Loading your review…</p>
          ) : mine.isError ? (
            <p className="auth-error">
              We couldn&apos;t load your review.{' '}
              <button
                className="review-retry"
                onClick={() => void mine.refetch()}
              >
                Try again
              </button>
            </p>
          ) : (
            <form onSubmit={submit} className="review-form">
              <p className="review-author">
                Sharing as{' '}
                <strong>
                  {user.data.profile?.displayName ?? 'Community member'}
                </strong>
              </p>
              <fieldset disabled={saving}>
                <legend>Your rating</legend>
                <div className="rating-options">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <label
                      key={value}
                      className={
                        value <= currentRating
                          ? 'rating-option selected'
                          : 'rating-option'
                      }
                    >
                      <input
                        type="radio"
                        name="rating"
                        value={value}
                        checked={currentRating === value}
                        onChange={() => {
                          startEditing();
                          setRating(value);
                        }}
                      />
                      <span aria-hidden="true">★</span>
                      <span className="sr-only">
                        {value} {value === 1 ? 'star' : 'stars'}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="review-comment-label" htmlFor="review-comment">
                Your experience
                <textarea
                  id="review-comment"
                  value={currentComment}
                  onChange={(event) => {
                    startEditing();
                    setComment(event.target.value);
                  }}
                  minLength={10}
                  maxLength={1000}
                  required
                  rows={5}
                  disabled={saving}
                  placeholder="What made your experience special? What could we do better?"
                />
              </label>
              <span className="review-character-count">
                {currentComment.length}/1000
              </span>
              <p className="review-public-note">
                Your name, rating, and review will be public. Please be kind and
                avoid sharing personal contact details.
              </p>
              {error && (
                <p className="auth-error" role="alert">
                  {error}
                </p>
              )}
              {notice && (
                <p className="auth-notice" role="status">
                  {notice}
                </p>
              )}
              <button className="auth-submit" type="submit" disabled={saving}>
                {saving
                  ? 'Sharing your story…'
                  : mine.data
                    ? 'Update your review ↗'
                    : 'Share your review ↗'}
              </button>
              <small className="quiet">
                One review per member. You can update yours anytime.
              </small>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
