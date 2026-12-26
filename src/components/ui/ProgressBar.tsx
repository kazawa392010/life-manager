export function ProgressBar({ percent }: { percent: number }) {
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface2/80">
      <div
        className="h-full rounded-full shadow-glow-sm transition-all duration-500"
        style={{
          width: `${clamped}%`,
          backgroundImage: 'linear-gradient(90deg, rgb(var(--color-accent)), rgb(var(--color-accent-2)))',
        }}
      />
    </div>
  );
}
