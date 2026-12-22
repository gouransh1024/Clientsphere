import { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import { UserRole } from '../config';
import { AuthPayload, verifyJwt, logStructured } from '../config/security';

export interface AuthenticatedRequest extends Request {
  requestId: string;
  user?: AuthPayload;
}

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction) {
  const incoming = req.header('x-request-id');
  const id = incoming && incoming.trim().length > 0 ? incoming.trim() : crypto.randomUUID();
  (req as AuthenticatedRequest).requestId = id;
  res.setHeader('X-Request-Id', id);
  const start = Date.now();
  res.on('finish', () => {
    logStructured('info', 'http_request', {
      requestId: id,
      method: req.method,
      path: req.originalUrl,
      status: res.statusCode,
      durationMs: Date.now() - start,
    });
  });
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const authReq = req as AuthenticatedRequest;
  const header = req.header('authorization');
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Missing or invalid Authorization header' },
      requestId: authReq.requestId,
    });
    return;
  }
  const token = header.slice(7).trim();
  const payload = verifyJwt(token, 'access');
  if (!payload) {
    res.status(401).json({
      success: false,
      error: { code: 'TOKEN_INVALID', message: 'Access token is invalid or expired' },
      requestId: authReq.requestId,
    });
    return;
  }
  authReq.user = payload;
  next();
}

export function requireRoles(allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const authReq = req as AuthenticatedRequest;
    if (!authReq.user) {
      res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
        requestId: authReq.requestId,
      });
      return;
    }
    if (!allowedRoles.includes(authReq.user.role)) {
      logStructured('warn', 'rbac_denied', {
        requestId: authReq.requestId,
        userId: authReq.user.sub,
        role: authReq.user.role,
        requiredRoles: allowedRoles,
        path: req.originalUrl,
      });
      res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: `Role '${authReq.user.role}' is not authorized to access this resource.`,
        },
        requestId: authReq.requestId,
      });
      return;
    }
    next();
  };
}

export function sendOk(req: Request, res: Response, data: unknown, status = 200, meta?: Record<string, unknown>) {
  const authReq = req as AuthenticatedRequest;
  res.status(status).json({
    success: true,
    data,
    ...(meta ? { meta } : {}),
    requestId: authReq.requestId,
  });
}

export function sendError(
  req: Request,
  res: Response,
  status: number,
  code: string,
  message: string,
  details?: unknown
) {
  const authReq = req as AuthenticatedRequest;
  res.status(status).json({
    success: false,
    error: { code, message, ...(details !== undefined ? { details } : {}) },
    requestId: authReq.requestId,
  });
}

export function errorHandler(err: Error, req: Request, res: Response, _next: NextFunction) {
  const authReq = req as AuthenticatedRequest;
  logStructured('error', 'unhandled_error', {
    requestId: authReq.requestId,
    message: err.message,
  });
  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected server error occurred. Please reference the requestId.',
    },
    requestId: authReq.requestId,
  });
}
