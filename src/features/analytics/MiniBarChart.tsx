// A tiny dependency-free bar chart. The spec calls for a "lightweight chart
// library" — for Phase 1's two charts (daily completion, weekly stability)
// a few dozen lines of inline SVG is lighter than any library we could add,
// and keeps the bundle small. If later phases need richer charts, swap this
// out without touching callers (same props contract).
export function MiniBarChart({
  data,
  labelKey,
  valueKeys,
  colors,
  height = 160,
}: {
  data: Record<string, number | string>[];
  labelKey: string;
  valueKeys: string[];
  colors: string[];
  height?: number;
}) {
  if (data.length === 0) {
    return <div className="flex h-40 items-center justify-center text-sm text-muted">Chưa có dữ liệu.</div>;
  }
  const max = Math.max(1, ...data.flatMap((d) => valueKeys.map((k) => Number(d[k]) || 0)));
  const barGroupWidth = 100 / data.length;

  return (
    <div>
      <svg viewBox={`0 0 100 ${height}`} className="w-full" preserveAspectRatio="none">
        {data.map((d, i) => {
          const groupX = i * barGroupWidth;
          const barWidth = barGroupWidth / (valueKeys.length + 1);
          return valueKeys.map((key, ki) => {
            const value = Number(d[key]) || 0;
            const barHeight = (value / max) * (height - 20);
            const x = groupX + barWidth * (ki + 0.5);
            return (
              <rect
                key={key}
                x={x}
                y={height - 20 - barHeight}
                width={barWidth * 0.8}
                height={barHeight}
                rx={1}
                className={colors[ki]}
              />
            );
          });
        })}
      </svg>
      <div className="mt-1 flex text-[10px] text-muted">
        {data.map((d, i) => (
          <div key={i} style={{ width: `${barGroupWidth}%` }} className="truncate text-center">
            {String(d[labelKey]).slice(5)}
          </div>
        ))}
      </div>
    </div>
  );
}
