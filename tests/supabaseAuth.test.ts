import { describe, expect, it } from 'vitest';
import { normalizeUsername, usernameToAuthEmail } from '../src/lib/dataClient/supabase';

describe('Supabase username authentication', () => {
  it('normalizes usernames for consistent sign-in and sign-up', () => {
    expect(normalizeUsername('  My.Name_1  ')).toBe('my.name_1');
  });

  it('maps a username to an internal auth email without displaying or verifying email', () => {
    expect(usernameToAuthEmail('Minh_01')).toBe('minh_01@life-manager.local');
  });

  it('rejects empty and unsupported usernames', () => {
    expect(() => usernameToAuthEmail('')).toThrow('Vui lòng nhập tên đăng nhập.');
    expect(() => usernameToAuthEmail('minh nguyen')).toThrow(
      'Tên đăng nhập chỉ gồm chữ, số, dấu chấm, dấu gạch dưới hoặc dấu gạch ngang.',
    );
  });
});
