import { describe, expect, it } from 'vitest';
import { loginIdentifierToAuthEmail, loginIdentifierToAuthEmails } from '../src/lib/dataClient/supabase';

describe('username-based Supabase authentication aliases', () => {
  it('tries the current alias before the earlier desktop alias', () => {
    expect(loginIdentifierToAuthEmails(' Kaza ')).toEqual([
      'kaza@users.example.com',
      'kaza@life-manager.local',
    ]);
  });

  it('keeps the single-email helper on the canonical alias', () => {
    expect(loginIdentifierToAuthEmail('Kaza')).toBe('kaza@users.example.com');
  });

  it('does not rewrite a real email address', () => {
    expect(loginIdentifierToAuthEmails('Person@Example.com')).toEqual(['person@example.com']);
  });

  it('rejects invalid username characters', () => {
    expect(() => loginIdentifierToAuthEmails('bad name')).toThrow();
  });
});
