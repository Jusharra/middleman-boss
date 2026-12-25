// Where a Google listing stands, as named in Airtable, with the words HQ shows for it.
export const LISTING_STATUSES = { 'Not Started': 'Not verified yet', Pending: 'Waiting on Google', Verified: 'Verified', Suspended: 'Suspended' }

// Opens the listing itself, or a Google Maps search for its name when no link was saved.
export const onGoogle = (l) => l.url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(l.name)}`

// One group per Google account, with listings that have no account last.
export function byAccount(listings) {
  const groups = {}
  for (const l of listings) (groups[l.account.toLowerCase()] ||= { account: l.account, listings: [] }).listings.push(l)
  return Object.values(groups)
    .map((g) => ({ ...g, listings: g.listings.sort((a, b) => a.name.localeCompare(b.name)) }))
    .sort((a, b) => !a.account - !b.account || a.account.localeCompare(b.account))
}
