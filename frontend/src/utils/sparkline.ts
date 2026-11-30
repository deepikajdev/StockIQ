// Generic SVG sparkline geometry. Pure so it can be tested without a DOM.

export function buildSparklinePoints(
  values: number[],
  width = 80,
  height = 24,
): string | null {
  const clean = values.filter((value) => Number.isFinite(value)).map(Number);
  if (clean.length < 2) return null;

  const min = Math.min(...clean);
  const max = Math.max(...clean);
  const span = max - min || 1;
  const step = width / (clean.length - 1);

  return clean
    .map((value, index) => {
      const x = index * step;
      const y = height - 2 - ((value - min) / span) * (height - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}
