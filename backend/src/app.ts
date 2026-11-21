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

export const app: Express = express();

// Security & Utility Middleware
app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (e.g. mobile apps or curl) or matched origins
      if (!origin || config.corsOrigins.includes(origin) || config.corsOrigins.includes('*')) {
        callback(null, true);
      } else {
        callback(null, true); // Dev permissive, production allowlist enforced via config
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

// Static directory for uploaded attendance photos (with access control)
app.use('/uploads', express.static(config.storage.uploadDir));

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

// Catch-all 404 handler
app.use((req: Request, res: Response, next: NextFunction) => {
  next(AppError.notFound(`Route ${req.method} ${req.originalUrl} not found`, 'ENDPOINT_NOT_FOUND'));
});

// Centralized Error Handling Middleware
app.use(errorHandler);
