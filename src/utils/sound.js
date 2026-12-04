let context = null

/** Short, soft three-note chime when a focus block runs out. */
export function chime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return
    context = context || new AudioCtx()
    if (context.state === 'suspended') context.resume()

    const notes = [523.25, 659.25, 783.99]
    notes.forEach((frequency, index) => {
      const start = context.currentTime + index * 0.22
      const osc = context.createOscillator()
      const gain = context.createGain()
      osc.type = 'sine'
      osc.frequency.value = frequency
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.03)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.5)
      osc.connect(gain).connect(context.destination)
      osc.start(start)
      osc.stop(start + 0.55)
    })
  } catch (error) {
    /* sound is a nicety, never a requirement */
  }
}
