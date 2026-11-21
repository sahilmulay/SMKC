export class AppError extends Error {
  public statusCode: number;
  public errorCode: string;
  public details?: any;

  constructor(message: string, statusCode: number = 400, errorCode: string = 'BAD_REQUEST', details?: any) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }

  static badRequest(message: string, errorCode: string = 'BAD_REQUEST', details?: any) {
    return new AppError(message, 400, errorCode, details);
  }

  static unauthorized(message: string = 'Authentication required', errorCode: string = 'UNAUTHORIZED') {
    return new AppError(message, 401, errorCode);
  }

  static forbidden(message: string = 'Access denied', errorCode: string = 'FORBIDDEN') {
    return new AppError(message, 403, errorCode);
  }

  static notFound(message: string = 'Resource not found', errorCode: string = 'NOT_FOUND') {
    return new AppError(message, 404, errorCode);
  }

  static conflict(message: string, errorCode: string = 'CONFLICT') {
    return new AppError(message, 409, errorCode);
  }

  static internal(message: string = 'Internal server error', errorCode: string = 'INTERNAL_ERROR') {
    return new AppError(message, 500, errorCode);
  }
}
