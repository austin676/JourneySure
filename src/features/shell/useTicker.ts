import { useEffect } from 'react';
import { useStore } from '@/store';

/** Network minutes that pass per real second on the Plan map. */
const NETWORK_RATE = 0.35;

/** One animation loop drives both clocks. It idles while the tab is hidden or nothing is playing. */
export function useTicker(): void {
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number): void => {
      raf = requestAnimationFrame(loop);
      // Cap the step so returning to the tab does not skip ahead.
      const dt = Math.max(0, Math.min(0.25, (now - last) / 1000));
      last = now;
      const s = useStore.getState();
      if (s.playing) s.seek(s.t + (dt * s.speed) / 60);
      else if (s.netPlaying) s.setNetT(s.netT + dt * NETWORK_RATE);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
}
