interface BarDatum {
  key: string;
  label: string;
  value: number;
  color?: string;
}

interface Props {
  data: BarDatum[];
  unit?: string;
  maxValue?: number;
}

const DEFAULT_COLOR = "#38bdf8";

export function VerticalBarChart({ data, unit = "건", maxValue }: Props) {
  const max = maxValue ?? Math.max(1, ...data.map((d) => d.value));

  return (
    <div className="vbar-chart">
      {data.map((d) => (
        <div key={d.key} className="vbar-col">
          <div className="vbar-value">
            {d.value}
            {unit}
          </div>
          <div className="vbar-track">
            <div
              className="vbar-fill"
              style={{
                height: `${Math.max(4, (d.value / max) * 100)}%`,
                background: d.color ?? DEFAULT_COLOR,
              }}
            />
          </div>
          <div className="vbar-label">{d.label}</div>
        </div>
      ))}
    </div>
  );
}
