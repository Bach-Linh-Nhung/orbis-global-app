import type { Request, Response, NextFunction } from 'express';
import { verifyToken, type JwtPayload } from '../utils/security.js';
import { db } from '../db/database.js';
import { hasCompanyPermission, isCompanyRole, type CompanyPermission } from '../utils/rbac.js';

export interface AuthRequest extends Request {
  user?: JwtPayload;
}

export function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const payload = verifyToken(token);
    if (payload) {
      req.user = payload;
    }
  }
  next();
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const payload = verifyToken(authHeader.slice(7).trim());
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired session token' });
    return;
  }
  const userRow = db.prepare('SELECT is_suspended, role FROM users WHERE id = ?').get(payload.sub) as
    | { is_suspended: number; role: string }
    | undefined;
  if (!userRow) {
    res.status(401).json({ error: 'Account not found' });
    return;
  }
  if (userRow.is_suspended) {
    res.status(403).json({ error: 'Account is suspended' });
    return;
  }
  req.user = { ...payload, role: userRow.role };
  next();
}

export function requireRole(...roles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const allowed = roles.includes(req.user.role) || (roles.includes('admin') && isCompanyRole(req.user.role));
    if (!allowed) {
      res.status(403).json({ error: `Insufficient permissions. Required role: ${roles.join(' or ')}` });
      return;
    }
    next();
  };
}

export function requireCompanyAccess(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  if (!isCompanyRole(req.user.role)) {
    res.status(403).json({ error: 'Company staff access required (Levels 1–4)' });
    return;
  }
  next();
}

export function requirePermission(permission: CompanyPermission) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!hasCompanyPermission(req.user.role, permission)) {
      res.status(403).json({
        error: `Access denied for role "${req.user.role}". Missing company permission: ${permission}`,
      });
      return;
    }
    next();
  };
}

// Simple sliding-window rate limiter per IP
const rateMap = new Map<string, { count: number; resetAt: number }>();

export function rateLimiter(maxRequests = 300, windowMs = 60_000) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const entry = rateMap.get(ip);
    if (!entry || entry.resetAt < now) {
      rateMap.set(ip, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    entry.count += 1;
    if (entry.count > maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please slow down.' });
      return;
    }
    next();
  };
}
