import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { X, Scale, Star, ShieldCheck, Zap, Ticket, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';

const ATTR_LABELS_VI: Record<string, string> = {
  'Price Range': 'Khoảng giá',
  'Room Types': 'Loại phòng',
  Cuisine: 'Ẩm thực',
  'Signature Dish': 'Món đặc trưng',
  'Dietary Options': 'Tùy chọn ăn kiêng',
  'Dress Code': 'Trang phục',
  'Therapist Certification': 'Chứng chỉ trị liệu viên',
  Hydrotherapy: 'Thủy trị liệu',
  'Signature Ritual': 'Liệu trình đặc trưng',
  Seating: 'Chỗ ngồi',
  Dietary: 'Ăn chay / Đặc biệt',
  'Lead Stylists': 'Chuyên gia tạo mẫu',
  'Hygiene Standard': 'Chuẩn vệ sinh',
  Languages: 'Ngôn ngữ',
  Equipment: 'Thiết bị',
  'Max Class Size': 'Sĩ số tối đa',
  Facilities: 'Tiện ích',
  Services: 'Dịch vụ',
  Emergency: 'Cấp cứu',
  Warranty: 'Bảo hành',
  Charging: 'Trạm sạc',
  Turnaround: 'Thời gian xử lý',
  'Star Rating': 'Hạng sao',
};

export const CompareModal: React.FC = () => {
  const { compareList, toggleCompare, clearCompare, compareOpen, setCompareOpen, price, catName, selectedLang } = useApp();
  const location = useLocation();
  const showFloatingDock = location.pathname === '/';

  if (compareList.length === 0) return null;
  const isVi = selectedLang === 'vi';

  const ATTR_VALUES_VI: Record<string, string> = {
    'CIDESCO & Traditional Medicine Certified': 'Chứng nhận CIDESCO & Y học cổ truyền',
    'Cedar Steam + Herbal Plunge': 'Xông hơi gỗ tuyết tùng + Ngâm thảo mộc',
    'Full Plant-Based Tasting Available': 'Có thực đơn thuần chay đầy đủ',
    'Wood-Fired Modern Vietnamese': 'Ẩm thực Việt hiện đại bếp củi',
    'Contemporary Vietnamese Wood-Fire': 'Ẩm thực Việt đương đại bếp củi',
    '5-Star Luxury Ryokan': 'Ryokan cao cấp 5 sao',
    'Smart Casual': 'Lịch sự thoải mái (Smart Casual)',
    'Heirloom Pho Broth & Wood-Roasted Duck': 'Nước dùng Phở gia truyền & Vịt nướng củi',
    'Smoked Phu Quoc Cobia & Fermented Chili Glaze': 'Cá bớp Phú Quốc hun khói & Sốt ớt lên men',
    'Pescatarian / Shellfish-free upon request': 'Có thực đơn ăn cá / không giáp xác theo yêu cầu',
    '80 seats · Heritage Balcony & AC Loft': '80 chỗ ngồi · Ban công di sản & Gác lửng điều hòa',
    'Specialty Coffee & Saigon-French Bistro': 'Cà phê đặc sản & Bistro Pháp-Sài Gòn',
  };

  const formatAttrValue = (val: string) => {
    let out = val.replace(/\$(\d+(?:\.\d+)?)/g, (_m, num) => price(Number(num)));
    if (isVi && ATTR_VALUES_VI[out]) {
      out = ATTR_VALUES_VI[out];
    }
    return out;
  };

  return (
    <>
      {/* Floating Compare Dock Bar (Only shown on / and /place/* so it never obstructs /map, /guides, /community) */}
      {!compareOpen && showFloatingDock && (
        <div
          data-no-translate="true"
          className="fixed bottom-24 lg:bottom-28 start-1/2 -translate-x-1/2 z-40 flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-950 shadow-2xl border border-white/15"
        >
          <Scale className="w-4 h-4 text-amber-400 dark:text-rose-600 shrink-0" />
          <span className="text-xs font-bold whitespace-nowrap">
            {isVi ? `So sánh (${compareList.length}/3)` : `Compare (${compareList.length}/3)`}
          </span>
          <div className="hidden sm:flex items-center gap-1 max-w-[260px] overflow-hidden">
            {compareList.map((b) => (
              <span key={b.id} className="text-[10px] px-2 py-0.5 rounded-full bg-white/15 dark:bg-slate-200 truncate max-w-[90px]">
                {b.name}
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setCompareOpen(true)}
            className="px-3 py-1 rounded-full bg-rose-600 text-white text-xs font-extrabold cursor-pointer hover:bg-rose-500 whitespace-nowrap"
          >
            {isVi ? 'So sánh PK' : 'Compare PK'}
          </button>
          <button
            type="button"
            onClick={clearCompare}
            aria-label="Clear compare list"
            className="p-1 rounded-full hover:bg-white/15 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Full Side-by-Side Comparison Modal */}
      {compareOpen && (
        <div data-no-translate="true" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
          <div className="relative w-full max-w-4xl max-h-[88vh] overflow-y-auto rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-2xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Scale className="w-5 h-5 text-rose-500" />
                <h2 className="font-display font-extrabold text-lg">
                  {isVi ? 'So sánh địa điểm (PK)' : 'Side-by-Side Venue Comparison (PK)'}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={clearCompare}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-500 hover:text-rose-600 cursor-pointer"
                >
                  {isVi ? 'Xóa tất cả' : 'Clear All'}
                </button>
                <button
                  type="button"
                  onClick={() => setCompareOpen(false)}
                  aria-label={isVi ? 'Đóng so sánh' : 'Close comparison'}
                  className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {compareList.map((biz) => {
                const distLabel = isVi
                  ? biz.district.replace('District ', 'Quận ').replace('Thao Dien', 'Thảo Điền')
                  : biz.district;
                const cityLabel = biz.city_id === 'city_hcmc' && isVi ? 'TP. Hồ Chí Minh' : biz.city_name;
                return (
                  <div
                    key={biz.id}
                    className="rounded-2xl border border-slate-200 dark:border-zinc-800 overflow-hidden flex flex-col bg-slate-50/50 dark:bg-zinc-950/60"
                  >
                    <div className="relative h-40 shrink-0 bg-stone-200 dark:bg-zinc-800">
                      <img
                        src={biz.cover_image}
                        alt={biz.name}
                        loading="eager"
                        onError={(e) => {
                          e.currentTarget.src = 'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=1000&q=80';
                        }}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => toggleCompare(biz)}
                        aria-label={`${isVi ? 'Bỏ chọn' : 'Remove'} ${biz.name}`}
                        className="absolute top-2 end-2 p-1.5 rounded-full bg-slate-950/70 text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="p-4 flex-1 flex flex-col space-y-2.5 text-xs">
                      <div>
                        <div className="text-[10px] font-bold uppercase text-rose-600">
                          {catName(biz.category_slug, biz.category_name)}
                        </div>
                        <div className="font-display font-bold text-sm mt-0.5">{biz.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {distLabel}, {cityLabel}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 dark:border-zinc-800">
                        <div className="p-2 rounded-xl bg-white dark:bg-zinc-900">
                          <div className="text-[10px] text-slate-400">{isVi ? 'Đánh giá' : 'Rating'}</div>
                          <div className="font-bold text-amber-500 inline-flex items-center gap-1 tabular-nums">
                            <Star className="w-3.5 h-3.5 fill-amber-400" /> {Number(biz.rating).toFixed(1)} ({biz.review_count})
                          </div>
                        </div>
                        <div className="p-2 rounded-xl bg-white dark:bg-zinc-900">
                          <div className="text-[10px] text-slate-400">{isVi ? 'Chi tiêu TB' : 'Avg Spend'}</div>
                          <div className="font-bold tabular-nums">{price(biz.avg_spend_usd)}</div>
                        </div>
                        <div className="p-2 rounded-xl bg-white dark:bg-zinc-900">
                          <div className="text-[10px] text-slate-400">{isVi ? 'Độ tin cậy' : 'Trust Index'}</div>
                          <div className="font-bold text-emerald-600 inline-flex items-center gap-1 tabular-nums">
                            <ShieldCheck className="w-3.5 h-3.5" /> {biz.trust_index}%
                          </div>
                        </div>
                        <div className="p-2 rounded-xl bg-white dark:bg-zinc-900">
                          <div className="text-[10px] text-slate-400">{isVi ? 'Ưu đãi thanh toán' : 'Instant Pay Deal'}</div>
                          <div className="font-bold text-rose-600 inline-flex items-center gap-1">
                            {biz.instant_pay_discount_pct > 0 ? (
                              <>
                                <Zap className="w-3 h-3" /> {isVi ? `Giảm ${biz.instant_pay_discount_pct}%` : `${biz.instant_pay_discount_pct}% off`}
                              </>
                            ) : (
                              <span>{isVi ? 'Giá niêm yết' : 'Standard'}</span>
                            )}
                            {biz.supports_queue ? <Ticket className="w-3 h-3 text-sky-500 ms-1" /> : null}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1 pt-2 border-t border-slate-200 dark:border-zinc-800">
                        {Object.entries(biz.vertical_attributes || {})
                          .slice(0, 3)
                          .map(([k, v]) => (
                            <div key={k} className="text-[11px]">
                              <span className="text-slate-400">{isVi ? ATTR_LABELS_VI[k] || k : k}: </span>
                              <span className="font-semibold">{formatAttrValue(String(v))}</span>
                            </div>
                          ))}
                      </div>

                      <Link
                        to={`/place/${biz.slug}`}
                        onClick={() => setCompareOpen(false)}
                        className="mt-auto block text-center py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-bold text-xs"
                      >
                        {isVi ? 'Xem chi tiết →' : 'Open Venue →'}
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
