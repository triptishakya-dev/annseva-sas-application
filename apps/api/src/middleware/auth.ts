import type { RequestHandler } from 'express';
import type { RoleName } from '@annaconnect/shared';
import { verifyAccessToken } from '../services/tokens';

export type AuthContext = {
  userId: string;
  roles: RoleName[];
};

function extractBearerToken(authorization: string | undefined): string | null {
  if (!authorization) return null;
  const [scheme, token] = authorization.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) return null;
  return token.trim() || null;
}

/** Require a valid Bearer access token and populate res.locals.auth. */
export function authenticate(jwtSecret: string): RequestHandler {
  return (req, res, next) => {
    const token = extractBearerToken(req.headers.authorization);
    const payload = token ? verifyAccessToken(token, jwtSecret) : null;
    if (!payload) {
      res.status(401).json({
        error: { code: 'UNAUTHORIZED', message: 'Authentication required.' },
        requestId: res.locals.requestId,
      });
      return;
    }

    res.locals.auth = {
      userId: payload.sub,
      roles: payload.roles,
    } satisfies AuthContext;
    next();
  };
}

/** Populate res.locals.auth when a valid Bearer token is present; otherwise proceed anonymously. */
export function optionalAuthenticate(jwtSecret: string): RequestHandler {
  return (req, res, next) => {
    const token = extractBearerToken(req.headers.authorization);
    const payload = token ? verifyAccessToken(token, jwtSecret) : null;
    if (payload) {
      res.locals.auth = {
        userId: payload.sub,
        roles: payload.roles,
      } satisfies AuthContext;
    }
    next();
  };
}

/** Require at least one matching role on an authenticated request. */
export function requireRoles(...allowedRoles: RoleName[]): RequestHandler {
  return (_req, res, next) => {
    const auth = res.locals.auth as AuthContext | undefined;
    if (!auth) {
      res.status(401).json({
        error: { code: 'UNAUTHORIZED', message: 'Authentication required.' },
        requestId: res.locals.requestId,
      });
      return;
    }

    const permitted = auth.roles.some((role) => allowedRoles.includes(role));
    if (!permitted) {
      res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'You do not have permission to access this resource.',
        },
        requestId: res.locals.requestId,
      });
      return;
    }

    next();
  };
}
