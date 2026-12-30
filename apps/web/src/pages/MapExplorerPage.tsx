import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import L from 'leaflet';
import { Star, MapPin, ArrowUpRight, Navigation, LocateFixed } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import { GoogleMapsView } from '../components/GoogleMapsView';
import type { Business } from '../types';

export const MapExplorerPage: React.FC = () => {
  const navigate = useNavigate();
  const { cities, categories, selectedCityId, setSelectedCityId, selectedLang, theme, price, t, catName, notify } = useApp();
  const [catSlug, setCatSlug] = useState('all');
  const [items, setItems] = useState<Business[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [zoomLevel, setZoomLevel] = useState<number>(3);
  const [googleMapsKey, setGoogleMapsKey] = useState<string>(import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '');
  const [googleMapsMapId, setGoogleMapsMapId] = useState<string>(import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || '');
  const [gmapsFailed, setGmapsFailed] = useState(false);
  const [userPos, setUserPos] = useState<{ lat: number; lng: number } | null>(null);
  const [routeTarget, setRouteTarget] = useState<Business | null>(null);
  const [routeInfo, setRouteInfo] = useState<{ distance: string; duration: string } | null>(null);
  const useGoogleMaps = Boolean(googleMapsKey) && !gmapsFailed;
  const mapRef = useRef<HTMLDivElement>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.CircleMarker | null>(null);
  const markersByIdRef = useRef<Record<string, L.Marker>>({});

  const loadVenues = useCallback(() => {
    setLoading(true);
    setLoadError(null);
    const qs = new URLSearchParams();
    if (selectedCityId !== 'all') qs.set('cityId', selectedCityId);
    if (catSlug !== 'all') qs.set('categorySlug', catSlug);
    apiRequest<{ items: Business[] }>(`/businesses?${qs.toString()}`)
      .then((res) => {
        setItems(res.items || []);
        if (res.items[0]) setActiveId(res.items[0].id);
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : 'Failed to load map venues';
        setLoadError(msg);
        notify(msg, 'error');
      })
      .finally(() => setLoading(false));
  }, [selectedCityId, catSlug, notify]);

  useEffect(() => {
    loadVenues();
  }, [loadVenues]);

  useEffect(() => {
    if (googleMapsKey && googleMapsMapId) return;
    apiRequest<{ runtime?: { googleMapsApiKey?: string; googleMapsMapId?: string } }>('/meta/bootstrap')
      .then((res) => {
        if (!googleMapsKey && res.runtime?.googleMapsApiKey) setGoogleMapsKey(res.runtime.googleMapsApiKey);
        if (!googleMapsMapId && res.runtime?.googleMapsMapId) setGoogleMapsMapId(res.runtime.googleMapsMapId);
      })
      .catch(() => {});
  }, [googleMapsKey, googleMapsMapId]);

  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const pendingPopupIdRef = useRef<string | null>(null);

  // Initialize Leaflet interactive map (only when Google Maps SDK is not active)
  useEffect(() => {
    if (useGoogleMaps || !mapRef.current || leafletMapRef.current) return;
    const map = L.map(mapRef.current, {
      zoomControl: true,
      scrollWheelZoom: false,
      dragging: !L.Browser.mobile,
    }).setView([10.7769, 106.7009], 12);
    const tileUrl =
      theme === 'dark'
        ? 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'
        : 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';
    tileLayerRef.current = L.tileLayer(tileUrl, {
      attribution: 'Tiles &copy; Esri · ORBIS Maps',
      maxZoom: 19,
    }).addTo(map);
    map.on('zoomend', () => setZoomLevel(map.getZoom()));
    leafletMapRef.current = map;
    markersLayerRef.current = L.layerGroup().addTo(map);

    return () => {
      map.remove();
      leafletMapRef.current = null;
      tileLayerRef.current = null;
    };
  }, [useGoogleMaps]);

  // Intercept popup "Xem chi tiết →" clicks for instant SPA navigation
  useEffect(() => {
    const map = leafletMapRef.current;
    if (!map) return;
    const onPopupOpen = (e: L.PopupEvent) => {
      const el = e.popup.getElement();
      const link = el?.querySelector<HTMLAnchorElement>('a[data-orbis-place]');
      if (link) {
        link.onclick = (ev) => {
          ev.preventDefault();
          const slug = link.getAttribute('data-orbis-place');
          if (slug) navigate(`/place/${slug}`);
        };
      }
    };
    map.on('popupopen', onPopupOpen);
    return () => {
      map.off('popupopen', onPopupOpen);
    };
  }, [navigate]);

  // Switch between Light and Dark Esri tiles live when theme changes
  useEffect(() => {
    if (!tileLayerRef.current) return;
    tileLayerRef.current.setUrl(
      theme === 'dark'
        ? 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'
        : 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}'
    );
  }, [theme]);

  const renderMarkers = useCallback(
    (currentZoom: number) => {
      const map = leafletMapRef.current;
      const layer = markersLayerRef.current;
      if (!map || !layer) return;

      layer.clearLayers();
      if (items.length === 0) return;

      // Cluster nearby venues when zoomed out (< 10) so World View never looks messy or overlaps
      if (currentZoom < 10) {
        const isNarrow = map.getSize().x < 540;
        const groups = new Map<string, { label: string; items: Business[] }>();
        items.forEach((biz) => {
          // At global overview (zoom <= 4), group adjacent hubs (London+Paris -> Europe, Tokyo+Seoul -> East Asia, and HCMC+SG -> SE Asia on narrow mobile)
          if (currentZoom <= 4) {
            let regionKey = biz.city_id;
            let regionLabel = biz.city_name;
            if (biz.city_id === 'city_london' || biz.city_id === 'city_paris') {
              regionKey = 'region_europe';
              regionLabel = 'Europe';
            } else if (biz.city_id === 'city_tokyo' || biz.city_id === 'city_seoul') {
              regionKey = 'region_east_asia';
              regionLabel = 'East Asia';
            } else if (isNarrow && (biz.city_id === 'city_hcmc' || biz.city_id === 'city_singapore')) {
              regionKey = 'region_se_asia';
              regionLabel = 'SE Asia';
            }
            const entry = groups.get(regionKey) || { label: regionLabel, items: [] };
            entry.items.push(biz);
            groups.set(regionKey, entry);
          } else {
            const key = `${Math.round(biz.lat * 2) / 2},${Math.round(biz.lng * 2) / 2}`;
            const entry = groups.get(key) || { label: biz.city_name, items: [] };
            entry.items.push(biz);
            groups.set(key, entry);
          }
        });

        const placedBoxes: Array<{ left: number; right: number; top: number; bottom: number }> = [];
        const localizeRegion = (lbl: string) => {
          if (selectedLang === 'vi') {
            if (lbl === 'Europe') return 'Châu Âu';
            if (lbl === 'East Asia') return 'Đông Á';
            if (lbl === 'SE Asia') return 'Đông Nam Á';
            if (lbl === 'Ho Chi Minh City') return 'TP. Hồ Chí Minh';
          } else if (selectedLang === 'ja') {
            if (lbl === 'Europe') return 'ヨーロッパ';
            if (lbl === 'East Asia') return '東アジア';
            if (lbl === 'SE Asia') return '東南アジア';
            if (lbl === 'Ho Chi Minh City') return 'ホーチミン市';
          } else if (selectedLang === 'ko') {
            if (lbl === 'Europe') return '유럽';
            if (lbl === 'East Asia') return '동아시아';
            if (lbl === 'SE Asia') return '동남아';
            if (lbl === 'Ho Chi Minh City') return '호찌민시';
          }
          return lbl;
        };

        groups.forEach(({ label, items: group }) => {
          const avgLat = group.reduce((s, b) => s + b.lat, 0) / group.length;
          const avgLng = group.reduce((s, b) => s + b.lng, 0) / group.length;
          const pt = map.latLngToContainerPoint([avgLat, avgLng]);
          const displayLabel = localizeRegion(label);
          const mapSize = map.getSize();
          const estW = isNarrow ? Math.max(78, displayLabel.length * 7.2 + 34) : 112;
          const estH = 30;
          const minAnchorX = pt.x - (mapSize.x - 8 - estW);
          const maxAnchorX = pt.x - 8;
          const clampAnchorX = (ax: number) => Math.max(minAnchorX, Math.min(maxAnchorX, ax));
          const minAnchorY = pt.y - (mapSize.y - 12 - estH);
          const maxAnchorY = pt.y - 44;
          const clampAnchorY = (ay: number) => Math.max(minAnchorY, Math.min(maxAnchorY, ay));
          const baseAnchorX = clampAnchorX(isNarrow ? Math.round(estW / 2) : 50);
          let anchorX = baseAnchorX;
          let anchorY = clampAnchorY(15);
          const pad = isNarrow ? 8 : 6;
          const overlaps = (ax: number, ay: number) => {
            const left = pt.x - ax;
            const right = left + estW;
            const top = pt.y - ay;
            const bottom = top + estH;
            if (left < 6 || right > mapSize.x - 6 || top < 40 || bottom > mapSize.y - 10) return true;
            return placedBoxes.some(
              (b) => !(right + pad <= b.left || left >= b.right + pad || bottom + pad <= b.top || top >= b.bottom + pad)
            );
          };
          const candidates: Array<[number, number]> = [
            [baseAnchorX, clampAnchorY(15)],
            [baseAnchorX, clampAnchorY(-24)],
            [baseAnchorX, clampAnchorY(54)],
            [baseAnchorX, clampAnchorY(-62)],
            [baseAnchorX, clampAnchorY(92)],
            [baseAnchorX, clampAnchorY(-100)],
            [clampAnchorX(baseAnchorX + 34), clampAnchorY(-24)],
            [clampAnchorX(baseAnchorX - 34), clampAnchorY(-62)],
            [clampAnchorX(baseAnchorX + 48), clampAnchorY(54)],
            [clampAnchorX(baseAnchorX - 48), clampAnchorY(54)],
          ];
          for (const [cx, cy] of candidates) {
            if (!overlaps(cx, cy)) {
              anchorX = cx;
              anchorY = cy;
              break;
            }
          }
          placedBoxes.push({
            left: pt.x - anchorX,
            right: pt.x - anchorX + estW,
            top: pt.y - anchorY,
            bottom: pt.y - anchorY + estH,
          });
          if (group.length > 1) {
            const clusterIcon = L.divIcon({
              className: 'orbis-cluster-pin',
              html: `<div dir="ltr" style="display:inline-flex;align-items:center;gap:5px;background:#09090B;color:#F6E3B4;padding:${isNarrow ? '3px 8px' : '5px 11px'};border-radius:999px;font-weight:800;font-size:${isNarrow ? '10px' : '11px'};white-space:nowrap;box-shadow:0 6px 18px rgba(0,0,0,0.35);border:2px solid #D4AF37;"><span>${displayLabel}</span><span style="background:#D4AF37;color:#09090B;border-radius:999px;padding:1px 6px;font-size:10px;">${group.length}</span></div>`,
              iconSize: [0, 0],
              iconAnchor: [anchorX, anchorY],
            });
            const marker = L.marker([avgLat, avgLng], { icon: clusterIcon }).addTo(layer);
            marker.on('click', () => {
              map.flyTo([avgLat, avgLng], currentZoom <= 4 ? 5 : 13, { duration: 0.65 });
            });
          } else {
            const biz = group[0];
            const icon = L.divIcon({
              className: 'orbis-map-pin',
              html: `<div dir="ltr" style="display:inline-flex;align-items:center;gap:4px;background:#09090B;color:#FFFFFF;padding:${isNarrow ? '3px 8px' : '5px 10px'};border-radius:999px;font-weight:700;font-size:${isNarrow ? '10px' : '11px'};white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,0.3);border:2px solid #D4AF37;">★ ${Number(biz.rating).toFixed(1)} · ${displayLabel}</div>`,
              iconSize: [0, 0],
              iconAnchor: [isNarrow ? 38 : 45, anchorY],
            });
            const marker = L.marker([biz.lat, biz.lng], {
              icon,
              zIndexOffset: biz.id === activeId ? 1000 : 0,
            }).addTo(layer);
            marker.on('click', () => {
              pendingPopupIdRef.current = biz.id;
              setActiveId(biz.id);
              map.flyTo([biz.lat, biz.lng], 13, { duration: 0.65 });
            });
          }
        });
        return;
      }

      // Detailed City View: individual crisp pins with anti-overlap screen-space anchor staggering
      markersByIdRef.current = {};
      const placedPoints: Array<{ x: number; y: number }> = [];
      const ANCHOR_OFFSETS: Array<[number, number]> = [
        [52, 14],
        [52, -16],
        [52, 42],
        [-10, 14],
        [105, 14],
      ];
      items.forEach((biz) => {
        const isActive = biz.id === activeId;
        const shortName = biz.name.split('—')[0].trim().slice(0, 14);
        const pt = map.latLngToLayerPoint([biz.lat, biz.lng]);
        let chosenAnchor = ANCHOR_OFFSETS[0];
        for (const candidate of ANCHOR_OFFSETS) {
          const cx = pt.x - candidate[0] + 52;
          const cy = pt.y - candidate[1] + 14;
          const collides = placedPoints.some((p) => Math.abs(p.x - cx) < 105 && Math.abs(p.y - cy) < 28);
          if (!collides) {
            chosenAnchor = candidate;
            placedPoints.push({ x: cx, y: cy });
            break;
          }
        }
        const escapeHtml = (s: string) =>
          s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
        const safeShortName = escapeHtml(shortName);
        const icon = L.divIcon({
          className: 'orbis-map-pin',
          html: `<div dir="ltr" style="display:inline-flex;align-items:center;gap:4px;background:${isActive ? '#E11D48' : '#09090B'};color:#fff;padding:3px 8px;border-radius:999px;font-weight:700;font-size:10.5px;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,0.35);border:2px solid ${isActive ? '#F6E3B4' : '#fff'};pointer-events:auto;">★ ${Number(biz.rating).toFixed(1)} · ${safeShortName}</div>`,
          iconSize: [0, 0],
          iconAnchor: chosenAnchor,
        });
        const marker = L.marker([biz.lat, biz.lng], {
          icon,
          zIndexOffset: isActive ? 1000 : 10,
        }).addTo(layer);
        markersByIdRef.current[biz.id] = marker;
        const navUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${biz.lat},${biz.lng}`)}`;
        const popupCat = catName(biz.category_slug, biz.category_name);
        const popupDist =
          selectedLang === 'vi'
            ? biz.district
                .replace('District ', 'Quận ')
                .replace('Thao Dien', 'Thảo Điền')
                .replace('Thu Thiem / Sala', 'Thủ Thiêm / Sala')
                .replace('Binh Thanh', 'Bình Thạnh')
            : biz.district;

        const mapWidth = map.getSize().x || 320;
        const maxPopupW = Math.max(170, Math.min(270, mapWidth - 56));
        const popupEl = document.createElement('div');
        popupEl.style.cssText = `min-width:0;max-width:${maxPopupW}px;font-family:system-ui,sans-serif;word-break:break-word;`;
        const strongEl = document.createElement('strong');
        strongEl.style.cssText = 'display:block;font-size:12.5px;line-height:1.3;';
        strongEl.textContent = biz.name;
        const subEl = document.createElement('div');
        subEl.style.cssText = 'font-size:11.5px;color:#64748b;margin-top:2px;';
        subEl.textContent = `${popupCat} · ${popupDist}`;
        const rateEl = document.createElement('div');
        rateEl.style.cssText = 'font-size:12.5px;font-weight:700;color:#e11d48;margin-top:2px;';
        rateEl.textContent = `★ ${Number(biz.rating).toFixed(1)} (${biz.review_count})`;
        const linksEl = document.createElement('div');
        linksEl.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;margin-top:6px;';
        const detA = document.createElement('a');
        detA.href = `/place/${encodeURIComponent(biz.slug)}`;
        detA.setAttribute('data-orbis-place', biz.slug);
        detA.style.cssText = 'font-size:12px;font-weight:700;color:#e11d48;text-decoration:underline';
        detA.textContent = t('viewDetails');
        const mapA = document.createElement('a');
        mapA.href = navUrl;
        mapA.target = '_blank';
        mapA.rel = 'noopener noreferrer';
        mapA.style.cssText = 'font-size:12px;font-weight:700;color:#2563eb;text-decoration:underline';
        mapA.textContent = 'Google Maps →';
        linksEl.append(detA, mapA);
        popupEl.append(strongEl, subEl, rateEl, linksEl);

        marker.bindPopup(popupEl, {
          maxWidth: maxPopupW,
          autoPan: true,
          autoPanPaddingTopLeft: L.point(10, 10),
          autoPanPaddingBottomRight: L.point(10, 10),
        });
        marker.on('click', () => {
          pendingPopupIdRef.current = biz.id;
          setActiveId(biz.id);
        });
        if (pendingPopupIdRef.current === biz.id) {
          pendingPopupIdRef.current = null;
          setTimeout(() => marker.openPopup(), 20);
        }
      });
    },
    [items, activeId]
  );

  // Fit bounds when city/filter changes
  useEffect(() => {
    const map = leafletMapRef.current;
    if (!map || items.length === 0) return;

    const bounds = items.map((b) => [b.lat, b.lng] as L.LatLngExpression);
    if (selectedCityId !== 'all') {
      if (bounds.length === 1) {
        map.flyTo(bounds[0], 12, { duration: 0.7 });
      } else {
        map.fitBounds(L.latLngBounds(bounds), { paddingTopLeft: [65, 65], paddingBottomRight: [115, 65], maxZoom: 12 });
      }
    } else {
      map.fitBounds(L.latLngBounds(bounds), { paddingTopLeft: [55, 55], paddingBottomRight: [95, 55], maxZoom: 12 });
    }
  }, [items, selectedCityId, cities]);

  useEffect(() => {
    renderMarkers(zoomLevel);
  }, [renderMarkers, zoomLevel]);

  const focusBusiness = (biz: Business) => {
    pendingPopupIdRef.current = biz.id;
    setActiveId(biz.id);
    if (useGoogleMaps && userPos) setRouteTarget(biz);
    leafletMapRef.current?.flyTo([biz.lat, biz.lng], 14, { duration: 0.6 });
    setTimeout(() => {
      if (pendingPopupIdRef.current === biz.id && markersByIdRef.current[biz.id]) {
        pendingPopupIdRef.current = null;
        markersByIdRef.current[biz.id].openPopup();
      }
    }, 680);
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      notify('Browser geolocation is not supported on this device.', 'error');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setUserPos({ lat: latitude, lng: longitude });
        const map = leafletMapRef.current;
        if (map) {
          if (userMarkerRef.current) userMarkerRef.current.remove();
          userMarkerRef.current = L.circleMarker([latitude, longitude], {
            radius: 9,
            color: '#ffffff',
            weight: 3,
            fillColor: '#2563EB',
            fillOpacity: 1,
          })
            .bindPopup('Your Current GPS Location')
            .addTo(map);
          map.flyTo([latitude, longitude], 14, { duration: 0.8 });
        }
        notify(`Located your GPS (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`, 'success');
        setLocating(false);
      },
      () => {
        notify('Location permission denied or unavailable.', 'error');
        setLocating(false);
      },
      { timeout: 8000 }
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 pb-24 lg:pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="text-xl font-display font-bold text-stone-900 dark:text-white flex items-center gap-2">
            <MapPin className="w-5 h-5 text-rose-600" /> {t('mapTitle')}
          </h1>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            <span data-no-translate="true">Leaflet · Esri World Street Map</span> · {t('mapSubtitle')}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={locating}
            onClick={handleLocateMe}
            data-no-translate="true"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 dark:bg-zinc-900 dark:text-amber-200 dark:border dark:border-[#D4AF37]/40 dark:hover:bg-zinc-800 text-white text-xs font-bold cursor-pointer"
          >
            <LocateFixed className="w-3.5 h-3.5" /> {locating ? t('authPleaseWait') : t('myGps')}
          </button>
          <select
            value={selectedCityId}
            onChange={(e) => setSelectedCityId(e.target.value)}
            data-no-translate="true"
            className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs font-semibold"
          >
            <option value="all">{t('worldView')}</option>
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.id === 'city_hcmc' && selectedLang === 'vi' ? 'TP. Hồ Chí Minh' : c.name}
              </option>
            ))}
          </select>
          <select
            value={catSlug}
            onChange={(e) => setCatSlug(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs font-semibold"
          >
            <option value="all">{t('allVerticals')}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {catName(c.slug, c.name)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 h-[72vh] min-h-[520px]">
        {/* Interactive Map Pane (Google Maps when key configured, seamless Leaflet+Esri fallback otherwise) */}
        <div className="relative lg:col-span-2 rounded-3xl overflow-hidden border border-stone-200 dark:border-zinc-800 shadow-lg bg-stone-100 dark:bg-zinc-900 dark:[&_.leaflet-container]:!bg-zinc-900 [&_.leaflet-bottom.leaflet-right]:!right-3 [&_.leaflet-bottom.leaflet-right]:!bottom-2.5 [&_.leaflet-control-attribution]:!rounded-full [&_.leaflet-control-attribution]:!px-3 [&_.leaflet-control-attribution]:!py-0.5 dark:[&_.leaflet-control-zoom_a]:!bg-zinc-900 dark:[&_.leaflet-control-zoom_a]:!text-stone-100 dark:[&_.leaflet-control-zoom_a]:!border-zinc-700 dark:[&_.leaflet-control-attribution]:!bg-zinc-900/90 dark:[&_.leaflet-control-attribution]:!text-stone-300">
          {routeInfo && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded-full bg-stone-950/90 text-white text-xs font-bold shadow-lg flex items-center gap-2">
              <Navigation className="w-3.5 h-3.5 text-rose-400" />
              <span>{routeInfo.distance} · {routeInfo.duration}</span>
              <button
                type="button"
                onClick={() => setRouteTarget(null)}
                className="text-stone-400 hover:text-white ms-1 cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}
          {useGoogleMaps ? (
            <GoogleMapsView
              apiKey={googleMapsKey}
              mapId={googleMapsMapId || undefined}
              items={items}
              activeId={activeId}
              onSelect={(biz) => {
                setActiveId(biz.id);
                if (userPos) setRouteTarget(biz);
              }}
              selectedCityId={selectedCityId}
              selectedLang={selectedLang}
              theme={theme}
              userPos={userPos}
              routeTarget={routeTarget}
              onRouteInfo={setRouteInfo}
              onFallback={() => setGmapsFailed(true)}
              catName={catName}
              viewDetailsLabel={t('viewDetails')}
              routeLabel={t('routeLabel')}
            />
          ) : (
            <div ref={mapRef} className="w-full h-full min-h-[360px] bg-stone-100 dark:bg-zinc-900" />
          )}
        </div>

        {/* Synchronized Scrollable Venue List */}
        <div className="rounded-3xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 p-3 overflow-y-auto space-y-2.5">
          <div data-no-translate="true" className="px-2 py-1 text-xs font-bold text-stone-500 dark:text-stone-400 uppercase">
            {loading
              ? t('authPleaseWait')
              : `${items.length} ${t('mappedVenuesLabel')}`}
          </div>
          {loading ? (
            <div className="space-y-2.5 p-2 animate-pulse">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-20 rounded-2xl bg-stone-200/80 dark:bg-zinc-800" />
              ))}
            </div>
          ) : loadError ? (
            <div className="p-6 text-center space-y-3">
              <p className="text-xs text-rose-500">{loadError}</p>
              <button
                type="button"
                onClick={loadVenues}
                className="px-4 py-1.5 rounded-full bg-rose-600 text-white text-xs font-bold cursor-pointer"
              >
                {selectedLang === 'vi' ? 'Thử lại' : 'Retry'}
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="p-6 text-center text-xs text-stone-500">
              No mapped venues for this filter. Try switching to World View or All Verticals.
            </div>
          ) : (
            items.map((biz) => (
              <div
                key={biz.id}
                onClick={() => focusBusiness(biz)}
                className={`p-3 rounded-2xl border cursor-pointer transition flex gap-3 ${
                  activeId === biz.id
                    ? 'border-rose-500 bg-rose-50/60 dark:bg-rose-950/25'
                    : 'border-stone-200 dark:border-zinc-800 hover:border-stone-400'
                }`}
              >
                <img src={biz.cover_image} alt={biz.name} className="w-16 h-16 rounded-xl object-cover shrink-0" />
                <div className="flex-1 min-w-0">
                  <div data-no-translate="true" className="font-bold text-xs text-stone-900 dark:text-white truncate">{biz.name}</div>
                  <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                    {catName(biz.category_slug, biz.category_name)} · {biz.district}, {biz.city_name}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 mt-1.5">
                    <span className="inline-flex items-center gap-0.5 text-xs font-bold text-amber-500 tabular-nums">
                      <Star className="w-3 h-3 fill-amber-400" /> {Number(biz.rating).toFixed(1)} · {price(biz.avg_spend_usd)}
                    </span>
                    <div data-no-translate="true" className="flex items-center gap-2 shrink-0 max-w-full">
                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${biz.lat},${biz.lng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        title="Directions in Google Maps"
                        className="inline-flex items-center gap-0.5 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        <Navigation className="w-3 h-3" /> {t('routeLabel')}
                      </a>
                      <Link
                        to={`/place/${biz.slug}`}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-0.5 text-[11px] font-bold text-rose-600 hover:underline"
                      >
                        {t('openLabel')} <ArrowUpRight className="w-3 h-3" />
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
