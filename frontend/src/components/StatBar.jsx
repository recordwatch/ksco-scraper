// The in-custody count and last scrape time, as the lede sentence under the
// masthead (same place Mason's roster page puts its lede).
import { showStamp } from '../dates'

export default function StatBar({ status }) {
  return (
    <p className="serif">
      {status.inCustody} people in custody now.
      <span className="lede-sub">Last updated {showStamp(status.lastUpdated)}</span>
    </p>
  )
}
