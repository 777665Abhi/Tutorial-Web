/**
 * Instant fallback for a course landing page, shown while the topic list for
 * a category is read off disk. Renders the same stack of cards the real page
 * uses, so the transition into it is a swap rather than a reflow.
 */
export default function Loading() {
  return (
    <div
      className="container"
      role="status"
      aria-live="polite"
      style={{ marginTop: '4rem', minHeight: '80vh' }}
    >
      <span className="sr-only">Loading course</span>

      <div
        className="skeleton skeleton-title"
        style={{ height: '3.5rem', maxWidth: '420px', margin: '0 auto 1rem' }}
      />
      <div
        className="skeleton skeleton-line"
        style={{ maxWidth: '260px', margin: '0 auto 4rem' }}
      />

      <div className="topic-list">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="glass-panel topic-card">
            <div className="skeleton skeleton-heading" style={{ marginTop: 0 }} />
            <div className="skeleton skeleton-line" />
            <div className="skeleton skeleton-line skeleton-line-short" />
          </div>
        ))}
      </div>
    </div>
  );
}
