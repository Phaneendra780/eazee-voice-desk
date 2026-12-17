/**
 * InterviewMascot — redesigned placeora interviewer (v2).
 * Drop-in replacement: same props + same imperative ref API as the previous astronaut bot.
 *
 * Props:
 *   state          — 'idle' | 'talking' | 'listening' | 'thinking' | 'celebrate' | 'encourage'
 *                    (new) 'concerned' | 'peek' | 'surprised' | 'wave'
 *   interviewType  — 'technical' | 'hr' | 'mixed'           → picks the costume
 *   interviewMode  — 'normal' | 'stress' | 'topic_lock' | 'speed'
 *   qNum           — mixed rounds swap costume: odd = tech, even = hr
 *   costume        — optional override: 'tech' | 'hr' | 'stress' | 'focus' | 'none'
 *   surface        — 'light' (default) | 'dark' — use 'dark' on dark panels so outlines stay visible
 *   size           — px width (height = size × 1.11)
 *   showLabel      — show the mood label under the bot (default true, as before)
 *
 * Ref API (unchanged): wave() present() spinChange() leanIn() timerPeek() nod() scoreReact(score)
 */
import React, { useEffect, useRef, useState, useImperativeHandle, forwardRef, useCallback } from 'react'

const INK = '#11141B', SHELL = '#FFFFFF', SHADE = '#D9DDE6', CORAL = '#FF5B3A', EYE = '#5EF0FF'

const LABELS = {
  idle: 'Ready', talking: 'Asking', listening: 'Listening', thinking: 'Thinking', celebrate: 'Well done!',
  encourage: "You've got this", concerned: 'Hmm…', peek: 'Watch the clock', surprised: 'Whoa', wave: 'Hello!',
}
const THEME_LABELS = {
  stress: { idle: 'Watching you', talking: 'Grilling', thinking: 'Scrutinizing' },
  focus: { idle: 'Locked in', thinking: 'Digging deeper' },
  tech: { talking: 'Asking (technical)' },
  hr: { talking: 'Asking (behavioral)' },
}

function resolveTheme(interviewType, interviewMode, qNum) {
  if (interviewMode === 'topic_lock') return 'focus'
  if (interviewMode === 'stress') return 'stress'
  if (interviewType === 'technical') return 'tech'
  if (interviewType === 'hr') return 'hr'
  if (qNum > 0) return qNum % 2 === 1 ? 'tech' : 'hr'
  return 'none'
}

const FACES = {
  idle: `<g class="prm-eyes"><rect x="70" y="60" width="16" height="26" rx="8"/><rect x="114" y="60" width="16" height="26" rx="8"/></g><path class="prm-ln" d="M92 99 Q100 105 108 99"/>`,
  talking: `<g class="prm-eyes"><rect x="70" y="60" width="16" height="24" rx="8"/><rect x="114" y="60" width="16" height="24" rx="8"/></g><ellipse class="prm-mouth" cx="100" cy="100" rx="10" ry="6"/>`,
  listening: `<g class="prm-eyes"><circle cx="78" cy="72" r="11"/><circle cx="122" cy="72" r="11"/></g><path class="prm-ln" d="M93 100 Q100 104 107 100"/>`,
  thinking: `<g class="prm-eyes"><rect x="76" y="58" width="16" height="15" rx="7"/><rect x="118" y="58" width="16" height="15" rx="7"/></g><path class="prm-ln" d="M100 101 L112 99"/>`,
  encourage: `<path class="prm-ln prm-thick" d="M68 78 Q78 62 88 78"/><path class="prm-ln prm-thick" d="M112 78 Q122 62 132 78"/><path class="prm-ln" d="M88 95 Q100 107 112 95"/>`,
  celebrate: `<path class="prm-ln prm-thick" d="M66 78 Q78 58 90 78"/><path class="prm-ln prm-thick" d="M110 78 Q122 58 134 78"/><path class="prm-fill" d="M85 92 Q100 116 115 92 Z"/>`,
  concerned: `<g class="prm-eyes"><rect x="71" y="66" width="14" height="18" rx="7"/><rect x="115" y="66" width="14" height="18" rx="7"/></g><path class="prm-ln" d="M66 62 L86 55"/><path class="prm-ln" d="M134 62 L114 55"/><path class="prm-ln" d="M86 103 Q93 97 100 103 Q107 109 114 103"/>`,
  peek: `<g class="prm-eyes"><rect x="82" y="62" width="15" height="22" rx="7.5"/><rect x="124" y="62" width="15" height="22" rx="7.5"/></g><circle class="prm-ln" cx="110" cy="101" r="4.5"/>`,
  surprised: `<g class="prm-eyes"><circle cx="78" cy="72" r="13"/><circle cx="122" cy="72" r="13"/></g><circle class="prm-ln" cx="100" cy="103" r="6"/>`,
}
FACES.wave = FACES.encourage

function costumeParts(key, OUT) {
  switch (key) {
    case 'tech': return { body: '', front: `<path d="M34 66 Q34 12 100 12 Q166 12 166 66" fill="none" stroke="${OUT}" stroke-width="6" stroke-linecap="round"/><rect x="16" y="62" width="22" height="40" rx="11" fill="${CORAL}" stroke="${OUT}" stroke-width="3.5"/><rect x="162" y="62" width="22" height="40" rx="11" fill="${CORAL}" stroke="${OUT}" stroke-width="3.5"/><path d="M24 100 Q28 128 64 126" fill="none" stroke="${OUT}" stroke-width="4" stroke-linecap="round"/><circle cx="67" cy="126" r="5.5" fill="${OUT}"/>` }
    case 'hr': return { front: '', body: `<path d="M100 140 L82 131 L82 151 Z" fill="${CORAL}" stroke="${OUT}" stroke-width="3.5" stroke-linejoin="round"/><path d="M100 140 L118 131 L118 151 Z" fill="${CORAL}" stroke="${OUT}" stroke-width="3.5" stroke-linejoin="round"/><circle cx="100" cy="141" r="5" fill="${CORAL}" stroke="${OUT}" stroke-width="3.5"/>` }
    case 'stress': return { front: `<path d="M66 54 L88 63" stroke="#FF8A7A" stroke-width="5" stroke-linecap="round"/><path d="M134 54 L112 63" stroke="#FF8A7A" stroke-width="5" stroke-linecap="round"/>`, body: `<path d="M100 146 L91 138 L109 138 Z" fill="#C62F3A" stroke="${OUT}" stroke-width="3" stroke-linejoin="round"/><path d="M100 146 L108 164 L100 190 L92 164 Z" fill="#C62F3A" stroke="${OUT}" stroke-width="3" stroke-linejoin="round"/>` }
    case 'focus': return { body: '', front: `<rect x="30" y="26" width="140" height="13" rx="6.5" fill="#7A5CFF" stroke="${OUT}" stroke-width="3.5"/><circle cx="100" cy="32.5" r="7" fill="${SHELL}" stroke="${OUT}" stroke-width="3"/><circle cx="100" cy="32.5" r="3" fill="${CORAL}"/>` }
    default: return { front: '', body: '' }
  }
}

function buildSVG(mood, costume, dark) {
  const OUT = dark ? '#E6E9F0' : INK
  const c = costumeParts(costume, OUT)
  const face = FACES[mood] || FACES.idle
  const spark = (x, y, s, cls) => `<path class="prm-spark ${cls}" fill="#FFC94D" d="M${x} ${y - s} L${x + s * .3} ${y - s * .3} L${x + s} ${y} L${x + s * .3} ${y + s * .3} L${x} ${y + s} L${x - s * .3} ${y + s * .3} L${x - s} ${y} L${x - s * .3} ${y - s * .3} Z"/>`
  return `<svg viewBox="0 0 200 222" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <ellipse cx="100" cy="214" rx="46" ry="6" fill="${OUT}" opacity="${dark ? .18 : .12}"/>
    <g class="prm-bot">
      <g class="prm-arm prm-arm-l"><rect x="46" y="144" width="22" height="46" rx="11" fill="${SHELL}" stroke="${OUT}" stroke-width="3.5"/></g>
      <g class="prm-arm prm-arm-r"><rect x="132" y="144" width="22" height="46" rx="11" fill="${SHELL}" stroke="${OUT}" stroke-width="3.5"/></g>
      <rect x="62" y="134" width="76" height="68" rx="30" fill="${SHELL}" stroke="${OUT}" stroke-width="3.5"/>
      <path d="M118 140 Q134 150 134 176 Q134 194 116 198" fill="none" stroke="${SHADE}" stroke-width="5" stroke-linecap="round"/>
      <circle class="prm-chest" cx="100" cy="170" r="8" fill="${CORAL}" stroke="${OUT}" stroke-width="3"/>
      ${c.body}
      <g class="prm-head">
        <line x1="100" y1="22" x2="100" y2="9" stroke="${OUT}" stroke-width="3.5" stroke-linecap="round"/>
        <circle class="prm-ball" cx="100" cy="8" r="7" fill="${CORAL}" stroke="${OUT}" stroke-width="3"/>
        <circle class="prm-ring" cx="26" cy="83" r="12"/><circle class="prm-ring prm-r2" cx="26" cy="83" r="12"/>
        <circle class="prm-ring" cx="174" cy="83" r="12"/><circle class="prm-ring prm-r2" cx="174" cy="83" r="12"/>
        <rect x="20" y="66" width="16" height="34" rx="8" fill="${SHADE}" stroke="${OUT}" stroke-width="3.5"/>
        <rect x="164" y="66" width="16" height="34" rx="8" fill="${SHADE}" stroke="${OUT}" stroke-width="3.5"/>
        <rect x="30" y="20" width="140" height="112" rx="50" fill="${SHELL}" stroke="${OUT}" stroke-width="3.5"/>
        <path d="M150 42 Q162 62 160 90" fill="none" stroke="${SHADE}" stroke-width="5" stroke-linecap="round"/>
        <rect x="44" y="38" width="112" height="80" rx="34" fill="${INK}"/>
        <path d="M122 44 L142 44 Q150 46 146 54 L126 78" fill="none" stroke="#FFFFFF" stroke-opacity=".12" stroke-width="5" stroke-linecap="round"/>
        <circle class="prm-blush" cx="48" cy="118" r="7"/><circle class="prm-blush" cx="152" cy="118" r="7"/>
        <g class="prm-look">${face}</g>
        ${c.front}
        <path class="prm-drop" d="M160 40 Q166 50 160 54 Q154 50 160 40 Z" fill="#7FD3FF" stroke="${OUT}" stroke-width="2"/>
      </g>
      <circle class="prm-dot" cx="150" cy="22" r="3.5" fill="${CORAL}"/><circle class="prm-dot prm-d2" cx="163" cy="12" r="4.5" fill="${CORAL}"/><circle class="prm-dot prm-d3" cx="178" cy="4" r="5.5" fill="${CORAL}"/>
      ${spark(22, 40, 9, 'prm-s1')}${spark(178, 46, 7, 'prm-s2')}${spark(30, 128, 6, 'prm-s3')}${spark(172, 124, 8, 'prm-s4')}
    </g></svg>`
}

const CSS = `
.prm{display:inline-flex;flex-direction:column;align-items:center;gap:6px;user-select:none;-webkit-tap-highlight-color:transparent}
.prm-svg{line-height:0;cursor:pointer}.prm-svg svg{width:100%;height:100%;overflow:visible}
.prm-label{font:700 .6rem/1 'JetBrains Mono',monospace;letter-spacing:.1em;text-transform:uppercase;color:#596070;min-height:1em}
.prm-eyes>*{fill:${EYE}}
.prm-ln{fill:none;stroke:${EYE};stroke-width:4;stroke-linecap:round;stroke-linejoin:round}
.prm-thick{stroke-width:5.5}
.prm-fill,.prm-mouth{fill:${EYE}}
.prm-bot{animation:prm-float 3.6s ease-in-out infinite;transform-box:view-box;transform-origin:100px 200px}
.prm-head{transform-box:view-box;transform-origin:100px 132px;transition:transform .45s cubic-bezier(.34,1.56,.64,1)}
.prm-arm{transform-box:view-box;transition:transform .45s cubic-bezier(.34,1.56,.64,1)}
.prm-arm-l{transform-origin:62px 150px}.prm-arm-r{transform-origin:138px 150px}
.prm-eyes,.prm-mouth,.prm-ring,.prm-spark{transform-box:fill-box;transform-origin:center}
.prm.is-blink .prm-eyes{animation:prm-blink .16s ease-in-out}
.prm-ring{fill:none;stroke:${EYE};stroke-width:3;opacity:0}
.prm-blush{fill:${CORAL};opacity:0;transition:opacity .3s}
.prm-spark,.prm-dot,.prm-drop{opacity:0}
.m-talking .prm-mouth{animation:prm-talk .32s ease-in-out infinite alternate}
.m-talking .prm-ball,.m-talking .prm-chest{animation:prm-glow 1s ease-in-out infinite}
.m-talking .prm-head{animation:prm-nodtalk 1.6s ease-in-out infinite}
.m-listening .prm-head{transform:rotate(-6deg)}
.m-listening .prm-ring{animation:prm-ring 1.8s ease-out infinite}.m-listening .prm-r2{animation-delay:.9s}
.m-thinking .prm-head{transform:rotate(5deg)}
.m-thinking .prm-dot{animation:prm-dots 1.5s ease-in-out infinite}.m-thinking .prm-d2{animation-delay:.25s}.m-thinking .prm-d3{animation-delay:.5s}
.m-thinking .prm-arm-r{transform:rotate(-120deg)}
.m-encourage .prm-blush,.m-celebrate .prm-blush,.m-wave .prm-blush{opacity:.55}
.m-encourage .prm-bot{animation:prm-bounce 1.4s ease-in-out infinite}
.m-encourage .prm-arm-r{transform:rotate(-35deg)}
.m-celebrate .prm-bot{animation:prm-jump .9s cubic-bezier(.3,0,.4,1) infinite}
.m-celebrate .prm-arm-l{transform:rotate(140deg)}.m-celebrate .prm-arm-r{transform:rotate(-140deg)}
.m-celebrate .prm-spark{animation:prm-twinkle 1.2s ease-in-out infinite}
.m-celebrate .prm-s2{animation-delay:.3s}.m-celebrate .prm-s3{animation-delay:.6s}.m-celebrate .prm-s4{animation-delay:.9s}
.m-concerned .prm-head{transform:translateY(5px) rotate(-3deg)}
.m-concerned .prm-bot{animation-duration:5.5s}
.m-concerned .prm-arm-l{transform:rotate(8deg)}.m-concerned .prm-arm-r{transform:rotate(-8deg)}
.m-peek .prm-head{transform:rotate(-4deg) translateX(3px)}
.m-peek .prm-drop{animation:prm-drop 1.6s ease-in infinite}
.m-peek .prm-arm-r{transform:rotate(-70deg)}
.m-surprised .prm-bot{animation:prm-hop .5s cubic-bezier(.3,0,.4,1)}
.m-surprised .prm-arm-l{transform:rotate(60deg)}.m-surprised .prm-arm-r{transform:rotate(-60deg)}
.m-wave .prm-arm-r{animation:prm-wave .7s ease-in-out infinite alternate}
.prm.act-hop .prm-bot{animation:prm-hop .5s cubic-bezier(.3,0,.4,1)}
.prm.act-lean .prm-head{transform:translateY(4px) scale(1.04)}
@keyframes prm-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}
@keyframes prm-bounce{0%,100%{transform:translateY(0)}40%{transform:translateY(-9px)}60%{transform:translateY(-6px)}}
@keyframes prm-jump{0%,100%{transform:translateY(0) scale(1,1)}15%{transform:translateY(0) scale(1.05,.93)}45%{transform:translateY(-20px) scale(.97,1.04)}75%{transform:translateY(0) scale(1.03,.96)}}
@keyframes prm-hop{0%,100%{transform:translateY(0)}40%{transform:translateY(-16px)}}
@keyframes prm-blink{50%{transform:scaleY(.1)}}
@keyframes prm-talk{from{transform:scaleY(.25)}to{transform:scaleY(1.1)}}
@keyframes prm-glow{0%,100%{fill:${CORAL}}50%{fill:#FFB199}}
@keyframes prm-nodtalk{0%,100%{transform:rotate(0)}30%{transform:rotate(2deg)}70%{transform:rotate(-2deg)}}
@keyframes prm-ring{0%{opacity:.9;transform:scale(.6)}100%{opacity:0;transform:scale(1.6)}}
@keyframes prm-dots{0%,100%{opacity:.15;transform:translateY(0)}50%{opacity:1;transform:translateY(-4px)}}
@keyframes prm-twinkle{0%,100%{opacity:0;transform:scale(.4)}50%{opacity:1;transform:scale(1.1)}}
@keyframes prm-drop{0%{opacity:0;transform:translateY(-4px)}20%{opacity:1}100%{opacity:0;transform:translateY(16px)}}
@keyframes prm-wave{from{transform:rotate(-150deg)}to{transform:rotate(-110deg)}}
@media (prefers-reduced-motion:reduce){.prm *{animation:none!important;transition:none!important}}
`

function useInjectedStyles() {
  useEffect(() => {
    if (document.getElementById('prm-styles')) return
    const el = document.createElement('style')
    el.id = 'prm-styles'
    el.textContent = CSS
    document.head.appendChild(el)
  }, [])
}

const InterviewMascot = forwardRef(function InterviewMascot(
  { state = 'idle', interviewType = 'mixed', interviewMode = 'normal', qNum = 0, costume, surface = 'light', size = 132, showLabel = true },
  ref
) {
  useInjectedStyles()
  const rootRef = useRef(null)
  const svgRef = useRef(null)
  const [override, setOverride] = useState(null)   // temporary mood from ref calls / pokes
  const overrideTimer = useRef(null)
  const actTimer = useRef(null)

  const theme = costume || resolveTheme(interviewType, interviewMode, qNum)
  const mood = override || state

  const flash = useCallback((m, ms) => {
    clearTimeout(overrideTimer.current)
    setOverride(m)
    overrideTimer.current = setTimeout(() => setOverride(null), ms)
  }, [])

  const act = useCallback((cls, ms) => {
    const el = rootRef.current
    if (!el) return
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls)
    clearTimeout(actTimer.current)
    actTimer.current = setTimeout(() => rootRef.current?.classList.remove(cls), ms)
  }, [])

  useImperativeHandle(ref, () => ({
    wave() { flash('wave', 1400) },
    present() { act('act-hop', 500) },
    spinChange() { act('act-hop', 500) },
    leanIn() { if (['thinking', 'idle'].includes(state)) act('act-lean', 700) },
    timerPeek() { flash('peek', 1600) },
    nod() { act('act-lean', 500) },
    scoreReact(score) {
      if (score == null) return
      if (score >= 4) flash('celebrate', 1400)
      else if (score >= 2) flash('encourage', 1200)
      else flash('concerned', 1400)
    },
  }), [act, flash, state])

  // Blink on its own
  useEffect(() => {
    const id = setInterval(() => act('is-blink', 180), 2800 + Math.random() * 2400)
    return () => clearInterval(id)
  }, [act])

  // Eyes follow the pointer
  useEffect(() => {
    let raf = 0
    const onMove = (e) => {
      if (raf) return
      raf = requestAnimationFrame(() => {
        raf = 0
        const svg = svgRef.current
        const look = svg?.querySelector('.prm-look')
        if (!svg || !look) return
        const b = svg.getBoundingClientRect()
        if (!b.width) return
        const dx = e.clientX - (b.left + b.width / 2), dy = e.clientY - (b.top + b.height * .35)
        const d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 300)
        const x = (dx / d) * 6 * k, y = Math.max(-4, Math.min(5, (dy / d) * 5 * k))
        look.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`)
      })
    }
    document.addEventListener('mousemove', onMove, { passive: true })
    return () => { document.removeEventListener('mousemove', onMove); cancelAnimationFrame(raf) }
  }, [])

  useEffect(() => () => { clearTimeout(overrideTimer.current); clearTimeout(actTimer.current) }, [])

  const label = THEME_LABELS[theme]?.[mood] || LABELS[mood] || ''

  return (
    <div ref={rootRef} className={`prm m-${mood}`}>
      <div ref={svgRef} className="prm-svg" style={{ width: size, height: Math.round(size * 1.11) }}
        onClick={() => flash(theme === 'stress' ? 'concerned' : 'surprised', 900)}
        dangerouslySetInnerHTML={{ __html: buildSVG(mood, theme, surface === 'dark') }} />
      {showLabel && <span className="prm-label">{label}</span>}
    </div>
  )
})

export default InterviewMascot
