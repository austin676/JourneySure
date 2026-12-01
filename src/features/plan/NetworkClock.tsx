import { TimeScrubber } from '@/components/ui/TimeScrubber';
import { networks } from '@/data';
import { vehiclesAt } from '@/engine/schedule';
import { clock } from '@/engine/time';
import { useStore } from '@/store';

/** Scrub the whole service day and watch the network fill up and empty. */
export function NetworkClock() {
  const city = useStore((s) => s.city);
  const minute = useStore((s) => Math.floor(s.netT));
  const playing = useStore((s) => s.netPlaying);
  const setPlaying = useStore((s) => s.setNetPlaying);
  const setT = useStore((s) => s.setNetT);
  const count = vehiclesAt(networks[city], minute).length;
  return (
    <div className="absolute bottom-0 left-0 z-10 w-full border-t border-ink bg-white px-4 pt-2 pb-1 md:right-[232px] md:w-auto md:border-r lg:right-auto lg:w-[min(560px,calc(100%-260px))]">
      <div className="flex items-baseline justify-between gap-4">
        <p className="text-[13px]">
          <span className="num">{clock(minute)}</span>
          <span className="text-soft"> on the timetable, {count === 0 ? 'no services running' : `${count} services moving`}</span>
        </p>
        <button type="button" className="text-[13px] underline underline-offset-4" onClick={() => setPlaying(!playing)}>
          {playing ? 'Pause' : 'Play'}
        </button>
      </div>
      <TimeScrubber label="Time of day on the map" min={0} max={1439} value={minute} minor={30} major={240} onChange={setT} />
    </div>
  );
}
