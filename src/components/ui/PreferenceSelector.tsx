import { PREFERENCES } from '@/engine/rank';
import type { Preference } from '@/engine/types';
import { Segmented } from './kit';

export function PreferenceSelector({ value, onChange }: { value: Preference; onChange: (p: Preference) => void }) {
  return (
    <Segmented<Preference>
      label="Rank journeys by" value={value} onChange={onChange} className="w-full max-sm:grid max-sm:grid-cols-2"
      options={PREFERENCES.map((p) => ({ id: p.id, label: p.label, title: p.hint }))}
    />
  );
}
