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

// Page numbers to show: all of them when there are few, otherwise the first, the
// last, and the current page's neighbours, with "…" for gaps of two or more pages.
export function pageItems(page, totalPages) {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const shown = [...new Set([1, page - 1, page, page + 1, totalPages])]
    .filter((n) => n >= 1 && n <= totalPages)
    .sort((a, b) => a - b);
  const items = [];
  for (const n of shown) {
    const previous = items.at(-1);
    if (typeof previous === 'number' && n - previous === 2) items.push(n - 1);
    else if (typeof previous === 'number' && n - previous > 2) items.push('…');
    items.push(n);
  }
  return items;
}
