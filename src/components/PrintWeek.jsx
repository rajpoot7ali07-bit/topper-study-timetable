import { academicBadges, formatDateShort, formatWeekRange } from '../utils/academic.js'

// Printers have no safe emoji font, so those glyphs come out as blank boxes.
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu

function plain(text) {
  return String(text).replace(EMOJI, '').replace(/\s+/g, ' ').trim()
}

const typeLabel = (type) =>
  type === 'class' ? 'Class' : type === 'night' ? 'Night' : type === 'study' ? 'Study' : type === 'sleep' ? 'Sleep' : 'Rest'

/**
 * Screen-only app; this sheet is what the print / PDF button produces. It now
 * prints the selected planner week (dates, one-off changes, holidays) instead
 * of a fixed 7-day template.
 */
export default function PrintWeek({
  days = [],
  weekStart,
  weekNumber = 1,
  totalWeeks = 16,
  semesterName = 'Semester',
}) {
  const badgesFor = (day) => academicBadges(day.meta).map((badge) => plain(badge.label))

  return (
    <section className="print-week">
      <header className="print-head">
        <h2>Topper Study Timetable</h2>
        <p>
          {semesterName} · Week {weekNumber} of {totalWeeks} ·{' '}
          {weekStart ? formatWeekRange(weekStart) : ''} · printed {new Date().toLocaleDateString()}
        </p>
      </header>
      <div className="print-grid">
        {days.map((day) => {
          const badges = badgesFor(day)
          return (
            <article key={day.dateKey || day.key} className="print-day">
              <div className="print-day-head">
                <h3>
                  {day.title}
                  {day.owl ? ' · night owl' : ''}
                  {day.dateKey ? ` · ${plain(formatDateShort(day.dateKey))}` : ''}
                </h3>
                <p className="print-total">{plain(day.total)}</p>
              </div>
              {badges.length > 0 && <p className="print-badges">{badges.join(' · ')}</p>}
              <ol>
                {(day.slots || []).map((slot, index) => (
                  <li
                    key={`${day.dateKey || day.key}-${slot.id || index}`}
                    className={`print-slot print-${slot.type}`}
                  >
                    <span className="print-time">{plain(slot.time)}</span>
                    <span>
                      {plain(slot.label)}
                      {slot.type === 'rest' ? ` (${typeLabel(slot.type)})` : ''}
                    </span>
                  </li>
                ))}
              </ol>
            </article>
          )
        })}
      </div>
    </section>
  )
}
