export type PageKey = "home" | "scan" | "recheck";

interface Props {
  current: PageKey;
  onChange: (page: PageKey) => void;
}

const ITEMS: { key: PageKey; label: string; icon: string }[] = [
  { key: "home", label: "홈", icon: "🏠" },
  { key: "scan", label: "스캔", icon: "📷" },
  { key: "recheck", label: "재검사", icon: "📋" },
];

export function BottomNav({ current, onChange }: Props) {
  return (
    <nav className="bottom-nav">
      {ITEMS.map((item) => (
        <button
          key={item.key}
          className={`nav-btn ${current === item.key ? "active" : ""}`}
          onClick={() => onChange(item.key)}
        >
          <span className="nav-icon">{item.icon}</span>
          <span>{item.label}</span>
        </button>
      ))}
    </nav>
  );
}
