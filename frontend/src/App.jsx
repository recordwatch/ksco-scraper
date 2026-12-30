import { useState, useEffect } from 'react'
import { HashRouter, Routes, Route } from 'react-router-dom'
import Header from './components/Header'
import ContactFooter from './components/ContactFooter'
import StatBar from './components/StatBar'
import BookingCard from './components/BookingCard'
import HistoryLog from './components/HistoryLog'
import Stats from './components/Stats'
import DeepStats from './components/DeepStats'
import { newestFirst, parseDate, stampDay } from './dates'

function InCustodyPage() {
  const [log, setLog] = useState([])
  const [status, setStatus] = useState(null)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      fetch('./data/change_log.json').then(r => r.json()),
      fetch('./data/status.json').then(r => r.json())
    ]).then(([logData, statusData]) => {
      // Filter in-custody and sort by firstSeen descending (newest first)
      const inCustody = logData
        .filter(e => e.status === 'in_custody')
        .sort((a, b) => newestFirst(a.firstSeen, b.firstSeen))
      setLog(inCustody)
      setStatus(statusData)
      setLoading(false)
    })
  }, [])

  const filtered = log.filter(entry =>
    entry.name.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="app">
      <Header />
      <section className="lede" aria-label="Roster">
        {status && <StatBar status={status} />}
        <label className="sr-only" htmlFor="name-search">Search by name</label>
        <input
          id="name-search"
          type="search"
          placeholder="Search by name"
          autoComplete="off"
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="search-input"
        />
      </section>
      {loading ? (
        <div className="loading">Loading records...</div>
      ) : (
        <BookingLog entries={filtered} grouped showCount={search.trim() !== ''} />
      )}
    </div>
  )
}

function ReleasedPage() {
  const [log, setLog] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('./data/change_log.json').then(r => r.json()).then(logData => {
      // Filter released and sort by releasedAt descending (newest first)
      const released = logData
        .filter(e => e.status === 'released')
        .sort((a, b) => newestFirst(a.releasedAt, b.releasedAt))
      setLog(released)
      setLoading(false)
    })
  }, [])

  const filtered = log.filter(entry =>
    entry.name.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="app">
      <Header />
      <section className="lede" aria-label="Search">
        <label className="sr-only" htmlFor="name-search">Search by name</label>
        <input
          id="name-search"
          type="search"
          placeholder="Search by name"
          autoComplete="off"
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="search-input"
        />
      </section>
      {loading ? (
        <div className="loading">Loading records...</div>
      ) : (
        <BookingLog entries={filtered} grouped groupBy="releasedAt" />
      )}
    </div>
  )
}

function HistoryPage() {
  const [log, setLog] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('./data/change_log.json').then(r => r.json()).then(logData => {
      setLog(logData)
      setLoading(false)
    })
  }, [])

  return (
    <div className="app">
      <Header />
      <section className="lede" aria-label="History">
        <p className="serif">
          Booked and Released Log
          <span className="lede-sub">Record of all Bookings and Releases, with newest first</span>
        </p>
        <label className="sr-only" htmlFor="name-search">Search by name</label>
        <input
          id="name-search"
          type="search"
          placeholder="Search by name"
          autoComplete="off"
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="search-input"
        />
      </section>
      {loading ? (
        <div className="loading">Loading records...</div>
      ) : (
        <HistoryLog entries={log} search={search} />
      )}
    </div>
  )
}

function StatsPage() {
  return (
    <div className="app">
      <Header />
      <Stats />
    </div>
  )
}

function getDateLabel(entry, field = 'firstSeen') {
  const raw = entry[field] || entry.firstSeen || entry.bookingDate || ''
  return stampDay(raw)
}

// "12/09/2026" -> "Wednesday, December 9" (year added when it isn't this
// year), as Mason's roster heads each day. Unparseable values show as stored.
function dayHeading(date) {
  const d = parseDate(date)
  if (!d) return date || 'Date unknown'
  const opts = { weekday: 'long', month: 'long', day: 'numeric' }
  if (d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric'
  return d.toLocaleDateString('en-US', opts)
}

function BookingLog({ entries, grouped = false, groupBy = 'firstSeen', showCount = true }) {
  if (entries.length === 0) {
    return <div className="empty">No records match your search.</div>
  }

  if (!grouped) {
    return (
      <div className="log">
        {showCount && <div className="log-count">{entries.length} record{entries.length !== 1 ? 's' : ''}</div>}
        {entries.map(entry => (
          <BookingCard key={entry.bookingNumber} entry={entry} />
        ))}
      </div>
    )
  }

  // Group entries by date
  const groups = []
  const seen = {}
  for (const entry of entries) {
    const date = getDateLabel(entry, groupBy)
    if (!seen[date]) {
      seen[date] = []
      groups.push({ date, entries: seen[date] })
    }
    seen[date].push(entry)
  }

  return (
    <div className="log">
      {showCount && <div className="log-count">{entries.length} record{entries.length !== 1 ? 's' : ''}</div>}
      {groups.map(({ date, entries: group }) => (
        <div key={date}>
          <h2 className="date-label serif">{dayHeading(date)}</h2>
          {group.map(entry => (
            <BookingCard key={entry.bookingNumber} entry={entry} />
          ))}
        </div>
      ))}
    </div>
  )
}

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<InCustodyPage />} />
        <Route path="/released" element={<ReleasedPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/stats" element={<StatsPage />} />
        <Route path="/deepstats" element={<div className="app"><Header /><DeepStats /></div>} />
      </Routes>
      <ContactFooter />
    </HashRouter>
  )
}
