'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const WARD_COLORS = [
  '#ef4444', '#f97316', '#f59e0b', '#84cc16', '#10b981',
  '#14b8a6', '#06b6d4', '#0ea5e9', '#3b82f6', '#6366f1',
  '#8b5cf6', '#a855f7', '#d946ef', '#ec4899', '#f43f5e',
  '#b45309', '#15803d', '#0f766e', '#1d4ed8', '#7e22ce',
];

function getWardColor(wardNo: number): string {
  const idx = Math.abs((Number(wardNo) || 1) - 1) % WARD_COLORS.length;
  return WARD_COLORS[idx];
}

export interface StaffPosition {
  employee_id: string;
  employee_code: string;
  employee_name: string;
  designation: string;
  role_name?: string;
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
  attendance_status?: string;
  check_out_time?: string | null;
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
  selectedWardNumber?: number | null;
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
  selectedWardNumber = null,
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
  const lastHandledFocusNonceRef = useRef<number>(0);
  const hasFittedSingleWardRef = useRef<boolean>(false);
  const [showWardIndex, setShowWardIndex] = useState<boolean>(true);

  const wardLegendItems = useMemo(() => {
    if (geoJsonData?.features?.length) {
      return geoJsonData.features
        .map((f: any) => ({
          wardNo: Number(f?.properties?.ward_no || 0),
          wardName: String(f?.properties?.ward_name || ''),
        }))
        .filter((w: { wardNo: number }) => w.wardNo > 0)
        .sort((a: { wardNo: number }, b: { wardNo: number }) => a.wardNo - b.wardNo);
    }
    return (wards || [])
      .map((w) => ({ wardNo: Number(w.ward_number), wardName: w.name }))
      .sort((a, b) => a.wardNo - b.wardNo);
  }, [geoJsonData, wards]);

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

    // 1. Draw Municipal Ward Polygons (each ward in its own color)
    let selectedWardLayer: L.Layer | null = null;
    if (geoJsonData && geoJsonData.features && geoJsonData.features.length > 0) {
      const geoJsonLayer = L.geoJSON(geoJsonData, {
        style: (feature) => {
          const wardNo = Number(feature?.properties?.ward_no || 1);
          const color = getWardColor(wardNo);
          const isSelected = selectedWardNumber != null && wardNo === Number(selectedWardNumber);
          const hasSelection = selectedWardNumber != null;
          return {
            color: isSelected ? '#0f2f4f' : color,
            weight: isSelected ? 4 : 2,
            fillColor: color,
            fillOpacity: isSelected ? 0.45 : hasSelection ? 0.08 : 0.22,
          };
        },
        onEachFeature: (feature, layer) => {
          const p = feature.properties || {};
          const wardNo = Number(p.ward_no || 0);
          if (selectedWardNumber != null && wardNo === Number(selectedWardNumber)) {
            selectedWardLayer = layer;
          }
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
      if (
        geoJsonData.features.length === 1 &&
        !hasFittedSingleWardRef.current &&
        mapInstanceRef.current &&
        !selectedEmpId
      ) {
        const bounds = geoJsonLayer.getBounds();
        if (bounds.isValid()) {
          mapInstanceRef.current.fitBounds(bounds, { padding: [30, 30] });
          hasFittedSingleWardRef.current = true;
        }
      }
    } else if (wards && wards.length > 0) {
      wards.forEach((w) => {
        if (w.boundaryPoints && w.boundaryPoints.length >= 3) {
          const latLngs: L.LatLngExpression[] = w.boundaryPoints.map((p) => [p.lat, p.lng]);
          const wardColor = getWardColor(w.ward_number);
          const isSelected =
            selectedWardNumber != null && Number(w.ward_number) === Number(selectedWardNumber);
          const hasSelection = selectedWardNumber != null;
          const polygon = L.polygon(latLngs, {
            color: isSelected ? '#0f2f4f' : wardColor,
            weight: isSelected ? 4 : 2,
            fillColor: wardColor,
            fillOpacity: isSelected ? 0.45 : hasSelection ? 0.08 : 0.22,
          });
          if (isSelected) {
            selectedWardLayer = polygon;
          }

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

    // 2. Draw Historical Breadcrumb Trail (solid blue line + Check-In green, Stops >5m amber, Check-Out red)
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
          lineCap: 'round',
          lineJoin: 'round',
        });
        const polyline = L.polyline(trailCoords, {
          color: '#1d4ed8',
          weight: 5,
          opacity: 0.95,
          lineCap: 'round',
          lineJoin: 'round',
        });
        polyline.bindPopup(
          `<strong>Recorded Duty Trail</strong><br/>${validPoints.length} GPS breadcrumb points`
        );
        layerGroup.addLayer(routeOutline);
        layerGroup.addLayer(polyline);
      }

      const toRad = (deg: number) => (deg * Math.PI) / 180;
      const distMeters = (lat1: number, lng1: number, lat2: number, lng2: number) => {
        const R = 6371000;
        const dLat = toRad(lat2 - lat1);
        const dLng = toRad(lng2 - lng1);
        const a =
          Math.sin(dLat / 2) * Math.sin(dLat / 2) +
          Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
        return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      };

      const formatTime = (iso?: string) =>
        iso
          ? new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })
          : 'Unknown';

      const addTrailDot = (
        lat: number,
        lng: number,
        color: string,
        radius: number,
        title: string,
        bodyHtml: string
      ) => {
        const marker = L.circleMarker([lat, lng], {
          radius,
          color: '#ffffff',
          weight: 2,
          fillColor: color,
          fillOpacity: 0.95,
        });
        marker.bindPopup(`
          <div style="font-family: sans-serif; font-size: 12px; min-width: 170px;">
            <strong style="color: ${color};">${title}</strong>
            <hr style="margin: 4px 0; border: none; border-top: 1px solid #e2e8f0;" />
            ${bodyHtml}
            <p style="margin: 2px 0;"><strong>GPS:</strong> <a href="https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}" target="_blank" rel="noopener noreferrer" style="color: #1d4ed8; text-decoration: underline;">${lat.toFixed(6)}, ${lng.toFixed(6)}</a></p>
          </div>
        `);
        layerGroup.addLayer(marker);
        trailMarkersRef.current.push(marker);
      };

      if (validPoints.length > 0) {
        const first = validPoints[0];
        addTrailDot(
          Number(first.latitude),
          Number(first.longitude),
          '#16a34a',
          8,
          'Check-In',
          `<p style="margin: 2px 0;"><strong>Time:</strong> ${formatTime(first.device_timestamp)}</p>`
        );

        // Detect stops (> 5 minutes within 35 meters)
        const STOP_RADIUS_M = 35;
        const STOP_MIN_MS = 5 * 60 * 1000;
        let clusterStartIdx = 0;

        for (let i = 1; i <= validPoints.length; i++) {
          const isEnd = i === validPoints.length;
          const anchor = validPoints[clusterStartIdx];
          const curr = isEnd ? null : validPoints[i];
          const withinRadius =
            curr !== null &&
            distMeters(
              Number(anchor.latitude),
              Number(anchor.longitude),
              Number(curr.latitude),
              Number(curr.longitude)
            ) <= STOP_RADIUS_M;

          if (!withinRadius) {
            const lastInCluster = validPoints[i - 1];
            const tStart = anchor.device_timestamp ? new Date(anchor.device_timestamp).getTime() : NaN;
            const tEnd = lastInCluster.device_timestamp
              ? new Date(lastInCluster.device_timestamp).getTime()
              : NaN;
            if (Number.isFinite(tStart) && Number.isFinite(tEnd) && tEnd - tStart > STOP_MIN_MS) {
              const mins = Math.round((tEnd - tStart) / 60000);
              addTrailDot(
                Number(anchor.latitude),
                Number(anchor.longitude),
                '#d97706',
                7,
                `Stopped (${mins} min)`,
                `<p style="margin: 2px 0;"><strong>From:</strong> ${formatTime(anchor.device_timestamp)}</p><p style="margin: 2px 0;"><strong>To:</strong> ${formatTime(lastInCluster.device_timestamp)}</p>`
              );
            }
            clusterStartIdx = i;
          }
        }

        const last = validPoints[validPoints.length - 1];
        const isCheckedOut =
          last.attendance_status === 'CHECKED_OUT' || Boolean(last.check_out_time);
        if (isCheckedOut) {
          addTrailDot(
            Number(last.latitude),
            Number(last.longitude),
            '#dc2626',
            8,
            'Check-Out',
            `<p style="margin: 2px 0;"><strong>Time:</strong> ${formatTime(last.check_out_time || last.device_timestamp)}</p>`
          );
        }
      }
    }

    // 3. Draw Active Employee Markers
    staff.forEach((s) => {
      const lat = Number(s.latitude);
      const lng = Number(s.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return;

      const isSelected = selectedEmpId === s.employee_id;
      const isSupervisor =
        s.role_name === 'SUPERVISOR' ||
        (s.employee_code || '').includes('-SUP-') ||
        /supervisor/i.test(s.designation || '');
      const roleLetter = isSupervisor ? 'S' : 'E';
      const markerColor = isSupervisor ? '#7c3aed' : '#15803d';
      const glowColor = isSupervisor ? 'rgba(124, 58, 237, 0.45)' : 'rgba(22, 163, 74, 0.45)';
      const size = isSelected ? 36 : 30;
      const haloSize = size + 16;

      const customIcon = L.divIcon({
        className: 'custom-div-icon',
        html: `
          <div style="position: relative; width: ${haloSize}px; height: ${haloSize}px; display: flex; align-items: center; justify-content: center;">
            <div style="
              position: absolute;
              inset: 0;
              border-radius: 50%;
              background: ${glowColor};
              animation: smkcPulseGlow 1.8s ease-out infinite;
            "></div>
            <div style="
              position: relative;
              background-color: ${markerColor};
              width: ${size}px;
              height: ${size}px;
              border-radius: 50%;
              border: 3px solid ${isSelected ? '#f59e0b' : 'white'};
              box-shadow: 0 2px 6px rgba(0,0,0,0.45);
              display: flex;
              align-items: center;
              justify-content: center;
              color: white;
              font-weight: 800;
              font-size: ${isSelected ? 14 : 12}px;
            ">
              ${roleLetter}
            </div>
          </div>
        `,
        iconSize: [haloSize, haloSize],
        iconAnchor: [haloSize / 2, haloSize / 2],
      });

      const marker = L.marker([lat, lng], {
        icon: customIcon,
        zIndexOffset: isSelected ? 1000 : isSupervisor ? 500 : 100,
      });

      marker.bindTooltip(`${roleLetter}: ${s.employee_name}`, {
        permanent: false,
        direction: 'top',
        offset: [0, -14],
      });

      const popupContent = `
        <div style="font-family: sans-serif; min-width: 185px; font-size: 12px;">
          <h4 style="margin: 0 0 4px 0; font-size: 14px; font-weight: bold; color: #111827;">${s.employee_name}</h4>
          <p style="margin: 0; color: #6b7280; font-size: 11px;">${isSupervisor ? 'Supervisor (S)' : 'Field Employee (E)'} • ${s.employee_code}</p>
          <hr style="margin: 6px 0; border: none; border-top: 1px solid #e5e7eb;" />
          <p style="margin: 2px 0;"><strong>Ward:</strong> Ward ${s.ward_number} (${s.ward_name})</p>
          <p style="margin: 2px 0;"><strong>GPS:</strong> <a href="https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}" target="_blank" rel="noopener noreferrer" style="color: #1d4ed8; font-weight: 600; text-decoration: underline;">${lat.toFixed(6)}, ${lng.toFixed(6)} ↗</a></p>
          <p style="margin: 2px 0;"><strong>Status:</strong> <span style="font-weight: bold; color: ${markerColor};">ACTIVE (${s.geofence_status})</span></p>
          <p style="margin: 2px 0;"><strong>Accuracy:</strong> &plusmn;${s.accuracy}m</p>
          <p style="margin: 2px 0; color: #64748b; font-size: 10px;">Last seen: ${new Date(s.last_updated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })}</p>
        </div>
      `;

      marker.bindPopup(popupContent);
      marker.on('click', () => {
        if (onSelectEmployee) onSelectEmployee(s.employee_id);
      });

      layerGroup.addLayer(marker);
      markersByEmployeeRef.current.set(s.employee_id, marker);
    });

    if (selectedWardLayer && mapInstanceRef.current && typeof (selectedWardLayer as any).getBounds === 'function') {
      const bounds = (selectedWardLayer as any).getBounds();
      if (bounds?.isValid?.()) {
        mapInstanceRef.current.fitBounds(bounds, { padding: [36, 36], maxZoom: 15, animate: true });
      }
      if (typeof (selectedWardLayer as any).openPopup === 'function') {
        (selectedWardLayer as any).openPopup();
      }
    }
  }, [wards, geoJsonData, boundaryStatus, staff, selectedEmpId, selectedWardNumber, selectedTrail, onSelectEmployee]);

  // Auto-zoom & pan ONLY when an employee or Replay Movement Trail is explicitly clicked
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !selectedEmpId || focusNonce === 0) return;
    if (focusNonce === lastHandledFocusNonceRef.current) return;
    lastHandledFocusNonceRef.current = focusNonce;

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
      <style>{`
        @keyframes smkcPulseGlow {
          0% { transform: scale(0.75); opacity: 0.9; }
          70% { transform: scale(1.25); opacity: 0.25; }
          100% { transform: scale(0.75); opacity: 0.9; }
        }
      `}</style>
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
      {/* Overlay Legend: Role Markers + Ward Color Index */}
      <div className="absolute bottom-3 left-3 z-[1000] max-w-xs sm:max-w-sm bg-white/95 backdrop-blur-sm rounded-lg shadow-lg border border-slate-300 p-2.5 text-[11px] text-slate-800">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <span className="w-4 h-4 rounded-full bg-violet-600 text-white text-[10px] font-bold inline-flex items-center justify-center">
                S
              </span>
              Supervisor
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <span className="w-4 h-4 rounded-full bg-emerald-700 text-white text-[10px] font-bold inline-flex items-center justify-center">
                E
              </span>
              Employee
            </span>
          </div>
          {wardLegendItems.length > 0 && (
            <button
              type="button"
              onClick={() => setShowWardIndex((v) => !v)}
              className="text-[10px] font-bold text-blue-700 hover:underline"
            >
              {showWardIndex ? 'Hide Wards' : 'Ward Index'}
            </button>
          )}
        </div>

        {showWardIndex && wardLegendItems.length > 0 && (
          <div className="mt-2 pt-2 border-t border-slate-200 grid grid-cols-4 sm:grid-cols-5 gap-1 max-h-24 overflow-y-auto">
            {wardLegendItems.map((w: { wardNo: number; wardName: string }) => (
              <div
                key={w.wardNo}
                title={`Ward ${w.wardNo}: ${w.wardName}`}
                className="flex items-center gap-1 truncate"
              >
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0 border border-black/20"
                  style={{ backgroundColor: getWardColor(w.wardNo) }}
                />
                <span className="text-[10px] font-medium truncate">W{w.wardNo}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
