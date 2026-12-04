const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

/**
 * The hero's weather line. It only ever prints values the weather service
 * returned — never a temperature for a simulated or unavailable sky — and says
 * when the reading may be outdated or is only a preview.
 */
export default function WeatherChip({ status, conditions, fetchedAt, location }) {
  if (status === 'disabled') {
    return <span className="chip chip-weather is-off">Live weather off</span>
  }
  if (status === 'no-location') {
    return <span className="chip chip-weather is-off">Set a weather location</span>
  }
  if (status === 'loading' || status === 'idle') {
    return <span className="chip chip-weather is-off">Reading local weather…</span>
  }
  if (!conditions) {
    return (
      <span className="chip chip-weather is-off" title="The weather request failed; the sky follows local time and the sun and moon.">
        Weather unavailable · astronomical sky
      </span>
    )
  }

  const simulated = status === 'simulated' || conditions.simulated
  const stale = status === 'stale'
  const temperature = Number.isFinite(conditions.temperature) ? Math.round(conditions.temperature) : null
  const note = simulated ? 'preview' : stale ? 'may be outdated' : null

  const title = simulated
    ? 'Simulated sky preview — not current local weather'
    : [
        `Live conditions${location?.name ? ` · ${location.name}` : ''}`,
        fetchedAt ? `updated ${timeFormat.format(new Date(fetchedAt))}` : null,
      ]
        .filter(Boolean)
        .join(' · ')

  return (
    <span
      className={`chip chip-weather${simulated ? ' is-sim' : ''}${stale ? ' is-stale' : ''}`}
      title={title}
    >
      <span className="chip-weather-dot" aria-hidden="true" />
      {conditions.label}
      {temperature === null ? '' : ` · ${temperature}°C`}
      {note ? <small> · {note}</small> : null}
    </span>
  )
}
