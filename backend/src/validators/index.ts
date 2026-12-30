import { z } from 'zod';

export const loginSchema = z.object({
  username: z.string().min(3, 'Username must be at least 3 characters'),
  password: z.string().min(4, 'Password must be at least 4 characters'),
  deviceId: z.string().min(4).max(128).optional(),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(10, 'Valid refresh token is required'),
});

export const createEmployeeSchema = z.object({
  username: z.string().min(3).max(50),
  email: z.string().email(),
  password: z.string().min(6),
  employeeCode: z.string().min(3).max(30),
  firstName: z.string().min(1).max(50),
  lastName: z.string().min(1).max(50),
  designation: z.string().min(2).max(100),
  departmentId: z.string().min(1),
  wardId: z.string().min(1),
  phone: z.string().min(10).max(15),
});

export const updateEmployeeSchema = z.object({
  firstName: z.string().min(1).max(50).optional(),
  lastName: z.string().min(1).max(50).optional(),
  designation: z.string().min(2).max(100).optional(),
  departmentId: z.string().min(1).optional(),
  phone: z.string().min(10).max(15).optional(),
  status: z.enum(['ACTIVE', 'ON_LEAVE', 'SUSPENDED', 'TRANSFERRED']).optional(),
});

export const transferWardSchema = z.object({
  wardId: z.string().min(1, 'Target ward ID is required'),
  notes: z.string().max(255).optional(),
});

export const createWardSchema = z.object({
  wardNumber: z.number().int().positive(),
  name: z.string().min(3).max(100),
  description: z.string().max(255).optional(),
  areaSqKm: z.number().positive().optional(),
  boundaryPoints: z
    .array(
      z.object({
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
      })
    )
    .min(3, 'A ward polygon must contain at least 3 coordinate vertices'),
});

export const updateBoundarySchema = z.object({
  boundaryPoints: z
    .array(
      z.object({
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
      })
    )
    .min(3, 'A ward polygon must contain at least 3 coordinate vertices'),
});

export const createDepartmentSchema = z.object({
  code: z.string().min(2).max(20),
  name: z.string().min(3).max(100),
  description: z.string().max(255).optional(),
});

export const updateDepartmentSchema = z.object({
  name: z.string().min(3).max(100).optional(),
  description: z.string().max(255).optional(),
  isActive: z.number().int().min(0).max(1).optional(),
});

export const locationBatchSchema = z.object({
  locations: z
    .array(
      z.object({
        id: z.string().min(1).max(100).optional(),
        latitude: z.number().min(-90).max(90),
        longitude: z.number().min(-180).max(180),
        accuracy: z.number().min(0).max(50000),
        timestamp: z.string().min(10),
        isMock: z.boolean().optional(),
      })
    )
    .min(1, 'At least one location point is required')
    .max(200, 'Location batch cannot exceed 200 points per request'),
});
