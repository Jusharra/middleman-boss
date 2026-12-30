// A standalone review build can contain a sanitized, point-in-time HQ snapshot.
// The snapshot is injected after building and is never part of a production bundle.
const source = import.meta.env.MODE === 'preview' && document.getElementById('hq-website-snapshot')
export const websiteSnapshot = source ? JSON.parse(source.textContent) : null
