import { useEffect, useRef, useState } from 'react'

/**
 * Header scenes for the Cyber and Coding themes. In these two themes the hero
 * shows only its own scene instead of the weather sky. Both are decorative,
 * pause with ambient motion off or reduced motion, and stop drawing while the
 * tab is hidden.
 */

function useStill(motion) {
  const [reduced] = useState(() => {
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches
    } catch (error) {
      return false
    }
  })
  return !motion || reduced
}

/* ---------------- Cyber: code rain + terminal ---------------- */

const RAIN_GLYPHS = '01アイウエオカキクケコサシスセソ<>/{}[]#$%&*+=ABCDEF0123456789'

function CodeRain({ still }) {
  const ref = useRef(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return undefined
    const ctx = canvas.getContext('2d')
    let raf = 0
    let last = 0
    let drops = []
    let size = 14

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const ratio = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = Math.max(1, Math.floor(rect.width * ratio))
      canvas.height = Math.max(1, Math.floor(rect.height * ratio))
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      size = rect.width < 500 ? 12 : 14
      const columns = Math.ceil(rect.width / size)
      drops = Array.from({ length: columns }, () => Math.random() * -40)
      ctx.fillStyle = '#020806'
      ctx.fillRect(0, 0, rect.width, rect.height)
    }

    const draw = (time) => {
      const rect = canvas.getBoundingClientRect()
      if (time - last > 55) {
        last = time
        ctx.fillStyle = 'rgba(2, 8, 6, 0.16)'
        ctx.fillRect(0, 0, rect.width, rect.height)
        ctx.font = `${size}px 'JetBrains Mono', ui-monospace, monospace`
        drops.forEach((y, index) => {
          const glyph = RAIN_GLYPHS[Math.floor(Math.random() * RAIN_GLYPHS.length)]
          const x = index * size
          const lead = Math.random() > 0.975
          ctx.fillStyle = lead ? '#d8fff0' : `rgba(61, 252, 176, ${0.35 + Math.random() * 0.45})`
          ctx.fillText(glyph, x, y * size)
          if (y * size > rect.height && Math.random() > 0.965) drops[index] = Math.random() * -20
          else drops[index] = y + 1
        })
      }
      raf = window.requestAnimationFrame(draw)
    }

    const paintStill = () => {
      const rect = canvas.getBoundingClientRect()
      ctx.font = `${size}px 'JetBrains Mono', ui-monospace, monospace`
      for (let x = 0; x < rect.width; x += size) {
        const length = 4 + Math.floor(Math.random() * 10)
        const top = Math.random() * rect.height
        for (let k = 0; k < length; k += 1) {
          ctx.fillStyle = `rgba(61, 252, 176, ${0.08 + (k / length) * 0.4})`
          ctx.fillText(RAIN_GLYPHS[Math.floor(Math.random() * RAIN_GLYPHS.length)], x, top + k * size)
        }
      }
    }

    resize()
    if (still) paintStill()
    else raf = window.requestAnimationFrame(draw)
    const onResize = () => {
      resize()
      if (still) paintStill()
    }
    const onVisibility = () => {
      if (still) return
      if (document.hidden) window.cancelAnimationFrame(raf)
      else raf = window.requestAnimationFrame(draw)
    }
    window.addEventListener('resize', onResize)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [still])

  return <canvas ref={ref} className="scene-rain" aria-hidden="true" />
}

export function CyberScene({ motion = true }) {
  const still = useStill(motion)
  return (
    <div className={`hero-scene hero-scene--cyber${still ? ' is-still' : ''}`} aria-hidden="true">
      <CodeRain still={still} />
      <span className="scene-scan" />
      <span className="scene-shade" />
      <div className="scene-status">
        <span>
          <i className="is-ok" /> firewall · active
        </span>
        <span>
          <i className="is-ok" /> ids · watching
        </span>
        <span>
          <i className="is-warn" /> threats blocked · 1,284
        </span>
        <span>
          <i className="is-ok" /> vpn · encrypted
        </span>
      </div>
    </div>
  )
}

/* ---------------- Coding & Maths: editor + formulas ---------------- */

const SNIPPETS = [
  [
    '// binary search · O(log n)',
    'int search(vector<int>& a, int x) {',
    '  int lo = 0, hi = a.size() - 1;',
    '  while (lo <= hi) {',
    '    int mid = lo + (hi - lo) / 2;',
    '    if (a[mid] == x) return mid;',
    '    if (a[mid] < x) lo = mid + 1;',
    '    else hi = mid - 1;',
    '  }',
    '  return -1;',
    '}',
  ],
  [
    '// BFS on a graph · O(V + E)',
    'void bfs(int s, vector<vector<int>>& g) {',
    '  queue<int> q; vector<bool> seen(g.size());',
    '  q.push(s); seen[s] = true;',
    '  while (!q.empty()) {',
    '    int u = q.front(); q.pop();',
    '    for (int v : g[u])',
    '      if (!seen[v]) { seen[v] = true; q.push(v); }',
    '  }',
    '}',
  ],
  [
    '// sum 1..n = n(n + 1) / 2 · O(1)',
    'long long sumTo(long long n) {',
    '  return n * (n + 1) / 2;',
    '}',
    '',
    '// mean and variance of samples',
    'double mean = accumulate(x.begin(), x.end(), 0.0) / n;',
    'double var = 0;',
    'for (double v : x) var += (v - mean) * (v - mean);',
    'var /= n;   // Var(X) = E[(X - mu)^2]',
  ],
  [
    '// stack: balanced brackets · O(n)',
    'bool balanced(const string& s) {',
    '  stack<char> st;',
    '  for (char c : s) {',
    '    if (c == \'(\') st.push(c);',
    '    else if (c == \')\') {',
    '      if (st.empty()) return false;',
    '      st.pop();',
    '    }',
    '  }',
    '  return st.empty();',
    '}',
  ],
]

const KEYWORDS = new Set(['int', 'void', 'bool', 'char', 'double', 'long', 'return', 'if', 'else', 'while', 'for', 'const', 'auto', 'true', 'false'])
const TYPES = new Set(['vector', 'queue', 'stack', 'string'])

/** A tiny highlighter: comments, strings, numbers, keywords and types. */
function tokens(line) {
  const comment = line.indexOf('//')
  const code = comment >= 0 ? line.slice(0, comment) : line
  const out = []
  const parts = code.split(/(\b\w+\b|'[^']*'|"[^"]*")/)
  parts.forEach((part, index) => {
    if (!part) return
    let kind = 'plain'
    if (/^'.*'$|^".*"$/.test(part)) kind = 'str'
    else if (/^\d+$/.test(part)) kind = 'num'
    else if (KEYWORDS.has(part)) kind = 'kw'
    else if (TYPES.has(part)) kind = 'type'
    else if (/^\w+$/.test(part) && /^\s*\(/.test(parts[index + 1] || '')) kind = 'fn'
    out.push([kind, part])
  })
  if (comment >= 0) out.push(['cmt', line.slice(comment)])
  return out
}

const MAX_LINES = 10

function CodeEditor({ still }) {
  const [snippet, setSnippet] = useState(0)
  const [lines, setLines] = useState(() => (still ? SNIPPETS[0].slice(0, MAX_LINES) : []))
  const [typing, setTyping] = useState('')

  useEffect(() => {
    if (still) {
      setLines(SNIPPETS[0].slice(0, MAX_LINES))
      setTyping('')
      return undefined
    }
    let cancelled = false
    let timer = 0
    let s = 0
    // open on a half-written file so the panel never starts empty
    let l = 5
    let c = 0
    setLines(SNIPPETS[0].slice(0, 5))

    const step = () => {
      if (cancelled) return
      const source = SNIPPETS[s]
      const text = source[l]
      if (c < text.length) {
        c += 1 + (Math.random() < 0.25 ? 1 : 0)
        setTyping(text.slice(0, c))
        timer = window.setTimeout(step, 34)
        return
      }
      setLines((current) => [...current, text].slice(-MAX_LINES))
      setTyping('')
      l += 1
      c = 0
      if (l >= source.length) {
        // pause on the finished function, then start the next file
        s = (s + 1) % SNIPPETS.length
        l = 0
        timer = window.setTimeout(() => {
          if (cancelled) return
          setSnippet(s)
          setLines([])
          step()
        }, 2600)
        return
      }
      timer = window.setTimeout(step, 180)
    }

    timer = window.setTimeout(step, 300)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [still])

  const files = ['search.cpp', 'graph.cpp', 'maths.cpp', 'stack.cpp']
  const shown = still ? lines : [...lines, typing]

  return (
    <div className="code-editor">
      <div className="code-editor__bar">
        <i />
        <i />
        <i />
        <span className="code-editor__tab">{files[snippet % files.length]}</span>
        <span className="code-editor__status">C++17 · compiled ✓</span>
      </div>
      <div className="code-editor__body">
        {shown.map((line, index) => (
          <p key={`${snippet}-${index}`} className="code-line">
            <span className="code-line__no">{index + 1}</span>
            <span className="code-line__text">
              {tokens(line).map(([kind, text], k) => (
                <span key={k} className={`tok-${kind}`}>
                  {text}
                </span>
              ))}
              {!still && index === shown.length - 1 && <b className="code-cursor" />}
            </span>
          </p>
        ))}
      </div>
    </div>
  )
}

const CODE_TOKENS = [
  '#include <bits/stdc++.h>',
  'for (int i = 0; i < n; i++)',
  'git commit -m "fix"',
  'O(n log n)',
  'vector<int> dp(n + 1);',
  '{ }',
  'while (lo <= hi)',
  'return 0;',
  'class Node { };',
  '=> push()',
  'nullptr',
  'std::sort(a.begin(), a.end());',
]

export function CodingScene({ motion = true }) {
  const still = useStill(motion)
  return (
    <div className={`hero-scene hero-scene--coding${still ? ' is-still' : ''}`} aria-hidden="true">
      <span className="scene-grid" />
      <div className="scene-formulas">
        {CODE_TOKENS.map((token, index) => (
          <span key={token} style={{ '--i': index }}>
            {token}
          </span>
        ))}
      </div>
      <span className="scene-shade" />
    </div>
  )
}

/** The editor panel sits in the hero like the cyber terminal does. */
export function CodingPanel({ motion = true }) {
  const still = useStill(motion)
  return (
    <div className="code-panel" aria-hidden="true">
      <CodeEditor still={still} />
    </div>
  )
}

/* ---------------- Maths: chalkboard + live graph ---------------- */

const CHALK = [
  'a² + b² = c²',
  '∫₀¹ x² dx = 1/3',
  'e^(iπ) + 1 = 0',
  'd/dx sin x = cos x',
  'Σ 1/2ⁿ = 1',
  'lim x→0 sin x / x = 1',
  'P(A|B) = P(B|A)P(A) / P(B)',
  'x = (−b ± √(b² − 4ac)) / 2a',
  'nCr = n! / r!(n − r)!',
  'μ = Σx / n',
  'σ² = E[(X − μ)²]',
  'log₂ 1024 = 10',
]

const CURVES = [
  { label: 'y = sin x', f: (x) => Math.sin(x) },
  { label: 'y = x² / 4 − 1', f: (x) => (x * x) / 4 - 1 },
  { label: 'y = e^(−x²)', f: (x) => Math.exp(-x * x) * 1.6 - 0.4 },
  { label: 'y = cos 2x / 2', f: (x) => Math.cos(2 * x) / 2 },
  { label: 'y = x³ / 8', f: (x) => (x * x * x) / 8 },
]

/** Graph box: x in [-π, π], y in [-1.8, 1.8]. */
function curvePath(f) {
  const W = 300
  const H = 150
  const points = []
  for (let k = 0; k <= 120; k += 1) {
    const x = -Math.PI + (k / 120) * 2 * Math.PI
    const y = Math.max(-1.8, Math.min(1.8, f(x)))
    points.push(`${((k / 120) * W).toFixed(1)},${(H / 2 - (y / 1.8) * (H / 2)).toFixed(1)}`)
  }
  return `M${points.join(' L')}`
}

export function MathsScene({ motion = true }) {
  const still = useStill(motion)
  return (
    <div className={`hero-scene hero-scene--maths${still ? ' is-still' : ''}`} aria-hidden="true">
      <span className="chalk-dust" />
      <svg className="chalk-geometry" viewBox="0 0 1200 300" preserveAspectRatio="xMidYMid slice">
        <circle cx="140" cy="230" r="70" />
        <line x1="140" y1="230" x2="196" y2="188" />
        <text x="172" y="204">r</text>
        <path d="M980 270 L1120 270 L1120 160 Z" />
        <path d="M1104 270 L1104 254 L1120 254" />
        <text x="1040" y="292">a</text>
        <text x="1128" y="220">b</text>
        <path d="M520 290 A 60 60 0 0 1 640 290" />
        <line x1="580" y1="290" x2="622" y2="250" />
      </svg>
      <div className="scene-chalk">
        {CHALK.map((line, index) => (
          <span key={line} style={{ '--i': index }}>
            {line}
          </span>
        ))}
      </div>
      <span className="scene-shade" />
    </div>
  )
}

export function MathsPanel({ motion = true }) {
  const still = useStill(motion)
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (still) return undefined
    const timer = window.setInterval(() => setIndex((value) => (value + 1) % CURVES.length), 6000)
    return () => window.clearInterval(timer)
  }, [still])

  const curve = CURVES[index]
  return (
    <div className="maths-panel" aria-hidden="true">
      <div className="maths-board">
        <div className="maths-board__bar">
          <span>graph</span>
          <b>{curve.label}</b>
        </div>
        <svg className="maths-graph" viewBox="-12 -10 324 170">
          {[-2, -1, 1, 2].map((t) => (
            <line key={`v${t}`} className="grid" x1={150 + t * 47.7} y1="0" x2={150 + t * 47.7} y2="150" />
          ))}
          {[-1, 1].map((t) => (
            <line key={`h${t}`} className="grid" x1="0" y1={75 - t * 41.7} x2="300" y2={75 - t * 41.7} />
          ))}
          <line className="axis" x1="0" y1="75" x2="300" y2="75" />
          <line className="axis" x1="150" y1="0" x2="150" y2="150" />
          <text x="292" y="70">x</text>
          <text x="156" y="8">y</text>
          <text x="2" y="88">−π</text>
          <text x="284" y="88">π</text>
          <path key={index} className={`curve${still ? '' : ' is-drawing'}`} d={curvePath(curve.f)} pathLength="1" />
        </svg>
      </div>
    </div>
  )
}

/* ---------------- Computer Networks: live topology + OSI stack ---------------- */

// node positions in a 1200 x 300 box (RFC 5737 documentation addresses only)
const NODES = {
  net: { x: 600, y: 46, label: 'Internet', kind: 'cloud' },
  r1: { x: 430, y: 128, label: 'R1', kind: 'router' },
  r2: { x: 770, y: 128, label: 'R2', kind: 'router' },
  fw: { x: 600, y: 128, label: 'FW', kind: 'firewall' },
  s1: { x: 250, y: 210, label: 'SW1', kind: 'switch' },
  s2: { x: 950, y: 210, label: 'SW2', kind: 'switch' },
  pc1: { x: 90, y: 268, label: '192.0.2.10', kind: 'pc' },
  pc2: { x: 250, y: 276, label: '192.0.2.11', kind: 'pc' },
  pc3: { x: 410, y: 268, label: '192.0.2.12', kind: 'pc' },
  srv: { x: 820, y: 268, label: 'DNS', kind: 'server' },
  web: { x: 1080, y: 268, label: 'Web', kind: 'server' },
}
const LINKS = [
  ['net', 'fw'], ['fw', 'r1'], ['fw', 'r2'], ['r1', 's1'], ['r2', 's2'],
  ['s1', 'pc1'], ['s1', 'pc2'], ['s1', 'pc3'], ['s2', 'srv'], ['s2', 'web'], ['r1', 'r2'],
]
// packets travel along these routes
const ROUTES = [
  ['pc1', 's1', 'r1', 'fw', 'r2', 's2', 'web'],
  ['pc3', 's1', 'r1', 'r2', 's2', 'srv'],
  ['web', 's2', 'r2', 'fw', 'net'],
  ['pc2', 's1', 'r1', 'fw', 'net'],
  ['srv', 's2', 'r2', 'r1', 's1', 'pc1'],
]
const routePath = (route) => route.map((id, i) => `${i ? 'L' : 'M'}${NODES[id].x} ${NODES[id].y}`).join(' ')

function NodeIcon({ node }) {
  const { x, y, kind } = node
  if (kind === 'router') return <g className="net-node is-router"><circle cx={x} cy={y} r="17" /><path d={`M${x - 9} ${y}h18M${x} ${y - 9}v18`} /></g>
  if (kind === 'switch') return <g className="net-node is-switch"><rect x={x - 22} y={y - 11} width="44" height="22" rx="5" /><path d={`M${x - 12} ${y - 3}h24M${x - 12} ${y + 4}h24`} /></g>
  if (kind === 'firewall') return <g className="net-node is-fw"><rect x={x - 18} y={y - 14} width="36" height="28" rx="4" /><path d={`M${x - 18} ${y - 4}h36M${x - 18} ${y + 5}h36M${x - 6} ${y - 14}v10M${x + 6} ${y - 4}v9M${x - 6} ${y + 5}v9`} /></g>
  if (kind === 'cloud') return <g className="net-node is-cloud"><path d={`M${x - 34} ${y + 12}a14 14 0 0 1 4-27a20 20 0 0 1 37-6a16 16 0 0 1 27 14a13 13 0 0 1-3 19z`} /></g>
  if (kind === 'server') return <g className="net-node is-server"><rect x={x - 13} y={y - 18} width="26" height="36" rx="3" /><path d={`M${x - 8} ${y - 8}h16M${x - 8} ${y}h16M${x - 8} ${y + 8}h10`} /></g>
  return <g className="net-node is-pc"><rect x={x - 16} y={y - 14} width="32" height="21" rx="3" /><path d={`M${x - 8} ${y + 13}h16M${x} ${y + 7}v6`} /></g>
}

export function NetworkScene({ motion = true }) {
  const still = useStill(motion)
  return (
    <div className={`hero-scene hero-scene--network${still ? ' is-still' : ''}`} aria-hidden="true">
      <svg className="net-map" viewBox="0 10 1200 290" preserveAspectRatio="xMidYMax meet">
        {LINKS.map(([a, b]) => (
          <line key={`${a}-${b}`} className="net-link" x1={NODES[a].x} y1={NODES[a].y} x2={NODES[b].x} y2={NODES[b].y} />
        ))}
        {Object.entries(NODES).map(([id, node]) => (
          <g key={id}>
            <NodeIcon node={node} />
            <text className="net-label" x={node.x} y={node.kind === 'cloud' ? node.y + 30 : node.y + (node.kind === 'pc' || node.kind === 'server' ? -24 : 32)}>
              {node.label}
            </text>
          </g>
        ))}
        {!still &&
          ROUTES.map((route, index) => (
            <circle key={index} className={`net-packet is-${index % 3}`} r="5">
              <animateMotion dur={`${5 + index * 1.3}s`} begin={`${-index * 1.7}s`} repeatCount="indefinite" path={routePath(route)} />
            </circle>
          ))}
      </svg>
      <span className="scene-shade" />
    </div>
  )
}

const OSI = [
  ['7', 'Application', 'HTTP · DNS', 'Data'],
  ['6', 'Presentation', 'TLS · JPEG', 'Data'],
  ['5', 'Session', 'RPC · sockets', 'Data'],
  ['4', 'Transport', 'TCP · UDP', 'Segment'],
  ['3', 'Network', 'IP · ICMP', 'Packet'],
  ['2', 'Data link', 'Ethernet · ARP', 'Frame'],
  ['1', 'Physical', 'cable · Wi-Fi', 'Bits'],
]
const NET_FACTS = [
  'TCP handshake: SYN → SYN-ACK → ACK',
  '/26 → 64 addresses · 62 usable hosts',
  'DNS uses port 53 · HTTP 80 · HTTPS 443',
  'ARP maps an IP address to a MAC address',
  'Router = layer 3 · switch = layer 2',
  'TCP is reliable · UDP is fast, no ACKs',
]

export function NetworkPanel({ motion = true }) {
  const still = useStill(motion)
  const [step, setStep] = useState(0)

  useEffect(() => {
    if (still) return undefined
    const timer = window.setInterval(() => setStep((value) => value + 1), 900)
    return () => window.clearInterval(timer)
  }, [still])

  const layer = step % OSI.length
  const fact = NET_FACTS[Math.floor(step / OSI.length) % NET_FACTS.length]
  return (
    <div className="net-panel" aria-hidden="true">
      <div className="net-card">
        <div className="net-card__bar">
          <span>OSI · encapsulation</span>
          <b>{OSI[layer][3]}</b>
        </div>
        <ol className="osi">
          {OSI.map(([no, name, proto], index) => (
            <li key={no} className={index === layer ? 'is-on' : index < layer ? 'is-done' : ''}>
              <i>{no}</i>
              <span>{name}</span>
              <small>{proto}</small>
            </li>
          ))}
        </ol>
        <p className="net-fact">{fact}</p>
      </div>
    </div>
  )
}

/* ---------------- AI: neural background + talking study-coach robot ---------------- */

const NEURONS = Array.from({ length: 28 }, (_, i) => ({
  x: 40 + ((i * 197) % 1120),
  y: 30 + ((i * 83) % 240),
}))
const SYNAPSES = NEURONS.flatMap((a, i) =>
  NEURONS.slice(i + 1)
    .map((b, k) => ({ a, b, key: `${i}-${i + 1 + k}`, d: Math.hypot(a.x - b.x, a.y - b.y) }))
    .filter((link) => link.d < 190)
)

export function AiScene({ motion = true }) {
  const still = useStill(motion)
  return (
    <div className={`hero-scene hero-scene--ai${still ? ' is-still' : ''}`} aria-hidden="true">
      <svg className="ai-net" viewBox="0 0 1200 300" preserveAspectRatio="xMidYMid slice">
        {SYNAPSES.map((link, index) => (
          <line key={link.key} className="ai-syn" x1={link.a.x} y1={link.a.y} x2={link.b.x} y2={link.b.y} style={{ '--i': index % 9 }} />
        ))}
        {NEURONS.map((node, index) => (
          <circle key={index} className="ai-neuron" cx={node.x} cy={node.y} r={index % 4 === 0 ? 4 : 2.6} style={{ '--i': index % 7 }} />
        ))}
      </svg>
      <span className="scene-shade" />
    </div>
  )
}

function Robot({ talking }) {
  return (
    <svg className={`robot${talking ? ' is-talking' : ''}`} viewBox="0 0 120 140" aria-hidden="true">
      <line className="robot__antenna" x1="60" y1="22" x2="60" y2="8" />
      <circle className="robot__bulb" cx="60" cy="7" r="5" />
      <rect className="robot__ear" x="10" y="44" width="10" height="26" rx="4" />
      <rect className="robot__ear" x="100" y="44" width="10" height="26" rx="4" />
      <rect className="robot__head" x="18" y="22" width="84" height="70" rx="24" />
      <rect className="robot__visor" x="28" y="36" width="64" height="38" rx="16" />
      <g className="robot__eyes">
        <ellipse cx="46" cy="52" rx="6" ry="7" />
        <ellipse cx="74" cy="52" rx="6" ry="7" />
      </g>
      <g className="robot__mouth">
        {[0, 1, 2, 3, 4].map((i) => (
          <rect key={i} x={47 + i * 6} y="63" width="3.4" height="5" rx="1.5" style={{ '--i': i }} />
        ))}
      </g>
      <rect className="robot__neck" x="50" y="92" width="20" height="8" rx="3" />
      <path className="robot__body" d="M26 140 V118 a18 18 0 0 1 18 -18 h32 a18 18 0 0 1 18 18 V140 Z" />
      <circle className="robot__core" cx="60" cy="120" r="7" />
    </svg>
  )
}

export function AiPanel({ motion = true, lines = [] }) {
  const still = useStill(motion)
  const [index, setIndex] = useState(0)
  const [shown, setShown] = useState('')
  const [cycle, setCycle] = useState(0)
  const safeLines = lines.length ? lines : [{ tag: 'Hello', text: 'Main Nick hoon, aap ka study coach.' }]
  const count = safeLines.length
  const position = ((index % count) + count) % count
  const item = safeLines[position]
  const line = typeof item === 'string' ? item : item.text
  const tag = typeof item === 'string' ? 'Coach' : item.tag
  const isTip = typeof item === 'object' && item.tip
  const typing = !still && shown.length < line.length
  const HOLD = 6500

  // type the line out, hold it, then move on to the next one
  useEffect(() => {
    if (still) {
      setShown(line)
      return undefined
    }
    setShown('')
    let typed = 0
    let timer = 0
    const tick = () => {
      typed += 2
      setShown(line.slice(0, typed))
      if (typed < line.length) timer = window.setTimeout(tick, 34)
      else {
        setCycle((value) => value + 1)
        timer = window.setTimeout(() => setIndex((value) => value + 1), HOLD)
      }
    }
    timer = window.setTimeout(tick, 280)
    return () => window.clearTimeout(timer)
  }, [line, index, still])

  const go = (step) => setIndex((value) => value + step)

  return (
    <div className="ai-panel">
      <button type="button" className="ai-bot" onClick={() => go(1)} aria-label="Nick, your study coach: show the next message">
        <Robot talking={typing} />
      </button>
      <div className="ai-card">
        <div className="ai-card__head">
          <span className="ai-avatar" aria-hidden="true">N</span>
          <span className="ai-who">
            <b>Nick</b>
            <small>AI study coach</small>
          </span>
          <span className="ai-status">
            <i /> {typing ? 'typing' : 'live'}
          </span>
        </div>
        <button type="button" className="ai-card__body" onClick={() => go(1)} aria-label={`Nick says: ${line}. Tap for the next message.`}>
          <span className={`ai-tag${isTip ? ' is-tip' : ''}`}>{tag}</span>
          <span key={index} className="ai-text">
            {shown}
            {typing && <b className="ai-caret" />}
          </span>
        </button>
        <div className="ai-card__foot">
          <button type="button" className="ai-nav" onClick={() => go(-1)} aria-label="Previous message">
            ‹
          </button>
          <span className="ai-progress" aria-hidden="true">
            <span key={`${index}-${cycle}`} className={typing || still ? '' : 'is-running'} style={{ '--hold': `${HOLD}ms` }} />
          </span>
          <span className="ai-count">
            {position + 1} / {count}
          </span>
          <button type="button" className="ai-nav" onClick={() => go(1)} aria-label="Next message">
            ›
          </button>
        </div>
      </div>
    </div>
  )
}
