import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Business } from '../types';

declare global {
  interface Window {
    google?: any;
    gm_authFailure?: () => void;
  }
}

const DARK_MAP_STYLES = [
  { elementType: 'geometry', stylers: [{ color: '#1d2026' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#1d2026' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#9aa4b2' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#2e3440' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#3b4252' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0f172a' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#192a24' }] },
];

let gmapsScriptPromise: Promise<void> | null = null;
function loadGoogleMapsScript(apiKey: string, lang: string): Promise<void> {
  if (window.google?.maps) return Promise.resolve();
  if (gmapsScriptPromise) return gmapsScriptPromise;
  gmapsScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=marker&language=${encodeURIComponent(lang)}`;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gmapsScriptPromise = null;
      reject(new Error('Failed to load Google Maps SDK'));
    };
    document.head.appendChild(script);
  });
  return gmapsScriptPromise;
}

interface GoogleMapsViewProps {
  apiKey: string;
  mapId?: string;
  items: Business[];
  activeId: string | null;
  onSelect: (biz: Business) => void;
  selectedCityId: string;
  selectedLang: string;
  theme: 'light' | 'dark';
  userPos: { lat: number; lng: number } | null;
  routeTarget: Business | null;
  onRouteInfo: (info: { distance: string; duration: string } | null) => void;
  onFallback: () => void;
  catName: (slug: string, fallback: string) => string;
  viewDetailsLabel: string;
  routeLabel: string;
}

export const GoogleMapsView: React.FC<GoogleMapsViewProps> = ({
  apiKey,
  mapId,
  items,
  activeId,
  onSelect,
  selectedCityId,
  selectedLang,
  theme,
  userPos,
  routeTarget,
  onRouteInfo,
  onFallback,
  catName,
  viewDetailsLabel,
  routeLabel,
}) => {
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const markersRef = useRef<any[]>([]);
  const infoWindowRef = useRef<any>(null);
  const directionsRendererRef = useRef<any>(null);
  const userMarkerRef = useRef<any>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    window.gm_authFailure = () => {
      onFallback();
    };
    let mounted = true;
    loadGoogleMapsScript(apiKey, selectedLang)
      .then(() => {
        if (!mounted || !containerRef.current || !window.google?.maps) return;
        const g = window.google.maps;
        if (!mapRef.current) {
          mapRef.current = new g.Map(containerRef.current, {
            center: { lat: 10.7769, lng: 106.7009 },
            zoom: 12,
            ...(mapId ? { mapId } : {}),
            mapTypeControl: true,
            streetViewControl: true,
            fullscreenControl: true,
            zoomControl: true,
            styles: !mapId && theme === 'dark' ? DARK_MAP_STYLES : undefined,
          });
          infoWindowRef.current = new g.InfoWindow();
          directionsRendererRef.current = new g.DirectionsRenderer({
            suppressMarkers: false,
            polylineOptions: { strokeColor: '#E11D48', strokeWeight: 5 },
          });
          directionsRendererRef.current.setMap(mapRef.current);
        }
        setReady(true);
      })
      .catch(() => {
        if (mounted) onFallback();
      });
    return () => {
      mounted = false;
    };
  }, [apiKey, selectedLang, onFallback, theme]);

  // Update dark/light map style dynamically (skipped when Cloud Map ID styling is active)
  useEffect(() => {
    if (!ready || !mapRef.current || mapId) return;
    mapRef.current.setOptions({ styles: theme === 'dark' ? DARK_MAP_STYLES : null });
  }, [ready, theme, mapId]);

  // Render markers & fit bounds
  useEffect(() => {
    if (!ready || !mapRef.current || !window.google?.maps) return;
    const g = window.google.maps;
    const map = mapRef.current;

    markersRef.current.forEach((m) => {
      if (typeof m.setMap === 'function') m.setMap(null);
      else m.map = null;
    });
    markersRef.current = [];

    if (items.length === 0) return;

    const bounds = new g.LatLngBounds();
    const AdvancedMarker = g.marker?.AdvancedMarkerElement;
    items.forEach((biz) => {
      const pos = { lat: biz.lat, lng: biz.lng };
      bounds.extend(pos);
      const isActive = biz.id === activeId;

      let marker: any;
      if (AdvancedMarker && mapId) {
        const pinEl = document.createElement('div');
        pinEl.dir = 'ltr';
        pinEl.style.cssText = `display:inline-flex;align-items:center;gap:4px;background:${isActive ? '#E11D48' : '#0F172A'};color:#fff;padding:4px 9px;border-radius:999px;font-weight:700;font-size:11px;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,0.35);border:2px solid ${isActive ? '#F6E3B4' : '#ffffff'};cursor:pointer;`;
        pinEl.textContent = `★ ${Number(biz.rating).toFixed(1)} · ${biz.name.split('—')[0].trim().slice(0, 14)}`;
        marker = new AdvancedMarker({
          position: pos,
          map,
          title: biz.name,
          content: pinEl,
          gmpClickable: true,
          zIndex: isActive ? 1000 : 10,
        });
      } else {
        marker = new g.Marker({
          position: pos,
          map,
          title: biz.name,
          zIndex: isActive ? 1000 : 10,
          label: {
            text: `★${Number(biz.rating).toFixed(1)}`,
            color: '#ffffff',
            fontSize: '11px',
            fontWeight: '700',
          },
          icon: {
            path: g.SymbolPath.CIRCLE,
            scale: isActive ? 16 : 13,
            fillColor: isActive ? '#E11D48' : '#0F172A',
            fillOpacity: 1,
            strokeColor: isActive ? '#F6E3B4' : '#ffffff',
            strokeWeight: 2,
          },
        });
      }

      const openInfo = () => {
        onSelect(biz);
        const navUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${biz.lat},${biz.lng}`)}`;
        const content = document.createElement('div');
        content.style.cssText = 'min-width:200px;font-family:system-ui,sans-serif;color:#0f172a;padding:2px;';

        const titleEl = document.createElement('strong');
        titleEl.style.fontSize = '13px';
        titleEl.textContent = biz.name;

        const metaEl = document.createElement('div');
        metaEl.style.cssText = 'font-size:11.5px;color:#64748b;margin-top:2px;';
        metaEl.textContent = `${catName(biz.category_slug, biz.category_name)} · ${biz.district}`;

        const ratingEl = document.createElement('div');
        ratingEl.style.cssText = 'font-size:12.5px;font-weight:700;color:#e11d48;margin-top:2px;';
        ratingEl.textContent = `★ ${Number(biz.rating).toFixed(1)} (${biz.review_count})`;

        const actionsEl = document.createElement('div');
        actionsEl.style.cssText = 'display:flex;align-items:center;gap:12px;margin-top:8px;';

        const detailLink = document.createElement('a');
        detailLink.href = `/place/${encodeURIComponent(biz.slug)}`;
        detailLink.style.cssText = 'font-size:12px;font-weight:700;color:#e11d48;text-decoration:underline;';
        detailLink.textContent = viewDetailsLabel;
        detailLink.onclick = (e) => {
          e.preventDefault();
          navigate(`/place/${biz.slug}`);
        };

        const routeLink = document.createElement('a');
        routeLink.href = navUrl;
        routeLink.target = '_blank';
        routeLink.rel = 'noopener noreferrer';
        routeLink.style.cssText = 'font-size:12px;font-weight:700;color:#2563eb;text-decoration:underline;';
        routeLink.textContent = `${routeLabel} →`;

        actionsEl.append(detailLink, routeLink);
        content.append(titleEl, metaEl, ratingEl, actionsEl);
        infoWindowRef.current?.setContent(content);
        infoWindowRef.current?.open({ anchor: marker, map });
      };
      if (AdvancedMarker && mapId) {
        marker.addEventListener('gmp-click', openInfo);
      } else {
        marker.addListener('click', openInfo);
      }

      markersRef.current.push(marker);
    });

    if (items.length === 1) {
      map.setCenter({ lat: items[0].lat, lng: items[0].lng });
      map.setZoom(14);
    } else {
      map.fitBounds(bounds, { top: 56, right: 56, bottom: 56, left: 56 });
    }
  }, [ready, items, activeId, selectedCityId, catName, navigate, onSelect, viewDetailsLabel, routeLabel]);

  // Show user GPS marker
  useEffect(() => {
    if (!ready || !mapRef.current || !window.google?.maps || !userPos) return;
    const g = window.google.maps;
    if (userMarkerRef.current) userMarkerRef.current.setMap(null);
    userMarkerRef.current = new g.Marker({
      position: userPos,
      map: mapRef.current,
      title: 'GPS',
      icon: {
        path: g.SymbolPath.CIRCLE,
        scale: 8,
        fillColor: '#2563EB',
        fillOpacity: 1,
        strokeColor: '#ffffff',
        strokeWeight: 3,
      },
    });
    mapRef.current.panTo(userPos);
    mapRef.current.setZoom(14);
  }, [ready, userPos]);

  // Draw in-app Google Directions route when userPos + routeTarget are set
  useEffect(() => {
    if (!ready || !mapRef.current || !window.google?.maps || !directionsRendererRef.current) return;
    if (!userPos || !routeTarget) {
      directionsRendererRef.current.setDirections({ routes: [] });
      onRouteInfo(null);
      return;
    }
    const g = window.google.maps;
    const svc = new g.DirectionsService();
    svc.route(
      {
        origin: userPos,
        destination: { lat: routeTarget.lat, lng: routeTarget.lng },
        travelMode: g.TravelMode.DRIVING,
      },
      (res: any, status: string) => {
        if (status === 'OK' && res?.routes?.[0]?.legs?.[0]) {
          directionsRendererRef.current.setDirections(res);
          const leg = res.routes[0].legs[0];
          onRouteInfo({
            distance: leg.distance?.text || '',
            duration: leg.duration?.text || '',
          });
        } else {
          onRouteInfo(null);
        }
      }
    );
  }, [ready, userPos, routeTarget, onRouteInfo]);

  return <div ref={containerRef} className="w-full h-full min-h-[360px]" />;
};
