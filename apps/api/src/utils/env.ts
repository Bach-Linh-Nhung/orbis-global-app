import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_DEV_JWT = 'orbis-global-local-superapp-dev-secret-2026';

// Zero-dependency .env loader (loads repo root .env and apps/api/.env without overriding existing process.env)
export function loadEnvFiles(): void {
  const candidates = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), '../../.env'),
    path.resolve(process.cwd(), 'apps/api/.env'),
  ];
  for (const file of candidates) {
    if (!fs.existsSync(file)) continue;
    try {
      const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;
        const idx = line.indexOf('=');
        if (idx <= 0) continue;
        const key = line.slice(0, idx).trim();
        let val = line.slice(idx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        if (process.env[key] === undefined) {
          process.env[key] = val;
        }
      }
    } catch {
      // Ignore unreadable env files
    }
  }
}

loadEnvFiles();

export function getJwtSecret(): string {
  return process.env.JWT_SECRET || DEFAULT_DEV_JWT;
}

export function isUsingDefaultJwtSecret(): boolean {
  const secret = process.env.JWT_SECRET;
  const weakSecrets = new Set([DEFAULT_DEV_JWT, 'change-me-in-prod', 'change-me', 'secret', 'orbis-secret', 'dev-secret']);
  return !secret || weakSecrets.has(secret) || secret.length < 24;
}

export function isSandboxEnvironment(): boolean {
  return String(process.env.ORBIS_ENV || '').toLowerCase() === 'sandbox';
}

export function isDemoModeEnabled(): boolean {
  if (process.env.NODE_ENV === 'production' && !isSandboxEnvironment()) return false;
  return String(process.env.ENABLE_DEMO_MODE ?? 'true').toLowerCase() !== 'false';
}

export function getProductionReadiness() {
  const jwtReady = !isUsingDefaultJwtSecret();
  const stripeReady = Boolean(process.env.STRIPE_SECRET_KEY);
  const geminiReady = Boolean(process.env.GEMINI_API_KEY);
  const corsRestricted = Boolean(process.env.CORS_ORIGIN && process.env.CORS_ORIGIN !== '*');
  const demoDisabled = !isDemoModeEnabled();

  return {
    nodeEnv: process.env.NODE_ENV || 'development',
    demoModeEnabled: !demoDisabled,
    checks: [
      {
        id: 'jwt_secret',
        label: 'Strong JWT_SECRET (>= 24 chars)',
        ready: jwtReady,
        action: jwtReady ? 'Configured' : 'Set a random 32+ char JWT_SECRET in .env before public launch',
      },
      {
        id: 'stripe_live',
        label: 'Stripe Live Payment Gateway',
        ready: stripeReady,
        action: stripeReady ? 'Live Stripe API active' : 'Add STRIPE_SECRET_KEY in .env to accept real cards/Apple Pay',
      },
      {
        id: 'gemini_ai',
        label: 'Gemini 2.0 Flash Commercial AI',
        ready: geminiReady,
        action: geminiReady ? 'Live Gemini 2.0 Flash active' : 'Add GEMINI_API_KEY in .env (local NLP fallback is active)',
      },
      {
        id: 'cors_origin',
        label: 'Restricted Production CORS_ORIGIN',
        ready: corsRestricted,
        action: corsRestricted ? `Locked to ${process.env.CORS_ORIGIN}` : 'Set CORS_ORIGIN=https://yourdomain.com in .env',
      },
      {
        id: 'demo_mode',
        label: 'Demo 1-Click Accounts Disabled',
        ready: demoDisabled,
        action: demoDisabled ? 'Disabled for production' : 'Set ENABLE_DEMO_MODE=false in .env when launching publicly',
      },
    ],
  };
}
