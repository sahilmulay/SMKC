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

  QueuedLocationPoint({
    required this.id,
    required this.latitude,
    required this.longitude,
    required this.accuracy,
    required this.timestamp,
    this.isMock = false,
    this.retryCount = 0,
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
      version: 1,
      onCreate: (db, version) async {
        await db.execute('''
          CREATE TABLE offline_locations (
            id TEXT PRIMARY KEY,
            latitude REAL NOT NULL,
            longitude REAL NOT NULL,
            accuracy REAL NOT NULL,
            timestamp TEXT NOT NULL,
            is_mock INTEGER NOT NULL DEFAULT 0,
            retry_count INTEGER NOT NULL DEFAULT 0
          )
        ''');
      },
    );
  }

  Future<void> enqueueLocation({
    required double latitude,
    required double longitude,
    required double accuracy,
    required String timestamp,
    bool isMock = false,
  }) async {
    final db = await database;
    final point = QueuedLocationPoint(
      id: const Uuid().v4(),
      latitude: latitude,
      longitude: longitude,
      accuracy: accuracy,
      timestamp: timestamp,
      isMock: isMock,
    );

    await db.insert(
      'offline_locations',
      point.toMap(),
      conflictAlgorithm: ConflictAlgorithm.replace,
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

  Future<int> getPendingCount() async {
    final db = await database;
    final res = await db.rawQuery('SELECT COUNT(*) as count FROM offline_locations');
    return Sqflite.firstIntValue(res) ?? 0;
  }
}
