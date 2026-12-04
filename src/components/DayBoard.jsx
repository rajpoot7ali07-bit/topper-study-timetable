import { memo } from 'react'
import ProgressRing from './ProgressRing.jsx'
import { DAILY_TARGET } from '../utils/progress.js'

/** Today's progress at a glance: the study-block ring and the streak panel. */
function DayBoard({ stats, streak }) {
  const left = Math.max(0, stats.total - stats.done)
  const flame = streak.todayMet
  const complete = stats.total > 0 && stats.done >= stats.total
  const idle = stats.total > 0 && stats.done === 0
  const targetBlocks = stats.total ? Math.max(1, Math.ceil(stats.total * DAILY_TARGET)) : 0

  return (
    <div className="day-board">
      <section
        className={`panel board-card board-ring${complete ? ' is-complete' : ''}${
          idle ? ' is-idle' : ''
        }`}
        aria-label="Daily study progress"
      >
        <ProgressRing done={stats.done} total={stats.total} pct={stats.pct} />
        <div className="board-copy">
          <p className="board-kicker">Daily progress</p>
          <p className="board-title">
            {stats.done} of {stats.total} study blocks
          </p>
          <p className="board-note">
            {stats.total === 0
              ? 'No study blocks planned for today'
              : complete
                ? 'Every study block complete — outstanding.'
                : idle
                  ? 'No blocks marked yet — start with one.'
                  : `${left} block${left === 1 ? '' : 's'} still to go`}
          </p>
          {complete && (
            <p className="sr-only" role="status">
              Daily study target complete.
            </p>
          )}
        </div>
      </section>

      <section
        className={`panel board-card board-streak${flame ? ' is-hot' : ''}`}
        aria-label="Study streak"
      >
        <span className="streak-flame" aria-hidden="true">
          🔥
        </span>
        <div className="board-copy">
          <p className="board-kicker">Study streak</p>
          <p className="board-value">
            <strong>{streak.current}</strong> day{streak.current === 1 ? '' : 's'}
          </p>
          <p className="board-note">
            Best {streak.best} · daily target{' '}
            {targetBlocks
              ? `${Math.min(stats.done, targetBlocks)}/${targetBlocks} blocks (${Math.round(DAILY_TARGET * 100)}% of ${stats.total})`
              : '— blocks'}
            {flame ? ' ✓' : ''}
          </p>
        </div>
      </section>
    </div>
  )
}

export default memo(DayBoard)
