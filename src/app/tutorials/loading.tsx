/**
 * Instant fallback for anything under /tutorials.
 *
 * This one matters more than it looks. A segment's own `loading.tsx` wraps
 * its `page`, but NOT its `layout` — so [category]/loading.tsx cannot cover
 * [category]/layout.tsx reading the topic list off disk. Coming from the home
 * page, that read is the first thing that happens and nothing was shielding
 * it, which is what made a click feel like a freeze.
 *
 * Living one level up, this boundary wraps the category layout too, so the
 * whole tutorial shell appears the moment a link is clicked.
 */
export default function Loading() {
  return (
    <div
      className="container tutorial-layout"
      role="status"
      aria-live="polite"
    >
      <span className="sr-only">Loading tutorial</span>

      {/* Sidebar placeholder, matching the real rail's width and padding */}
      <aside className="glass-panel tutorial-sidebar">
        <div
          className="skeleton skeleton-heading"
          style={{ margin: '0 0 1.5rem 1rem', width: '60%' }}
        />
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <div
            key={i}
            className="skeleton skeleton-line"
            style={{ height: '2.4rem', margin: '0 0 0.25rem', borderRadius: '8px' }}
          />
        ))}
      </aside>

      {/* Content placeholder */}
      <main className="tutorial-main">
        <article
          className="tutorial-content glass-panel"
          style={{ padding: '2.5rem 3rem', borderRadius: '24px' }}
        >
          <div className="skeleton skeleton-breadcrumb" />
          <div className="skeleton skeleton-title" />

          <hr
            style={{
              border: 'none',
              borderTop: '1px solid var(--border-color)',
              margin: '1rem 0 2rem 0',
            }}
          />

          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line skeleton-line-short" />
          <div className="skeleton skeleton-code" />
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line skeleton-line-short" />
        </article>
      </main>
    </div>
  );
}
