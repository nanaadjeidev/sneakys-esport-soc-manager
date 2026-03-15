import { describe, it, expect, vi } from 'vitest';
import {
  parseResponse,
  AuthError,
  ValidationError,
  NotFoundError,
  ServerError,
} from '../../services/api';

function mockResponse(status: number, body: unknown = {}): Response {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: vi.fn().mockResolvedValue(body),
  } as unknown as Response;
}

describe('parseResponse', () => {
  it('Test 1: returns parsed JSON for 200 response', async () => {
    const body = { user: { id: 1, name: 'Alice' } };
    const res = mockResponse(200, body);
    const result = await parseResponse<typeof body>(res);
    expect(result).toEqual(body);
  });

  it('Test 2: returns null for 404 (does not throw)', async () => {
    const res = mockResponse(404);
    const result = await parseResponse<{ id: number }>(res);
    expect(result).toBeNull();
  });

  it('Test 3: throws AuthError for 401 with correct message', async () => {
    const res = mockResponse(401);
    await expect(parseResponse(res)).rejects.toThrow(AuthError);
    await expect(parseResponse(mockResponse(401))).rejects.toThrow('You must be logged in');
  });

  it('Test 4: throws AuthError for 403 with correct message', async () => {
    const res = mockResponse(403);
    await expect(parseResponse(res)).rejects.toThrow(AuthError);
    await expect(parseResponse(mockResponse(403))).rejects.toThrow('You do not have permission to do this');
  });

  it('Test 5: throws ValidationError for 400 with correct message', async () => {
    const res = mockResponse(400);
    await expect(parseResponse(res)).rejects.toThrow(ValidationError);
    await expect(parseResponse(mockResponse(400))).rejects.toThrow('Invalid request');
  });

  it('Test 6: throws ValidationError for 422 with correct message', async () => {
    const res = mockResponse(422);
    await expect(parseResponse(res)).rejects.toThrow(ValidationError);
    await expect(parseResponse(mockResponse(422))).rejects.toThrow('Validation failed');
  });

  it('Test 7: throws ServerError for 500 with correct message', async () => {
    const res = mockResponse(500);
    await expect(parseResponse(res)).rejects.toThrow(ServerError);
    await expect(parseResponse(mockResponse(500))).rejects.toThrow('An unexpected server error occurred');
  });

  it('Test 8: throws ServerError for unknown status with fallback message', async () => {
    const res = mockResponse(418);
    await expect(parseResponse(res)).rejects.toThrow(ServerError);
    await expect(parseResponse(mockResponse(418))).rejects.toThrow('Unexpected error (418)');
  });
});

describe('Error class names', () => {
  it('Test 9: all error classes have correct .name property', () => {
    expect(new AuthError().name).toBe('AuthError');
    expect(new ValidationError().name).toBe('ValidationError');
    expect(new NotFoundError().name).toBe('NotFoundError');
    expect(new ServerError().name).toBe('ServerError');
  });
});
