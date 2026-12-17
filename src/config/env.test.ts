import { describe, expect, it } from 'vitest';

import { EnvValidationError, parseEnv } from './env.js';

const DATABASE_URL = 'postgresql://user:secret@localhost:5432/roundapp_test';

describe('parseEnv', () => {
  it('parses a complete environment', () => {
    expect(
      parseEnv({
        NODE_ENV: 'production',
        PORT: '8080',
        DATABASE_URL,
        DATABASE_POOL_MAX: '25',
        DATABASE_CONNECTION_TIMEOUT_MS: '2000',
        LOG_LEVEL: 'warn',
        CORS_ORIGINS: 'https://app.example.com, http://localhost:5173',
        SWAGGER_ENABLED: 'true',
      }),
    ).toEqual({
      NODE_ENV: 'production',
      PORT: 8080,
      DATABASE_URL,
      DATABASE_POOL_MAX: 25,
      DATABASE_CONNECTION_TIMEOUT_MS: 2000,
      LOG_LEVEL: 'warn',
      CORS_ORIGINS: ['https://app.example.com', 'http://localhost:5173'],
      SWAGGER_ENABLED: true,
    });
  });

  it('applies defaults when only DATABASE_URL is set', () => {
    expect(parseEnv({ DATABASE_URL })).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      DATABASE_URL,
      DATABASE_POOL_MAX: 10,
      DATABASE_CONNECTION_TIMEOUT_MS: 5000,
      LOG_LEVEL: 'debug',
      CORS_ORIGINS: [],
      SWAGGER_ENABLED: true,
    });
  });

  it('derives the log level and Swagger availability from NODE_ENV', () => {
    expect(parseEnv({ DATABASE_URL, NODE_ENV: 'production' })).toMatchObject({
      LOG_LEVEL: 'info',
      SWAGGER_ENABLED: false,
    });
    expect(parseEnv({ DATABASE_URL, NODE_ENV: 'test' })).toMatchObject({
      LOG_LEVEL: 'silent',
      SWAGGER_ENABLED: true,
    });
  });

  it('rejects a missing DATABASE_URL and names the variable', () => {
    expect(() => parseEnv({})).toThrow(EnvValidationError);
    expect(() => parseEnv({})).toThrow(/DATABASE_URL/);
  });

  it('rejects a DATABASE_URL that is not a PostgreSQL URL', () => {
    expect(() => parseEnv({ DATABASE_URL: 'mysql://localhost:3306/db' })).toThrow(/DATABASE_URL/);
    expect(() => parseEnv({ DATABASE_URL: 'not-a-url' })).toThrow(/DATABASE_URL/);
  });

  it('rejects an invalid PORT', () => {
    expect(() => parseEnv({ DATABASE_URL, PORT: 'abc' })).toThrow(/PORT/);
    expect(() => parseEnv({ DATABASE_URL, PORT: '70000' })).toThrow(/PORT/);
  });

  it('rejects an unknown NODE_ENV', () => {
    expect(() => parseEnv({ DATABASE_URL, NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
  });

  it('rejects an unknown LOG_LEVEL', () => {
    expect(() => parseEnv({ DATABASE_URL, LOG_LEVEL: 'verbose' })).toThrow(/LOG_LEVEL/);
  });

  it('rejects CORS origins that are not bare origins', () => {
    expect(() => parseEnv({ DATABASE_URL, CORS_ORIGINS: '*' })).toThrow(/CORS_ORIGINS/);
    expect(() => parseEnv({ DATABASE_URL, CORS_ORIGINS: 'https://app.example.com/' })).toThrow(
      /CORS_ORIGINS/,
    );
  });

  it('rejects invalid pool settings', () => {
    expect(() => parseEnv({ DATABASE_URL, DATABASE_POOL_MAX: '0' })).toThrow(/DATABASE_POOL_MAX/);
    expect(() => parseEnv({ DATABASE_URL, DATABASE_CONNECTION_TIMEOUT_MS: 'soon' })).toThrow(
      /DATABASE_CONNECTION_TIMEOUT_MS/,
    );
  });

  it('rejects a SWAGGER_ENABLED value that is not a boolean', () => {
    expect(() => parseEnv({ DATABASE_URL, SWAGGER_ENABLED: 'maybe' })).toThrow(/SWAGGER_ENABLED/);
  });

  it('reports every invalid variable at once without echoing their values', () => {
    const attempt = () =>
      parseEnv({ DATABASE_URL: 'mysql://root:hunter2@localhost/db', PORT: 'abc', LOG_LEVEL: 'x' });

    expect(attempt).toThrow(/DATABASE_URL[\s\S]*PORT[\s\S]*LOG_LEVEL|PORT[\s\S]*DATABASE_URL/);
    expect(attempt).not.toThrow(/hunter2/);
  });
});
