import { NavLink } from 'react-router-dom';
import { NAV_ITEMS } from './navItems';

export function BottomNav() {
  return (
    <nav className="mobile-bottom-nav fixed bottom-0 left-0 right-0 z-20 flex border-t border-border/60 bg-surface/95 backdrop-blur-xl md:hidden">
      {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            `relative flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] font-semibold tracking-tight ${
              isActive ? 'text-accent' : 'text-muted'
            }`
          }
        >
          {({ isActive }) => (
            <>
              {isActive && (
                <span
                  className="absolute top-0 h-0.5 w-8 rounded-full"
                  style={{ backgroundColor: 'rgb(var(--color-accent))' }}
                />
              )}
              <Icon className="h-5 w-5" />
              {label}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
