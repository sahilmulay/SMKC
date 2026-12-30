import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken, JwtUserPayload } from '../utils/jwt';
import { userRepository } from '../repositories/userRepository';
import { employeeRepository } from '../repositories/employeeRepository';
import { assignmentRepository } from '../repositories/assignmentRepository';
import { sessionRepository } from '../repositories/sessionRepository';
import { AppError } from '../utils/errors';

export interface AuthenticatedUser {
  id: string;
  username: string;
  email: string;
  fullName: string;
  roles: string[];
  employeeId?: string;
  wardId?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export async function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    let token: string | undefined;
    const authHeader = req.headers.authorization;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.substring(7);
    } else if (typeof req.query.token === 'string') {
      token = req.query.token;
    }

    if (!token) {
      throw AppError.unauthorized('Authentication token missing');
    }

    let payload: JwtUserPayload;
    try {
      payload = verifyAccessToken(token);
    } catch (err: any) {
      if (err.name === 'TokenExpiredError') {
        throw AppError.unauthorized('Authentication token expired', 'TOKEN_EXPIRED');
      }
      throw AppError.unauthorized('Invalid authentication token', 'INVALID_TOKEN');
    }

    const user = await userRepository.findById(payload.userId);
    if (!user || user.is_active !== 1) {
      throw AppError.unauthorized('User account is inactive or not found', 'USER_INACTIVE');
    }

    const roles = await userRepository.getUserRoles(user.id);

    // Ensure the session has not been revoked (e.g., via Super Admin force-logout)
    if (payload.sessionId) {
      const activeSession = await sessionRepository.findActiveById(payload.sessionId);
      if (!activeSession) {
        throw AppError.unauthorized(
          'You have been logged out by the Super Admin. Please sign in again.',
          'SESSION_REVOKED'
        );
      }
    } else if (!roles.includes('SUPER_ADMIN')) {
      const activeSessions = await sessionRepository.findActiveByUserId(user.id);
      if (activeSessions.length === 0) {
        throw AppError.unauthorized(
          'You have been logged out by the Super Admin. Please sign in again.',
          'SESSION_REVOKED'
        );
      }
    }

    const employee = await employeeRepository.findByUserId(user.id);

    req.user = {
      id: user.id,
      username: user.username,
      email: user.email,
      fullName: user.full_name,
      roles,
      employeeId: employee?.id,
      wardId: employee?.ward_id || undefined,
    };

    next();
  } catch (err) {
    next(err);
  }
}

export function requireRoles(...allowedRoles: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(AppError.unauthorized());
    }

    const hasRole = req.user.roles.some((role) => allowedRoles.includes(role));
    if (!hasRole) {
      return next(
        AppError.forbidden(
          `Action requires one of the following roles: [${allowedRoles.join(', ')}]`,
          'INSUFFICIENT_PERMISSIONS'
        )
      );
    }

    next();
  };
}

/**
 * Returns true if user holds a field-enabled role (FIELD_EMPLOYEE or SUPERVISOR)
 * with a linked municipal employee record required for check-in/out & GPS tracking.
 */
export function hasFieldAttendanceAccess(user?: AuthenticatedUser): boolean {
  if (!user || !user.employeeId) return false;
  return user.roles.includes('FIELD_EMPLOYEE') || user.roles.includes('SUPERVISOR');
}

/**
 * Returns true if user is a SUPERVISOR without elevated ADMIN/SUPER_ADMIN/DEPARTMENT_OFFICER privileges.
 */
export function isRestrictedSupervisor(user: AuthenticatedUser): boolean {
  return (
    user.roles.includes('SUPERVISOR') &&
    !user.roles.includes('ADMIN') &&
    !user.roles.includes('SUPER_ADMIN') &&
    !user.roles.includes('DEPARTMENT_OFFICER')
  );
}

/**
 * Resolves the list of authorized ward IDs for a restricted supervisor, or null for unrestricted roles.
 * If a specific targetWardId is requested, throws 403 when unauthorized.
 */
export async function resolveSupervisorScope(
  user: AuthenticatedUser,
  requestedWardId?: string
): Promise<string[] | null> {
  if (!isRestrictedSupervisor(user)) {
    return null;
  }

  const assignedWards = await assignmentRepository.getSupervisorWardIds(user.id);
  if (requestedWardId && !assignedWards.includes(requestedWardId)) {
    throw AppError.forbidden('Supervisor is not authorized to access the requested ward', 'WARD_ACCESS_DENIED');
  }
  return assignedWards;
}

/**
 * Ensures a restricted supervisor can access records belonging to the given employeeId.
 */
export async function assertSupervisorEmployeeAccess(
  user: AuthenticatedUser,
  employeeId: string
): Promise<void> {
  if (!isRestrictedSupervisor(user)) {
    return;
  }

  const authorized = await assignmentRepository.isSupervisorAuthorizedForEmployee(user.id, employeeId);
  if (!authorized) {
    throw AppError.forbidden(
      'Supervisors may only access data for personnel in their assigned municipal wards',
      'WARD_ACCESS_DENIED'
    );
  }
}
