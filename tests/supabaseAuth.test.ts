import { describe, expect, it } from 'vitest';
import {
  isAuthRateLimitError,
  mapAuthError,
  normalizeUsername,
  usernameToAuthEmail,
} from '../src/lib/dataClient/supabase';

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

  it('maps common Supabase auth failures to actionable Vietnamese messages', () => {
    expect(mapAuthError('Invalid login credentials')).toBe('Tên đăng nhập hoặc mật khẩu không đúng.');
    expect(mapAuthError('User already registered')).toBe('Tên đăng nhập này đã được đăng ký.');
    expect(mapAuthError('For security purposes, you can only request this once every 60 seconds')).toContain('60 giây');
    expect(mapAuthError('Email not confirmed')).toContain('Confirm email');
    expect(mapAuthError('Password should be at least 6 characters')).toContain('ít nhất 6 ký tự');
  });

  it('recognizes rate-limit errors for the UI cooldown', () => {
    expect(isAuthRateLimitError('Bạn vừa thao tác quá nhanh. Vui lòng đợi khoảng 60 giây rồi thử lại.')).toBe(true);
    expect(isAuthRateLimitError('Too many requests')).toBe(true);
    expect(isAuthRateLimitError('Tên đăng nhập hoặc mật khẩu không đúng.')).toBe(false);
  });
});
