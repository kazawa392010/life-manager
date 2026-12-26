import { describe, expect, it } from 'vitest';
import {
  isAuthRateLimitError,
  loginIdentifierToAuthEmail,
  mapAuthError,
  normalizeUsername,
  usernameToAuthEmail,
} from '../src/lib/dataClient/supabase';

describe('Supabase username authentication', () => {
  it('normalizes usernames for consistent sign-in and sign-up', () => {
    expect(normalizeUsername('  My.Name_1  ')).toBe('my.name_1');
  });

  it('maps usernames to a syntactically valid internal Auth email', () => {
    expect(usernameToAuthEmail('Minh_01')).toBe('minh_01@users.example.com');
  });

  it('accepts an email for legacy accounts while keeping username sign-in', () => {
    expect(loginIdentifierToAuthEmail('  Person@Gmail.com  ')).toBe('person@gmail.com');
    expect(loginIdentifierToAuthEmail(' Minh_01 ')).toBe('minh_01@users.example.com');
  });

  it('rejects empty and unsupported usernames', () => {
    expect(() => usernameToAuthEmail('')).toThrow('Vui lòng nhập tên đăng nhập.');
    expect(() => usernameToAuthEmail('minh nguyen')).toThrow(
      'Tên đăng nhập chỉ gồm chữ, số, dấu chấm, dấu gạch dưới hoặc dấu gạch ngang.',
    );
    expect(() => loginIdentifierToAuthEmail('not-an-email@')).toThrow('Email đăng nhập không hợp lệ.');
  });

  it('maps Auth error codes to distinct, actionable Vietnamese messages', () => {
    expect(mapAuthError('Invalid login credentials', 'invalid_credentials')).toBe(
      'Tên đăng nhập/email hoặc mật khẩu không đúng.',
    );
    expect(mapAuthError('User already registered', 'user_already_exists')).toBe('Tên đăng nhập này đã được đăng ký.');
    expect(mapAuthError('Email address is invalid', 'email_address_invalid')).toContain('không hợp lệ');
    expect(mapAuthError('Email not confirmed', 'email_not_confirmed')).toContain('tắt Confirm email');
    expect(mapAuthError('Email rate limit exceeded', 'over_email_send_rate_limit', 429)).toContain('Confirm email');
    expect(mapAuthError('Too many requests', 'over_request_rate_limit', 429)).toContain('60 giây');
    expect(mapAuthError('Password should be at least 6 characters')).toContain('ít nhất 6 ký tự');
  });

  it('applies the UI cooldown only to actual rate-limit messages', () => {
    expect(isAuthRateLimitError('Supabase đang giới hạn gửi email xác nhận.')).toBe(true);
    expect(isAuthRateLimitError('Supabase đang giới hạn tạm thời số lần đăng nhập.')).toBe(true);
    expect(isAuthRateLimitError('Tên đăng nhập/email hoặc mật khẩu không đúng.')).toBe(false);
    expect(isAuthRateLimitError('Email đăng nhập không hợp lệ.')).toBe(false);
  });
});
