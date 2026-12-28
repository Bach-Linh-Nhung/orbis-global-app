import type { Request, Response, NextFunction } from 'express';

const startedAt = new Date().toISOString();
const startMs = Date.now();
let totalRequests = 0;
let totalErrors5xx = 0;
let totalLatencyMs = 0;

export function telemetryMiddleware(req: Request, res: Response, next: NextFunction): void {
  const t0 = performance.now();
  res.on('finish', () => {
    if (!req.path.startsWith('/api/')) return;
    totalRequests += 1;
    totalLatencyMs += performance.now() - t0;
    if (res.statusCode >= 500) {
      totalErrors5xx += 1;
    }
  });
  next();
}

export function getTelemetry() {
  const mem = process.memoryUsage();
  return {
    startedAt,
    uptimeSec: Math.floor((Date.now() - startMs) / 1000),
    totalApiRequests: totalRequests,
    error5xxCount: totalErrors5xx,
    avgLatencyMs: totalRequests > 0 ? Number((totalLatencyMs / totalRequests).toFixed(2)) : 0,
    memoryRssMb: Number((mem.rss / 1024 / 1024).toFixed(1)),
    heapUsedMb: Number((mem.heapUsed / 1024 / 1024).toFixed(1)),
  };
}
