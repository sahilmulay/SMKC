import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../authentication/providers/auth_provider.dart';
import '../../attendance/providers/attendance_provider.dart';
import '../../attendance/screens/camera_capture_screen.dart';

class DashboardScreen extends ConsumerWidget {
  const DashboardScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final authState = ref.watch(authProvider);
    final attendanceState = ref.watch(attendanceProvider);

    final user = authState.user;
    final employee = user?['employee'] as Map<String, dynamic>?;

    final employeeName = employee?['fullName'] ?? user?['fullName'] ?? 'Municipal Field Staff';
    final employeeCode = employee?['employeeCode'] ?? 'SMKC-STAFF';
    final designation = employee?['designation'] ?? 'Field Officer';
    final departmentName = employee?['departmentName'] ?? 'Municipal Operations';
    final wardNumber = employee?['wardNumber']?.toString() ?? '-';
    final wardName = employee?['wardName'] ?? 'Assigned Municipal Ward';

    final isTracking = attendanceState.status == AttendanceStatus.presentTracking;
    final isCheckedOut = attendanceState.status == AttendanceStatus.checkedOut;

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC), // Slate 50
      appBar: AppBar(
        backgroundColor: const Color(0xFF0F172A), // Slate 900
        elevation: 0,
        title: const Text(
          'SMKC GeoPresence',
          style: TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.bold),
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh, color: Colors.white),
            onPressed: () {
              ref.read(attendanceProvider.notifier).refreshTodayStatus();
            },
          ),
          IconButton(
            icon: const Icon(Icons.logout, color: Colors.white),
            onPressed: () {
              ref.read(authProvider.notifier).logout();
            },
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          await ref.read(attendanceProvider.notifier).refreshTodayStatus();
        },
        child: SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(16.0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Employee Profile Card
              Container(
                padding: const EdgeInsets.all(18.0),
                decoration: BoxDecoration(
                  color: const Color(0xFF0F3F6E), // SMKC Navy
                  borderRadius: BorderRadius.circular(16),
                  boxShadow: [
                    BoxShadow(
                      color: Colors.black.withOpacity(0.08),
                      blurRadius: 8,
                      offset: const Offset(0, 3),
                    )
                  ],
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Expanded(
                          child: Text(
                            employeeName,
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 18,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                          decoration: BoxDecoration(
                            color: const Color(0xFF0284C7),
                            borderRadius: BorderRadius.circular(20),
                          ),
                          child: Text(
                            employeeCode,
                            style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.bold),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Text(
                      '$designation • $departmentName',
                      style: const TextStyle(color: Color(0xFFBAE6FD), fontSize: 12),
                    ),
                    const Divider(color: Color(0xFF1E4F8A), height: 24),
                    Row(
                      children: [
                        const Icon(Icons.location_city, color: Color(0xFFFDE047), size: 18),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            'Permanent Ward: Ward $wardNumber ($wardName)',
                            style: const TextStyle(color: Colors.white, fontSize: 13, fontWeight: FontWeight.w600),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),

              // Duty Shift Status Card
              Container(
                padding: const EdgeInsets.all(16.0),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: const Color(0xFFE2E8F0)),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      "Today's Shift Status",
                      style: TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: Color(0xFF475569)),
                    ),
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        Container(
                          width: 12,
                          height: 12,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: isTracking
                                ? Colors.green
                                : isCheckedOut
                                    ? Colors.blue
                                    : Colors.orange,
                          ),
                        ),
                        const SizedBox(width: 8),
                        Text(
                          isTracking
                              ? 'ACTIVE DUTY • 5-MIN GPS TRACKING'
                              : isCheckedOut
                                  ? 'SHIFT COMPLETED • CHECKED OUT'
                                  : 'NOT CHECKED IN',
                          style: TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.bold,
                            color: isTracking
                                ? Colors.green.shade800
                                : isCheckedOut
                                    ? Colors.blue.shade800
                                    : Colors.orange.shade800,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    if (attendanceState.todayRecord != null) ...[
                      Text(
                        'Check-In: ${attendanceState.todayRecord!['check_in_time'] != null ? DateTime.parse(attendanceState.todayRecord!['check_in_time']).toLocal().toString().substring(11, 16) : '-'} | Geofence: ${attendanceState.todayRecord!['check_in_status'] ?? 'INSIDE'}',
                        style: const TextStyle(fontSize: 12, color: Color(0xFF64748B)),
                      ),
                      if (attendanceState.todayRecord!['check_out_time'] != null)
                        Text(
                          'Check-Out: ${DateTime.parse(attendanceState.todayRecord!['check_out_time']).toLocal().toString().substring(11, 16)} (${attendanceState.todayRecord!['total_duty_minutes']} mins)',
                          style: const TextStyle(fontSize: 12, color: Color(0xFF64748B)),
                        ),
                    ],
                  ],
                ),
              ),
              const SizedBox(height: 16),

              // Offline Queue Indicator
              if (attendanceState.offlinePendingCount > 0)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFEF3C7),
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: const Color(0xFFFDE68A)),
                  ),
                  child: Row(
                    children: [
                      const Icon(Icons.cloud_queue, color: Color(0xFFD97706), size: 20),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          '${attendanceState.offlinePendingCount} location records saved offline (syncing automatically)',
                          style: const TextStyle(color: Color(0xFF92400E), fontSize: 11, fontWeight: FontWeight.w600),
                        ),
                      ),
                    ],
                  ),
                ),
              const SizedBox(height: 24),

              // Prominent Outdoor-Visible Action Button
              if (!isCheckedOut)
                SizedBox(
                  height: 64,
                  child: ElevatedButton(
                    onPressed: attendanceState.isLoading
                        ? null
                        : () {
                            Navigator.push(
                              context,
                              MaterialBar(
                                builder: (_) => CameraCaptureScreen(
                                  isCheckIn: !isTracking,
                                  wardName: 'Ward $wardNumber: $wardName',
                                ),
                              ),
                            );
                          },
                    style: ElevatedButton.styleFrom(
                      backgroundColor: isTracking ? const Color(0xFFDC2626) : const Color(0xFF16A34A),
                      foregroundColor: Colors.white,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(16),
                      ),
                      elevation: 4,
                    ),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Icon(isTracking ? Icons.logout_rounded : Icons.camera_alt_rounded, size: 28),
                        const SizedBox(width: 12),
                        Text(
                          isTracking ? 'CHECK OUT FROM DUTY' : 'CHECK IN WITH PHOTO & GPS',
                          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, letterSpacing: 0.5),
                        ),
                      ],
                    ),
                  ),
                ),

              if (isCheckedOut)
                Container(
                  padding: const EdgeInsets.all(20),
                  decoration: BoxDecoration(
                    color: const Color(0xFFF0FDF4),
                    border: Border.all(color: const Color(0xFFBBF7D0)),
                    borderRadius: BorderRadius.circular(16),
                  ),
                  child: const Column(
                    children: [
                      Icon(Icons.check_circle_outline, color: Color(0xFF16A34A), size: 40),
                      SizedBox(height: 8),
                      Text(
                        'Shift Duty Completed',
                        style: TextStyle(fontWeight: FontWeight.bold, color: Color(0xFF166534), fontSize: 16),
                      ),
                      SizedBox(height: 4),
                      Text(
                        'Your field attendance and continuous GPS tracking trail have been verified and archived on official SMKC municipal records.',
                        textAlign: TextAlign.center,
                        style: TextStyle(fontSize: 12, color: Color(0xFF15803D)),
                      ),
                    ],
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
