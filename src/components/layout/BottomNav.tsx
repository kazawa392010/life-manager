import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Grid2X2, MoreHorizontal } from 'lucide-react';
import { NAV_ITEMS } from './navItems';

const PRIMARY_PATHS = new Set(['/', '/tasks', '/goals', '/assistant']);

export function BottomNav() {
  const [moreOpen, setMoreOpen] = useState(false);
  const { pathname } = useLocation();
  const secondaryItems = NAV_ITEMS.filter(({ to }) => !PRIMARY_PATHS.has(to));
  const moreIsActive = secondaryItems.some(({ to }) => pathname === to || pathname.startsWith(`${to}/`));

  useEffect(() => {
    if (!moreOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMoreOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [moreOpen]);

  return (
    <>
      {moreOpen && (
        <>
          <button
            type="button"
            className="mobile-more-backdrop fixed inset-0 z-30 bg-black/25 backdrop-blur-[2px] md:hidden"
            aria-label="Đóng menu điều hướng"
            onClick={() => setMoreOpen(false)}
          />
          <nav className="mobile-more-panel fixed inset-x-3 z-40 grid grid-cols-2 gap-2 rounded-2xl border border-border/70 bg-surface/95 p-3 shadow-card-lg backdrop-blur-xl md:hidden" aria-label="Điều hướng bổ sung">
            <p className="col-span-2 px-1 pb-1 text-xs font-semibold uppercase tracking-wide text-muted">Đi đến</p>
            {secondaryItems.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                onClick={() => setMoreOpen(false)}
                className={({ isActive }) =>
                  `flex min-h-12 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors ${
                    isActive ? 'bg-accent/15 text-accent' : 'text-muted hover:bg-surface2 hover:text-text'
                  }`
                }
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </>
      )}

      <nav className="mobile-bottom-nav fixed inset-x-0 bottom-0 z-50 flex border-t border-border/70 bg-surface/95 backdrop-blur-xl md:hidden" aria-label="Điều hướng trên điện thoại">
        {NAV_ITEMS.filter(({ to }) => PRIMARY_PATHS.has(to)).map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 px-0.5 text-[10px] font-semibold tracking-tight transition-colors ${
                isActive ? 'text-accent' : 'text-muted'
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <span
                    className="absolute left-1/2 top-0 h-0.5 w-8 -translate-x-1/2 rounded-full"
                    style={{ backgroundColor: 'rgb(var(--color-accent))' }}
                  />
                )}
                <Icon className="h-5 w-5 shrink-0" />
                <span className="max-w-full truncate">{label === 'Công việc' ? 'Việc' : label}</span>
              </>
            )}
          </NavLink>
        ))}
        <button
          type="button"
          className={`relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 px-0.5 text-[10px] font-semibold tracking-tight transition-colors ${
            moreIsActive || moreOpen ? 'text-accent' : 'text-muted'
          }`}
          aria-label="Thêm trang"
          aria-expanded={moreOpen}
          aria-haspopup="true"
          onClick={() => setMoreOpen((open) => !open)}
        >
          {(moreIsActive || moreOpen) && (
            <span
              className="absolute left-1/2 top-0 h-0.5 w-8 -translate-x-1/2 rounded-full"
              style={{ backgroundColor: 'rgb(var(--color-accent))' }}
            />
          )}
          {moreOpen ? <Grid2X2 className="h-5 w-5" /> : <MoreHorizontal className="h-5 w-5" />}
          <span>Thêm</span>
        </button>
      </nav>
    </>
  );
}