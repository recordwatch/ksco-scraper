import { useState } from 'react'
import { parseDate, prettyStamp, stampDay } from '../dates'
import { displayName } from '../names'

function formatHeight(raw) {
  if (!raw) return 'N/A'
  const str = String(raw)
  if (str.length === 3) return `${str[0]}'${str.slice(1)}"`
  if (str.length === 4) return `${str.slice(0,2)}'${str.slice(2)}"`
  return raw
}

function formatMoney(n) {
  if (n == null) return 'N/A'
  return '$' + Number(n).toLocaleString('en-US')
}

const CLEARANCE_LABELS = {
  POST: 'Bail Posted',
  RF:   'Released — No Bail',
  PR:   'Personal Recognizance',
  TIME: 'Time Served',
  TRANS:'Transferred',
  NOBD: 'No Bond Required',
}

function formatClearance(code) {
  if (!code) return null
  return CLEARANCE_LABELS[code.toUpperCase()] || code
}

function formatRace(code) {
  const map = { W: 'White', B: 'Black', H: 'Hispanic', A: 'Asian', I: 'Native American', U: 'Unknown' }
  return map[code] || code || 'N/A'
}

function calcTimeHeld(start, end) {
  const s = parseDate(start)
  const e = parseDate(end)
  if (!s || !e) return null
  const ms = e - s
  if (ms <= 0) return null
  const totalMins = Math.floor(ms / 60000)
  const days  = Math.floor(totalMins / 1440)
  const hours = Math.floor((totalMins % 1440) / 60)
  const mins  = totalMins % 60
  if (days > 0)  return `${days}d ${hours}h ${mins}m`
  if (hours > 0) return `${hours}h ${mins}m`
  return `${mins}m`
}

// One person as a ruled row that opens to show details, as on Mason's roster
// page. Same fields as before; only the layout changed.
export default function BookingCard({ entry }) {
  // The details are only built once a row is opened: the Released page has
  // thousands of rows, and building them all up front is slow on phones.
  const [open, setOpen] = useState(false)
  const isReleased = entry.status === 'released'
  const timeHeld = isReleased ? calcTimeHeld(entry.firstSeen, entry.releasedAt) : null
  const booked = prettyStamp(entry.bookingDate || entry.firstSeen)

  const description = [
    ['Age', entry.age || 'N/A'],
    ['Sex', entry.sex || 'N/A'],
    ['Race', formatRace(entry.race)],
    ['Height', formatHeight(entry.height)],
    ['Weight', entry.weight ? `${entry.weight} lbs` : 'N/A'],
    ['Hair', entry.hair || 'N/A'],
    ['Eyes', entry.eyes || 'N/A'],
  ]

  return (
    <details className="inmate-row" onToggle={e => setOpen(e.currentTarget.open)}>
      <summary>
        <span className="inmate-name">{displayName(entry.name)}</span>
        <span className="inmate-meta">
          {timeHeld && <span className="inmate-held">Held {timeHeld}</span>}
          <span className="inmate-time">Booked {booked}</span>
          <span className={`tag ${isReleased ? 'tag-released' : 'tag-custody'}`}>
            {isReleased ? 'Released' : 'In Custody'}
          </span>
        </span>
        <svg className="chevron" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6"/></svg>
      </summary>

      {open && <div className="inmate-details">
        <div className="detail-row">
          <span className="detail-label">Booking</span>
          <span className="detail-value">#{entry.bookingNumber}</span>
        </div>
        {isReleased && entry.releasedAt && (
          <div className="detail-row">
            <span className="detail-label">Released</span>
            <span className="detail-value">
              {prettyStamp(entry.releasedAt)}{timeHeld && <span className="inmate-held"> · Time held: {timeHeld}</span>}
            </span>
          </div>
        )}
        {isReleased && entry.docCheck?.result === 'match' && entry.docCheck.match && (
          <div className="detail-row">
            <span className="detail-label">Possible DOC match</span>
            <span className="detail-value">
              Same name and age in state prison intake ({entry.docCheck.match.location},
              DOC #{entry.docCheck.match.docNumber}) as of {stampDay(entry.docCheck.checkedAt)}.
              Not confirmed to be the same person.
            </span>
          </div>
        )}
        {entry.schedRelease && !isReleased && (
          <div className="detail-row">
            <span className="detail-label">Scheduled release</span>
            <span className="detail-value">{entry.schedRelease}</span>
          </div>
        )}

        <dl className="detail-grid">
          {description.map(([label, value]) => (
            <div key={label}>
              <dt className="detail-label">{label}</dt>
              <dd className="detail-value">{value}</dd>
            </div>
          ))}
        </dl>

        {entry.charges && entry.charges.length > 0 && (
          <div className="charges">
            <h4 className="detail-label">Charges ({entry.charges.length})</h4>
            {entry.charges.map((c, i) => (
              <div key={i} className="charge-row">
                <div className="charge-violation">
                  {c.violation}
                  {c.addDesc && <span className="charge-add-desc"> — {c.addDesc}</span>}
                  {c.cleared && <span className="charge-cleared"> ✓ Cleared</span>}
                </div>
                {c.clearance && (
                  <div className="charge-sub">Release: {formatClearance(c.clearance)}</div>
                )}
                {(c.bondAmount > 0 || c.cashAmount > 0) && (
                  <div className="charge-sub">
                    Bond: {formatMoney(c.bondAmount)} · Cash: {formatMoney(c.cashAmount)}
                  </div>
                )}
                {c.nextCourtDate && (
                  <div className="charge-sub">Next court: {c.nextCourtDate}</div>
                )}
                {c.arrestAgency && (
                  <div className="charge-sub">Arrested by: {c.arrestAgency}</div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>}
    </details>
  )
}
