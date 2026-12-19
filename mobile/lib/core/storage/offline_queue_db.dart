import 'dart:async';
import 'package:sqflite/sqflite.dart';
import 'package:path/path.dart' as p;
import 'package:uuid/uuid.dart';

class QueuedLocationPoint {
  final String id;
  final double latitude;
  final double longitude;
  final double accuracy;
  final String timestamp;
  final bool isMock;
  final int retryCount;
  final String? lastError;

  QueuedLocationPoint({
    required this.id,
    required this.latitude,
    required this.longitude,
    required this.accuracy,
    required this.timestamp,
    this.isMock = false,
    this.retryCount = 0,
    this.lastError,
  });

  Map<String, dynamic> toMap() {
    return {
      'id': id,
      'latitude': latitude,
      'longitude': longitude,
      'accuracy': accuracy,
      'timestamp': timestamp,
      'is_mock': isMock ? 1 : 0,
      'retry_count': retryCount,
      'last_error': lastError,
    };
  }

  factory QueuedLocationPoint.fromMap(Map<String, dynamic> map) {
    return QueuedLocationPoint(
      id: map['id'] as String,
      latitude: (map['latitude'] as num).toDouble(),
      longitude: (map['longitude'] as num).toDouble(),
      accuracy: (map['accuracy'] as num).toDouble(),
      timestamp: map['timestamp'] as String,
      isMock: (map['is_mock'] as int) == 1,
      retryCount: map['retry_count'] as int,
      lastError: map['last_error'] as String?,
    );
  }
}

class OfflineQueueDb {
  static final OfflineQueueDb _instance = OfflineQueueDb._internal();
  static Database? _database;

  OfflineQueueDb._internal();

  factory OfflineQueueDb() => _instance;

  Future<Database> get database async {
    if (_database != null) return _database!;
    _database = await _initDatabase();
    return _database!;
  }

  Future<Database> _initDatabase() async {
    final dbPath = await getDatabasesPath();
    final path = p.join(dbPath, 'smkc_offline_tracking.db');

    return await openDatabase(
      path,
      version: 2,
      onConfigure: (db) async {
        // WAL mode + busy timeout allow safe concurrent access between UI and background isolates
        await db.execute('PRAGMA journal_mode=WAL');
        await db.execute('PRAGMA busy_timeout=3000');
      },
      onCreate: (db, version) async {
        await db.execute('''
          CREATE TABLE offline_locations (
            id TEXT PRIMARY KEY,
            latitude REAL NOT NULL,
            longitude REAL NOT NULL,
            accuracy REAL NOT NULL,
            timestamp TEXT NOT NULL UNIQUE,
            is_mock INTEGER NOT NULL DEFAULT 0,
            retry_count INTEGER NOT NULL DEFAULT 0,
            last_error TEXT
          )
        ''');
      },
      onUpgrade: (db, oldVersion, newVersion) async {
        if (oldVersion < 2) {
          try {
            await db.execute('ALTER TABLE offline_locations ADD COLUMN last_error TEXT');
          } catch (_) {}
        }
      },
    );
  }

  /// Enqueues a GPS point safely with duplicate prevention.
  Future<void> enqueueLocation({
    String? id,
    required double latitude,
    required double longitude,
    required double accuracy,
    required String timestamp,
    bool isMock = false,
  }) async {
    final db = await database;
    // Prevent duplicate enqueueing for identical timestamps
    final existing = await db.query(
      'offline_locations',
      columns: ['id'],
      where: 'timestamp = ?',
      whereArgs: [timestamp],
      limit: 1,
    );
    if (existing.isNotEmpty) return;

    final point = QueuedLocationPoint(
      id: id ?? const Uuid().v4(),
      latitude: latitude,
      longitude: longitude,
      accuracy: accuracy,
      timestamp: timestamp,
      isMock: isMock,
    );

    await db.insert(
      'offline_locations',
      point.toMap(),
      conflictAlgorithm: ConflictAlgorithm.ignore,
    );
  }

  Future<List<QueuedLocationPoint>> getPendingLocations({int limit = 50}) async {
    final db = await database;
    final rows = await db.query(
      'offline_locations',
      orderBy: 'timestamp ASC',
      limit: limit,
    );
    return rows.map((r) => QueuedLocationPoint.fromMap(r)).toList();
  }

  Future<void> removeLocations(List<String> ids) async {
    if (ids.isEmpty) return;
    final db = await database;
    final placeholders = List.filled(ids.length, '?').join(',');
    await db.delete(
      'offline_locations',
      where: 'id IN ($placeholders)',
      whereArgs: ids,
    );
  }

  Future<void> incrementRetryCount(List<String> ids, String errorMessage) async {
    if (ids.isEmpty) return;
    final db = await database;
    final placeholders = List.filled(ids.length, '?').join(',');
    await db.rawUpdate(
      'UPDATE offline_locations SET retry_count = retry_count + 1, last_error = ? WHERE id IN ($placeholders)',
      [errorMessage, ...ids],
    );
  }

  Future<int> getPendingCount() async {
    final db = await database;
    final res = await db.rawQuery('SELECT COUNT(*) as count FROM offline_locations');
    return Sqflite.firstIntValue(res) ?? 0;
  }

  Future<int> getMaxRetryCount() async {
    final db = await database;
    final res = await db.rawQuery('SELECT MAX(retry_count) as max_retry FROM offline_locations');
    return Sqflite.firstIntValue(res) ?? 0;
  }

  Future<void> clearAll() async {
    final db = await database;
    await db.delete('offline_locations');
  }
}
