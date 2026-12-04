/**
 * Header quotes: one for every 15-minute slot, rotating through the list in an
 * order that shifts each day, so the same line does not land at the same hour
 * every day. Short original lines on motivation and discipline.
 */

export const QUOTE_MINUTES = 15

export const QUOTES = [
  { text: 'Discipline is choosing what you want most over what you want now.', kind: 'discipline' },
  { text: 'Start the block. Motivation shows up after you begin, not before.', kind: 'discipline' },
  { text: 'One honest hour beats three distracted ones.', kind: 'focus' },
  { text: 'You do not need to feel ready. You need to start.', kind: 'motivation' },
  { text: 'Revise today what you learned today — future you will thank you.', kind: 'revision' },
  { text: 'Small daily wins compound into big results.', kind: 'motivation' },
  { text: 'Phone away. Timer on. Mind here.', kind: 'focus' },
  { text: 'Consistency is a quiet superpower.', kind: 'discipline' },
  { text: 'The plan only works if you work the plan.', kind: 'discipline' },
  { text: 'Every expert was once a beginner who kept going.', kind: 'motivation' },
  { text: 'Hard topic? Break it into the next five minutes.', kind: 'focus' },
  { text: 'You are building a mind, not filling a timetable.', kind: 'motivation' },
  { text: 'Rest is part of the plan. Guilt is not.', kind: 'balance' },
  { text: 'Do the boring part well. That is where toppers are made.', kind: 'discipline' },
  { text: 'Focus is saying no to a hundred small things.', kind: 'focus' },
  { text: 'Read it, close the book, explain it. That is revision.', kind: 'revision' },
  { text: 'Progress, not perfection.', kind: 'motivation' },
  { text: 'Your future job is watching how you spend this hour.', kind: 'discipline' },
  { text: 'One topic at a time. One block at a time.', kind: 'focus' },
  { text: 'Confusion means you are learning. Keep going.', kind: 'motivation' },
  { text: 'Win the morning, and the day follows.', kind: 'discipline' },
  { text: 'Sleep on time. A rested brain remembers more.', kind: 'balance' },
  { text: 'Write it down. A clear page makes a clear mind.', kind: 'focus' },
  { text: 'The exam rewards what you practised, not what you planned.', kind: 'discipline' },
  { text: 'A tick on the timetable is a promise kept to yourself.', kind: 'discipline' },
  { text: 'Be stubborn about goals, flexible about methods.', kind: 'motivation' },
  { text: 'Spaced revision turns short-term notes into long-term knowledge.', kind: 'revision' },
  { text: 'You are allowed to be tired. You are not allowed to quit.', kind: 'discipline' },
  { text: 'Breathe. Pick the next task. Begin.', kind: 'balance' },
  { text: 'Great security engineers are made of patient practice.', kind: 'motivation' },
  { text: 'Fifteen focused minutes still count.', kind: 'focus' },
  { text: 'The best time to revise was yesterday. The next best is now.', kind: 'revision' },
  { text: 'Discipline today, freedom tomorrow.', kind: 'discipline' },
  { text: 'Do not count the hours. Make the hours count.', kind: 'focus' },
  { text: 'Mistakes in practice save marks in the exam.', kind: 'motivation' },
  { text: 'Finish what you started before starting something new.', kind: 'focus' },
  { text: 'Compare yourself only with who you were yesterday.', kind: 'balance' },
  { text: 'Every DSA problem you solve makes the next one easier.', kind: 'motivation' },
  { text: 'Clear desk, clear head.', kind: 'focus' },
  { text: 'A calm mind learns faster than a worried one.', kind: 'balance' },
  { text: 'Recall first, then check. That is how memory grows.', kind: 'revision' },
  { text: 'Show up even on the days you do not feel like it.', kind: 'discipline' },
  { text: 'The timetable is your coach. Follow the next row.', kind: 'discipline' },
  { text: 'Effort you put in quietly shows up loudly later.', kind: 'motivation' },
  { text: 'Kaam chhota sahi, lekin roz.', kind: 'discipline' },
  { text: 'Aaj ka ek block, kal ki aasani.', kind: 'motivation' },
  { text: 'Pehle kaam, phir aaram — dono poore.', kind: 'balance' },
  { text: 'Jo aaj parha, aaj hi dohrao.', kind: 'revision' },
  { text: 'Mushkil topic? Bas agle 10 minute.', kind: 'focus' },
  { text: 'Himmat ka matlab hai shuru karna, chahe dil na kare.', kind: 'discipline' },
  { text: 'Tension se kuch nahi hota, agla block shuru karo.', kind: 'balance' },
  { text: 'Phone door, dhyaan yahan.', kind: 'focus' },
  { text: 'Thoda thoda roz, bahut ban jata hai.', kind: 'motivation' },
  { text: 'Neend bhi padhai ka hissa hai — waqt par so jao.', kind: 'balance' },
  { text: 'Revision na ho to padha hua bhi bhool jata hai.', kind: 'revision' },
  { text: 'Apne aap se kiya wada poora karo.', kind: 'discipline' },
  { text: 'Focus the next ten minutes; the semester will take care of itself.', kind: 'focus' },
  { text: 'You have done hard things before. This is one more.', kind: 'motivation' },
  { text: 'When in doubt, open the tracker and revise one topic.', kind: 'revision' },
  { text: 'Discipline is remembering what you want.', kind: 'discipline' },
]

const KIND_LABEL = {
  discipline: 'Discipline',
  focus: 'Focus',
  motivation: 'Motivation',
  revision: 'Revision',
  balance: 'Balance',
}

/** The quote for a moment: changes every 15 minutes, in a daily-shifted order. */
export function quoteFor(date = new Date()) {
  const slot = Math.floor((date.getHours() * 60 + date.getMinutes()) / QUOTE_MINUTES)
  const start = new Date(date.getFullYear(), 0, 0)
  const dayOfYear = Math.floor((date - start) / 86400000)
  const index = (dayOfYear * 37 + slot) % QUOTES.length
  const quote = QUOTES[index]
  const minutesLeft = QUOTE_MINUTES - ((date.getHours() * 60 + date.getMinutes()) % QUOTE_MINUTES)
  return { ...quote, label: KIND_LABEL[quote.kind] || 'Focus', index, minutesLeft }
}
