// DEMO DATA for the Rankings page. Live data has the same shape: see netlify/lib/rankings.js.
const weeksAgo = (n) => new Date(Date.now() - n * 7 * 86_400_000).toISOString().slice(0, 10)
const kw = (id, siteId, site, keyword, city, places, features, map = null) => {
  const history = places.map((position, i) => ({ date: weeksAgo(places.length - 1 - i), position, map }))
  return { id, siteId, site, keyword, city, position: places.at(-1) ?? null, map, features, page: '', checked: history.at(-1)?.date || '', problem: '', history, seen: null }
}
export const demoRankings = {
  connected: true, left: 163, perMonth: 250,
  keywords: [
    kw('r1', 'w2', 'Curbside Auto', 'roadside assistance fresno', 'Fresno, CA', [14, 12, 9, 8, 6, 4], ['Map pack', 'Ads', 'People also ask'], 2),
    kw('r2', 'w2', 'Curbside Auto', 'flat tire repair fresno', 'Fresno, CA', [9, 9, 7, 7, 6, 6], ['Map pack', 'Ads']),
    kw('r3', 'w2', 'Curbside Auto', 'jump start service visalia', 'Visalia, CA', [22, 19, 18, 15, 13, 11], ['Map pack', 'Videos']),
    kw('r4', 'w1', 'Appliance Heros', 'water heater replacement fargo', 'Fargo, ND', [null, null, 28, 24, 19, 17], ['Map pack', 'Ads', 'AI Overview']),
    kw('r5', 'w1', 'Appliance Heros', 'water heater repair savannah', 'Savannah, GA', [18, 17, 20, 21, 23, 26], ['Map pack', 'Ads', 'People also ask']),
    kw('r6', 'w1', 'Appliance Heros', 'emergency water heater columbia sc', 'Columbia, SC', [null, null, null, null], ['Map pack', 'Ads']),
    kw('r7', 'w3', 'Porta Potty', 'porta potty rental fresno', 'Fresno, CA', [], []),
  ],
}
