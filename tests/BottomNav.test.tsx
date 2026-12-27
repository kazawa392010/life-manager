import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { BottomNav } from '../src/components/layout/BottomNav';

function CurrentPath() {
  const { pathname } = useLocation();
  return <output data-testid="current-path">{pathname}</output>;
}

describe('BottomNav responsive navigation', () => {
  it('keeps five primary destinations visible and moves secondary links into More', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <BottomNav />
      </MemoryRouter>,
    );

    const nav = screen.getByRole('navigation', { name: 'Điều hướng trên điện thoại' });
    expect(nav).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Hôm nay' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Việc' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Mục tiêu' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Trợ lý AI' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Thêm trang' })).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'Điều hướng bổ sung' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Thêm trang' }));
    const menu = screen.getByRole('navigation', { name: 'Điều hướng bổ sung' });
    expect(menu).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Động lực' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Tổng kết' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Phân tích' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Cài đặt' })).toBeTruthy();
  });

  it('closes More after a secondary destination is selected', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <BottomNav />
        <CurrentPath />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Thêm trang' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Phân tích' }));

    expect(screen.getByTestId('current-path').textContent).toBe('/analytics');
    expect(screen.queryByRole('navigation', { name: 'Điều hướng bổ sung' })).toBeNull();
  });
});
