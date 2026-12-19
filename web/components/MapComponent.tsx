'use client';

import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export interface StaffPosition {
  employee_id: string;
  employee_code: string;
  employee_name: string;
  designation: string;
  department_name: string;
  ward_number: number;
  ward_name: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  geofence_status: string;
  last_updated: string;
}

export interface TrailPoint {
  latitude: number;
  longitude: number;
  accuracy?: number;
  device_timestamp: string;
}

interface MapProps {
  wards?: Array<{
    id: string;
    ward_number: number;
    name: string;
    boundaryPoints?: Array<{ lat: number; lng: number }>;
  }>;
  geoJsonData?: any;
  boundaryStatus?: string;
  staff: StaffPosition[];
  selectedEmpId?: string | null;
  selectedTrail?: TrailPoint[];
  focusMode?: 'employee' | 'trail';
  focusNonce?: number;
  onSelectEmployee?: (empId: string) => void;
}

export default function MapComponent({
  wards,
  geoJsonData,
  boundaryStatus = 'DRAFT_POSITION_UNVERIFIED',
  staff,
  selectedEmpId = null,
  selectedTrail,
  focusMode = 'employee',
  focusNonce = 0,
  onSelectEmployee,
}: MapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const markersByEmployeeRef = useRef<Map<string, L.Marker>>(new Map());
  const trailMarkersRef = useRef<L.CircleMarker[]>([]);

  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      // Center on Sangli, Maharashtra (16.8524, 74.5815)
      const map = L.map(mapContainerRef.current).setView([16.8524, 74.5815], 12);

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors | SMKC Civic GIS',
        maxZoom: 19,
      }).addTo(map);

      layerGroupRef.current = L.layerGroup().addTo(map);
      mapInstanceRef.current = map;
    }

    const layerGroup = layerGroupRef.current;
    if (!layerGroup) return;

    layerGroup.clearLayers();
    markersByEmployeeRef.current.clear();
    trailMarkersRef.current = [];

    // 1. Draw Municipal Ward Polygons
    if (geoJsonData && geoJsonData.features && geoJsonData.features.length > 0) {
      const geoJsonLayer = L.geoJSON(geoJsonData, {
        style: () => ({
          color: '#0284c7',
          weight: 2,
          fillColor: '#38bdf8',
          fillOpacity: 0.15,
        }),
        onEachFeature: (feature, layer) => {
          const p = feature.properties || {};
          const localityText = p.locality
            ? `<p style="margin: 2px 0; color: #1e293b;"><strong>Locality:</strong> ${p.locality}</p>`
            : '';
          const popText = p.population
            ? `<p style="margin: 2px 0; color: #475569;"><strong>Population:</strong> ${Number(p.population).toLocaleString()}</p>`
            : '';
          const areaText = p.area_km2
            ? `<p style="margin: 2px 0; color: #475569;"><strong>Area:</strong> ${p.area_km2} km²</p>`
            : '';

          layer.bindPopup(`
            <div style="font-family: sans-serif; font-size: 12px; min-width: 170px;">
              <strong style="color: #0f3f6e; font-size: 14px;">Ward ${p.ward_no}: ${p.ward_name || ''}</strong>
              <hr style="margin: 4px 0; border: none; border-top: 1px solid #cbd5e1;" />
              ${localityText}
              ${areaText}
              ${popText}
              <div style="margin-top: 6px; padding: 3px 6px; background-color: #fef3c7; border: 1px solid #fde68a; border-radius: 4px; font-size: 10px; color: #92400e;">
                Draft / positional accuracy unverified (Approx ±1km)
              </div>
            </div>
          `);
        },
      });
      layerGroup.addLayer(geoJsonLayer);
    } else if (wards && wards.length > 0) {
      wards.forEach((w) => {
        if (w.boundaryPoints && w.boundaryPoints.length >= 3) {
          const latLngs: L.LatLngExpression[] = w.boundaryPoints.map((p) => [p.lat, p.lng]);
          const polygon = L.polygon(latLngs, {
            color: '#0284c7',
            weight: 2,
            fillColor: '#38bdf8',
            fillOpacity: 0.15,
          });

          polygon.bindPopup(`
            <div style="font-family: sans-serif; font-size: 12px;">
              <strong style="color: #0f3f6e; font-size: 13px;">Ward ${w.ward_number}: ${w.name}</strong>
              <p style="margin: 4px 0 0 0; color: #4b5563;">Official Municipal Boundary Polygon</p>
              <div style="margin-top: 4px; font-size: 10px; color: #92400e;">Draft / positional accuracy unverified</div>
            </div>
          `);

          layerGroup.addLayer(polygon);
        }
      });
    }

    // 2. Draw Historical Breadcrumb Trail (polyline + numbered waypoint markers)
    if (selectedTrail && selectedTrail.length > 0) {
      const validPoints = selectedTrail.filter(
        (p) => Number.isFinite(Number(p.latitude)) && Number.isFinite(Number(p.longitude))
      );

      if (validPoints.length >= 2) {
        const trailCoords: L.LatLngExpression[] = validPoints.map((p) => [
          Number(p.latitude),
          Number(p.longitude),
        ]);
        const routeOutline = L.polyline(trailCoords, {
          color: '#ffffff',
          weight: 8,
          opacity: 0.9,
        });
        const polyline = L.polyline(trailCoords, {
          color: '#d97706',
          weight: 5,
          opacity: 0.95,
          dashArray: '8, 6',
        });
        polyline.bindPopup(
          `<strong>Recorded Duty Trail</strong><br/>${validPoints.length} GPS breadcrumb points`
        );
        layerGroup.addLayer(routeOutline);
        layerGroup.addLayer(polyline);
      }

      validPoints.forEach((p, idx) => {
        const isFirst = idx === 0;
        const isLast = idx === validPoints.length - 1;
        const color = isFirst ? '#15803d' : isLast ? '#1d4ed8' : '#d97706';
        const label = isFirst
          ? 'Start / Check-In'
          : isLast
          ? 'Latest Breadcrumb'
          : `Waypoint #${idx + 1}`;
        const tsText = p.device_timestamp
          ? new Date(p.device_timestamp).toLocaleTimeString()
          : 'Unknown';

        const waypoint = L.circleMarker([Number(p.latitude), Number(p.longitude)], {
          radius: isFirst || isLast ? 8 : 6,
          color: '#ffffff',
          weight: 2,
          fillColor: color,
          fillOpacity: 0.95,
        });

        waypoint.bindPopup(`
          <div style="font-family: sans-serif; font-size: 12px; min-width: 170px;">
            <strong style="color: ${color};">#${idx + 1} • ${label}</strong>
            <hr style="margin: 4px 0; border: none; border-top: 1px solid #e2e8f0;" />
            <p style="margin: 2px 0;"><strong>Time:</strong> ${tsText}</p>
            <p style="margin: 2px 0;"><strong>GPS:</strong> ${Number(p.latitude).toFixed(6)}, ${Number(p.longitude).toFixed(6)}</p>
            ${p.accuracy !== undefined ? `<p style="margin: 2px 0;"><strong>Accuracy:</strong> ±${Number(p.accuracy).toFixed(1)}m</p>` : ''}
          </div>
        `);

        layerGroup.addLayer(waypoint);
        trailMarkersRef.current.push(waypoint);
      });
    }

    // 3. Draw Active Employee Markers
    staff.forEach((s) => {
      const lat = Number(s.latitude);
      const lng = Number(s.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return;

      const isSelected = selectedEmpId === s.employee_id;
      const isInside = s.geofence_status === 'INSIDE_WARD';
      const markerColor = isInside
        ? '#10b981'
        : s.geofence_status === 'BOUNDARY_PENDING_VERIFICATION'
        ? '#1d4ed8'
        : '#ef4444';

      const customIcon = L.divIcon({
        className: 'custom-div-icon',
        html: `
          <div style="
            background-color: ${markerColor};
            width: ${isSelected ? 34 : 28}px;
            height: ${isSelected ? 34 : 28}px;
            border-radius: 50%;
            border: 3px solid ${isSelected ? '#f59e0b' : 'white'};
            box-shadow: ${isSelected ? '0 0 0 4px rgba(29, 78, 216, 0.28), 0 3px 8px rgba(0,0,0,0.45)' : '0 2px 5px rgba(0,0,0,0.4)'};
            display: flex;
            align-items: center;
            justify-content: center;
            color: white;
            font-weight: bold;
            font-size: ${isSelected ? 12 : 10}px;
          ">
            ${s.employee_name.charAt(0)}
          </div>
        `,
        iconSize: isSelected ? [34, 34] : [28, 28],
        iconAnchor: isSelected ? [17, 17] : [14, 14],
      });

      const marker = L.marker([lat, lng], {
        icon: customIcon,
        zIndexOffset: isSelected ? 1000 : 0,
      });

      const popupContent = `
        <div style="font-family: sans-serif; min-width: 185px; font-size: 12px;">
          <h4 style="margin: 0 0 4px 0; font-size: 14px; font-weight: bold; color: #111827;">${s.employee_name}</h4>
          <p style="margin: 0; color: #6b7280; font-size: 11px;">${s.employee_code} • ${s.designation}</p>
          <hr style="margin: 6px 0; border: none; border-top: 1px solid #e5e7eb;" />
          <p style="margin: 2px 0;"><strong>Ward:</strong> Ward ${s.ward_number} (${s.ward_name})</p>
          <p style="margin: 2px 0;"><strong>GPS:</strong> ${lat.toFixed(6)}, ${lng.toFixed(6)}</p>
          <p style="margin: 2px 0;"><strong>Status:</strong> <span style="font-weight: bold; color: ${markerColor};">${s.geofence_status}</span></p>
          <p style="margin: 2px 0;"><strong>Accuracy:</strong> &plusmn;${s.accuracy}m</p>
          <p style="margin: 2px 0; color: #64748b; font-size: 10px;">Last seen: ${new Date(s.last_updated).toLocaleTimeString()}</p>
        </div>
      `;

      marker.bindPopup(popupContent);
      marker.on('click', () => {
        if (onSelectEmployee) onSelectEmployee(s.employee_id);
      });

      layerGroup.addLayer(marker);
      markersByEmployeeRef.current.set(s.employee_id, marker);
    });
  }, [wards, geoJsonData, boundaryStatus, staff, selectedEmpId, selectedTrail, onSelectEmployee]);

  // Auto-zoom & pan whenever an employee or Replay Movement Trail is clicked
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !selectedEmpId || focusNonce === 0) return;

    const validTrail = (selectedTrail || []).filter(
      (p) => Number.isFinite(Number(p.latitude)) && Number.isFinite(Number(p.longitude))
    );

    if (focusMode === 'trail' && validTrail.length >= 2) {
      const bounds = L.latLngBounds(
        validTrail.map((p) => [Number(p.latitude), Number(p.longitude)] as [number, number])
      );
      map.fitBounds(bounds, { padding: [55, 55], maxZoom: 17, animate: true });
      const latestMarker = trailMarkersRef.current[trailMarkersRef.current.length - 1];
      if (latestMarker) {
        latestMarker.openPopup();
      }
      return;
    }

    if (focusMode === 'trail' && validTrail.length === 1) {
      const pt = validTrail[0];
      map.flyTo([Number(pt.latitude), Number(pt.longitude)], 17, {
        animate: true,
        duration: 0.65,
      });
      const firstTrailMarker = trailMarkersRef.current[0];
      if (firstTrailMarker) {
        firstTrailMarker.openPopup();
      }
      return;
    }

    const emp = staff.find((s) => s.employee_id === selectedEmpId);
    if (emp && Number.isFinite(Number(emp.latitude)) && Number.isFinite(Number(emp.longitude))) {
      map.flyTo([Number(emp.latitude), Number(emp.longitude)], 17, {
        animate: true,
        duration: 0.65,
      });
      const marker = markersByEmployeeRef.current.get(selectedEmpId);
      if (marker) {
        marker.openPopup();
      }
    }
  }, [selectedEmpId, focusMode, focusNonce, selectedTrail, staff]);

  const isDraft = boundaryStatus === 'DRAFT_POSITION_UNVERIFIED';

  return (
    <div className="relative w-full h-full min-h-[550px]">
      <div
        ref={mapContainerRef}
        className="w-full h-full min-h-[550px] rounded-xl shadow-inner border border-slate-300"
      />

      {/* Prominent Overlay Pill: Boundary Verification Status */}
      <div className="absolute top-3 right-3 z-[1000] max-w-sm pointer-events-none">
        {isDraft ? (
          <div className="bg-amber-500/95 text-white backdrop-blur-sm px-3.5 py-1.5 rounded-lg shadow-lg border border-amber-600 flex items-center gap-2 pointer-events-auto">
            <span className="w-2.5 h-2.5 rounded-full bg-white animate-pulse" />
            <div className="text-xs">
              <span className="font-bold">Draft / Positional accuracy unverified</span>
              <span className="block text-[10px] text-amber-100">
                Layer approximate (±1km) • Geofence enforcement pending SMKC sign-off
              </span>
            </div>
          </div>
        ) : (
          <div className="bg-emerald-600/95 text-white backdrop-blur-sm px-3 py-1.5 rounded-lg shadow-md border border-emerald-700 flex items-center gap-2 pointer-events-auto">
            <span className="w-2.5 h-2.5 rounded-full bg-white" />
            <div className="text-xs font-semibold">
              Official SMKC Verified Boundary (Active)
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
