import 'dart:ui';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:latlong2/latlong.dart';
import '../../../core/i18n/app_localizations.dart';
import '../../../core/i18n/language_provider.dart';
import '../../../core/network/api_client.dart';
import '../../../core/theme/app_theme.dart';
import '../../../shared/widgets/ui_components.dart';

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
      backgroundColor: AppColors.canvas,
      appBar: AppBar(
        title: Text(l10n.get('supEmpLocationTitle')),
        bottom: const AppBarHairline(),
        actions: [
          IconButton(
            tooltip: l10n.get('refresh'),
            icon: const Icon(Icons.refresh_rounded),
            onPressed: _isLoading ? null : _loadDetails,
          ),
        ],
      ),
      body: RefreshIndicator(
        color: AppColors.primary,
        onRefresh: _loadDetails,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            // Employee Header Card
            SurfaceCard(
              padding: const EdgeInsets.all(16),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  InitialsAvatar(name: name, size: 48),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          name,
                          style: const TextStyle(
                            fontSize: 17,
                            fontWeight: FontWeight.w700,
                            color: AppColors.textPrimary,
                          ),
                        ),
                        if (designation.isNotEmpty || dept.isNotEmpty) ...[
                          const SizedBox(height: 2),
                          Text(
                            '$designation${dept.isNotEmpty ? ' • $dept' : ''}',
                            style: AppTextStyles.caption,
                          ),
                        ],
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          children: [
                            if (code.isNotEmpty) StatusBadge.info(code),
                            StatusBadge.neutral(
                              '${l10n.get('supWardLabel')} $wardNum'
                              '${wardName.isNotEmpty ? ' ($wardName)' : ''}',
                            ),
                          ],
                        ),
                        if (phone.isNotEmpty) ...[
                          const SizedBox(height: 8),
                          Row(
                            children: [
                              const Icon(Icons.phone_outlined,
                                  size: 14, color: AppColors.textMuted),
                              const SizedBox(width: 6),
                              Text(
                                phone,
                                style: AppTextStyles.caption.copyWith(
                                  color: AppColors.textPrimary,
                                  fontFeatures: const [FontFeature.tabularFigures()],
                                ),
                              ),
                            ],
                          ),
                        ],
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),

            if (_isLoading)
              const Padding(
                padding: EdgeInsets.all(32),
                child: Center(
                  child: CircularProgressIndicator(color: AppColors.primary),
                ),
              )
            else if (_error != null)
              NoticeBanner.danger(_error!)
            else ...[
              // Live / Latest GPS Map Card
              SurfaceCard(
                padding: EdgeInsets.zero,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Padding(
                      padding: const EdgeInsets.fromLTRB(16, 14, 16, 12),
                      child: Row(
                        children: [
                          Expanded(
                            child: Text(
                              l10n.get('supLatestLocation'),
                              style: AppTextStyles.cardTitle,
                            ),
                          ),
                          if (hasLocation)
                            StatusBadge.success(
                              l10n.translateStatus(latestStatus),
                              showDot: true,
                            ),
                        ],
                      ),
                    ),
                    if (!hasLocation)
                      Padding(
                        padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                        child: Text(
                          l10n.get('supNoLocationToday'),
                          style: AppTextStyles.caption,
                        ),
                      )
                    else ...[
                      SizedBox(
                        height: 230,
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
                                    color: AppColors.primary,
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
                                    color: AppColors.danger,
                                    size: 38,
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                      Padding(
                        padding: const EdgeInsets.all(14),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            Text(
                              '${latestLat.toStringAsFixed(6)}, ${latestLng.toStringAsFixed(6)}'
                              '${latestAcc != null ? '  •  ±${latestAcc.toStringAsFixed(1)}m' : ''}',
                              style: const TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w600,
                                color: AppColors.textPrimary,
                                fontFeatures: [FontFeature.tabularFigures()],
                              ),
                            ),
                            if (latestTime != null) ...[
                              const SizedBox(height: 3),
                              Text(
                                '${l10n.get('lastSyncLabel')}: ${_formatShortTime(latestTime)}',
                                style: AppTextStyles.caption,
                              ),
                            ],
                            const SizedBox(height: 12),
                            OutlinedButton.icon(
                              onPressed: () =>
                                  _openInExternalMaps(latestLat!, latestLng!, name),
                              icon: const Icon(Icons.open_in_new_rounded, size: 17),
                              label: Text(l10n.get('supOpenInMaps')),
                              style: OutlinedButton.styleFrom(
                                foregroundColor: AppColors.primary,
                                side: const BorderSide(color: AppColors.primary),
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
                SurfaceCard(
                  padding: const EdgeInsets.all(16),
                  child: Row(
                    children: [
                      const Icon(Icons.schedule_rounded,
                          size: 18, color: AppColors.primary),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(l10n.get('todayShift'), style: AppTextStyles.cardTitle),
                            const SizedBox(height: 2),
                            Text(
                              '${l10n.get('checkInTime')}: ${_formatShortTime(todayAttendance['check_in_time']?.toString())}'
                              '${todayAttendance['check_out_time'] != null ? '  •  ${l10n.get('checkOutTime')}: ${_formatShortTime(todayAttendance['check_out_time']?.toString())}' : ''}',
                              style: AppTextStyles.caption.copyWith(
                                fontFeatures: const [FontFeature.tabularFigures()],
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 14),
              ],

              // Breadcrumb Timeline
              SectionHeader(
                title: '${l10n.get('supGpsTrailTitle')} (${_trail.length})',
              ),
              SurfaceCard(
                padding: EdgeInsets.zero,
                child: _trail.isEmpty
                    ? Padding(
                        padding: const EdgeInsets.all(16),
                        child: Text(
                          l10n.get('supNoLocationToday'),
                          style: AppTextStyles.caption,
                        ),
                      )
                    : Column(
                        children: _trail.reversed.take(15).toList().asMap().entries.map((entry) {
                          final idx = entry.key;
                          final pt = entry.value;
                          final lat = _toDouble(pt['latitude'])?.toStringAsFixed(5) ?? '-';
                          final lng = _toDouble(pt['longitude'])?.toStringAsFixed(5) ?? '-';
                          final acc = _toDouble(pt['accuracy'])?.toStringAsFixed(1) ?? '-';
                          final ts = _formatShortTime(pt['device_timestamp']?.toString());
                          final isLatest = idx == 0;

                          return Column(
                            children: [
                              if (idx > 0) const Divider(indent: 42),
                              Padding(
                                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
                                child: Row(
                                  children: [
                                    Container(
                                      width: 8,
                                      height: 8,
                                      decoration: BoxDecoration(
                                        shape: BoxShape.circle,
                                        color: isLatest ? AppColors.success : AppColors.borderStrong,
                                      ),
                                    ),
                                    const SizedBox(width: 12),
                                    Text(
                                      ts,
                                      style: TextStyle(
                                        fontSize: 12,
                                        fontWeight: isLatest ? FontWeight.w700 : FontWeight.w500,
                                        color: AppColors.textPrimary,
                                        fontFeatures: const [FontFeature.tabularFigures()],
                                      ),
                                    ),
                                    const SizedBox(width: 12),
                                    Expanded(
                                      child: Text(
                                        '$lat, $lng',
                                        style: const TextStyle(
                                          fontSize: 12,
                                          color: AppColors.textSecondary,
                                          fontFeatures: [FontFeature.tabularFigures()],
                                        ),
                                      ),
                                    ),
                                    Text(
                                      '±${acc}m',
                                      style: const TextStyle(
                                        fontSize: 11,
                                        color: AppColors.textMuted,
                                        fontFeatures: [FontFeature.tabularFigures()],
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          );
                        }).toList(),
                      ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
