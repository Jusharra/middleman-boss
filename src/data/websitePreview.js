// Relative dates keep both months populated whenever the standalone demo is opened.
const sample = [
  ['w2', 'Curbside Auto', 'Fresno CA', 'nb1', '(559) 555-0110', 24, 18],
  ['w2', 'Curbside Auto', 'Bakersfield CA', 'nb2', '(559) 555-0111', 12, 9],
  ['w1', 'Appliance Heros', 'Savannah GA', 'nb4', '(559) 555-0113', 9, 13],
  ['w3', 'Porta Potty', 'Fresno CA', 'nb3', '(559) 555-0112', 3, 6],
]

const today = new Date()
export const websitePreviewCalls = sample.flatMap(([siteId, site, city, numberId, tracking, current, previous]) =>
  [current, previous].flatMap((count, month) =>
    Array.from({ length: count }, (_, index) => {
      const date = new Date(today.getFullYear(), today.getMonth() - month, 1 + index % (month ? 27 : today.getDate()), 9 + index % 7)
      const answered = index % 5 !== 4
      return {
        id: `${numberId}-${month}-${index}`, siteId, site, city, numberId, tracking, date: date.toISOString(),
        status: answered ? 'Answered' : 'Missed', duration: answered ? 60 + index % 6 * 47 : 0,
      }
    }),
  ),
).sort((a, b) => b.date.localeCompare(a.date))
