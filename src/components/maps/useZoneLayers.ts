import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { Feature } from 'geojson';
import type { ZoneMapOptions } from './zoneMap.types';
import type { Coordinates } from '../../services/geo/geo.types';

export function useZoneLayers(
  map: React.RefObject<L.Map | null>,
  ready: boolean,
  {
    zones = [],
    vertices = [],
    onPick,
  }: ZoneMapOptions & {
    onPick?: (point: Coordinates) => void;
  },
) {
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const pickRef = useRef(onPick);
  pickRef.current = onPick;

  useEffect(() => {
    const instance = map.current;
    if (!ready || !instance) return;

    if (!layerGroupRef.current) {
      layerGroupRef.current = L.layerGroup().addTo(instance);
    }
    const group = layerGroupRef.current;
    group.clearLayers();

    const zonePalette = [
      { stroke: '#0D3E7C', fill: '#3592F0' },
      { stroke: '#047857', fill: '#10B981' },
      { stroke: '#4338CA', fill: '#6366F1' },
      { stroke: '#B45309', fill: '#F59E0B' },
    ];

    zones.forEach((zone, index) => {
      const feature: Feature = {
        type: 'Feature',
        properties: { name: zone.name, active: zone.active },
        geometry: zone.polygon,
      };
      const palette = zonePalette[index % zonePalette.length];

      const geoLayer = L.geoJSON(feature, {
        style: () => ({
          color: zone.active ? palette.stroke : '#5F7089',
          weight: zone.active ? 2.5 : 1.75,
          opacity: zone.active ? 0.92 : 0.65,
          fillColor: zone.active ? palette.fill : '#5F7089',
          fillOpacity: zone.active ? 0.14 : 0.08,
          dashArray: zone.active ? undefined : '6 6',
        }),
      });

      geoLayer.bindTooltip(zone.name, {
        sticky: true,
        direction: 'top',
        className:
          'rounded-lg border border-slate-200 bg-white/95 px-2.5 py-1 text-xs font-bold text-slate-800 shadow-lg',
      });

      geoLayer.on('click', (event: L.LeafletMouseEvent) => {
        if (pickRef.current) {
          L.DomEvent.stopPropagation(event);
          pickRef.current({ lat: event.latlng.lat, lng: event.latlng.lng });
        }
      });

      geoLayer.addTo(group);
    });

    if (vertices.length > 1) {
      const latLngs: L.LatLngExpression[] = vertices.map((point) => [
        point.lat,
        point.lng,
      ]);

      if (vertices.length >= 3) {
        L.polygon(latLngs, {
          color: '#1579E6',
          weight: 2.5,
          dashArray: '6 4',
          fillColor: '#3592F0',
          fillOpacity: 0.14,
          interactive: false,
        }).addTo(group);
      } else {
        L.polyline(latLngs, {
          color: '#1579E6',
          weight: 3,
          dashArray: '6 4',
          interactive: false,
        }).addTo(group);
      }
    }

    return () => {
      group.clearLayers();
    };
  }, [ready, zones, vertices, map]);
}
