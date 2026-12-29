import type { ConfigService } from '@nestjs/config';

// getOrThrow accepts an empty string, so a blank JWT_SECRET= would only fail at login
export function jwtSecret(config: ConfigService): string {
  const secret = config.get<string>('JWT_SECRET');
  if (!secret?.trim()) {
    throw new Error(
      'JWT_SECRET is missing or blank in api/.env. Make one with: openssl rand -hex 32',
    );
  }
  return secret;
}
