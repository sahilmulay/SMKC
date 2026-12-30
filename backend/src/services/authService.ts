import bcrypt from 'bcryptjs';
import { userRepository } from '../repositories/userRepository';
import { sessionRepository } from '../repositories/sessionRepository';
import { employeeRepository } from '../repositories/employeeRepository';
import { auditRepository } from '../repositories/auditRepository';
import { generateAccessToken, generateRefreshToken, hashToken } from '../utils/jwt';
import { AppError } from '../utils/errors';

function extractDeviceId(userAgent?: string | null): string | null {
  if (!userAgent) return null;
  const match = userAgent.match(/^\[device:([^\]]+)\]/);
  return match ? match[1] : null;
}

function formatSessionUserAgent(userAgent?: string, deviceId?: string): string | undefined {
  if (!deviceId) return userAgent;
  return `[device:${deviceId}]${userAgent ? ` ${userAgent}` : ''}`;
}

export class AuthService {
  async login(credentials: {
    username: string;
    password: string;
    deviceId?: string;
    userAgent?: string;
    ipAddress?: string;
  }) {
    const user = await userRepository.findByUsername(credentials.username);
    if (!user) {
      throw AppError.unauthorized('Invalid username or password', 'INVALID_CREDENTIALS');
    }

    if (user.is_active !== 1) {
      throw AppError.unauthorized('User account has been deactivated', 'ACCOUNT_DISABLED');
    }

    const passwordMatch = await bcrypt.compare(credentials.password, user.password_hash);
    if (!passwordMatch) {
      throw AppError.unauthorized('Invalid username or password', 'INVALID_CREDENTIALS');
    }

    const roles = await userRepository.getUserRoles(user.id);
    const employee = await employeeRepository.findByUserId(user.id);

    // Enforce single active device login for supervisors and field employees (SUPER_ADMIN may use multiple devices)
    const requiresSingleDevice =
      roles.includes('SUPERVISOR') ||
      roles.includes('FIELD_EMPLOYEE');
    if (requiresSingleDevice) {
      const activeSessions = await sessionRepository.findActiveByUserId(user.id);
      const incomingDevice = credentials.deviceId || null;

      for (const active of activeSessions) {
        const activeDevice = extractDeviceId(active.user_agent);
        if (incomingDevice && activeDevice !== incomingDevice) {
          throw AppError.conflict(
            'This account is already logged in on another device. Please log out from the active device first.',
            'ACTIVE_SESSION_EXISTS'
          );
        }
        if (!incomingDevice && activeDevice) {
          throw AppError.conflict(
            'This account is already logged in on another device. Please log out from the active device first.',
            'ACTIVE_SESSION_EXISTS'
          );
        }
      }

      if (incomingDevice && activeSessions.length > 0) {
        await sessionRepository.revokeAllUserSessions(user.id);
      }
    }

    const { token: refreshToken, hash: refreshHash } = generateRefreshToken(user.id);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(); // 7 days

    const session = await sessionRepository.createSession(
      user.id,
      refreshHash,
      expiresAt,
      formatSessionUserAgent(credentials.userAgent, credentials.deviceId),
      credentials.ipAddress
    );

    const accessToken = generateAccessToken({
      userId: user.id,
      username: user.username,
      roles,
      employeeId: employee?.id,
      wardId: employee?.ward_id || undefined,
      sessionId: session.id,
    });

    await auditRepository.createAuditLog({
      userId: user.id,
      action: 'USER_LOGIN',
      entityType: 'USER',
      entityId: user.id,
      ipAddress: credentials.ipAddress,
      userAgent: credentials.userAgent,
    });

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        fullName: user.full_name,
        phone: user.phone,
        roles,
        employee: employee
          ? {
              id: employee.id,
              employeeCode: employee.employee_code,
              designation: employee.designation,
              departmentId: employee.department_id,
              departmentName: employee.department_name,
              wardId: employee.ward_id,
              wardNumber: employee.ward_number,
              wardName: employee.ward_name,
            }
          : null,
      },
    };
  }

  async refresh(refreshToken: string, userAgent?: string, ipAddress?: string) {
    const tokenHash = hashToken(refreshToken);
    const session = await sessionRepository.findActiveByHash(tokenHash);

    if (!session) {
      throw AppError.unauthorized('Invalid or expired refresh token', 'INVALID_REFRESH_TOKEN');
    }

    const user = await userRepository.findById(session.user_id);
    if (!user || user.is_active !== 1) {
      throw AppError.unauthorized('User account is inactive', 'USER_INACTIVE');
    }

    // Refresh Token Rotation: revoke current session
    await sessionRepository.revokeSession(session.id);

    const roles = await userRepository.getUserRoles(user.id);
    const employee = await employeeRepository.findByUserId(user.id);

    const { token: newRefreshToken, hash: newRefreshHash } = generateRefreshToken(user.id);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    const existingDeviceId = extractDeviceId(session.user_agent) || undefined;
    const newSession = await sessionRepository.createSession(
      user.id,
      newRefreshHash,
      expiresAt,
      formatSessionUserAgent(userAgent, existingDeviceId),
      ipAddress
    );

    const newAccessToken = generateAccessToken({
      userId: user.id,
      username: user.username,
      roles,
      employeeId: employee?.id,
      wardId: employee?.ward_id || undefined,
      sessionId: newSession.id,
    });

    return {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    };
  }

  async logout(refreshToken: string) {
    const tokenHash = hashToken(refreshToken);
    const session = await sessionRepository.findActiveByHash(tokenHash);
    if (session) {
      // Revoke all active sessions for this user so no stale session blocks re-login on another device
      await sessionRepository.revokeAllUserSessions(session.user_id);
    }
    return { message: 'Successfully logged out' };
  }

  async getMe(userId: string) {
    const user = await userRepository.findById(userId);
    if (!user) throw AppError.notFound('User not found');

    const roles = await userRepository.getUserRoles(user.id);
    const employee = await employeeRepository.findByUserId(user.id);

    return {
      id: user.id,
      username: user.username,
      email: user.email,
      fullName: user.full_name,
      phone: user.phone,
      roles,
      employee: employee
        ? {
            id: employee.id,
            employeeCode: employee.employee_code,
            firstName: employee.first_name,
            lastName: employee.last_name,
            fullName: employee.full_name,
            designation: employee.designation,
            departmentId: employee.department_id,
            departmentName: employee.department_name,
            wardId: employee.ward_id,
            wardNumber: employee.ward_number,
            wardName: employee.ward_name,
          }
        : null,
    };
  }
}

export const authService = new AuthService();
