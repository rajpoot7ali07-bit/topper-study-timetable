import { useEffect, useRef, useState } from 'react'

/**
 * Cyber theme only: a terminal that keeps typing over the live sky in the
 * hero, like a security operations console. Every line is decorative — a
 * made-up blue-team log on documentation-only addresses (RFC 5737), with no
 * real targets and no working commands. It pauses with ambient motion off or
 * when the system asks for reduced motion, and leaves the sky visible behind.
 */

const LINES = [
  ['cmd', 'root@topper:~$ ./soc-watch --interface eth0 --live'],
  ['ok', '[ OK ] packet capture started · 1,204 pkts/s'],
  ['info', '[scan] sweep 192.0.2.0/24 · 23 hosts up · 3 new services'],
  ['warn', '[ids ] ALERT port-scan pattern from 198.51.100.23 → quarantined'],
  ['ok', '[fw  ] DROP tcp 203.0.113.7:4444 → 10.0.0.12:22 (policy: deny)'],
  ['info', '[auth] 5 failed ssh logins · source blocked for 1h (fail2ban)'],
  ['cmd', 'root@topper:~$ hash-check --sha256 ./labs/infosec/*.pcap'],
  ['ok', '[hash] 12 files verified · 0 mismatches'],
  ['info', '[tls ] cert chain valid · TLS 1.3 · AES-256-GCM'],
  ['warn', '[siem] anomaly score 0.82 · user=lab-vm-03 · ticket #4471'],
  ['ok', '[edr ] process tree clean · 0 suspicious children'],
  ['cmd', 'root@topper:~$ cn-lab --topology star --ping-all'],
  ['ok', '[icmp] 8/8 nodes reachable · avg rtt 1.8 ms'],
  ['info', '[dns ] 1,932 queries · 4 sinkholed domains'],
  ['warn', '[waf ] blocked 17 malformed requests · rule 942100'],
  ['ok', '[patch] 0 critical CVEs open on study-net'],
  ['cmd', 'root@topper:~$ focus --block "Practical: Data Structures"'],
  ['ok', '[study] session armed · notifications muted · good luck'],
]

const MAX_LINES = 7
const TYPE_MS = 28
const PAUSE_MS = 650

function prefersReducedMotion() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch (error) {
    return false
  }
}

export default function CyberTerminal({ motion = true }) {
  const [done, setDone] = useState(() => LINES.slice(0, 4))
  const [typing, setTyping] = useState('')
  const indexRef = useRef(4)
  const still = !motion || prefersReducedMotion()

  useEffect(() => {
    if (still) {
      setDone(LINES.slice(0, MAX_LINES))
      setTyping('')
      return undefined
    }
    let cancelled = false
    let timer = 0
    let chars = 0

    const step = () => {
      if (cancelled) return
      const [kind, text] = LINES[indexRef.current % LINES.length]
      if (chars < text.length) {
        chars += 1 + (Math.random() < 0.3 ? 1 : 0)
        setTyping(text.slice(0, chars))
        timer = window.setTimeout(step, TYPE_MS)
        return
      }
      setDone((current) => [...current, [kind, text]].slice(-MAX_LINES))
      setTyping('')
      indexRef.current += 1
      chars = 0
      timer = window.setTimeout(step, PAUSE_MS)
    }

    timer = window.setTimeout(step, PAUSE_MS)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [still])

  const nextKind = LINES[indexRef.current % LINES.length][0]

  return (
    <div className="cyber-term" aria-hidden="true">
      <div className="cyber-term__bar">
        <i />
        <i />
        <i />
        <span>soc-watch · live</span>
      </div>
      <div className="cyber-term__body">
        {done.map(([kind, text], index) => (
          <p key={`${index}-${text}`} className={`cyber-term__line is-${kind}`}>
            {text}
          </p>
        ))}
        {!still && (
          <p className={`cyber-term__line is-${nextKind} is-typing`}>
            {typing}
            <b className="cyber-term__cursor" />
          </p>
        )}
      </div>
    </div>
  )
}
