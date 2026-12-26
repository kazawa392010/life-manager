import { NavLink } from 'react-router-dom';
import { Waves } from 'lucide-react';
import { NAV_ITEMS } from './navItems';

export function Sidebar() {
  return (
    <aside className="hidden md:flex md:w-64 md:flex-col md:border-r md:border-border/60 md:bg-surface/50 md:backdrop-blur-xl">
      <div className="flex items-center gap-3 px-6 py-6">
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white shadow-glow-sm"
          style={{ backgroundImage: 'linear-gradient(135deg, rgb(var(--color-accent)), rgb(var(--color-accent-2)))' }}
        >
          <Waves className="h-5 w-5" />
        </span>
        <span className="font-sans text-xl font-bold tracking-tight text-text">Hành Trình</span>
      </div>
      <nav className="flex-1 space-y-1 px-3">
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold tracking-tight transition-colors ${
                isActive ? 'text-text' : 'text-muted hover:bg-surface2/60 hover:text-text'
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <span
                    className="absolute inset-0 rounded-xl opacity-15"
                    style={{
                      backgroundImage: 'linear-gradient(135deg, rgb(var(--color-accent)), rgb(var(--color-accent-2)))',
                    }}
                  />
                )}
                {isActive && (
                  <span
                    className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-full"
                    style={{ backgroundColor: 'rgb(var(--color-accent))' }}
                  />
                )}
                <Icon className={`relative h-5 w-5 ${isActive ? 'text-accent' : ''}`} />
                <span className="relative">{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="mx-3 mb-4 mt-2 flex items-center gap-2 rounded-xl border border-border/60 bg-surface2/50 px-3 py-2.5 text-xs font-medium text-muted">
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent shadow-glow-sm" />
        Trợ lý AI đã sẵn sàng
      </div>
    </aside>
  );
}
