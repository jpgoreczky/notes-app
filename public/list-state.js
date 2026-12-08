// The notes list view (search text, tag, page) lives in the URL query string,
// so refresh, links and Back/Forward keep the same view.
export function readListState(search) {
  const params = new URLSearchParams(search);
  const pageText = params.get('page') ?? '';
  const page = /^\d+$/.test(pageText) && Number(pageText) >= 1 ? Number(pageText) : 1;
  return { q: params.get('q') ?? '', tag: params.get('tag') ?? '', page };
}

// Empty values and page 1 are left out: { q: 'trip', page: 1 } -> "?q=trip".
export function listStateToSearch({ q, tag, page }) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (tag) params.set('tag', tag);
  if (page > 1) params.set('page', String(page));
  const search = params.toString();
  return search ? `?${search}` : '';
}
