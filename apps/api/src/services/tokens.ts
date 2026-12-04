import {
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';
import { roleSchema, type RoleName } from '@annaconnect/shared';
import { z } from 'zod';

export type AccessTokenPayload = {
  sub: string;
  roles: RoleName[];
};

const jwtClaimsSchema = z.object({
  sub: z.string().uuid(),
  roles: z.array(roleSchema).min(1),
  iat: z.number().int(),
  exp: z.number().int(),
  jti: z.string().min(1),
});

function encodeBase64Url(input: string): string {
  return Buffer.from(input, 'utf8').toString('base64url');
}

function decodeBase64Url(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

/** Sign an HS256 JWT access token using HMAC-SHA256. */
export function signAccessToken(
  payload: AccessTokenPayload,
  secret: string,
  ttlSeconds: number,
  nowMs = Date.now(),
): string {
  const iat = Math.floor(nowMs / 1000);
  const exp = iat + ttlSeconds;
  const header = encodeBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = encodeBase64Url(
    JSON.stringify({
      sub: payload.sub,
      roles: payload.roles,
      iat,
      exp,
      jti: randomUUID(),
    }),
  );
  const signingInput = `${header}.${body}`;
  const signature = createHmac('sha256', secret)
    .update(signingInput)
    .digest('base64url');
  return `${signingInput}.${signature}`;
}

/** Verify an HS256 JWT access token and return its claims if valid and unexpired. */
export function verifyAccessToken(
  token: string,
  secret: string,
  nowMs = Date.now(),
): AccessTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerPart, bodyPart, sigPart] = parts;
  if (!headerPart || !bodyPart || !sigPart) return null;

  try {
    const header = JSON.parse(decodeBase64Url(headerPart)) as {
      alg?: unknown;
      typ?: unknown;
    };
    if (header.alg !== 'HS256' || header.typ !== 'JWT') return null;

    const expectedSig = createHmac('sha256', secret)
      .update(`${headerPart}.${bodyPart}`)
      .digest();
    const actualSig = Buffer.from(sigPart, 'base64url');
    if (
      actualSig.length !== expectedSig.length ||
      !timingSafeEqual(actualSig, expectedSig)
    ) {
      return null;
    }

    const parsed = jwtClaimsSchema.safeParse(
      JSON.parse(decodeBase64Url(bodyPart)),
    );
    if (!parsed.success) return null;

    const nowSeconds = Math.floor(nowMs / 1000);
    if (parsed.data.exp <= nowSeconds) return null;

    return { sub: parsed.data.sub, roles: parsed.data.roles };
  } catch {
    return null;
  }
}

/** Generate an opaque, cryptographically random refresh token. */
export function generateRefreshToken(): string {
  return randomBytes(48).toString('base64url');
}

/** Hash a refresh token to a 64-character SHA-256 hex digest for DB storage. */
export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
