import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:latlong2/latlong.dart';
import '../../../core/i18n/app_localizations.dart';
import '../../../core/i18n/language_provider.dart';
import '../../../core/network/api_client.dart';

class EmployeeLocationDetailScreen extends ConsumerStatefulWidget {
  final String employeeId;
  final String? initialName;
  final Map<String, dynamic>? initialLiveRecord;

  const EmployeeLocationDetailScreen({
    super.key,
    required this.employeeId,
    this.initialName,
    this.initialLiveRecord,
  });

  @override
  ConsumerState<EmployeeLocationDetailScreen> createState() =>
      _EmployeeLocationDetailScreenState();
}

class _EmployeeLocationDetailScreenState
    extends ConsumerState<EmployeeLocationDetailScreen> {
  static const MethodChannel _nativeChannel = MethodChannel('in.gov.smkc.geopresence/native');

  bool _isLoading = true;
  String? _error;
  Map<String, dynamic>? _employee;
  List<Map<String, dynamic>> _trail = const [];
  List<Map<String, dynamic>> _history = const [];

  @override
  void initState() {
    super.initState();
    _loadDetails();
  }

  Future<void> _loadDetails() async {
    setState(() {
      _isLoading = true;
      _error = null;
    });
    final api = ApiClient();
    final todayStr = DateTime.now().toUtc().toIso8601String().substring(0, 10);
    try {
      final results = await Future.wait([
        api.getEmployeeDetails(widget.employeeId),
        api.getEmployeeTrail(widget.employeeId, date: todayStr),
        api.getEmployeeAttendanceHistory(widget.employeeId),
      ]);
      if (!mounted) return;
      setState(() {
        _employee = results[0] as Map<String, dynamic>;
        _trail = results[1] as List<Map<String, dynamic>>;
        _history = results[2] as List<Map<String, dynamic>>;
        _isLoading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _isLoading = false;
        _error = ApiClient.formatError(e);
      });
    }
  }

  double? _toDouble(dynamic val) {
    if (val == null) return null;
    if (val is num) return val.toDouble();
    return double.tryParse(val.toString());
  }

  String _formatShortTime(String? iso) {
    if (iso == null || iso.isEmpty) return '--:--';
    final idx = iso.indexOf('T');
    if (idx != -1 && iso.length >= idx + 6) {
      return iso.substring(idx + 1, idx + 6);
    }
    return iso;
  }

  Future<void> _openInExternalMaps(double lat, double lng, String label) async {
    try {
      await _nativeChannel.invokeMethod('openMapLocation', {
        'latitude': lat,
        'longitude': lng,
        'label': label,
      });
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    final lang = ref.watch(languageProvider);
    final l10n = AppStrings(lang);

    final emp = _employee ?? const <String, dynamic>{};
    final name = emp['full_name']?.toString() ??
        widget.initialLiveRecord?['employee_name']?.toString() ??
        widget.initialName ??
        'Employee';
    final code = emp['employee_code']?.toString() ??
        widget.initialLiveRecord?['employee_code']?.toString() ??
        '';
    final designation = emp['designation']?.toString() ?? '';
    final dept = emp['department_name']?.toString() ?? '';
    final phone = emp['phone']?.toString() ?? '';
    final wardNum = emp['ward_number']?.toString() ??
        widget.initialLiveRecord?['ward_number']?.toString() ??
        '-';
    final wardName = emp['ward_name']?.toString() ??
        widget.initialLiveRecord?['ward_name']?.toString() ??
        '';

    // Determine latest known GPS coordinates across live snapshot, trail, or today's shift
    final todayStr = DateTime.now().toUtc().toIso8601String().substring(0, 10);
    Map<String, dynamic>? todayAttendance;
    for (final row in _history) {
      if (row['attendance_date']?.toString() == todayStr) {
        todayAttendance = row;
        break;
      }
    }

    double? latestLat = _toDouble(widget.initialLiveRecord?['latitude']);
    double? latestLng = _toDouble(widget.initialLiveRecord?['longitude']);
    double? latestAcc = _toDouble(widget.initialLiveRecord?['accuracy']);
    String? latestTime = widget.initialLiveRecord?['last_updated']?.toString() ??
        widget.initialLiveRecord?['last_location_time']?.toString();
    String? latestStatus = widget.initialLiveRecord?['geofence_status']?.toString() ??
        widget.initialLiveRecord?['latest_status']?.toString();

    if (_trail.isNotEmpty) {
      final lastPt = _trail.last;
      latestLat = _toDouble(lastPt['latitude']) ?? latestLat;
      latestLng = _toDouble(lastPt['longitude']) ?? latestLng;
      latestAcc = _toDouble(lastPt['accuracy']) ?? latestAcc;
      latestTime = lastPt['device_timestamp']?.toString() ?? latestTime;
      latestStatus = lastPt['geofence_status']?.toString() ?? latestStatus;
    }

    if (latestLat == null && todayAttendance != null) {
      latestLat = _toDouble(todayAttendance['check_out_lat']) ??
          _toDouble(todayAttendance['check_in_lat']);
      latestLng = _toDouble(todayAttendance['check_out_lng']) ??
          _toDouble(todayAttendance['check_in_lng']);
      latestAcc = _toDouble(todayAttendance['check_out_accuracy']) ??
          _toDouble(todayAttendance['check_in_accuracy']);
      latestTime = todayAttendance['check_out_time']?.toString() ??
          todayAttendance['check_in_time']?.toString();
      latestStatus = todayAttendance['check_out_status']?.toString() ??
          todayAttendance['check_in_status']?.toString();
    }

    final trailPoints = _trail
        .map((pt) {
          final lat = _toDouble(pt['latitude']);
          final lng = _toDouble(pt['longitude']);
          return (lat != null && lng != null) ? LatLng(lat, lng) : null;
        })
        .whereType<LatLng>()
        .toList();

    final hasLocation = latestLat != null && latestLng != null;
    final mapCenter = hasLocation ? LatLng(latestLat, latestLng) : const LatLng(16.854, 74.572);

    return Scaffold(
      backgroundColor: Colors.white,
      appBar: AppBar(
        backgroundColor: Colors.white,
        foregroundColor: const Color(0xFF0F172A),
        surfaceTintColor: Colors.white,
        elevation: 0,
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(1),
          child: Container(height: 1, color: const Color(0xFFE2E8F0)),
        ),
        title: Text(
          l10n.get('supEmpLocationTitle'),
          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
        ),
        actions: [
          IconButton(
            tooltip: l10n.get('refresh'),
            icon: const Icon(Icons.refresh),
            onPressed: _isLoading ? null : _loadDetails,
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _loadDetails,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            // Employee Header Card
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: const Color(0xFFCBD5E1)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Expanded(
                        child: Text(
                          name,
                          style: const TextStyle(
                            fontSize: 18,
                            fontWeight: FontWeight.bold,
                            color: Color(0xFF0F172A),
                          ),
                        ),
                      ),
                      if (code.isNotEmpty)
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                          decoration: BoxDecoration(
                            color: const Color(0xFFEFF6FF),
                            borderRadius: BorderRadius.circular(6),
                            border: Border.all(color: const Color(0xFFBFDBFE)),
                          ),
                          child: Text(
                            code,
                            style: const TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.bold,
                              color: Color(0xFF1D4ED8),
                            ),
                          ),
                        ),
                    ],
                  ),
                  if (designation.isNotEmpty || dept.isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Text(
                      '$designation${dept.isNotEmpty ? ' • $dept' : ''}',
                      style: const TextStyle(fontSize: 13, color: Color(0xFF475569)),
                    ),
                  ],
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      const Icon(Icons.location_city_outlined, size: 16, color: Color(0xFF1D4ED8)),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          '${l10n.get('supWardLabel')} $wardNum${wardName.isNotEmpty ? ' ($wardName)' : ''}',
                          style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Color(0xFF0F172A)),
                        ),
                      ),
                    ],
                  ),
                  if (phone.isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Row(
                      children: [
                        const Icon(Icons.phone_outlined, size: 16, color: Color(0xFF475569)),
                        const SizedBox(width: 6),
                        Text(phone, style: const TextStyle(fontSize: 13, color: Color(0xFF334155))),
                      ],
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 14),

            if (_isLoading)
              const Padding(
                padding: EdgeInsets.all(24),
                child: Center(child: CircularProgressIndicator(color: Color(0xFF1D4ED8))),
              )
            else if (_error != null)
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: const Color(0xFFFEF2F2),
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: const Color(0xFFFCA5A5)),
                ),
                child: Text(_error!, style: const TextStyle(color: Color(0xFF7F1D1D), fontSize: 13)),
              )
            else ...[
              // Live / Latest GPS Map Card
              Container(
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: const Color(0xFFCBD5E1)),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Padding(
                      padding: const EdgeInsets.fromLTRB(16, 14, 16, 10),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Text(
                            l10n.get('supLatestLocation'),
                            style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
                          ),
                          if (hasLocation)
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                              decoration: BoxDecoration(
                                color: const Color(0xFFF0FDF4),
                                borderRadius: BorderRadius.circular(6),
                                border: Border.all(color: const Color(0xFF86EFAC)),
                              ),
                              child: Text(
                                l10n.translateStatus(latestStatus),
                                style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: Color(0xFF15803D)),
                              ),
                            ),
                        ],
                      ),
                    ),
                    if (!hasLocation)
                      Padding(
                        padding: const EdgeInsets.fromLTRB(16, 4, 16, 16),
                        child: Text(
                          l10n.get('supNoLocationToday'),
                          style: const TextStyle(fontSize: 13, color: Color(0xFF64748B)),
                        ),
                      )
                    else ...[
                      SizedBox(
                        height: 220,
                        child: ClipRRect(
                          borderRadius: const BorderRadius.vertical(top: Radius.zero),
                          child: FlutterMap(
                            options: MapOptions(
                              initialCenter: mapCenter,
                              initialZoom: 15.5,
                            ),
                            children: [
                              TileLayer(
                                urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                                userAgentPackageName: 'in.gov.smkc.geopresence',
                              ),
                              if (trailPoints.length >= 2)
                                PolylineLayer(
                                  polylines: [
                                    Polyline(
                                      points: trailPoints,
                                      strokeWidth: 3.5,
                                      color: const Color(0xFF1D4ED8),
                                    ),
                                  ],
                                ),
                              MarkerLayer(
                                markers: [
                                  Marker(
                                    point: mapCenter,
                                    width: 40,
                                    height: 40,
                                    child: const Icon(
                                      Icons.location_pin,
                                      color: Color(0xFFB91C1C),
                                      size: 38,
                                    ),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      ),
                      Padding(
                        padding: const EdgeInsets.all(14),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'GPS: ${latestLat.toStringAsFixed(6)}, ${latestLng.toStringAsFixed(6)}'
                              '${latestAcc != null ? ' • ±${latestAcc.toStringAsFixed(1)}m' : ''}',
                              style: const TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w600,
                                color: Color(0xFF0F172A),
                              ),
                            ),
                            if (latestTime != null) ...[
                              const SizedBox(height: 4),
                              Text(
                                '${l10n.get('lastSyncLabel')}: ${_formatShortTime(latestTime)}',
                                style: const TextStyle(fontSize: 12, color: Color(0xFF475569)),
                              ),
                            ],
                            const SizedBox(height: 10),
                            SizedBox(
                              width: double.infinity,
                              child: OutlinedButton.icon(
                                onPressed: () => _openInExternalMaps(latestLat!, latestLng!, name),
                                icon: const Icon(Icons.map_outlined, size: 18),
                                label: Text(l10n.get('supOpenInMaps')),
                                style: OutlinedButton.styleFrom(
                                  foregroundColor: const Color(0xFF1D4ED8),
                                  side: const BorderSide(color: Color(0xFF1D4ED8)),
                                  padding: const EdgeInsets.symmetric(vertical: 10),
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(height: 14),

              // Today's Attendance Summary
              if (todayAttendance != null) ...[
                Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: const Color(0xFFCBD5E1)),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        l10n.get('todayShift'),
                        style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        '${l10n.get('checkInTime')}: ${_formatShortTime(todayAttendance['check_in_time']?.toString())}'
                        '${todayAttendance['check_out_time'] != null ? ' • ${l10n.get('checkOutTime')}: ${_formatShortTime(todayAttendance['check_out_time']?.toString())}' : ''}',
                        style: const TextStyle(fontSize: 13, color: Color(0xFF334155)),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 14),
              ],

              // Today's GPS Breadcrumb Trail List
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: const Color(0xFFCBD5E1)),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '${l10n.get('supGpsTrailTitle')} (${_trail.length})',
                      style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
                    ),
                    const SizedBox(height: 8),
                    if (_trail.isEmpty)
                      Text(
                        l10n.get('supNoLocationToday'),
                        style: const TextStyle(fontSize: 12, color: Color(0xFF64748B)),
                      )
                    else
                      ..._trail.reversed.take(15).map((pt) {
                        final lat = _toDouble(pt['latitude'])?.toStringAsFixed(5) ?? '-';
                        final lng = _toDouble(pt['longitude'])?.toStringAsFixed(5) ?? '-';
                        final acc = _toDouble(pt['accuracy'])?.toStringAsFixed(1) ?? '-';
                        final ts = _formatShortTime(pt['device_timestamp']?.toString());
                        return Padding(
                          padding: const EdgeInsets.symmetric(vertical: 5),
                          child: Row(
                            children: [
                              const Icon(Icons.my_location, size: 14, color: Color(0xFF1D4ED8)),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Text(
                                  '$ts • $lat, $lng (±${acc}m)',
                                  style: const TextStyle(fontSize: 12, color: Color(0xFF0F172A)),
                                ),
                              ),
                            ],
                          ),
                        );
                      }),
                  ],
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
