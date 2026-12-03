import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { cx, EASE } from '@/components/ui/kit';
import { Highlight } from '@/components/ui/PlaceSearch';
import { searchPlaces } from '@/features/plan/places';
import { useStore } from '@/store';
import { openingEnabled, setOpeningEnabled } from '@/three/diveState';

interface Item {
  id: string;
  label: string;
  note: string;
  ranges: [number, number][];
  run: () => void;
}

export function CommandPalette() {
  const open = useStore((s) => s.paletteOpen);
  return <AnimatePresence>{open && <Palette />}</AnimatePresence>;
}

function Palette() {
  const navigate = useNavigate();
  const city = useStore((s) => s.city);
  const setPalette = useStore((s) => s.setPalette);
  const [text, setText] = useState('');
  const [cursor, setCursor] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    input.current?.focus();
    return () => opener?.focus({ preventScroll: true });
  }, []);

  const items = useMemo<Item[]>(() => {
    const other = city === 'mumbai' ? 'pune' : 'mumbai';
    const go = (to: string) => () => {
      navigate(to);
    };
    const pages: Item[] = [
      ['Plan a journey', `/plan?city=${city}`],
      ['Current journey', '/journey'],
      ['Insights', `/insights?city=${city}`],
      ['How JourneySure plans', `/architecture?city=${city}`],
      ['Trips and commutes', `/trips?city=${city}`],
      [`Switch to ${other === 'pune' ? 'Pune' : 'Mumbai'}`, `/plan?city=${other}`],
    ].map(([label, to]) => ({ id: to, label, note: label.startsWith('Switch') ? 'City' : 'Page', ranges: [], run: go(to) }));
    const on = openingEnabled();
    const theme = useStore.getState().theme;
    pages.push(
      { id: 'theme', label: theme === 'night' ? 'Switch to day sheet' : 'Switch to night sheet', note: 'Theme', ranges: [], run: () => useStore.getState().setTheme(theme === 'night' ? 'day' : 'night') },
      { id: 'replay', label: 'Replay the opening', note: 'Action', ranges: [], run: () => useStore.getState().setIntro('dive') },
      { id: 'opening', label: on ? 'Turn the opening off' : 'Turn the opening on', note: 'Setting', ranges: [], run: () => setOpeningEnabled(!on) },
    );
    const t = text.trim().toLowerCase();
    if (!t) return pages;
    const matched = pages.flatMap((p) => {
      const at = p.label.toLowerCase().indexOf(t);
      return at < 0 ? [] : [{ ...p, ranges: [[at, at + t.length - 1]] as [number, number][] }];
    });
    const places = searchPlaces(city, text, 7).map(({ option, ranges, via }): Item => ({
      id: option.id, label: option.name, ranges, note: via ? `${via}, go here` : 'Go here',
      run: () => {
        const s = useStore.getState();
        s.setDraft({ toId: option.id, ...(s.drafts[city].fromId === option.id ? { fromId: '' } : {}) });
        navigate(`/plan?city=${city}`);
      },
    }));
    return [...matched, ...places];
  }, [text, city, navigate]);

  useEffect(() => setCursor(0), [text]);
  useEffect(() => {
    list.current?.children[cursor]?.scrollIntoView({ block: 'nearest' });
  }, [cursor]);
  const run = (item: Item | undefined): void => {
    if (!item) return;
    setPalette(false);
    item.run();
  };

  return (
    <div className="fixed inset-0 z-[60] px-4 pt-[14vh]" data-lenis-prevent>
      <motion.div className="absolute inset-0 bg-ink/20" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} onClick={() => setPalette(false)} />
      <motion.div
        role="dialog" aria-modal="true" aria-label="Go to a page or place" className="relative mx-auto max-w-[560px] border border-ink bg-white"
        initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.35, ease: EASE }}
      >
        <input
          ref={input} value={text} onChange={(e) => setText(e.target.value)} placeholder="Page, place or station"
          role="combobox" aria-expanded="true" aria-controls="palette-list" aria-activedescendant={items[cursor] ? `pal-${cursor}` : undefined} aria-label="Page, place or station"
          autoComplete="off" spellCheck={false}
          className="h-14 w-full border-b border-ink px-5 text-[17px] outline-none placeholder:text-soft placeholder:opacity-100"
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              if (items.length) setCursor((c) => (c + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length);
            } else if (e.key === 'Enter') run(items[cursor]);
            else if (e.key === 'Escape') setPalette(false);
            else if (e.key === 'Tab') e.preventDefault();
          }}
        />
        <ul ref={list} id="palette-list" role="listbox" aria-label="Matches" className="max-h-[50vh] overflow-y-auto">
          {items.map((item, i) => (
            <li
              key={item.id} id={`pal-${i}`} role="option" aria-selected={i === cursor} onMouseMove={() => setCursor(i)} onClick={() => run(item)}
              className={cx('flex cursor-pointer items-baseline justify-between gap-6 border-b border-hair px-5 py-2.5 last:border-b-0', i === cursor && 'bg-wash')}
            >
              <span className="truncate"><Highlight text={item.label} ranges={item.ranges} /></span>
              <span className="shrink-0 text-[13px] text-soft">{item.note}</span>
            </li>
          ))}
        </ul>
        {items.length === 0 && <p className="px-5 py-4 text-soft">Nothing matches &ldquo;{text.trim()}&rdquo; in this city.</p>}
      </motion.div>
    </div>
  );
}
