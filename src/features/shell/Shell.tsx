import Lenis from 'lenis';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, ScrollRestoration, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { cx, Segmented } from '@/components/ui/kit';
import { clockSeconds, nowIST } from '@/engine/time';
import type { CityId } from '@/engine/types';
import { CommandPalette } from '@/features/palette/CommandPalette';
import { Intro } from '@/features/intro/Intro';
import { NetworkClock } from '@/features/plan/NetworkClock';
import { useStore } from '@/store';
import { isCity } from '@/store/url';
import { divesIn3d } from '@/three/diveState';
import { MapStage } from '@/three/MapStage';
import { control, prefersReducedMotion, useStageModel } from '@/three/view';
import { useTicker } from './useTicker';

const NAV = [
  { to: '/plan', label: 'Plan' },
  { to: '/journey', label: 'Journey' },
  { to: '/insights', label: 'Insights' },
  { to: '/architecture', label: 'Architecture' },
  { to: '/trips', label: 'Trips' },
];
const TITLES: Record<string, string> = { plan: 'Plan', results: 'Results', journey: 'Journey', insights: 'Insights', architecture: 'How it plans', trips: 'Trips' };

function ISTClock() {
  const [now, setNow] = useState(() => nowIST().minutes);
  useEffect(() => {
    const id = window.setInterval(() => setNow(nowIST().minutes), 1000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <p className="flex items-center gap-2 num text-[13px] whitespace-nowrap" title="Indian Standard Time">
      <span aria-hidden="true" className="h-1.5 w-1.5 animate-now bg-now" style={{ borderRadius: 3 }} />
      {clockSeconds(now)} <span className="text-soft">IST</span>
    </p>
  );
}

/** Keeps the store's city in step with ?city= in the address bar. */
function useCityFromUrl(): void {
  const [params] = useSearchParams();
  const wanted = params.get('city');
  const setCity = useStore((s) => s.setCity);
  useEffect(() => {
    if (isCity(wanted)) setCity(wanted);
  }, [wanted, setCity]);
}

export function Shell() {
  const location = useLocation();
  const navigate = useNavigate();
  const city = useStore((s) => s.city);
  const setCity = useStore((s) => s.setCity);
  const setPalette = useStore((s) => s.setPalette);
  const theme = useStore((s) => s.theme);
  const setTheme = useStore((s) => s.setTheme);
  const journeyLive = useStore((s) => s.journey?.status === 'active');
  const model = useStageModel();
  const intro = useStore((s) => s.intro);
  // Checked again for a replay: the map choice may have changed since.
  const flies = useMemo(divesIn3d, [intro === 'dive']);
  const diving = intro === 'dive' && flies;
  const section = location.pathname.split('/')[1];
  const onTrip = /^\/journey\/.+/.test(location.pathname);
  const staged = section === 'plan' || section === 'results' || onTrip;
  useCityFromUrl();
  useTicker();

  useEffect(() => {
    document.title = `${TITLES[section] ?? 'JourneySure'} · JourneySure`;
  }, [section]);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const lenis = new Lenis({ lerp: 0.11, autoRaf: true });
    return () => lenis.destroy();
  }, []);

  useEffect(() => {
    const on = (): void => {
      const room = document.documentElement.scrollHeight - window.innerHeight;
      control.scroll = room > 0 ? Math.min(1, window.scrollY / room) : 0;
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  useEffect(() => {
    const on = (e: KeyboardEvent): void => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        const s = useStore.getState();
        s.setPalette(!s.paletteOpen);
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  const switchCity = (next: CityId): void => {
    setCity(next);
    // A search or a live trip belongs to one city; other pages simply show the new one.
    const path = section === 'insights' || section === 'trips' || section === 'architecture' ? `/${section}` : '/plan';
    navigate(`${path}?city=${next}`);
  };
  const pickStop = useCallback(
    (id: string) => {
      const { drafts, city: here, setDraft } = useStore.getState();
      if (window.location.pathname === '/plan') setDraft(drafts[here].fromId ? { toId: id } : { fromId: id });
    },
    [],
  );
  const sheet = section === 'results' ? '02' : onTrip ? '03' : '01';

  return (
    <>
      <a href="#content" className="fixed top-2 left-2 z-[70] -translate-y-20 border border-ink bg-white px-4 py-2 focus:translate-y-0">
        Skip to content
      </a>
      <header inert={intro === 'dive'} className="fixed inset-x-0 top-0 z-40 flex h-14 items-stretch border-b border-ink bg-white">
        <NavLink to="/plan" className="flex items-center gap-2 border-r border-ink px-4 md:px-6" aria-label="JourneySure, plan a journey">
          <svg width="30" height="18" viewBox="0 0 30 18" aria-hidden="true">
            <path d="M0 14 H8 L15 5 H22" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M28 0 V18" stroke="var(--color-deadline)" strokeWidth="2" />
          </svg>
          <span className="text-[17px] font-semibold tracking-tight max-sm:sr-only">JourneySure</span>
        </NavLink>
        <div className="flex items-center border-r border-ink px-3 md:px-4">
          <Segmented<CityId>
            label="City" size="sm" value={city} onChange={switchCity}
            options={[{ id: 'pune', label: 'Pune' }, { id: 'mumbai', label: 'Mumbai' }]}
          />
        </div>
        <nav aria-label="Main" className="flex items-stretch px-2 max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:h-14 max-md:justify-around max-md:border-t max-md:border-ink max-md:bg-white max-md:px-0">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={`${n.to}${n.to === '/journey' ? '' : `?city=${city}`}`}
              className={({ isActive }) => {
                const on = isActive || (n.to === '/plan' && section === 'results');
                return cx(
                  'relative flex items-center px-4 text-[14px] transition-colors duration-300 max-md:flex-1 max-md:justify-center max-md:px-1 max-md:text-[12px]',
                  on ? 'font-medium text-ink after:absolute after:inset-x-4 after:-bottom-px after:h-[3px] after:bg-ink max-md:after:inset-x-2 max-md:after:top-0 max-md:after:bottom-auto' : 'text-soft hover:text-ink',
                );
              }}
            >
              {n.label}
              {n.to === '/journey' && journeyLive && <span className="ml-1.5 h-1.5 w-1.5 bg-now" style={{ borderRadius: 3 }} aria-label="trip in progress" />}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-stretch">
          <button
            type="button"
            onClick={() => setTheme(theme === 'day' ? 'night' : 'day')}
            aria-pressed={theme === 'night'}
            aria-label={theme === 'night' ? 'Switch to day drafting sheet' : 'Switch to night blueprint sheet'}
            className="flex items-center gap-2 border-l border-ink px-3.5 num text-2xs uppercase tracking-wider text-soft transition-colors duration-300 hover:bg-wash hover:text-ink"
          >
            <span className={cx('h-2 w-2 border border-ink', theme === 'night' ? 'bg-ink' : 'bg-paper')} aria-hidden="true" />
            <span className="max-sm:hidden">{theme === 'night' ? 'Night' : 'Day'}</span>
          </button>
          <button
            type="button" onClick={() => setPalette(true)} aria-label="Search pages and places" aria-keyshortcuts="Control+K Meta+K"
            className="flex items-center gap-3 border-l border-ink px-4 text-[14px] text-soft transition-colors duration-300 hover:bg-wash hover:text-ink"
          >
            <span className="md:max-lg:hidden">Go to</span>
            <kbd className="max-md:hidden border border-hair bg-white px-1.5 num text-2xs text-ink">Ctrl K</kbd>
          </button>
          <div className="flex items-center border-l border-ink px-6 max-lg:hidden">
            <ISTClock />
          </div>
        </div>
      </header>

      {(staged || diving) && (
        <MapStage
          model={model} sheet={sheet} onPick={pickStop} immersive={diving}
          className={diving ? 'fixed inset-0 z-[80]' : cx(
            'z-10 border-ink md:fixed md:top-14 md:right-0 md:bottom-0 md:border-l',
            'max-md:relative max-md:mt-14 max-md:h-[44vh] max-md:border-b',
            section === 'plan' && 'md:left-[min(560px,48vw)]',
            section === 'results' && 'md:left-[min(720px,56vw)]',
            onTrip && 'md:left-[min(440px,40vw)]',
          )}
        >
          {section === 'plan' && <NetworkClock />}
        </MapStage>
      )}
      <div id="content" tabIndex={-1} inert={intro === 'dive'} className={cx('outline-none max-md:pb-14', staged ? 'md:pt-14' : 'pt-14')}>
        <Outlet />
      </div>
      <CommandPalette />
      <Intro />
      <ScrollRestoration />
    </>
  );
}
