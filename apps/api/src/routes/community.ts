import { Router } from 'express';
import { db, logAudit } from '../db/database.js';
import { generateId } from '../utils/security.js';
import { optionalAuth, requireAuth, type AuthRequest } from '../middleware/auth.js';
import { scoreContentFraud } from '../services/ai.js';

export const communityRouter = Router();

// Community Moments Discovery Feed (笔记 / 种草)
communityRouter.get('/posts', optionalAuth, (req: AuthRequest, res) => {
  const { cityId, topic } = req.query as Record<string, string | undefined>;
  const conditions = ["p.moderation_status = 'approved'"];
  const params: Array<string | number> = [];

  if (cityId && cityId !== 'all') {
    conditions.push('p.city_id = ?');
    params.push(cityId);
  }
  if (topic && topic !== 'all') {
    conditions.push('p.topics LIKE ?');
    params.push(`%${topic}%`);
  }

  const rows = db
    .prepare(
      `SELECT p.*, u.name as author_name, u.handle as author_handle, u.avatar as author_avatar,
              u.level as author_level, u.is_verified_creator,
              b.name as business_name, b.slug as business_slug, b.rating as business_rating,
              ci.name as city_name
       FROM community_posts p
       JOIN users u ON p.user_id = u.id
       LEFT JOIN businesses b ON p.business_id = b.id
       LEFT JOIN cities ci ON p.city_id = ci.id
       WHERE ${conditions.join(' AND ')}
       ORDER BY p.created_at DESC, p.likes_count DESC
       LIMIT 40`
    )
    .all(...params) as Array<Record<string, unknown>>;

  const posts = rows.map((p) => {
    const comments = db
      .prepare(
        `SELECT pc.*, u.name as author_name, u.avatar as author_avatar
         FROM post_comments pc JOIN users u ON pc.user_id = u.id
         WHERE pc.post_id = ? ORDER BY pc.created_at ASC LIMIT 10`
      )
      .all(String(p.id));
    const likedByMe = req.user
      ? Boolean(db.prepare('SELECT 1 FROM post_likes WHERE post_id = ? AND user_id = ?').get(String(p.id), req.user.sub))
      : false;
    return {
      ...p,
      media_urls: JSON.parse(String(p.media_urls || '[]')),
      topics: JSON.parse(String(p.topics || '[]')),
      itinerary_steps: JSON.parse(String(p.itinerary_steps || '[]')),
      comments,
      liked_by_me: likedByMe,
    };
  });

  // Trending topics & Reviewer Leaderboard
  const leaderboard = db
    .prepare(
      `SELECT u.id, u.name, u.handle, u.avatar, u.level, u.reputation_points, u.is_verified_creator, u.membership_tier,
              (SELECT COUNT(*) FROM reviews r WHERE r.user_id = u.id AND r.moderation_status = 'approved') as reviews_count,
              (SELECT COUNT(*) FROM community_posts cp WHERE cp.user_id = u.id) as posts_count
       FROM users u
       WHERE u.role IN ('creator', 'consumer') AND u.is_suspended = 0
       ORDER BY u.reputation_points DESC LIMIT 10`
    )
    .all();

  const missions = db
    .prepare(
      `SELECT m.*, b.name as business_name, b.cover_image as business_image
       FROM creator_missions m
       LEFT JOIN businesses b ON m.business_id = b.id
       WHERE m.is_active = 1`
    )
    .all();

  const claimedIds = req.user
    ? (db.prepare('SELECT mission_id FROM user_missions WHERE user_id = ?').all(req.user.sub) as Array<{ mission_id: string }>).map(
        (r) => r.mission_id
      )
    : [];

  res.json({
    posts,
    trendingTopics: ['#SaigonWellness', '#TokyoGuide', '#KBeauty', '#DubaiLife', '#PinnacleStay', '#VerifiedLocal', '#EVCare'],
    leaderboard,
    missions: missions.map((m) => ({ ...m, claimed: claimedIds.includes(String((m as Record<string, unknown>).id)) })),
  });
});

// Publish a community post / itinerary with POI tagging & real-time undisclosed-ad/fraud check
communityRouter.post('/posts', requireAuth, (req: AuthRequest, res) => {
  const { title, content, businessId, cityId, mediaType, mediaUrls, topics, itinerarySteps, isSponsoredDisclosure } = req.body as {
    title?: string;
    content?: string;
    businessId?: string;
    cityId?: string;
    mediaType?: string;
    mediaUrls?: string[];
    topics?: string[];
    itinerarySteps?: Array<{ time: string; place: string; note: string }>;
    isSponsoredDisclosure?: boolean;
  };

  if (!title || !content || content.trim().length < 10) {
    res.status(400).json({ error: 'Title and content (10+ characters) are required' });
    return;
  }

  const fraud = scoreContentFraud({ userId: req.user!.sub, businessId, content: `${title} ${content}` });
  const id = generateId('post');

  db.prepare(
    `INSERT INTO community_posts
     (id, user_id, business_id, city_id, title, content, media_type, media_urls, topics, itinerary_steps, is_sponsored_disclosure, fraud_score, moderation_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    req.user!.sub,
    businessId || null,
    cityId || 'city_hcmc',
    title.trim(),
    content.trim(),
    mediaType || 'photo',
    JSON.stringify(
      mediaUrls && mediaUrls.length > 0
        ? mediaUrls
        : ['https://images.unsplash.com/photo-1519567241046-7f570eee3ce6?auto=format&fit=crop&w=1000&q=80']
    ),
    JSON.stringify(topics && topics.length > 0 ? topics : ['#LocalDiscovery']),
    JSON.stringify(itinerarySteps || []),
    isSponsoredDisclosure ? 1 : 0,
    fraud.fraudScore,
    fraud.recommendedStatus
  );

  db.prepare('UPDATE users SET reputation_points = reputation_points + 60 WHERE id = ?').run(req.user!.sub);
  logAudit(req.user!.sub, req.user!.role, 'COMMUNITY_POST_CREATED', 'community_post', id, {
    status: fraud.recommendedStatus,
    fraudScore: fraud.fraudScore,
  });

  res.status(201).json({ id, moderationStatus: fraud.recommendedStatus, fraudAssessment: fraud });
});

// Like / Unlike post
communityRouter.post('/posts/:id/like', requireAuth, (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const exists = db.prepare('SELECT 1 FROM post_likes WHERE post_id = ? AND user_id = ?').get(id, req.user!.sub);
  if (exists) {
    db.prepare('DELETE FROM post_likes WHERE post_id = ? AND user_id = ?').run(id, req.user!.sub);
    db.prepare('UPDATE community_posts SET likes_count = MAX(0, likes_count - 1) WHERE id = ?').run(id);
    res.json({ liked: false });
  } else {
    db.prepare('INSERT INTO post_likes (post_id, user_id) VALUES (?, ?)').run(id, req.user!.sub);
    db.prepare('UPDATE community_posts SET likes_count = likes_count + 1 WHERE id = ?').run(id);
    res.json({ liked: true });
  }
});

// Comment on post
communityRouter.post('/posts/:id/comments', requireAuth, (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const { content } = req.body as { content?: string };
  if (!content || !content.trim()) {
    res.status(400).json({ error: 'Comment cannot be empty' });
    return;
  }
  const commentId = generateId('cmt');
  db.prepare('INSERT INTO post_comments (id, post_id, user_id, content) VALUES (?, ?, ?, ?)').run(
    commentId,
    id,
    req.user!.sub,
    content.trim()
  );
  db.prepare('UPDATE community_posts SET comments_count = comments_count + 1 WHERE id = ?').run(id);
  res.status(201).json({ id: commentId });
});

// Claim a Creator Mission or Insider Free Trial (霸王餐)
communityRouter.post('/missions/:id/claim', requireAuth, (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const mission = db.prepare('SELECT * FROM creator_missions WHERE id = ? AND is_active = 1').get(id) as
    | { id: string; title: string; reward_points: number; slots_total: number; slots_claimed: number }
    | undefined;
  if (!mission) {
    res.status(404).json({ error: 'Mission not found' });
    return;
  }
  const exists = db.prepare('SELECT 1 FROM user_missions WHERE user_id = ? AND mission_id = ?').get(req.user!.sub, id);
  if (exists) {
    res.status(409).json({ error: 'You already joined this mission or trial' });
    return;
  }
  if (mission.slots_claimed >= mission.slots_total) {
    res.status(400).json({ error: 'All slots for this campaign are full' });
    return;
  }
  db.prepare('INSERT INTO user_missions (user_id, mission_id, status) VALUES (?, ?, ?)').run(req.user!.sub, id, 'claimed');
  db.prepare('UPDATE creator_missions SET slots_claimed = slots_claimed + 1 WHERE id = ?').run(id);
  db.prepare('UPDATE users SET reputation_points = reputation_points + ? WHERE id = ?').run(mission.reward_points, req.user!.sub);
  res.json({ claimed: true, pointsAwarded: mission.reward_points });
});

// Creator Studio & Affiliate Earnings Dashboard
communityRouter.get('/creator-studio', requireAuth, (req: AuthRequest, res) => {
  const earnings = db
    .prepare(
      `SELECT ce.*, b.name as business_name
       FROM creator_earnings ce
       LEFT JOIN businesses b ON ce.business_id = b.id
       WHERE ce.creator_id = ?
       ORDER BY ce.created_at DESC LIMIT 30`
    )
    .all(req.user!.sub) as Array<Record<string, unknown>>;

  const totals = db
    .prepare(
      `SELECT COUNT(*) as conversions,
              COALESCE(SUM(gross_order_usd), 0) as attributed_gmv_usd,
              COALESCE(SUM(creator_payout_usd), 0) as total_earned_usd
       FROM creator_earnings WHERE creator_id = ?`
    )
    .get(req.user!.sub) as { conversions: number; attributed_gmv_usd: number; total_earned_usd: number };

  const contentStats = db
    .prepare(
      `SELECT COUNT(*) as posts_count,
              COALESCE(SUM(views_count), 0) as total_views,
              COALESCE(SUM(likes_count), 0) as total_likes
       FROM community_posts WHERE user_id = ?`
    )
    .get(req.user!.sub) as { posts_count: number; total_views: number; total_likes: number };

  res.json({
    creatorId: req.user!.sub,
    affiliateRatePct: 5,
    totals: {
      conversions: totals.conversions,
      attributedGmvUsd: Number(totals.attributed_gmv_usd.toFixed(2)),
      totalEarnedUsd: Number(totals.total_earned_usd.toFixed(2)),
      postsCount: contentStats.posts_count,
      totalViews: contentStats.total_views,
      totalLikes: contentStats.total_likes,
    },
    earnings,
  });
});
