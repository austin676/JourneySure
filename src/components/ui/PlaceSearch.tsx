import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { CityId, ValidationError } from '@/engine/types';
import { coordId, insideCity, resolvePoint } from '@/engine/validate';
import { searchPlaces, type PlaceHit } from '@/features/plan/places';
import { useStore } from '@/store';
import { cx } from './kit';

interface Props {
  field: 'from' | 'to';
  label: string;
  city: CityId;
  value: string;
  text: string;
  error?: ValidationError;
  onSelect: (id: string) => void;
  onText: (text: string) => void;
  onError: (e: ValidationError) => void;
  onSwitchCity: (city: CityId) => void;
}
type Row = { key: string; kind: 'locate' } | { key: string; kind: 'place'; hit: PlaceHit; note?: string };

export function Highlight({ text, ranges }: { text: string; ranges: [number, number][] }) {
  const out = [];
  let i = 0;
  for (const [a, b] of [...ranges].sort((x, y) => x[0] - y[0])) {
    if (a < i) continue;
    if (a > i) out.push(<span key={`t${i}`}>{text.slice(i, a)}</span>);
    out.push(<mark key={`m${a}`} className="bg-transparent font-semibold text-ink underline decoration-2 underline-offset-4">{text.slice(a, b + 1)}</mark>);
    i = b + 1;
  }
  out.push(<span key="end">{text.slice(i)}</span>);
  return <>{out}</>;
}

/** Combobox over places and stations with fuzzy matching, saved and recent places, and device location. */
export function PlaceSearch({ field, label, city, value, text, error, onSelect, onText, onError, onSwitchCity }: Props) {
  const id = useId();
  const recents = useStore((s) => s.recents[city]);
  const saved = useStore((s) => s.saved);
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [locating, setLocating] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const chosen = value ? resolvePoint(city, value)?.name ?? '' : '';
  const shown = value ? chosen : text;

  const rows = useMemo<Row[]>(() => {
    if (!value && text.trim()) return searchPlaces(city, text).map((hit) => ({ key: hit.option.id, kind: 'place', hit }));
    const out: Row[] = [{ key: 'locate', kind: 'locate' }];
    const seen = new Set<string>();
    const add = (placeId: string, note: string): void => {
      const p = resolvePoint(city, placeId);
      if (!p || seen.has(placeId)) return;
      seen.add(placeId);
      out.push({ key: placeId, kind: 'place', note, hit: { option: { id: placeId, name: p.name, area: '', aliases: [] }, ranges: [], via: null } });
    };
    for (const s of saved) if (s.city === city) add(s.placeId, s.label);
    for (const r of recents) add(r, 'Recent');
    return out;
  }, [city, value, text, saved, recents]);
  useEffect(() => setCursor(0), [text, open]);

  const locate = (): void => {
    const fail = (message: string): void => {
      setLocating(false);
      onError({ code: 'PLACE_NOT_FOUND', field, message });
    };
    if (!('geolocation' in navigator)) {
      fail('This browser does not share location. Type a place instead.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        const at = { lat: coords.latitude, lon: coords.longitude };
        if (insideCity(city, at)) onSelect(coordId(at));
        else onError({ code: 'UNSUPPORTED_AREA', field, message: 'You are outside the service area right now. Type a place instead.' });
      },
      (e) => fail(e.code === e.PERMISSION_DENIED ? 'Location access is off. Allow it in the browser, or type a place.' : 'We could not get your location. Type a place instead.'),
      { timeout: 8000, maximumAge: 60000 },
    );
  };
  const choose = (row: Row): void => {
    setOpen(false);
    if (row.kind === 'locate') locate();
    else onSelect(row.hit.option.id);
  };

  return (
    <div className="relative">
      <label htmlFor={id} className="eyebrow mb-1 block">{label}</label>
      <input
        ref={input} id={id} className={cx('field', error && 'border-2 px-[15px]')}
        role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list" aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        aria-activedescendant={open && rows[cursor] ? `${id}-${rows[cursor].key}` : undefined}
        autoComplete="off" spellCheck={false} placeholder={field === 'from' ? 'Station, area or landmark' : 'Where do you need to be?'}
        value={locating ? 'Finding your location' : shown} readOnly={locating}
        onChange={(e) => {
          onText(e.target.value);
          setOpen(true);
        }}
        onFocus={(e) => {
          e.target.select();
          setOpen(true);
        }}
        onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (!open) setOpen(true);
            else if (rows.length) setCursor((c) => (c + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length);
          } else if (e.key === 'Enter' && open && rows[cursor] && (!value || cursor > 0)) {
            e.preventDefault();
            choose(rows[cursor]);
          } else if (e.key === 'Escape') setOpen(false);
        }}
      />
      {open && (
        <ul id={`${id}-list`} role="listbox" aria-label={`${label} suggestions`} className="absolute inset-x-0 top-full z-30 -mt-px border border-ink bg-white" data-lenis-prevent>
          {rows.length === 0 && (
            <li className="px-4 py-3 text-soft">Nothing matches &ldquo;{text.trim()}&rdquo;. Try a nearby station.</li>
          )}
          {rows.map((row, i) => (
            <li
              key={row.key} id={`${id}-${row.key}`} role="option" aria-selected={i === cursor}
              className={cx('flex cursor-pointer items-baseline justify-between gap-4 border-b border-hair px-4 py-2 last:border-b-0', i === cursor && 'bg-wash')}
              onMouseEnter={() => setCursor(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(row);
              }}
            >
              {row.kind === 'locate' ? (
                <span>Use current location</span>
              ) : (
                <>
                  <span className="truncate">
                    <Highlight text={row.hit.option.name} ranges={row.hit.ranges} />
                    {row.hit.via && <span className="text-soft"> ({row.hit.via})</span>}
                  </span>
                  <span className="shrink-0 text-[13px] text-soft">{row.note ?? row.hit.option.area}</span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 flex flex-wrap gap-x-3 text-[13px] text-ink">
          <span className="border-l-2 border-now pl-2">{error.message}</span>
          {error.suggestCity && (
            <button type="button" className="underline underline-offset-4" onClick={() => onSwitchCity(error.suggestCity!)}>
              Switch to {error.suggestCity === 'mumbai' ? 'Mumbai' : 'Pune'}
            </button>
          )}
        </p>
      )}
    </div>
  );
}
