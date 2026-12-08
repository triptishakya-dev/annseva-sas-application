'use client';

import { useEffect, useRef } from 'react';
import type { DiscoveredEvent } from '@annaconnect/shared';
import 'leaflet/dist/leaflet.css';

type EventMapProps = {
  events: DiscoveredEvent[];
  center?: { latitude: number; longitude: number } | null;
  height?: number;
};

function colorForAvailability(availability: DiscoveredEvent['availability']): string {
  if (availability === 'AVAILABLE') return '#1f5c3a';
  if (availability === 'LIMITED') return '#c96f15';
  return '#6f786e';
}

export function EventMap({
  events,
  center = null,
  height = 380,
}: EventMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import('leaflet').Map | null>(null);
  const layerRef = useRef<import('leaflet').LayerGroup | null>(null);

  useEffect(() => {
    let active = true;

    async function syncMap() {
      const container = containerRef.current;
      if (!container) return;
      const L = await import('leaflet');
      if (!active) return;

      if (!mapRef.current) {
        const initialCenter: [number, number] = center
          ? [center.latitude, center.longitude]
          : events[0]
            ? [events[0].latitude, events[0].longitude]
            : [28.6139, 77.209];

        const map = L.map(container, {
          center: initialCenter,
          zoom: 12,
          scrollWheelZoom: false,
        });

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors',
          maxZoom: 19,
        }).addTo(map);

        mapRef.current = map;
        layerRef.current = L.layerGroup().addTo(map);
      }

      const map = mapRef.current;
      const layer = layerRef.current;
      if (!map || !layer) return;

      layer.clearLayers();
      const boundsPoints: [number, number][] = [];

      if (center) {
        const userPos: [number, number] = [center.latitude, center.longitude];
        boundsPoints.push(userPos);
        L.circleMarker(userPos, {
          radius: 8,
          color: '#1b4d89',
          fillColor: '#3b82f6',
          fillOpacity: 0.9,
          weight: 2,
        })
          .bindTooltip('Search center')
          .addTo(layer);
      }

      for (const ev of events) {
        const pos: [number, number] = [ev.latitude, ev.longitude];
        boundsPoints.push(pos);
        const color = colorForAvailability(ev.availability);
        const marker = L.circleMarker(pos, {
          radius: 9,
          color: '#ffffff',
          fillColor: color,
          fillOpacity: 0.92,
          weight: 2,
        });

        const popupEl = document.createElement('div');
        popupEl.style.display = 'grid';
        popupEl.style.gap = '4px';

        const titleEl = document.createElement('strong');
        titleEl.textContent = ev.title;
        popupEl.appendChild(titleEl);

        const metaEl = document.createElement('span');
        metaEl.textContent = `${ev.category.name} · ${ev.availability} (${ev.remainingServings} left)`;
        popupEl.appendChild(metaEl);

        const cityEl = document.createElement('span');
        cityEl.textContent = `${ev.address}, ${ev.city}`;
        popupEl.appendChild(cityEl);

        const linkEl = document.createElement('a');
        linkEl.href = `/events/${ev.id}`;
        linkEl.textContent = 'View event details →';
        linkEl.style.color = '#d96a35';
        linkEl.style.fontWeight = '600';
        popupEl.appendChild(linkEl);

        marker.bindPopup(popupEl);
        marker.addTo(layer);
      }

      if (boundsPoints.length === 1) {
        map.setView(boundsPoints[0]!, 14);
      } else if (boundsPoints.length > 1) {
        map.fitBounds(boundsPoints, { padding: [36, 36], maxZoom: 14 });
      }
    }

    void syncMap();

    return () => {
      active = false;
    };
  }, [events, center]);

  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerRef.current = null;
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="discovery-map"
      style={{ height: `${height}px` }}
      aria-label="Interactive map of community meal events"
    />
  );
}
