/** Shown inside the frame while a page's code loads, so the sidebar never blinks. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="skeleton" style={{ height: 34, width: 280, marginBottom: 12 }} />
      <div className="skeleton" style={{ height: 18, width: 380, marginBottom: 32 }} />
      <div className="skeleton" style={{ height: 120, marginBottom: 24, borderRadius: 20 }} />
      <div className="skeleton" style={{ height: 240, borderRadius: 20 }} />
    </div>
  );
}
