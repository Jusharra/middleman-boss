import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { loadCities } from './cities'
import { useData } from './data'
import { hqRequest } from './draftSync'
import { searchWords } from './niches'
import { allChecks, RESEARCH_CITIES, RESEARCH_SEARCHES, firstCities, newCities, rankCities, readPageOne, lineOf, researchNotice, within } from './research'

const Ctx = createContext(null)
export const useResearch = () => useContext(Ctx)
export const blankResearch = { keyword: '', looked: '', states: {}, ideas: [], checks: {} }
// A job that has not moved for this long was left behind by a closed tab, so this one picks it up.
const LEFT = 3 * 60_000

// Made-up results, only for the shared demo.
function samplePage(keyword, { city, state }) {
  const seed = [...`${city}${keyword}`].reduce((sum, letter) => sum + letter.charCodeAt(0), 0)
  const title = (index) => (seed + index) % 4 === 0 ? `${keyword} in ${city}, ${state}` : `Sample business ${index + 1}`
  const sites = ['https://www.yelp.com/search', 'https://www.reddit.com/r/sample', 'https://www.angi.com/sample', 'https://www.youtube.com/watch']
  return readPageOne({
    organic_results: Array.from({ length: 9 }, (_, index) => (seed + index) % 3 === 0 ? { title: 'Sample listing', link: sites[(seed + index) % 4] } : { title: title(index), link: `https://sample${index}.example` }),
    local_results: { places: [{ reviews: seed % 200 }, { reviews: 40 }] }, related_questions: [{ question: `How much does ${keyword.toLowerCase()} cost?` }], related_searches: [{ query: `${keyword.toLowerCase()} near me` }, { query: `emergency ${keyword.toLowerCase()}` }],
  }, { keyword, city, state })
}
async function sample(old, { action, keyword, city, state }) {
  await new Promise((done) => setTimeout(done, 900))
  if (action === 'check') return { ...old, checks: { ...old.checks, [`${city}, ${state}|${keyword.toLowerCase()}`]: samplePage(keyword, { city, state }) } }
  const all = await loadCities()
  return { ...old, keyword, looked: 'sample', states: Object.fromEntries(Object.keys(all).map((code, index) => [code, 30 + (index * 37) % 70])), ideas: ['near me', 'cost', 'prices', 'company'].map((end) => `${keyword.toLowerCase()} ${end}`) }
}

// Researches niches one after another while HQ is open, on any page. HQ remembers what is unfinished, and tells the bell when it is done.
export function ResearchProvider({ children }) {
  const { niches, live } = useData()
  const [jobs, setJobs] = useState({})
  const [now, setNow] = useState({})
  const [fresh, setFresh] = useState({})
  const [credits, setCredits] = useState(live ? {} : { connected: true, left: 180, perMonth: 250 })
  const demo = useRef({})
  const line = useRef(Promise.resolve())
  const queued = useRef(new Map())

  // Asking how many searches are left costs none.
  const refresh = useCallback(() => live ? hqRequest('/api/campaign-research?credits=1').then(setCredits, (error) => setCredits((old) => ({ ...old, problem: error.message }))) : Promise.resolve(), [live])
  const read = useCallback((id) => live ? hqRequest(`/api/campaign-research?niche=${id}&plan=1`) : Promise.resolve({ research: demo.current[id] || blankResearch, connected: true }), [live])
  const ask = useCallback(async (niche, body) => {
    const spend = () => setCredits((old) => old.left === undefined ? old : { ...old, left: Math.max(0, old.left - (body.action === 'look' ? RESEARCH_SEARCHES - RESEARCH_CITIES : 1)) })
    const research = live ? (await hqRequest('/api/campaign-research', { ...body, niche }).catch((error) => { refresh(); throw error })).research : (demo.current[niche] = await sample(demo.current[niche] || blankResearch, body))
    spend()
    setFresh((old) => ({ ...old, [niche]: research }))
    return research
  }, [live, refresh])
  const mark = useCallback(async (niche, state, extra = {}) => {
    const at = new Date().toISOString()
    if (live) setJobs((await hqRequest('/api/campaign-research', { action: 'job', niche, state, ...extra })).jobs)
    else setJobs(({ [niche]: gone, ...old }) => state === 'seen' ? old : { ...old, [niche]: { ...gone, state, at, ...extra, ideas: demo.current[niche]?.ideas.length } })
  }, [live])

  // `more` checks other cities, once a niche has been researched. `goal` is how many checks an unfinished job was working towards.
  const start = useCallback(({ id, name }, typed, more = false, goal = 0) => {
    if (queued.current.has(id)) return
    const control = new AbortController()
    const { signal } = control
    queued.current.set(id, control)
    const say = (text) => !signal.aborted && setNow((old) => ({ ...old, [id]: text }))
    say('Starting')
    const work = async () => {
      if (signal.aborted) return
      try {
        const [all, saved] = await within(Promise.all([loadCities(), read(id)]), signal)
        if (!saved.connected) throw new Error('Connect SerpApi on the Rankings page first')
        let { research } = saved
        const keyword = typed || research.keyword || searchWords(name)
        const same = research.looked && research.keyword === keyword
        const done = allChecks(research).filter((item) => item.keyword === keyword).length
        const target = goal || (more ? done + RESEARCH_CITIES : RESEARCH_CITIES)
        const count = Math.max(0, target - done)
        const need = (same ? 0 : RESEARCH_SEARCHES - RESEARCH_CITIES) + count
        if (saved.left !== undefined && saved.left < need) throw new Error(`It needs ${need} searches and ${saved.left} are left this month`)
        await within(mark(id, 'running', { goal: target }), signal)
        if (!same) {
          say('Looking up keywords and interest by state')
          research = await within(ask(id, { action: 'look', keyword }), signal)
        }
        const rows = rankCities(all, { research, name })
        const homes = target > RESEARCH_CITIES ? newCities(rows, count) : firstCities(rows, count)
        for (const [index, { city, state }] of homes.entries()) {
          say(`Checking page one in ${city}, ${state} (${index + 1} of ${homes.length})`)
          await within(ask(id, { action: 'check', keyword, city, state }), signal)
        }
        await within(mark(id, 'done'), signal)
      } catch (error) {
        const problem = error.message.replace(/\.$/, '')
        // Also kept here, in case HQ can't be reached to save it.
        setJobs((old) => ({ ...old, [id]: { ...old[id], state: 'stopped', at: new Date().toISOString(), problem } }))
        mark(id, 'stopped', { problem }).catch(() => {})
      } finally {
        refresh()
        if (queued.current.get(id) === control) {
          queued.current.delete(id)
          setNow(({ [id]: gone, ...rest }) => rest)
        }
      }
    }
    line.current = line.current.then(work)
  }, [ask, mark, read, refresh])

  // Stops the running niche, so the next one starts, or takes a waiting one out of the line. Cities already checked stay saved.
  const stop = useCallback((id) => {
    const waits = [...queued.current.keys()].indexOf(id) > 0
    queued.current.get(id)?.abort()
    if (!waits) return
    queued.current.delete(id)
    setNow(({ [id]: gone, ...rest }) => rest)
  }, [])

  // Carries on with anything a closed tab left unfinished. Looks again later if it stopped only a moment ago.
  const names = useRef(niches)
  names.current = niches
  useEffect(() => {
    if (!live) return
    let timer
    let gone = false
    const pick = () => hqRequest('/api/campaign-research?jobs=1').then(({ jobs: saved }) => {
      if (gone) return
      setJobs(saved)
      const waits = []
      for (const [id, job] of Object.entries(saved)) {
        const niche = names.current.find((item) => item.id === id)
        if (!niche || job.state !== 'running' || queued.current.has(id)) continue
        const left = LEFT - (Date.now() - Date.parse(job.at))
        if (left < 0) start(niche, '', false, job.goal)
        else waits.push(left)
      }
      if (waits.length) timer = setTimeout(pick, Math.min(...waits) + 1000)
    }, () => {})
    pick()
    return () => { gone = true; clearTimeout(timer) }
  }, [live, start])

  const notices = useMemo(() => Object.entries(jobs).map(([id, job]) => researchNotice(niches.find((item) => item.id === id), job)).filter(Boolean).sort((a, b) => b.at.localeCompare(a.at)), [jobs, niches])
  const queue = useMemo(() => lineOf(now, niches), [now, niches])
  return <Ctx.Provider value={{ queue, credits, refresh, jobs, now, fresh, notices, read, ask, mark, start, stop }}>{children}</Ctx.Provider>
}
