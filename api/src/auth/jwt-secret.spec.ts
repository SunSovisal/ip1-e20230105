import { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { jwtSecret } from './jwt-secret.js';

describe('jwtSecret', () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([undefined, '', '   '])('refuses %j', (value) => {
    vi.stubEnv('JWT_SECRET', value);
    expect(() => jwtSecret(new ConfigService())).toThrow(
      /JWT_SECRET is missing or blank/,
    );
  });

  it('returns a secret that is set', () => {
    vi.stubEnv('JWT_SECRET', 'test-only');
    expect(jwtSecret(new ConfigService())).toBe('test-only');
  });
});
