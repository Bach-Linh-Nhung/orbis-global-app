import { Router } from 'express';
import { db } from '../db/database.js';
import { translateText, translateBatch, detectLanguage } from '../services/translation.js';
import { runAuraConcierge } from '../services/ai.js';
import { isDemoModeEnabled } from '../utils/env.js';

export const metaRouter = Router();

// Full bootstrap payload for global cities, countries, currencies, languages & dynamic verticals
metaRouter.get('/bootstrap', (_req, res) => {
  const countries = db.prepare('SELECT * FROM countries WHERE is_active = 1 ORDER BY name').all() as Array<Record<string, unknown>>;
  const cities = db
    .prepare(
      `SELECT ci.*, co.currency_code, co.currency_symbol, co.exchange_rate_to_usd,
              co.default_lang, co.distance_unit, co.timezone, co.payment_methods, co.compliance_regime,
              co.name as country_name
       FROM cities ci
       JOIN countries co ON ci.country_code = co.code
       WHERE ci.is_active = 1
       ORDER BY ci.is_featured DESC, ci.name ASC`
    )
    .all() as Array<Record<string, unknown>>;
  const languages = db.prepare('SELECT * FROM languages WHERE is_active = 1').all();
  const categories = db
    .prepare('SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, name ASC')
    .all() as Array<Record<string, unknown>>;

  res.json({
    runtime: {
      demoMode: isDemoModeEnabled(),
      version: '1.0.0',
      googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '',
      googleMapsMapId: process.env.GOOGLE_MAPS_MAP_ID || process.env.VITE_GOOGLE_MAPS_MAP_ID || '',
    },
    countries: countries.map((c) => ({ ...c, payment_methods: JSON.parse(String(c.payment_methods || '[]')) })),
    cities: cities.map((c) => ({ ...c, payment_methods: JSON.parse(String(c.payment_methods || '[]')) })),
    languages,
    categories: categories.map((cat) => ({
      ...cat,
      schema_config: JSON.parse(String(cat.schema_config || '{}')),
    })),
  });
});

// Dianping-style Must Lists & Pinnacle Guides (filterable by city, vertical, badge type)
metaRouter.get('/rankings', (req, res) => {
  const { cityId, categorySlug, guide } = req.query as Record<string, string | undefined>;
  const conditions = ["b.verification_status != 'rejected'"];
  const params: Array<string | number> = [];

  if (cityId && cityId !== 'all') {
    conditions.push('b.city_id = ?');
    params.push(cityId);
  }
  if (categorySlug && categorySlug !== 'all') {
    conditions.push('c.slug = ?');
    params.push(categorySlug);
  }
  if (guide && guide !== 'all') {
    conditions.push('b.ranking_badges LIKE ?');
    params.push(`%${guide}%`);
  }

  const rows = db
    .prepare(
      `SELECT b.*, c.slug as category_slug, c.name as category_name, c.icon as category_icon, c.color as category_color,
              ci.name as city_name, ci.country_code, co.currency_code, co.currency_symbol, co.exchange_rate_to_usd
       FROM businesses b
       JOIN categories c ON b.category_id = c.id
       JOIN cities ci ON b.city_id = ci.id
       JOIN countries co ON ci.country_code = co.code
       WHERE ${conditions.join(' AND ')}
       ORDER BY (b.rating * 0.7 + (b.trust_index / 20.0) * 0.3) DESC, b.review_count DESC
       LIMIT 30`
    )
    .all(...params) as Array<Record<string, unknown>>;

  res.json({
    methodology:
      'Orbis Rankings combine verified-visit ratings, anti-fraud trust index, and multi-dimensional quality scores. Sponsored ads are strictly excluded from all rankings.',
    items: rows.map((row, index) => ({
      rank: index + 1,
      ...row,
      gallery: JSON.parse(String(row.gallery || '[]')),
      tags: JSON.parse(String(row.tags || '[]')),
      ranking_badges: JSON.parse(String(row.ranking_badges || '[]')),
      vertical_attributes: JSON.parse(String(row.vertical_attributes || '{}')),
    })),
  });
});

// Real Live Translation API (Single & Batch)
metaRouter.post('/translate', async (req, res) => {
  const { text, targetLang, sourceLang, items } = req.body as {
    text?: string;
    targetLang?: string;
    sourceLang?: string;
    items?: Array<{ id: string; text: string; sourceLang?: string }>;
  };

  if (!targetLang) {
    res.status(400).json({ error: 'targetLang is required' });
    return;
  }

  if (Array.isArray(items) && items.length > 0) {
    const batch = await translateBatch(items.slice(0, 200), targetLang);
    res.json({ translations: batch });
    return;
  }

  if (!text) {
    res.status(400).json({ error: 'text or items is required' });
    return;
  }

  const result = await translateText(text, targetLang, sourceLang || 'auto');
  res.json(result);
});

metaRouter.post('/detect-language', (req, res) => {
  const { text } = req.body as { text?: string };
  res.json({ lang: detectLanguage(text || '') });
});

// Orbis Aura AI Natural-Language Concierge Search
metaRouter.post('/ai/concierge', async (req, res) => {
  const { query, cityId, targetLang } = req.body as { query?: string; cityId?: string; targetLang?: string };
  if (!query || !query.trim()) {
    res.status(400).json({ error: 'Please enter a natural language search prompt' });
    return;
  }
  const result = await runAuraConcierge({ query, cityId, targetLang });
  res.json(result);
});
