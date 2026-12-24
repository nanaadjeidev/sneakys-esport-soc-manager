export class AuthError extends Error {
  constructor(msg = 'Unauthorised') {
    super(msg);
    this.name = 'AuthError';
  }
}

export class ValidationError extends Error {
  constructor(msg = 'Invalid input') {
    super(msg);
    this.name = 'ValidationError';
  }
}

export class NotFoundError extends Error {
  constructor(msg = 'Not found') {
    super(msg);
    this.name = 'NotFoundError';
  }
}

export class GoneError extends Error {
  constructor(msg = 'This page is no longer available') {
    super(msg);
    this.name = 'GoneError';
  }
}

export class ServerError extends Error {
  constructor(msg = 'Server error') {
    super(msg);
    this.name = 'ServerError';
  }
}

export async function parseResponse<T>(res: Response): Promise<T> {
  if (res.ok) return res.json() as Promise<T>;
  const statusMessages: Record<number, string> = {
    400: 'Invalid request',
    401: 'You must be logged in',
    403: 'You do not have permission to do this',
    404: 'Not found',
    409: 'Conflict with existing data',
    422: 'Validation failed',
    429: 'Too many requests - please wait before trying again',
    500: 'An unexpected server error occurred',
    502: 'Service temporarily unavailable',
    503: 'Service temporarily unavailable',
  };
  const body = await res.json().catch(() => null);
  const message = (body && typeof body.error === 'string' && body.error)
    || statusMessages[res.status]
    || `Unexpected error (${res.status})`;
  if (res.status === 404) return null as T;
  if (res.status === 401 || res.status === 403) throw new AuthError(message);
  if (res.status === 400 || res.status === 422) throw new ValidationError(message);
  if (res.status === 410) throw new GoneError(message);
  throw new ServerError(message);
}
