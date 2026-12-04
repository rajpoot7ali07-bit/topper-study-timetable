import { formatDateShort, formatWeekRange } from '../utils/academic.js'

/** Week switcher that sits above the day tabs: any week, not just this one. */
export default function WeekBar({
  weekStart,
  weekNumber,
  totalWeeks,
  semesterName,
  isCurrent,
  onPrev,
  onNext,
  onToday,
  onPlanner,
  onJump,
}) {
  return (
    <div className="weekbar">
      <div className="weekbar-main">
        <button type="button" className="btn btn-icon weekbar-arrow" onClick={onPrev} aria-label="Previous week">
          ←
        </button>
        <div className="weekbar-label">
          <p className="weekbar-kicker">
            {semesterName} · Week {weekNumber} of {totalWeeks}
            {isCurrent ? ' · this week' : ''}
          </p>
          <p className="weekbar-dates">{formatWeekRange(weekStart)}</p>
        </div>
        <button type="button" className="btn btn-icon weekbar-arrow" onClick={onNext} aria-label="Next week">
          →
        </button>
      </div>
      <div className="weekbar-actions">
        <label className="weekbar-jump">
          <span>Any week</span>
          <input
            type="date"
            value={weekStart}
            onChange={(event) => {
              if (event.target.value) onJump(event.target.value)
            }}
            aria-label="Jump to any week"
          />
        </label>
        <button type="button" className="btn btn-ghost" onClick={onToday} disabled={isCurrent}>
          This week
        </button>
        <button type="button" className="btn" onClick={onPlanner}>
          🗓 Planner
        </button>
      </div>
    </div>
  )
}
