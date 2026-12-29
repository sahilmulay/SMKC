import React, { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { Colors, Radius } from '../theme/tokens';

const LeafletWebView = WebView as unknown as React.ComponentType<any>;

export interface LiveStaffMarker {
  employee_id: string;
  employee_code?: string;
  employee_name: string;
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
      font: 700 11px/1 system-ui, sans-serif;
      box-shadow: 0 2px 6px rgba(0,0,0,0.3);
    }
    .emp-pin.selected {
      background: #1D4ED8;
      width: 34px;
      height: 34px;
      font-size: 12px;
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

    function initials(name) {
      var parts = String(name || 'E').trim().split(/\\s+/);
      if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
      return String(name || 'E').slice(0, 2).toUpperCase();
    }

    window.renderMapState = function(payload) {
      try {
        if (payload.geoJson && !wardLayer) {
          wardLayer = L.geoJSON(payload.geoJson, {
            style: function(feature) {
              var wNo = feature && feature.properties && feature.properties.ward_no;
              var isAssigned = payload.assignedWard && String(wNo) === String(payload.assignedWard);
              return {
                color: isAssigned ? '#1D4ED8' : '#64748B',
                weight: isAssigned ? 2.5 : 1,
                dashArray: '5, 5',
                fillColor: isAssigned ? '#3B82F6' : '#94A3B8',
                fillOpacity: isAssigned ? 0.14 : 0.04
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
          var icon = L.divIcon({
            className: '',
            html: '<div class="emp-pin ' + (isSelected ? 'selected' : '') + '">' + initials(emp.employee_name) + '</div>',
            iconSize: isSelected ? [34, 34] : [28, 28],
            iconAnchor: isSelected ? [17, 17] : [14, 14]
          });
          var m = L.marker([emp.latitude, emp.longitude], { icon: icon });
          var timeStr = emp.last_updated ? new Date(emp.last_updated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-';
          var accStr = typeof emp.accuracy === 'number' ? Math.round(emp.accuracy) + 'm' : '-';
          m.bindPopup(
            '<b>' + emp.employee_name + '</b><br/>' +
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
          if (isSelected) {
            map.setView([emp.latitude, emp.longitude], Math.max(map.getZoom(), 16));
            m.openPopup();
            hasFitted = true;
          }
        });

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
