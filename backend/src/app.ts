import express, { Express, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import path from 'path';
import { config } from './config';
import { errorHandler } from './middleware/errorHandler';
import { AppError } from './utils/errors';

// Route imports
import authRoutes from './routes/authRoutes';
import employeeRoutes from './routes/employeeRoutes';
import wardRoutes from './routes/wardRoutes';
import departmentRoutes from './routes/departmentRoutes';
import attendanceRoutes from './routes/attendanceRoutes';
import trackingRoutes from './routes/trackingRoutes';
import geofenceRoutes from './routes/geofenceRoutes';
import configRoutes from './routes/configRoutes';
import reportRoutes from './routes/reportRoutes';
import taskRoutes from './routes/taskRoutes';
import complaintRoutes from './routes/complaintRoutes';
import leaveRoutes from './routes/leaveRoutes';
import auditRoutes from './routes/auditRoutes';
import publicRoutes from './routes/publicRoutes';
import downloadRoutes from './routes/downloadRoutes';

export const app: Express = express();

// Security & Utility Middleware
app.use(
  helmet({
    contentSecurityPolicy: config.isProduction
      ? undefined
      : {
          useDefaults: true,
          directives: {
            'upgrade-insecure-requests': null,
          },
        },
  })
);
app.use(
  cors({
    origin: (origin, callback) => {
      // Mobile apps / curl omit Origin header; allow matched CORS origins, block unknown web origins in production
      if (!origin || config.corsOrigins.includes(origin) || config.corsOrigins.includes('*')) {
        callback(null, true);
      } else if (!config.isProduction) {
        callback(null, true);
      } else {
        callback(new Error(`Origin ${origin} not allowed by SMKC CORS policy`));
      }
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

if (config.env !== 'test') {
  app.use(morgan('dev'));
}

// Note: Attendance photographs are served exclusively via authenticated /api/v1/attendance/photos/:fileName

// System Health Endpoint
app.get('/health', (req: Request, res: Response) => {
  res.status(200).json({
    status: 'HEALTHY',
    service: 'SMKC GeoPresence REST API',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    environment: config.env,
    database: config.db.driver,
  });
});

// API Routes (Mounted under /api/v1)
app.use(`${config.apiPrefix}/auth`, authRoutes);
app.use(`${config.apiPrefix}/employees`, employeeRoutes);
app.use(`${config.apiPrefix}/wards`, wardRoutes);
app.use(`${config.apiPrefix}/departments`, departmentRoutes);
app.use(`${config.apiPrefix}/attendance`, attendanceRoutes);
app.use(`${config.apiPrefix}/tracking`, trackingRoutes);
app.use(`${config.apiPrefix}/geofence`, geofenceRoutes);
app.use(`${config.apiPrefix}/config`, configRoutes);
app.use(`${config.apiPrefix}/reports`, reportRoutes);
app.use(`${config.apiPrefix}/tasks`, taskRoutes);
app.use(`${config.apiPrefix}/complaints`, complaintRoutes);
app.use(`${config.apiPrefix}/leaves`, leaveRoutes);
app.use(`${config.apiPrefix}/audit-logs`, auditRoutes);
app.use(`${config.apiPrefix}/public`, publicRoutes);

// Development-only APK download page (never mounted in production)
if (!config.isProduction && (config.env === 'development' || config.env === 'test')) {
  app.use('/download', downloadRoutes);
}

// Catch-all 404 handler
app.use((req: Request, res: Response, next: NextFunction) => {
  next(AppError.notFound(`Route ${req.method} ${req.originalUrl} not found`, 'ENDPOINT_NOT_FOUND'));
});

// Centralized Error Handling Middleware
app.use(errorHandler);
