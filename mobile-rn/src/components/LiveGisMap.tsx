import React, { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { Colors, Radius } from '../theme/tokens';

const LeafletWebView = WebView as unknown as React.ComponentType<any>;

export interface LiveStaffMarker {
  employee_id: string;
  employee_code?: string;
  employee_name: string;
  designation?: string;
  role_name?: string;
  ward_number?: number | string;
  latitude: number;
  longitude: number;
  accuracy?: number;
  last_updated?: string;
}

export interface TrailPoint {
  latitude: number;
  longitude: number;
  accuracy?: number;
  device_timestamp?: string;
}

interface Props {
  staff: LiveStaffMarker[];
  selectedEmployeeId: string | null;
  trail: TrailPoint[];
  geoJson: Record<string, unknown> | null;
  assignedWardNumber?: number | string;
  onSelectEmployee?: (employeeId: string) => void;
}

const LEAFLET_HTML = `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #F1F5F9; }
    .emp-pin {
      background: #15803D;
      color: #fff;
      border: 2px solid #fff;
      border-radius: 9999px;
      width: 28px;
      height: 28px;
      display: flex;
      align-items: center;
      justify-content: center;
      font: 800 12px/1 system-ui, sans-serif;
      box-shadow: 0 2px 6px rgba(0,0,0,0.3);
    }
    .emp-pin.sup {
      background: #7C3AED;
    }
    .emp-pin.selected {
      border-color: #F59E0B;
      width: 34px;
      height: 34px;
      font-size: 13px;
      border-width: 3px;
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    var map = L.map('map', { zoomControl: true }).setView([16.8524, 74.5815], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OSM'
    }).addTo(map);

    var wardLayer = null;
    var markerLayer = L.layerGroup().addTo(map);
    var trailLayer = L.layerGroup().addTo(map);
    var hasFitted = false;
    var lastSelectedId = null;
    var WARD_COLORS = [
      '#ef4444','#f97316','#f59e0b','#84cc16','#10b981',
      '#14b8a6','#06b6d4','#0ea5e9','#3b82f6','#6366f1',
      '#8b5cf6','#a855f7','#d946ef','#ec4899','#f43f5e',
      '#b45309','#15803d','#0f766e','#1d4ed8','#7e22ce'
    ];
    function wardColor(wNo) {
      var idx = Math.abs((Number(wNo) || 1) - 1) % WARD_COLORS.length;
      return WARD_COLORS[idx];
    }

    window.renderMapState = function(payload) {
      try {
        if (payload.geoJson && !wardLayer) {
          wardLayer = L.geoJSON(payload.geoJson, {
            style: function(feature) {
              var wNo = feature && feature.properties && feature.properties.ward_no;
              var color = wardColor(wNo);
              var isAssigned = payload.assignedWard && String(wNo) === String(payload.assignedWard);
              return {
                color: color,
                weight: isAssigned ? 3 : 1.5,
                dashArray: isAssigned ? null : '4, 4',
                fillColor: color,
                fillOpacity: isAssigned ? 0.25 : 0.14
              };
            }
          }).addTo(map);
          if (!hasFitted && (!payload.staff || payload.staff.length === 0)) {
            var b = wardLayer.getBounds();
            if (b.isValid()) { map.fitBounds(b, { padding: [20, 20] }); hasFitted = true; }
          }
        }

        markerLayer.clearLayers();
        var bounds = [];
        (payload.staff || []).forEach(function(emp) {
          if (typeof emp.latitude !== 'number' || typeof emp.longitude !== 'number') return;
          var isSelected = payload.selectedEmployeeId === emp.employee_id;
          var isSup = emp.role_name === 'SUPERVISOR' || String(emp.employee_code || '').indexOf('-SUP-') !== -1 || /supervisor/i.test(emp.designation || '');
          var letter = isSup ? 'S' : 'E';
          var icon = L.divIcon({
            className: '',
            html: '<div class="emp-pin ' + (isSup ? 'sup ' : '') + (isSelected ? 'selected' : '') + '">' + letter + '</div>',
            iconSize: isSelected ? [34, 34] : [28, 28],
            iconAnchor: isSelected ? [17, 17] : [14, 14]
          });
          var m = L.marker([emp.latitude, emp.longitude], { icon: icon });
          var timeStr = emp.last_updated ? new Date(emp.last_updated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-';
          var accStr = typeof emp.accuracy === 'number' ? Math.round(emp.accuracy) + 'm' : '-';
          m.bindPopup(
            '<b>' + emp.employee_name + ' (' + letter + ')</b><br/>' +
            (emp.employee_code || '') + ' • Ward ' + (emp.ward_number || '-') + '<br/>' +
            'Accuracy: ±' + accStr + '<br/>Updated: ' + timeStr
          );
          m.on('click', function() {
            if (window.ReactNativeWebView) {
              window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'select', employeeId: emp.employee_id }));
            }
          });
          m.addTo(markerLayer);
          bounds.push([emp.latitude, emp.longitude]);
          if (isSelected && lastSelectedId !== emp.employee_id) {
            map.setView([emp.latitude, emp.longitude], Math.max(map.getZoom(), 16));
            m.openPopup();
            lastSelectedId = emp.employee_id;
            hasFitted = true;
          }
        });
        if (!payload.selectedEmployeeId) { lastSelectedId = null; }

        trailLayer.clearLayers();
        if (payload.trail && payload.trail.length > 1) {
          var latlngs = payload.trail.map(function(p) { return [p.latitude, p.longitude]; });
          L.polyline(latlngs, { color: '#1D4ED8', weight: 4, opacity: 0.85 }).addTo(trailLayer);
          latlngs.forEach(function(pt, i) {
            if (i === 0 || i === latlngs.length - 1) return;
            L.circleMarker(pt, { radius: 4, color: '#1D4ED8', fillColor: '#FFFFFF', fillOpacity: 1, weight: 2 }).addTo(trailLayer);
          });
        }

        if (!hasFitted && bounds.length > 0) {
          if (bounds.length === 1) {
            map.setView(bounds[0], 15);
          } else {
            map.fitBounds(bounds, { padding: [36, 36] });
          }
          hasFitted = true;
        }
      } catch (e) {}
    };
  </script>
</body>
</html>`;

export function LiveGisMap({
  staff,
  selectedEmployeeId,
  trail,
  geoJson,
  assignedWardNumber,
  onSelectEmployee,
}: Props) {
  const webRef = useRef<WebView | null>(null);

  const payload = useMemo(
    () => ({
      staff,
      selectedEmployeeId,
      trail,
      geoJson,
      assignedWard: assignedWardNumber,
    }),
    [staff, selectedEmployeeId, trail, geoJson, assignedWardNumber]
  );

  const pushState = () => {
    const serialized = JSON.stringify(payload).replace(/</g, '\\u003c');
    webRef.current?.injectJavaScript(`window.renderMapState(${serialized}); true;`);
  };

  useEffect(() => {
    pushState();
  });

  return (
    <View style={styles.container}>
      <LeafletWebView
        ref={webRef}
        source={{ html: LEAFLET_HTML }}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        onLoadEnd={pushState}
        onMessage={(event: WebViewMessageEvent) => {
          try {
            const msg = JSON.parse(event.nativeEvent.data);
            if (msg?.type === 'select' && msg.employeeId && onSelectEmployee) {
              onSelectEmployee(String(msg.employeeId));
            }
          } catch {
            // ignore malformed message
          }
        }}
        style={styles.webview}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    minHeight: 300,
    borderRadius: Radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceSubtle,
  },
  webview: { flex: 1, backgroundColor: 'transparent' },
});
