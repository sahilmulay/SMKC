import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken, JwtUserPayload } from '../utils/jwt';
import { userRepository } from '../repositories/userRepository';
import { employeeRepository } from '../repositories/employeeRepository';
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
