'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import type { Topic } from '@/lib/content';

/**
 * Curriculum list with current-module highlighting and a per-link pending
 * state, so a click is acknowledged on the item itself rather than only in
 * the content area.
 */
export default function SidebarNav({
  category,
  topics,
}: {
  category: string;
  topics: Topic[];
}) {
  const pathname = usePathname();
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  // Once the route commits, the pending link has become the current one.
  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  const homeHref = `/tutorials/${category}`;

  const renderLink = (href: string, label: string) => {
    const isCurrent = pathname === href;
    const isPending = pendingHref === href && !isCurrent;

    return (
      <li key={href}>
        <Link
          href={href}
          aria-current={isCurrent ? 'page' : undefined}
          onClick={() => {
            if (!isCurrent) setPendingHref(href);
          }}
          className={[
            'sidebar-link',
            isCurrent ? 'is-current' : '',
            isPending ? 'is-pending' : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          <span className="sidebar-link-label">{label}</span>
          {isPending && <span className="sidebar-spinner" aria-hidden="true" />}
        </Link>
      </li>
    );
  };

  return (
    <ul style={{ listStyle: 'none' }}>
      {renderLink(homeHref, 'Course Home')}
      {topics.map((topic) => renderLink(`${homeHref}/${topic.slug}`, topic.title))}
    </ul>
  );
}
