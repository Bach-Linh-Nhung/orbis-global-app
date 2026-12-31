import crypto from 'node:crypto';
import { db } from '../db/database.js';
import { isSandboxEnvironment } from '../utils/env.js';

export function assertNoLiveStripeKeyOnSandbox(stripeKey?: string): void {
  if (!isSandboxEnvironment() || !stripeKey) return;
  if (!stripeKey.startsWith('sk_test_')) {
    throw new Error('Live Stripe keys are strictly blocked in Sandbox mode; use a sk_test_... key only.');
  }
}

export interface PaymentIntentResult {
  intentId: string;
  clientSecret: string;
  provider: 'stripe_live' | 'orbis_sandbox';
  amountCents: number;
  currency: string;
  status: string;
}

export function getIntegrationsStatus() {
  return {
    stripe: {
      configured: Boolean(process.env.STRIPE_SECRET_KEY),
      mode: process.env.STRIPE_SECRET_KEY ? 'live_api' : 'orbis_sandbox_gateway',
      envKey: 'STRIPE_SECRET_KEY',
    },
    geminiAi: {
      configured: Boolean(process.env.GEMINI_API_KEY),
      mode: process.env.GEMINI_API_KEY ? 'gemini_2_flash_live' : 'local_nlp_deterministic_engine',
      envKey: 'GEMINI_API_KEY',
    },
    translation: {
      configured: true,
      mode: process.env.GEMINI_API_KEY ? 'gemini_neural_plus_cache' : 'google_neural_gtx_plus_sqlite_cache',
      envKey: 'GEMINI_API_KEY / GOOGLE_TRANSLATE_API_KEY',
    },
  };
}

function isSandboxAllowed(): boolean {
  if (process.env.NODE_ENV === 'production') return false;
  return String(process.env.ALLOW_SANDBOX_PAYMENTS ?? 'true').toLowerCase() !== 'false';
}

export async function createPaymentIntent(params: {
  amountUsd: number;
  currency?: string;
  description: string;
  metadata?: Record<string, string>;
}): Promise<PaymentIntentResult> {
  const amountCents = Math.max(50, Math.round(params.amountUsd * 100));
  const currency = (params.currency || 'usd').toLowerCase();
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  assertNoLiveStripeKeyOnSandbox(stripeKey);

  if (stripeKey) {
    const form = new URLSearchParams();
    form.set('amount', String(amountCents));
    form.set('currency', currency);
    form.set('description', params.description);
    form.set('automatic_payment_methods[enabled]', 'true');
    if (params.metadata) {
      for (const [k, v] of Object.entries(params.metadata)) {
        form.set(`metadata[${k}]`, v);
      }
    }
    const res = await fetch('https://api.stripe.com/v1/payment_intents', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    });
    const data = (await res.json().catch(() => ({}))) as {
      id?: string;
      client_secret?: string;
      status?: string;
      error?: { message?: string };
    };
    if (!res.ok || !data.id) {
      throw new Error(data.error?.message || `Payment provider error (HTTP ${res.status})`);
    }
    const status = data.status || 'requires_payment_method';
    db.prepare(
      `INSERT OR REPLACE INTO payment_intents (intent_id, user_id, business_id, amount_cents, currency, provider, status)
       VALUES (?, ?, ?, ?, ?, 'stripe_live', ?)`
    ).run(data.id, params.metadata?.userId || '', params.metadata?.businessId || null, amountCents, currency, status);
    return {
      intentId: data.id,
      clientSecret: data.client_secret || '',
      provider: 'stripe_live',
      amountCents,
      currency,
      status,
    };
  }

  if (!isSandboxAllowed()) {
    throw new Error('Live payment gateway (STRIPE_SECRET_KEY) is required in production');
  }

  const intentId = `pi_orbis_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
  const clientSecret = `${intentId}_secret_${crypto.randomBytes(8).toString('hex')}`;
  db.prepare(
    `INSERT OR REPLACE INTO payment_intents (intent_id, user_id, business_id, amount_cents, currency, provider, status)
     VALUES (?, ?, ?, ?, ?, 'orbis_sandbox', 'succeeded')`
  ).run(intentId, params.metadata?.userId || '', params.metadata?.businessId || null, amountCents, currency);
  return {
    intentId,
    clientSecret,
    provider: 'orbis_sandbox',
    amountCents,
    currency,
    status: 'succeeded',
  };
}

export async function verifyPaymentIntent(intentId: string): Promise<{
  intentId: string;
  provider: 'stripe_live' | 'orbis_sandbox';
  amountCents: number;
  currency: string;
  status: string;
  userId?: string;
  businessId?: string;
}> {
  const localIntent = db.prepare('SELECT * FROM payment_intents WHERE intent_id = ?').get(intentId) as
    | { intent_id: string; user_id: string; business_id: string | null; amount_cents: number; currency: string; provider: string; status: string }
    | undefined;
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (stripeKey) {
    const res = await fetch(`https://api.stripe.com/v1/payment_intents/${encodeURIComponent(intentId)}`, {
      headers: { Authorization: `Bearer ${stripeKey}` },
    });
    const data = (await res.json().catch(() => ({}))) as {
      id?: string;
      amount?: number;
      amount_received?: number;
      currency?: string;
      status?: string;
      metadata?: Record<string, string>;
      error?: { message?: string };
    };
    if (!res.ok || !data.id) {
      throw new Error(data.error?.message || `Unable to verify payment intent (${res.status})`);
    }
    return {
      intentId: data.id,
      provider: 'stripe_live',
      amountCents: Number(data.amount_received || data.amount || 0),
      currency: String(data.currency || 'usd').toLowerCase(),
      status: String(data.status || 'requires_payment_method'),
      userId: data.metadata?.userId || localIntent?.user_id,
      businessId: data.metadata?.businessId || localIntent?.business_id || undefined,
    };
  }

  if (!isSandboxAllowed() || !intentId.startsWith('pi_orbis_') || !localIntent) {
    throw new Error('Invalid or unverified payment intent');
  }
  return {
    intentId: localIntent.intent_id,
    provider: 'orbis_sandbox',
    amountCents: localIntent.amount_cents,
    currency: localIntent.currency,
    status: localIntent.status,
    userId: localIntent.user_id,
    businessId: localIntent.business_id || undefined,
  };
}

export interface RefundResult {
  provider: 'stripe_live' | 'orbis_sandbox';
  refundId: string;
  status: 'succeeded' | 'pending' | 'failed';
}

export async function refundStripePayment(intentId: string, idempotencyKey?: string): Promise<RefundResult> {
  if (!intentId || !intentId.startsWith('pi_')) {
    throw new Error('Missing or invalid paymentIntentId for refund');
  }
  const isSandboxIntent = intentId.startsWith('pi_orbis_');
  if (isSandboxIntent) {
    if (!isSandboxAllowed()) {
      throw new Error('Sandbox refunds are disabled in production without ALLOW_SANDBOX_PAYMENTS=true');
    }
    return {
      provider: 'orbis_sandbox',
      refundId: `re_orbis_${Date.now().toString(36)}`,
      status: 'succeeded',
    };
  }

  const stripeKey = process.env.STRIPE_SECRET_KEY;
  assertNoLiveStripeKeyOnSandbox(stripeKey);
  if (!stripeKey) {
    throw new Error('STRIPE_SECRET_KEY is required to refund live Stripe payments');
  }
  const form = new URLSearchParams();
  form.set('payment_intent', intentId);
  const headers: Record<string, string> = {
    Authorization: `Bearer ${stripeKey}`,
    'Content-Type': 'application/x-www-form-urlencoded',
  };
  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }
  const res = await fetch('https://api.stripe.com/v1/refunds', {
    method: 'POST',
    headers,
    body: form.toString(),
  });
  const data = (await res.json().catch(() => ({}))) as {
    id?: string;
    status?: string;
    error?: { message?: string };
  };
  if (!res.ok || !data.id) {
    throw new Error(data.error?.message || `Stripe refund failed (${res.status})`);
  }
  if (data.status === 'failed' || data.status === 'canceled') {
    throw new Error(`Stripe refund ${data.status}`);
  }
  if (data.status === 'pending' || data.status === 'requires_action') {
    return {
      provider: 'stripe_live',
      refundId: data.id,
      status: 'pending',
    };
  }
  if (data.status !== 'succeeded') {
    throw new Error(`Unexpected Stripe refund status: ${data.status || 'unknown'}`);
  }
  return {
    provider: 'stripe_live',
    refundId: data.id,
    status: 'succeeded',
  };
}

export function verifyStripeWebhookSignature(
  rawBody: string,
  signatureHeader: string | undefined,
  webhookSecret: string | undefined
): boolean {
  if (!signatureHeader || !webhookSecret) return false;
  const parts = Object.fromEntries(
    signatureHeader.split(',').map((kv) => {
      const idx = kv.indexOf('=');
      return idx > 0 ? [kv.slice(0, idx).trim(), kv.slice(idx + 1).trim()] : ['', ''];
    })
  );
  const timestamp = parts.t;
  const v1 = parts.v1;
  if (!timestamp || !v1) return false;
  const expected = crypto.createHmac('sha256', webhookSecret).update(`${timestamp}.${rawBody}`).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(v1, 'utf8'), Buffer.from(expected, 'utf8'));
  } catch {
    return false;
  }
}
