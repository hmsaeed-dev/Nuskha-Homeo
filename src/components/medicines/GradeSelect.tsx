import type { GradeFilter } from '@/utils/profileSections';

export function GradeSelect({ value, onChange }: {
  value: GradeFilter;
  onChange: (grade: GradeFilter) => void;
}) {
  return (
    <select
      aria-label="Kent repertory grade"
      className="rounded-lg border border-border-field bg-white px-2 py-2 text-sm text-content-primary focus:ring-2 focus:ring-brand-primary"
      value={value}
      onChange={e => onChange(e.target.value as GradeFilter)}
    >
      <option value="all">All grades</option>
      {[3, 2, 1].map(grade => <option key={grade} value={grade}>Grade {grade}</option>)}
    </select>
  );
}
