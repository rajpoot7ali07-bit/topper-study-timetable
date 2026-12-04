import { useNow } from '../hooks/useNow.js'
import { quoteFor } from '../utils/quotes.js'

const dateFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
})
const timeFormat = new Intl.DateTimeFormat(undefined, {
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
})

function moodFor(hour) {
  if (hour >= 5 && hour < 12) {
    return {
      label: 'Good Morning',
      emoji: '☀️',
      message: 'Start with one honest block — momentum does the rest.',
    }
  }
  if (hour >= 12 && hour < 17) {
    return {
      label: 'Good Afternoon',
      emoji: '🌤️',
      message: 'Small, steady reps beat one heroic sprint.',
    }
  }
  if (hour >= 17 && hour < 21) {
    return {
      label: 'Good Evening',
      emoji: '🌅',
      message: 'Finish today’s plan, then let the evening be yours.',
    }
  }
  return {
    label: 'Good Night',
    emoji: '🌙',
    message: 'Late-night focus counts — so does shutting down on time.',
  }
}

/** The hero's living header: greeting, date, a ticking local clock and a nudge. */
export default function HeroStatus() {
  const now = useNow(1000)
  const mood = moodFor(now.getHours())
  const quote = quoteFor(now)

  return (
    <div className="hero-now">
      <p className="hero-greeting">
        {mood.label}{' '}
        <span className="hero-greeting-emoji" aria-hidden="true">
          {mood.emoji}
        </span>
      </p>
      <p className="hero-when">
        <span className="hero-date">{dateFormat.format(now)}</span>
        <span className="hero-sep" aria-hidden="true">
          ·
        </span>
        <time className="hero-clock" dateTime={now.toISOString()} aria-label="Local time">
          {timeFormat.format(now)}
        </time>
      </p>
      <figure className="hero-quote" key={quote.index}>
        <span className={`hero-quote__tag is-${quote.kind}`}>{quote.label}</span>
        <blockquote>“{quote.text}”</blockquote>
        <figcaption className="sr-only">New quote in {quote.minutesLeft} minutes</figcaption>
      </figure>
    </div>
  )
}
