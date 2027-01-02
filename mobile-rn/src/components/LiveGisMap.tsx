import React, { useEffect, useMemo, useRef } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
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
  attendance_status?: string;
  check_out_time?: string | null;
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
    @keyframes pulseGlow {
      0% { transform: scale(0.75); opacity: 0.9; }
      70% { transform: scale(1.25); opacity: 0.25; }
      100% { transform: scale(0.75); opacity: 0.9; }
    }
    .pin-wrap {
      position: relative;
      width: 46px;
      height: 46px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .pin-glow {
      position: absolute;
      inset: 0;
      border-radius: 9999px;
      background: rgba(22, 163, 74, 0.45);
      animation: pulseGlow 1.8s ease-out infinite;
    }
    .pin-glow.sup {
      background: rgba(124, 58, 237, 0.45);
    }
    .emp-pin {
      position: relative;
      background: #15803D;
      color: #fff;
      border: 2.5px solid #fff;
      border-radius: 9999px;
      width: 28px;
      height: 28px;
      display: flex;
      align-items: center;
      justify-content: center;
      font: 800 12px/1 system-ui, sans-serif;
      box-shadow: 0 2px 6px rgba(0,0,0,0.35);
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

    function openMaps(lat, lng) {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'openMaps', lat: lat, lng: lng }));
      }
      return false;
    }

    window.renderMapState = function(payload) {
      try {
        if (payload.geoJson && !wardLayer) {
          var filteredGeo = payload.geoJson;
          if (payload.assignedWard && payload.geoJson.features) {
            filteredGeo = {
              type: 'FeatureCollection',
              features: payload.geoJson.features.filter(function(f) {
                var wNo = f && f.properties && f.properties.ward_no;
                return String(wNo) === String(payload.assignedWard);
              })
            };
          }
          wardLayer = L.geoJSON(filteredGeo, {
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
          if (!hasFitted) {
            var b = wardLayer.getBounds();
            if (b.isValid()) { map.fitBounds(b, { padding: [20, 20] }); hasFitted = true; }
          }
        }

        markerLayer.clearLayers();
        var bounds = [];
        (payload.staff || []).forEach(function(emp) {
          var lat = Number(emp.latitude);
          var lng = Number(emp.longitude);
          if (!isFinite(lat) || !isFinite(lng) || (lat === 0 && lng === 0)) return;
          var isSelected = payload.selectedEmployeeId === emp.employee_id;
          var isSup = emp.role_name === 'SUPERVISOR' || String(emp.employee_code || '').indexOf('-SUP-') !== -1 || /supervisor/i.test(emp.designation || '');
          var letter = isSup ? 'S' : 'E';
          var icon = L.divIcon({
            className: '',
            html: '<div class="pin-wrap"><div class="pin-glow ' + (isSup ? 'sup' : '') + '"></div><div class="emp-pin ' + (isSup ? 'sup ' : '') + (isSelected ? 'selected' : '') + '">' + letter + '</div></div>',
            iconSize: [46, 46],
            iconAnchor: [23, 23]
          });
          var m = L.marker([lat, lng], { icon: icon });
          var timeStr = emp.last_updated ? new Date(emp.last_updated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }) : '-';
          var accNum = Number(emp.accuracy);
          var accStr = isFinite(accNum) ? Math.round(accNum) + 'm' : '-';
          var latTxt = lat.toFixed(6);
          var lngTxt = lng.toFixed(6);
          m.bindPopup(
            '<b>' + emp.employee_name + ' (' + letter + ')</b><br/>' +
            (emp.employee_code || '') + ' • Ward ' + (emp.ward_number || '-') + '<br/>' +
            'GPS: <a href="#" onclick="return openMaps(' + lat + ',' + lng + ')" style="color:#1D4ED8;font-weight:700;text-decoration:underline;">' + latTxt + ', ' + lngTxt + ' ↗</a><br/>' +
            'Accuracy: ±' + accStr + '<br/>Updated: ' + timeStr
          );
          m.on('click', function() {
            if (window.ReactNativeWebView) {
              window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'select', employeeId: emp.employee_id }));
            }
          });
          m.addTo(markerLayer);
          bounds.push([lat, lng]);
          if (isSelected && lastSelectedId !== emp.employee_id) {
            map.setView([lat, lng], Math.max(map.getZoom(), 16));
            m.openPopup();
            lastSelectedId = emp.employee_id;
            hasFitted = true;
          }
        });
        if (!payload.selectedEmployeeId) { lastSelectedId = null; }

        trailLayer.clearLayers();
        var validTrail = (payload.trail || []).map(function(p) {
          return {
            lat: Number(p.latitude),
            lng: Number(p.longitude),
            ts: p.device_timestamp,
            status: p.attendance_status,
            checkOutTime: p.check_out_time
          };
        }).filter(function(p) { return isFinite(p.lat) && isFinite(p.lng); });

        if (validTrail.length > 1) {
          var latlngs = validTrail.map(function(p) { return [p.lat, p.lng]; });
          L.polyline(latlngs, { color: '#FFFFFF', weight: 8, opacity: 0.85, lineCap: 'round', lineJoin: 'round' }).addTo(trailLayer);
          L.polyline(latlngs, { color: '#1D4ED8', weight: 5, opacity: 0.95, lineCap: 'round', lineJoin: 'round' }).addTo(trailLayer);
        }

        function distM(aLat, aLng, bLat, bLng) {
          var R = 6371000;
          var dLat = (bLat - aLat) * Math.PI / 180;
          var dLng = (bLng - aLng) * Math.PI / 180;
          var a = Math.sin(dLat/2)*Math.sin(dLat/2) +
            Math.cos(aLat*Math.PI/180)*Math.cos(bLat*Math.PI/180)*Math.sin(dLng/2)*Math.sin(dLng/2);
          return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        }

        function addDot(lat, lng, color, radius, title) {
          var m = L.circleMarker([lat, lng], {
            radius: radius,
            color: '#FFFFFF',
            fillColor: color,
            fillOpacity: 1,
            weight: 2
          });
          if (title) m.bindPopup('<b>' + title + '</b>');
          m.addTo(trailLayer);
        }

        if (validTrail.length > 0) {
          addDot(validTrail[0].lat, validTrail[0].lng, '#16A34A', 7, 'Check-In');

          var startIdx = 0;
          for (var i = 1; i <= validTrail.length; i++) {
            var isEnd = i === validTrail.length;
            var anchor = validTrail[startIdx];
            var curr = isEnd ? null : validTrail[i];
            var inside = curr && distM(anchor.lat, anchor.lng, curr.lat, curr.lng) <= 35;
            if (!inside) {
              var lastPt = validTrail[i - 1];
              var t0 = anchor.ts ? new Date(anchor.ts).getTime() : NaN;
              var t1 = lastPt.ts ? new Date(lastPt.ts).getTime() : NaN;
              if (isFinite(t0) && isFinite(t1) && (t1 - t0) > 300000) {
                var mins = Math.round((t1 - t0) / 60000);
                addDot(anchor.lat, anchor.lng, '#D97706', 6, 'Stopped ' + mins + ' min');
              }
              startIdx = i;
            }
          }

          var last = validTrail[validTrail.length - 1];
          if (last.status === 'CHECKED_OUT' || last.checkOutTime) {
            addDot(last.lat, last.lng, '#DC2626', 7, 'Check-Out');
          }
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
            } else if (msg?.type === 'openMaps' && typeof msg.lat === 'number' && typeof msg.lng === 'number') {
              void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${msg.lat},${msg.lng}`);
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
