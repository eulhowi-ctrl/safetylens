import type { WorkTypeDto } from "../api/client";

interface Props {
  workTypes: WorkTypeDto[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function WorkTypeSelector({ workTypes, selectedId, onSelect }: Props) {
  return (
    <div className="work-type-grid">
      {workTypes.map((wt) => (
        <button
          key={wt.id}
          className={`work-type-btn ${selectedId === wt.id ? "selected" : ""}`}
          onClick={() => onSelect(wt.id)}
        >
          {wt.name}
        </button>
      ))}
    </div>
  );
}
