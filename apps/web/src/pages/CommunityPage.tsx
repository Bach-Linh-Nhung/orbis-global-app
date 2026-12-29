import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Flame,
  Heart,
  MessageCircle,
  MapPin,
  Award,
  Sparkles,
  Plus,
  CheckCircle2,
  Gift,
  Eye,
  Send,
  UserPlus,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import { TranslatableText } from '../components/TranslatableText';
import type { Business } from '../types';

interface CommunityPayload {
  posts: Array<{
    id: string;
    user_id: string;
    author_name: string;
    author_handle: string;
    author_avatar: string;
    author_level: number;
    is_verified_creator: number;
    business_name?: string;
    business_slug?: string;
    city_name?: string;
    title: string;
    content: string;
    media_type: string;
    media_urls: string[];
    topics: string[];
    itinerary_steps: Array<{ time: string; place: string; note: string }>;
    likes_count: number;
    comments_count: number;
    views_count: number;
    is_sponsored_disclosure: number;
    liked_by_me: boolean;
    comments: Array<{ id: string; author_name: string; content: string }>;
  }>;
  trendingTopics: string[];
  leaderboard: Array<{
    id: string;
    name: string;
    handle: string;
    avatar: string;
    level: number;
    reputation_points: number;
    reviews_count: number;
    posts_count: number;
    membership_tier: string;
  }>;
  missions: Array<{
    id: string;
    title: string;
    description: string;
    reward_points: number;
    reward_badge: string;
    is_free_trial: number;
    slots_total: number;
    slots_claimed: number;
    claimed: boolean;
  }>;
}

export const CommunityPage: React.FC = () => {
  const { user, selectedCityId, selectedLang, notify, setAuthModalOpen, refreshUser, t, price } = useApp();
  const [data, setData] = useState<CommunityPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [studio, setStudio] = useState<{
    affiliateRatePct: number;
    totals: { conversions: number; attributedGmvUsd: number; totalEarnedUsd: number; postsCount: number; totalViews: number };
    earnings: Array<{ id: string; business_name: string; gross_order_usd: number; creator_payout_usd: number; source_type: string }>;
  } | null>(null);
  const [topic, setTopic] = useState('all');
  const [showComposer, setShowComposer] = useState(false);
  const [businesses, setBusinesses] = useState<Business[]>([]);

  // Composer state
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [businessId, setBusinessId] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [isSponsored, setIsSponsored] = useState(false);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});

  const loadFeed = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const qs = new URLSearchParams();
      if (selectedCityId !== 'all') qs.set('cityId', selectedCityId);
      if (topic !== 'all') qs.set('topic', topic);
      const res = await apiRequest<CommunityPayload>(`/community/posts?${qs.toString()}`);
      setData(res);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load community feed');
    } finally {
      setLoading(false);
    }
  }, [selectedCityId, topic]);

  useEffect(() => {
    loadFeed();
    apiRequest<{ items: Business[] }>('/businesses').then((r) => setBusinesses(r.items));
    if (user) {
      apiRequest<typeof studio>('/community/creator-studio').then(setStudio).catch(() => {});
    } else {
      setStudio(null);
    }
  }, [loadFeed, user]);

  const ensureAuth = () => {
    if (!user) {
      setAuthModalOpen(true);
      notify(
        selectedLang === 'vi'
          ? 'Vui lòng đăng nhập để tương tác trên Cộng đồng ORBIS.'
          : 'Please sign in to interact with Orbis Moments.',
        'info'
      );
      return false;
    }
    return true;
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ensureAuth()) return;
    try {
      const res = await apiRequest<{ moderationStatus: string }>('/community/posts', {
        method: 'POST',
        body: JSON.stringify({
          title,
          content,
          businessId: businessId || undefined,
          cityId: selectedCityId === 'all' ? 'city_hcmc' : selectedCityId,
          mediaUrls: mediaUrl ? [mediaUrl] : undefined,
          isSponsoredDisclosure: isSponsored,
        }),
      });
      notify(
        res.moderationStatus === 'flagged'
          ? 'Post sent to AI Anti-Fraud review.'
          : 'Moment published (+60 creator reputation points)!',
        'success'
      );
      setTitle('');
      setContent('');
      setMediaUrl('');
      setShowComposer(false);
      loadFeed();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to publish', 'error');
    }
  };

  const handleLike = async (postId: string) => {
    if (!ensureAuth()) return;
    try {
      await apiRequest(`/community/posts/${postId}/like`, { method: 'POST' });
      loadFeed();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not like post', 'error');
    }
  };

  const handleComment = async (postId: string) => {
    if (!ensureAuth()) return;
    const text = commentDrafts[postId];
    if (!text?.trim()) {
      notify('Please type a comment first.', 'error');
      return;
    }
    try {
      await apiRequest(`/community/posts/${postId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ content: text }),
      });
      setCommentDrafts((p) => ({ ...p, [postId]: '' }));
      notify('Comment posted!', 'success');
      loadFeed();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not post comment', 'error');
    }
  };

  const handleClaimMission = async (missionId: string) => {
    if (!ensureAuth()) return;
    try {
      const res = await apiRequest<{ pointsAwarded: number }>(`/community/missions/${missionId}/claim`, {
        method: 'POST',
      });
      notify(`Joined campaign! +${res.pointsAwarded} reputation points awarded.`, 'success');
      loadFeed();
      refreshUser();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not claim mission', 'error');
    }
  };

  const handleFollow = async (targetId: string) => {
    if (!ensureAuth()) return;
    try {
      const res = await apiRequest<{ following: boolean }>(`/auth/follow/${targetId}`, { method: 'POST' });
      notify(res.following ? 'Now following creator!' : 'Unfollowed creator', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 pb-28 lg:pb-24">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Flame className="w-7 h-7 text-rose-500" /> {t('communityTitle')}
          </h1>
          <p data-no-translate="true" className="text-xs sm:text-sm text-slate-500">
            {selectedLang === 'vi'
              ? 'Ghi chép trải nghiệm thật, lịch trình nhiều điểm dừng, bảng xếp hạng reviewer LV1–LV8 & Trải nghiệm miễn phí'
              : 'Real experience notes, multi-stop itineraries, LV1–LV8 reviewer rankings & Insider Free Trials'}
          </p>
        </div>
        <button
          onClick={() => setShowComposer((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold shadow-md cursor-pointer"
        >
          <Plus className="w-4 h-4" /> {t('shareMoment')}
        </button>
      </div>

      {/* Trending Topics Bar */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-3 mb-5">
        <button
          data-no-translate="true"
          onClick={() => setTopic('all')}
          className={`px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 cursor-pointer ${
            topic === 'all' ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
          }`}
        >
          {t('allTopics')}
        </button>
        {data?.trendingTopics.map((tp) => (
          <button
            key={tp}
            data-no-translate="true"
            onClick={() => setTopic(topic === tp ? 'all' : tp)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer ${
              topic === tp ? 'bg-rose-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
            }`}
          >
            {tp}
          </button>
        ))}
      </div>

      {/* Composer */}
      {showComposer && (
        <form
          onSubmit={handlePublish}
          className="mb-6 p-6 rounded-3xl bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-800 shadow-xl space-y-3"
        >
          <h3 data-no-translate="true" className="font-display font-bold text-base">
            {selectedLang === 'vi' ? 'Đăng trải nghiệm / Lịch trình mới' : 'Publish a Local Moment'}
          </h3>
          <input
            type="text"
            required
            placeholder={
              selectedLang === 'vi'
                ? 'Tiêu đề hấp dẫn (vd: 24 giờ thư giãn & cà phê đặc sản ở Quận 1)'
                : 'Catchy title (e.g., 24 Hours of Wellness & Specialty Coffee in District 1)'
            }
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
          />
          <textarea
            rows={3}
            required
            placeholder={
              selectedLang === 'vi'
                ? 'Chia sẻ trải nghiệm thực tế, mẹo hay, giá cả & ưu/nhược điểm...'
                : 'Share your authentic journey, tips, prices & honest pros/cons...'
            }
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={businessId}
              onChange={(e) => setBusinessId(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            >
              <option value="">{selectedLang === 'vi' ? 'Gắn địa điểm / dịch vụ (tùy chọn)' : 'Tag a Venue / Service (Optional)'}</option>
              {businesses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.city_name})
                </option>
              ))}
            </select>
            <input
              type="url"
              placeholder={selectedLang === 'vi' ? 'Link ảnh/video bìa (tùy chọn)' : 'Photo/Video cover URL (optional)'}
              value={mediaUrl}
              onChange={(e) => setMediaUrl(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
          </div>
          <label data-no-translate="true" className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={isSponsored}
              onChange={(e) => setIsSponsored(e.target.checked)}
              className="rounded"
            />
            {selectedLang === 'vi'
              ? 'Khai báo hợp tác thương mại / trải nghiệm miễn phí (Chính sách Minh bạch ORBIS)'
              : 'Disclose commercial partnership / complimentary trial (Orbis Transparency Policy)'}
          </label>
          <div data-no-translate="true" className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowComposer(false)} className="px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer">
              {selectedLang === 'vi' ? 'Hủy' : 'Cancel'}
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer">
              {selectedLang === 'vi' ? 'Đăng bài' : 'Publish Moment'}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Moments Feed */}
        <div className="lg:col-span-2 space-y-5">
          {loading && !data && (
            <div className="space-y-5">
              {[0, 1, 2].map((i) => (
                <div key={i} className="rounded-3xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3 animate-pulse">
                  <div className="h-56 rounded-2xl bg-slate-200 dark:bg-zinc-800" />
                  <div className="h-5 w-2/3 rounded bg-slate-200 dark:bg-zinc-800" />
                  <div className="h-4 w-full rounded bg-slate-100 dark:bg-zinc-800/70" />
                </div>
              ))}
            </div>
          )}
          {loadError && !data && (
            <div className="p-8 rounded-3xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 text-center space-y-3">
              <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">Không thể tải bảng tin cộng đồng</p>
              <p className="text-xs text-slate-500">{loadError}</p>
              <button
                type="button"
                onClick={loadFeed}
                className="px-4 py-2 rounded-full bg-rose-600 text-white text-xs font-bold cursor-pointer hover:bg-rose-700"
              >
                Thử lại
              </button>
            </div>
          )}
          {(data?.posts || [])
            .filter((post) => topic === 'all' || post.topics.some((tp) => tp.toLowerCase() === topic.toLowerCase()))
            .map((post) => (
            <article
              key={post.id}
              className="rounded-3xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm"
            >
              {post.media_urls[0] && (
                <div className="relative h-64 sm:h-80 overflow-hidden">
                  <img src={post.media_urls[0]} alt={post.title} className="w-full h-full object-cover" />
                  <div className="absolute top-3 start-3 flex gap-2">
                    {post.media_type === 'video' && (
                      <span className="px-2.5 py-1 rounded-full bg-slate-950/80 text-white text-[11px] font-bold">
                        ▶ Short Video
                      </span>
                    )}
                    {post.is_sponsored_disclosure ? (
                      <span className="px-2.5 py-1 rounded-full bg-amber-400 text-slate-950 text-[11px] font-bold">
                        Paid Partnership / Trial Disclosed
                      </span>
                    ) : null}
                  </div>
                </div>
              )}

              <div className="p-5 space-y-3.5">
                {/* Author Header */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <img src={post.author_avatar} alt={post.author_name} className="w-9 h-9 rounded-full object-cover" />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-sm text-slate-900 dark:text-white">{post.author_name}</span>
                        <span className="px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[10px] font-bold">
                          LV{post.author_level}
                        </span>
                        {post.is_verified_creator ? <CheckCircle2 className="w-3.5 h-3.5 text-sky-500" /> : null}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {post.author_handle} {post.city_name ? `· ${post.city_name}` : ''}
                      </div>
                    </div>
                  </div>
                  <button
                    data-no-translate="true"
                    onClick={() => handleFollow(post.user_id)}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:border-rose-400 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" /> {t('followLabel')}
                  </button>
                </div>

                <TranslatableText
                  title={post.title}
                  titleClassName="font-display font-bold text-lg text-slate-900 dark:text-white"
                  text={post.content}
                  className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed"
                />

                {/* Multi-stop Itinerary Steps */}
                {post.itinerary_steps.length > 0 && (
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Experience Itinerary</div>
                    {post.itinerary_steps.map((st, idx) => (
                      <div key={idx} className="flex items-start gap-2.5 text-xs">
                        <span className="px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 font-bold shrink-0">
                          {st.time}
                        </span>
                        <div>
                          <span data-no-translate="true" className="font-bold text-slate-800 dark:text-slate-100">{st.place}</span>
                          <span className="text-slate-500"> — {st.note}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Tagged Business Card (Automatic Affiliate Attribution ?ref=creator_id) */}
                {post.business_name && post.business_slug && (
                  <Link
                    to={`/place/${post.business_slug}?ref=${post.user_id}`}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-stone-100 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-xs font-bold text-stone-900 dark:text-white hover:border-stone-400 transition"
                  >
                    <MapPin className="w-3.5 h-3.5 text-rose-600" /> <span data-no-translate="true">{post.business_name}</span> →
                  </Link>
                )}

                {/* Actions */}
                <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
                  <div className="flex items-center gap-4">
                    <button
                      onClick={() => handleLike(post.id)}
                      className={`inline-flex items-center gap-1 font-semibold cursor-pointer ${
                        post.liked_by_me ? 'text-rose-600' : 'hover:text-rose-600'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${post.liked_by_me ? 'fill-rose-600' : ''}`} /> {post.likes_count}
                    </button>
                    <span className="inline-flex items-center gap-1">
                      <MessageCircle className="w-4 h-4" /> {post.comments_count}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Eye className="w-4 h-4" /> {post.views_count}
                    </span>
                  </div>
                  <div className="flex gap-1.5">
                    {post.topics.map((t) => (
                      <span key={t} data-no-translate="true" className="text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Inline Comments */}
                <div className="space-y-2 pt-2">
                  {post.comments.map((c) => (
                    <div key={c.id} className="text-xs bg-slate-50 dark:bg-slate-800/60 px-3 py-2 rounded-xl">
                      <span className="font-bold text-slate-900 dark:text-white me-1.5">{c.author_name}</span>
                      <span className="text-slate-600 dark:text-slate-300">{c.content}</span>
                    </div>
                  ))}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={commentDrafts[post.id] || ''}
                      onChange={(e) => setCommentDrafts((p) => ({ ...p, [post.id]: e.target.value }))}
                      placeholder="Add a comment..."
                      className="flex-1 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                    />
                    <button
                      onClick={() => handleComment(post.id)}
                      className="p-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>

        {/* Sidebar: Creator Affiliate Studio + Insider Free Trials + Leaderboard */}
        <div className="space-y-5">
          {studio && (
            <div className="p-5 rounded-3xl bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/20 border border-emerald-200 dark:border-emerald-900 space-y-3">
              <h3 className="font-display font-bold text-base flex items-center gap-2 text-emerald-800 dark:text-emerald-300">
                <Sparkles className="w-4 h-4" /> Creator Affiliate Studio ({studio.affiliateRatePct}%)
              </h3>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-2xl bg-white dark:bg-zinc-900">
                  <div className="text-[10px] text-slate-500">Earned</div>
                  <div className="text-sm font-display font-extrabold text-emerald-600">{price(studio.totals.totalEarnedUsd)}</div>
                </div>
                <div className="p-2.5 rounded-2xl bg-white dark:bg-zinc-900">
                  <div className="text-[10px] text-slate-500">Orders</div>
                  <div className="text-sm font-display font-extrabold">{studio.totals.conversions}</div>
                </div>
                <div className="p-2.5 rounded-2xl bg-white dark:bg-zinc-900">
                  <div className="text-[10px] text-slate-500">Views</div>
                  <div className="text-sm font-display font-extrabold">{studio.totals.totalViews.toLocaleString()}</div>
                </div>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                Every Tagged Venue link in your Moments posts carries your referral ID and automatically pays 5% commission on Voucher & Instant Pay conversions.
              </p>
            </div>
          )}

          {/* Insider Free Trials & Missions */}
          <div className="p-5 rounded-3xl bg-gradient-to-br from-rose-50 to-amber-50 dark:from-rose-950/30 dark:to-amber-950/20 border border-rose-200 dark:border-rose-900 space-y-3.5">
            <h3 className="font-display font-bold text-base flex items-center gap-2 text-rose-700 dark:text-rose-300">
              <Gift className="w-5 h-5" /> Insider Free Trials & Missions
            </h3>
            <div className="space-y-3">
              {loading && !data && (
                <div className="space-y-2.5 animate-pulse">
                  <div className="h-20 rounded-2xl bg-stone-200/80 dark:bg-zinc-800" />
                  <div className="h-20 rounded-2xl bg-stone-200/80 dark:bg-zinc-800" />
                </div>
              )}
              {!loading && !data && (
                <div className="p-4 rounded-2xl bg-white/80 dark:bg-zinc-900 text-center space-y-2 text-xs text-slate-500">
                  <p>Không tải được danh sách nhiệm vụ.</p>
                  <button type="button" onClick={loadFeed} className="px-3 py-1 rounded-full bg-rose-600 text-white font-bold cursor-pointer">
                    Thử lại
                  </button>
                </div>
              )}
              {data?.missions.map((m) => (
                <div key={m.id} className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold text-xs text-slate-900 dark:text-white">{m.title}</div>
                    {m.is_free_trial ? (
                      <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold shrink-0">FREE TRIAL</span>
                    ) : null}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">{m.description}</p>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                      +{m.reward_points} pts · {m.slots_claimed}/{m.slots_total}
                    </span>
                    <button
                      disabled={m.claimed}
                      onClick={() => handleClaimMission(m.id)}
                      className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        m.claimed
                          ? 'bg-emerald-100 text-emerald-700 cursor-default'
                          : 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                      }`}
                    >
                      {m.claimed ? '✓ Joined' : 'Join / Apply'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Reviewer Leaderboard */}
          <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="font-display font-bold text-base flex items-center gap-2">
              <Award className="w-5 h-5 text-amber-500" /> Top Local Curators
            </h3>
            <div className="space-y-2.5">
              {!loading && !data && (
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-zinc-800/60 text-center space-y-2 text-xs text-slate-500">
                  <p>Không tải được bảng xếp hạng.</p>
                  <button type="button" onClick={loadFeed} className="px-3 py-1 rounded-full bg-rose-600 text-white font-bold cursor-pointer">
                    Thử lại
                  </button>
                </div>
              )}
              {data?.leaderboard.map((c, idx) => (
                <div key={c.id} className="flex items-center justify-between gap-2.5 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/50">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-5 text-xs font-extrabold text-slate-400">#{idx + 1}</span>
                    <img src={c.avatar} alt={c.name} className="w-8 h-8 rounded-full object-cover" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{c.name}</div>
                      <div className="text-[10px] text-slate-500">
                        LV{c.level} · {c.reputation_points.toLocaleString()} pts
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold shrink-0">
                    {c.membership_tier}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
