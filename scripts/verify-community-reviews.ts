import { randomUUID } from 'node:crypto';
import { database } from '../packages/database/src/index';
import { signAccessToken } from '../apps/api/src/services/tokens';
async function main() {
  const id = randomUUID();
  const base = 'http://127.0.0.1:4200/api/v1/reviews';
  try {
    await database.user.create({
      data: {
        id,
        email: `review-check-${id}@example.invalid`,
        profile: { create: { displayName: 'Temporary review verification' } },
      },
    });
    const token = signAccessToken(
      { sub: id, roles: ['USER'] },
      process.env.JWT_ACCESS_SECRET!,
      60,
    );
    for (const rating of [5, 4]) {
      const response = await fetch('http://127.0.0.1:3200/api/reviews', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `ac_access=${token}`,
          Origin: 'http://127.0.0.1:3200',
        },
        body: JSON.stringify({
          rating,
          comment:
            'Temporary automated verification of saved community reviews.',
        }),
      });
      if (!response.ok)
        throw new Error(`Review save failed: ${response.status}`);
    }
    const rows = await database.communityReview.findMany({
      where: { userId: id },
    });
    if (rows.length !== 1 || rows[0]?.rating !== 4)
      throw new Error('Review update did not persist correctly.');
    const listed = (await (await fetch(base)).json()) as {
      data: { reviews: { id: string; rating: number; author: string }[] };
    };
    if (
      !listed.data.reviews.some(
        (row) =>
          row.id === rows[0]?.id &&
          row.rating === 4 &&
          row.author === 'Temporary review verification',
      )
    )
      throw new Error('Saved review not publicly visible.');
    const unauthorized = await fetch('http://127.0.0.1:3200/api/reviews', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://127.0.0.1:3200',
      },
      body: JSON.stringify({
        rating: 5,
        comment: 'This request must not create a review.',
      }),
    });
    if (unauthorized.status !== 401)
      throw new Error('Unauthenticated web write was not rejected.');
    const crossOrigin = await fetch('http://127.0.0.1:3200/api/reviews', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://example.invalid',
      },
      body: '{}',
    });
    if (crossOrigin.status !== 403)
      throw new Error('Cross-origin write was not rejected.');
    console.log(
      'PASS: review creation, durable update, single review per member, public author display, web authentication and CSRF.',
    );
  } finally {
    await database.user.deleteMany({ where: { id } });
    await database.$disconnect();
    console.log('Temporary review and account removed.');
  }
}
void main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
