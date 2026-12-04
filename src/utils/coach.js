import { formatClock } from './time.js'
import { revisionDue } from './revision.js'
import { taskStats } from './productivity.js'
import { buildExamPlan, doneKey, sortedPapers } from './exams.js'
import { diffDays } from './academic.js'

/*
 * What the AI theme's robot says. Every line comes from the user's own data
 * (today's timetable, revision tracker, tasks and exam plan); nothing is made
 * up. Lines are short so they fit a speech bubble on a phone.
 */

function greeting(hour) {
  if (hour < 5) return 'Nick here. Late night hai — kaam khatam karo aur time par so jao.'
  if (hour < 12) return 'Good morning! Main Nick hoon, aap ka study coach.'
  if (hour < 17) return 'Good afternoon! Nick here — chalo dekhte hain aaj kahan tak pohanche.'
  if (hour < 21) return 'Good evening! Nick here — aaj ka plan check kar lein.'
  return 'Nick here. Raat ho gayi — aakhri block achha karo, phir neend.'
}

const short = (text, max = 70) => (text.length > max ? `${text.slice(0, max - 1)}…` : text)

/*
 * Nick's coaching library. These are general study habits, not live data, so
 * they carry their own tags. `when` limits a line to part of the day.
 */
const LIBRARY = [
  // focus
  { tag: 'Focus', text: '25 minute focus, 5 minute break. Chhote sprints lambi padhai se zyada kaam karte hain.' },
  { tag: 'Focus', text: 'Phone doosre kamre mein rakho. Notification band — attention wapas aap ki.' },
  { tag: 'Focus', text: 'Shuru karne ke liye sirf 2 minute ka wada karo. Momentum khud aa jata hai.' },
  { tag: 'Focus', text: 'Aik waqt mein aik kaam. Multitasking dimagh ko thaka deti hai, kaam nahi karti.' },
  { tag: 'Focus', text: 'Block shuru karne se pehle likh lo: is session ke end tak kya complete hoga?' },
  { tag: 'Focus', text: 'Mushkil topic subah ya fresh mind par rakho, aasaan kaam thake hue waqt ke liye.' },
  { tag: 'Focus', text: 'Distraction aaye to kaghaz par likh do, baad mein dekhenge. Abhi sirf current task.' },
  // method
  { tag: 'Method', text: 'Parhne ke baad kitaab band karo aur khud se poochho: maine kya seekha? Yahi active recall hai.' },
  { tag: 'Method', text: 'Kisi topic ko 5 saal ke bachay ko samjhao. Jahan atko, wahi gap hai.' },
  { tag: 'Method', text: 'Notes copy mat karo — apne alfaaz mein likho. Yaad wahi rehta hai jo aap ne khud banaya.' },
  { tag: 'Method', text: 'Har chapter ke end par 3 sawal khud banao. Teacher ki tarah sochna seekho.' },
  { tag: 'Method', text: 'Highlight karna padhai nahi hai. Practice question solve karna padhai hai.' },
  { tag: 'Method', text: 'Diagram banao: process, flow, tree. Aankh se dekha hua jaldi yaad hota hai.' },
  { tag: 'Method', text: 'Galat sawal ki aik "mistake list" banao aur hafte mein do baar dekho.' },
  // revision
  { tag: 'Revision', text: 'Spaced repetition: 1 din, 3 din, 7 din, 21 din. Har revision yaad ko pakka karti hai.' },
  { tag: 'Revision', text: 'Aaj ki class ka 10 minute review aaj hi — kal yeh 30 minute ka kaam ban jayega.' },
  { tag: 'Revision', text: 'Weekend par poore hafte ka aik ghanta revision. Chhota kaam, bada faida.' },
  { tag: 'Revision', text: 'Har subject ka 1-page formula/key-points sheet banao. Exam se pehle yahi kaam aayega.' },
  { tag: 'Revision', text: 'Revision mein pehle khud yaad karo, phir notes check karo — ulta nahi.' },
  // exams
  { tag: 'Exams', text: 'Past papers sab se behtar teacher hain. Pattern samjho, phir timer laga ke solve karo.' },
  { tag: 'Exams', text: 'Paper mein pehle woh sawal karo jo aate hain. Confidence se baqi raasta asaan hota hai.' },
  { tag: 'Exams', text: 'Har sawal ke marks dekh kar time divide karo. Aik sawal par atak jana sab se mehenga hai.' },
  { tag: 'Exams', text: 'DSA: dry run kaghaz par karo. Code ki har line ke baad variables ki value likho.' },
  { tag: 'Exams', text: 'Computer Networks: subnetting roz 2 sawal. Speed practice se hi aati hai.' },
  { tag: 'Exams', text: 'Probability: formula yaad karne se pehle samjho ke woh kahan se aaya.' },
  { tag: 'Exams', text: 'Exam se aik raat pehle naya topic nahi — sirf revision sheet aur achhi neend.' },
  { tag: 'Exams', text: 'Answer ko headings aur points mein likho. Examiner ko marks dena asaan lagta hai.' },
  // discipline
  { tag: 'Discipline', text: 'Motivation aati jaati hai, routine rehta hai. Aaj bhi block poora karo.' },
  { tag: 'Discipline', text: 'Perfect din ka intezar mat karo. 70% achha din bhi 0% se behtar hai.' },
  { tag: 'Discipline', text: 'Streak mat todo. Thaka hua ho to bhi 15 minute — chain zinda rehni chahiye.' },
  { tag: 'Discipline', text: 'Kal ka plan aaj raat 2 minute mein likh lo. Subah decision nahi, sirf action.' },
  { tag: 'Discipline', text: 'Har bada goal chhote daily kaam ka jod hai. Aaj ka chhota kaam hi asal kaam hai.' },
  { tag: 'Discipline', text: 'Comparison mat karo. Kal ke apne aap se behtar bano, bas.' },
  { tag: 'Discipline', text: 'Jo kaam 5 minute ka hai, abhi kar do. Chhote kaam jama ho kar bojh bante hain.' },
  // wellbeing
  { tag: 'Wellbeing', text: 'Paani piyo. Halki si dehydration bhi focus kam kar deti hai.' },
  { tag: 'Wellbeing', text: 'Har ghante uth kar 2 minute chalo. Khoon chalega, dimagh jagega.' },
  { tag: 'Wellbeing', text: 'Screen se nazar hatao: 20 second ke liye 20 feet door dekho.' },
  { tag: 'Wellbeing', text: 'Neend padhai ka hissa hai — yaadein raat ko hi pakki hoti hain.' },
  { tag: 'Wellbeing', text: 'Break mein phone scroll nahi. Stretch, paani, ya thori taza hawa.' },
  { tag: 'Wellbeing', text: 'Halka khana padhai ke waqt behtar hai. Bhaari khana neend laata hai.' },
  { tag: 'Wellbeing', text: 'Thakan mehsoos ho to 15 minute ka power nap — is se zyada nahi.' },
  // time of day
  { tag: 'Morning', when: 'morning', text: 'Subah ka pehla ghanta sab se qeemti hai. Sab se mushkil kaam yahin rakho.' },
  { tag: 'Morning', when: 'morning', text: 'Din ke 3 sab se zaroori kaam abhi chun lo. Baqi sab bonus hai.' },
  { tag: 'Afternoon', when: 'afternoon', text: 'Dopahar mein energy girti hai — halka revision ya practice questions rakho.' },
  { tag: 'Evening', when: 'evening', text: 'Shaam ko aaj ki classes ka quick review kar lo. Kal ke liye 10 minute ki bachat.' },
  { tag: 'Night', when: 'night', text: 'Sone se 30 minute pehle screen band. Neend gehri hogi, subah fresh.' },
  { tag: 'Night', when: 'night', text: 'Aaj kya achha hua? Aik line likh do. Chhoti jeet bhi jeet hai.' },
]

function partOfDay(hour) {
  if (hour >= 5 && hour < 12) return 'morning'
  if (hour >= 12 && hour < 17) return 'afternoon'
  if (hour >= 17 && hour < 21) return 'evening'
  return 'night'
}

/** Stable shuffle for the day, so the order changes daily but not on every render. */
function dailyOrder(list, seed) {
  const out = [...list]
  let x = seed || 1
  for (let i = out.length - 1; i > 0; i -= 1) {
    x = (x * 1103515245 + 12345) % 2147483648
    const j = x % (i + 1)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

export const COACH_LIBRARY_SIZE = LIBRARY.length

export function buildCoachLines({ now = new Date(), slots = [], tracker = {}, tasks = [], exams = null, todayKey }) {
  const lines = [{ tag: 'Hello', text: greeting(now.getHours()) }]
  const push = (tag, text) => lines.push({ tag, text })
  let minute = now.getHours() * 60 + now.getMinutes()
  if (minute < 240) minute += 1440

  const ordered = [...slots].filter((slot) => Number.isFinite(slot.start)).sort((a, b) => a.start - b.start)
  const current = ordered.find((slot) => slot.start <= minute && minute < slot.end)
  const next = ordered.find((slot) => slot.start > minute && slot.type !== 'sleep')
  if (current) {
    const left = current.end - minute
    push('Now', `Abhi ${short(current.label, 40)} chal raha hai — ${left} min baqi.`)
  }
  if (next) push('Next', `Agla block: ${short(next.label, 40)}, ${formatClock(next.start)} par.`)

  let overdue = 0
  let fresh = 0
  Object.values(tracker || {}).forEach((topics) => {
    ;(Array.isArray(topics) ? topics : []).forEach((topic) => {
      const state = revisionDue(topic, now.getTime()).state
      if (state === 'overdue') overdue += 1
      if (state === 'new') fresh += 1
    })
  })
  if (overdue) push('Revision', `${overdue} topic${overdue === 1 ? '' : 's'} ki revision due hai. Revise tab khol lo.`)
  else if (fresh) push('Revision', `${fresh} naye topic${fresh === 1 ? '' : 's'} abhi tak revise nahi hue. Aaj pehli revision kar lo.`)

  const stats = taskStats(tasks, todayKey)
  if (stats.missed) push('Tasks', `${stats.missed} purane task${stats.missed === 1 ? '' : 's'} reh gaye hain. Pehle unhein khatam karo.`)
  if (stats.today) push('Tasks', `Aaj ${stats.today} task${stats.today === 1 ? '' : 's'} pending ${stats.today === 1 ? 'hai' : 'hain'}.`)

  if (exams) {
    const papers = sortedPapers(exams)
    const first = papers[0]
    if (first && todayKey && first.date > todayKey) {
      const days = diffDays(todayKey, first.date)
      push('Exams', `Final exams mein ${days} din baqi. Pehla paper ${first.subject}.`)
    }
    const plan = buildExamPlan(exams).find((day) => day.date === todayKey)
    if (plan) {
      const index = plan.items.findIndex((_, i) => !exams.done[doneKey(plan.date, i)])
      if (index >= 0) push('Exams', `Aaj ka exam task: ${short(plan.items[index].text, 80)}`)
      else push('Exams', 'Aaj ke saare exam tasks complete. Zabardast!')
    }
  }

  if (lines.length < 3) push('Status', 'Sab on track hai. Aik glass paani piyo aur focus rakho.')

  // After the live updates, Nick moves on to coaching: lines for this part of
  // the day plus the general library, in a fresh order every day. Every few
  // tips the live updates come round again so they never go stale.
  const part = partOfDay(now.getHours())
  const seed = Number(String(todayKey || '').replace(/-/g, '')) || now.getDate()
  const tips = dailyOrder(LIBRARY.filter((item) => !item.when || item.when === part), seed)
  const live = lines.slice(1)
  const out = [...lines]
  tips.forEach((tip, i) => {
    out.push({ tag: tip.tag, text: tip.text, tip: true })
    if (live.length && (i + 1) % 8 === 0) out.push(live[Math.floor(i / 8) % live.length])
  })
  return out
}
