'use client';

import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

interface MapProps {
  wards: Array<{
    id: string;
    ward_number: number;
    name: string;
    boundaryPoints?: Array<{ lat: number; lng: number }>;
  }>;
  staff: Array<{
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
  }>;
  selectedTrail?: Array<{ latitude: number; longitude: number; device_timestamp: string }>;
  onSelectEmployee?: (empId: string) => void;
}

export default function MapComponent({
  wards,
  staff,
  selectedTrail,
  onSelectEmployee,
}: MapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      // Center on Sangli, Maharashtra (16.8524, 74.5815)
      const map = L.map(mapContainerRef.current).setView([16.8524, 74.5815], 13);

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

    // 1. Draw Municipal Ward Polygons
    wards.forEach((w) => {
      if (w.boundaryPoints && w.boundaryPoints.length >= 3) {
        const latLngs: L.LatLngExpression[] = w.boundaryPoints.map((p) => [p.lat, p.lng]);
        const polygon = L.polygon(latLngs, {
          color: '#0284c7', // Sky Blue border
          weight: 2,
          fillColor: '#38bdf8',
          fillOpacity: 0.15,
        });

        polygon.bindPopup(`
          <div style="font-family: sans-serif; font-size: 12px;">
            <strong style="color: #0f3f6e; font-size: 13px;">Ward ${w.ward_number}: ${w.name}</strong>
            <p style="margin: 4px 0 0 0; color: #4b5563;">Official Municipal Boundary Polygon</p>
          </div>
        `);

        layerGroup.addLayer(polygon);
      }
    });

    // 2. Draw Active Employee Markers
    staff.forEach((s) => {
      if (!s.latitude || !s.longitude) return;

      const isInside = s.geofence_status === 'INSIDE_WARD';
      const markerColor = isInside ? '#10b981' : '#ef4444'; // Emerald for inside, Red for outside

      const customIcon = L.divIcon({
        className: 'custom-div-icon',
        html: `
          <div style="
            background-color: ${markerColor};
            width: 28px;
            height: 28px;
            border-radius: 50%;
            border: 3px solid white;
            box-shadow: 0 2px 5px rgba(0,0,0,0.4);
            display: flex;
            align-items: center;
            justify-content: center;
            color: white;
            font-weight: bold;
            font-size: 10px;
          ">
            ${s.employee_name.charAt(0)}
          </div>
        `,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      const marker = L.marker([s.latitude, s.longitude], { icon: customIcon });

      const popupContent = `
        <div style="font-family: sans-serif; min-width: 180px; font-size: 12px;">
          <h4 style="margin: 0 0 4px 0; font-size: 14px; font-weight: bold; color: #111827;">${s.employee_name}</h4>
          <p style="margin: 0; color: #6b7280; font-size: 11px;">${s.employee_code} • ${s.designation}</p>
          <hr style="margin: 6px 0; border: none; border-top: 1px solid #e5e7eb;" />
          <p style="margin: 2px 0;"><strong>Ward:</strong> Ward ${s.ward_number} (${s.ward_name})</p>
          <p style="margin: 2px 0;"><strong>Status:</strong> <span style="font-weight: bold; color: ${markerColor};">${isInside ? 'INSIDE WARD' : 'OUTSIDE WARD'}</span></p>
          <p style="margin: 2px 0;"><strong>Accuracy:</strong> &plusmn;${s.accuracy}m</p>
          <p style="margin: 2px 0; color: #9ca3af; font-size: 10px;">Last seen: ${new Date(s.last_updated).toLocaleTimeString()}</p>
        </div>
      `;

      marker.bindPopup(popupContent);
      marker.on('click', () => {
        if (onSelectEmployee) onSelectEmployee(s.employee_id);
      });

      layerGroup.addLayer(marker);
    });

    // 3. Draw Historical Breadcrumb Trail if selected
    if (selectedTrail && selectedTrail.length > 1) {
      const trailCoords: L.LatLngExpression[] = selectedTrail.map((p) => [p.latitude, p.longitude]);
      const polyline = L.polyline(trailCoords, {
        color: '#f59e0b', // Amber trail line
        weight: 4,
        dashArray: '6, 8',
      });
      polyline.bindPopup('Historical GPS movement route during working shift');
      layerGroup.addLayer(polyline);
    }
  }, [wards, staff, selectedTrail, onSelectEmployee]);

  return <div ref={mapContainerRef} className="w-full h-full min-h-[550px] rounded-xl shadow-inner border border-slate-300" />;
}
