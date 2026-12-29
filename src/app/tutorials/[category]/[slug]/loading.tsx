/**
 * Instant fallback for a tutorial module.
 *
 * Next.js swaps this in the moment a module link is clicked, so the page
 * responds immediately instead of sitting on the old screen while the server
 * component renders. The shape mirrors the real article (breadcrumb, title,
 * prose, code block) so the layout does not jump when content arrives.
 */
export default function Loading() {
  return (
    <article
      className="tutorial-content glass-panel"
      role="status"
      aria-live="polite"
      style={{ padding: '2.5rem 3rem', borderRadius: '24px' }}
    >
      <span className="sr-only">Loading module</span>

      {/* Breadcrumb bar */}
      <div className="skeleton skeleton-breadcrumb" />

      {/* Title */}
      <div className="skeleton skeleton-title" />

      <hr
        style={{
          border: 'none',
          borderTop: '1px solid var(--border-color)',
          margin: '1rem 0 2rem 0',
        }}
      />

      {/* Intro prose */}
      <div className="skeleton skeleton-line" />
      <div className="skeleton skeleton-line" />
      <div className="skeleton skeleton-line skeleton-line-short" />

      {/* Section heading */}
      <div className="skeleton skeleton-heading" />

      <div className="skeleton skeleton-line" />
      <div className="skeleton skeleton-line skeleton-line-short" />

      {/* Code block */}
      <div className="skeleton skeleton-code" />

      <div className="skeleton skeleton-line" />
      <div className="skeleton skeleton-line skeleton-line-short" />
    </article>
  );
}
