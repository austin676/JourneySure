import { Link } from 'react-router-dom';
import { Empty } from '@/components/ui/kit';

const link = 'inline-flex h-12 items-center border border-ink px-6 text-[15px] hover:bg-ink hover:text-white';

export function NotFound() {
  return (
    <main className="mx-auto max-w-[1280px] px-6 py-16">
      <Empty title="This page is not on the map" body="The link may be old, or part of it may be missing.">
        <Link to="/plan" className={link}>Plan a journey</Link>
      </Empty>
    </main>
  );
}

/** Shown if a page fails to load or throws. Saved trips are untouched. */
export function Broken() {
  return (
    <main className="mx-auto max-w-[1280px] px-6 py-16">
      <Empty title="This page stopped working" body="Your trips and saved places are safe. Reloading usually fixes it.">
        <a href="/plan" className={link}>Reload from Plan</a>
      </Empty>
    </main>
  );
}
