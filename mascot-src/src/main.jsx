// Entry point: exposes placeora's 3D mascot (Mascot3D.jsx, unchanged) to the plain-JS page.
//   const bot = window.EazeeMascot.mount(element, { size: 280, dark: true })
//   bot.setMood('talking' | 'listening' | 'thinking' | 'idle' | 'celebrate' | 'wave' | ...)
//   bot.gesture('present' | 'leanIn' | 'nod' | 'wave' | 'spinChange')
import React, { useRef, useState, useImperativeHandle, forwardRef } from 'react'
import { createRoot } from 'react-dom/client'
import { BotMascot } from './Mascot3D'

const Host = forwardRef(function Host({ size, dark }, ref) {
  const [mood, setMood] = useState('idle')
  const bot = useRef(null)
  useImperativeHandle(ref, () => ({
    setMood,
    gesture: (name) => bot.current?.[name]?.(),
  }))
  return <BotMascot ref={bot} mood={mood} size={size} dark={dark} />
})

window.EazeeMascot = {
  mount(el, { size = 280, dark = true } = {}) {
    const api = { ref: React.createRef() }
    createRoot(el).render(<Host ref={api.ref} size={size} dark={dark} />)
    return {
      setMood: (m) => api.ref.current?.setMood(m),
      gesture: (g) => api.ref.current?.gesture(g),
    }
  },
}
