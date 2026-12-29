'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Thin progress bar across the top of the viewport during a route change.
 *
 * Next 14 has no public pending-navigation hook, so this watches clicks on
 * internal links in the capture phase (before the router handles them) and
 * clears itself once usePathname reports the new route has committed.
 */
export default function NavProgress() {
  const pathname = usePathname();
  const [active, setActive] = useState(false);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      // Ignore anything the browser will not treat as a plain navigation:
      // modified clicks open a new tab, so the current page never changes.
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const anchor = target?.closest?.('a');
      if (!anchor) return;

      const href = anchor.getAttribute('href');
      if (!href || !href.startsWith('/')) return;
      if (anchor.target && anchor.target !== '_self') return;

      // Clicking the page you are already on loads nothing, so showing a bar
      // would just flash.
      if (href === pathname) return;

      setActive(true);
    };

    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [pathname]);

  // The new route committed, so stop.
  useEffect(() => {
    setActive(false);
  }, [pathname]);

  return (
    <div
      className={`nav-progress${active ? ' is-active' : ''}`}
      aria-hidden="true"
    >
      <div className="nav-progress-bar" />
    </div>
  );
}
