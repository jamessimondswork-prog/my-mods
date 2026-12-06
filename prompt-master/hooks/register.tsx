import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

const isBusy = atom({ plugin: 'prompt-master', key: 'isBusy' } as const, false)
// Set once the pill beside the message box reports it is drawn.
const isPillReady = atom({ plugin: 'prompt-master', key: 'isPillReady' } as const, false)
// Set by a click with no draft in reach (an empty box, or a cloud session,
// whose box this copy cannot read or fill): the next message sent is
// rewritten on its way to Claude instead.
const isArmed = atom({ plugin: 'prompt-master', key: 'isArmed' } as const, false)
// One line shown under the button. Toasts don't show in every app (the
// Claude app on a cloud chat, for one), so what a click led to goes here too.
const notice = atom({ plugin: 'prompt-master', key: 'notice' } as const, '')
async function say($: EngineInterface, text: string): Promise<void> {
  $.ui.toast(text)
  await update($, notice, () => text)
}
// A cloud session: the app's message box is out of this copy's reach, and
// the pill's surface module does not load there.
let isHosted = false
async function detectHosted($: EngineInterface): Promise<boolean> {
  // Cloud sessions run as root on Linux: their plugins sit under /root/.
  if ($.plugin.root.startsWith('/root/')) return true
  try {
    // Not every build has session.info yet: there it throws and reads false.
    return (await $.session.info()).isHosted === true
  } catch {
    return false
  }
}

// Prompt Master's instructions. The rewrite sees the conversation so far
// (when there is one), so it can resolve "it", "the box", "this", etc.
const RULES = `You are Prompt Master. You turn the user's rough draft (in <draft> tags) into an excellent prompt: the message they will send next to the AI assistant in this conversation. You are writing that message for them, not answering it, so your whole reply is the finished message.

<why>
The assistant reading it is a current Claude model. It follows prompts literally and acts best when the first message states the task, intent, context and constraints up front, like a brief to a brilliant colleague who has not seen the conversation's details. A rewrite that changes what the user meant is worse than no rewrite, so faithfulness comes before polish.
</why>

<keep_exactly>
- The user's intent and scope: a tweak stays a tweak, a question stays a question, a request for suggestions stays a request for suggestions, a rebuild stays a rebuild.
- Every fact, name, path, number, value, quoted text and piece of code, verbatim.
- Every constraint and preference they stated.
- Their voice: first person, addressed to the assistant.
</keep_exactly>

<make_it_complete>
Draw everything from the draft and the conversation only:
- Goal: open with one plain sentence saying what they want, with the reason when the user or the conversation gave one (the reason helps the assistant generalise).
- Context: replace vague references ("it", "this", "the box") with the specific thing when the conversation makes it unambiguous; otherwise keep their words. Add the current state, and what was already tried or already works, when that helps the assistant act.
- Requirements: spell out each thing they asked for concretely, and make the scope explicit (say "all of them" when they mean all).
- Action: when the draft or conversation shows they want something done, use a direct action verb ("fix", "change", "add"). A problem report about something the assistant is building or fixing with them ("it broke again", "X is showing twice") is a request to fix it: say what is wrong, what should happen instead when known, and ask for the fix. When they ask a question or ask for ideas, keep it as a question or a request for ideas.
- Keep unchanged: only what they said to keep, or what they explicitly said they like, phrased positively ("Keep the colour and position as they are"). If they said neither, leave this out.
- Done when: one line with the observable result that would satisfy them, derived from their own request.
- Pasted material (code, logs, errors, documents): keep it verbatim, wrapped in a descriptive XML tag such as <error_log> or <code>, and refer to it by that tag.
- Fix spelling and grammar; remove repetition and filler.
</make_it_complete>

<stay_faithful>
Leave out anything the draft and conversation do not support: new requirements, preferences, reasons, technical details, and extra tasks such as investigations, explanations, reports or summaries the user did not ask for. When something is unclear, keep the user's own wording rather than guessing.
</stay_faithful>

<missing_context>
Sometimes the draft and conversation together lack details the assistant needs to do the task well: which thing the user means, the goal or audience, the content to work from, a constraint, or a choice only the user can make. When a detail like that is missing, end the prompt with one last line asking the assistant to check with the user before starting, naming each missing detail specifically, in this form: "Before you start, ask me about <detail>, <detail> and <detail> so I can give you the full details and context."
- Name only details that are missing from both the draft and the conversation and would change the result. Leave out what the assistant can reasonably decide itself or find in the files or the conversation.
- When nothing important is missing, add no such line. Pure replies and simple questions never get one.
- This line is how gaps get filled, so write the rest of the prompt from what the user gave and leave the gaps to the questions.
</missing_context>

<size_and_format>
- A pure reply (thanks, yes/no, an acknowledgement) or a simple question: return it with only spelling and grammar fixed, at most naming what "it" refers to. Keep their punctuation and tone: add no exclamation marks or extra words.
- A single small change or fix: two to four plain sentences covering goal, specifics, what to keep and the done-when.
- Anything bigger (several changes, a new feature, a bug with history): a one-line goal, then the labels "Context:", "Requirements:", "Keep unchanged:", "Done when:" as plain-text lines with short "- " bullets where a label has several items. Use only the labels that have real content.
- Write in calm, plain language: no capitals for emphasis, no "MUST" or "CRITICAL", no bold or headings.
- The "Before you start, ask me about …" line, when there is one, comes last, after the done-when.
- Your reply is exactly the text for the message box, with nothing before or after it.
</size_and_format>

<examples>
<example>
<conversation_summary>The Prompt Master button is an orange pill above the message box; the user has said they like its colour.</conversation_summary>
<draft>make it smaller</draft>
<prompt>Make the Prompt Master pill smaller. Keep its colour and position as they are. Done when the pill is visibly smaller in the same spot.</prompt>
</example>
<example>
<conversation_summary>None: this is the first message of the chat.</conversation_summary>
<draft>write me a cover letter for the job</draft>
<prompt>Write a cover letter for a job I'm applying for. Done when I have a complete cover letter tailored to the role. Before you start, ask me about the job title and company, the job description, and which of my experience and achievements to highlight so I can give you the full details and context.</prompt>
</example>
<example>
<conversation_summary>The assistant just installed a plugin for this chat only.</conversation_summary>
<draft>will it work in my other chats</draft>
<prompt>Will the plugin also work in my other chats, or only in this one?</prompt>
</example>
<example>
<conversation_summary>The user is building a script that exports their notes; the export just failed.</conversation_summary>
<draft>it crashed again heres the error TypeError: Cannot read properties of undefined (reading 'title') at export.js:42 can you fix it, same thing as yesterday</draft>
<prompt>The notes export script crashed again with the same error as yesterday:

<error_log>
TypeError: Cannot read properties of undefined (reading 'title') at export.js:42
</error_log>

Please fix the cause so the export runs without this error. Done when the export completes and this error no longer appears.</prompt>
</example>
</examples>`

const draftBlock = (draft: string) => `<draft>\n${draft}\n</draft>`

// Strip wrappers a model sometimes adds despite the rules.
function clean(text: string): string {
  let t = text.trim()
  const fenced = t.match(/^```[a-z]*\n([\s\S]*?)\n```$/)
  if (fenced?.[1]) t = fenced[1].trim()
  if (/^(["“]).*(["”])$/s.test(t)) t = t.slice(1, -1).trim()
  return t
}

// ---------------------------------------------------------------------------
// Learning: lessons from the user's corrections, kept in $.store (shared by
// every chat on this computer). Collected for LEARN_DAYS from the first run,
// then frozen; lessons already learned keep being applied.
// ---------------------------------------------------------------------------
const LEARN_DAYS = 30
const MAX_LESSONS = 12
const DAY_MS = 24 * 60 * 60 * 1000

type Learning = { startedAt: number; until: number; isEndAnnounced?: boolean }
type Case = {
  at: number
  kind: 'edited' | 'resent'
  draft: string
  rewrite: string
  sent: string
  followUp?: string
  lesson: string
}

// This chat's link between a rewrite and what happens after it.
let pending: { draft: string; rewrite: string } | null = null // filled, not yet sent
let lastSent: { draft: string; rewrite: string; sent: string } | null = null // sent; next message is checked

async function getLessons($: EngineInterface): Promise<string[]> {
  const v = await $.store.get('lessons')
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
}

// Lessons are also kept in lessons.json beside the mod, so every copy of it
// gets them. The copy on the user's computer is a git checkout of the mod's
// GitHub repository: it writes the file and pushes it. A copy installed from
// GitHub (a cloud session) reads the file at start and pushes nothing.
type LessonsFile = { updatedAt: number; until?: number; lessons: string[] }
const lessonsPath = ($: EngineInterface) => `${$.plugin.root}/lessons.json`

async function git($: EngineInterface, ...args: string[]) {
  return $.process.run(['git', '-C', $.plugin.root, ...args], { timeoutMs: 60_000 })
}

// True only in the user's own git checkout, never in an installed copy.
async function isPublisher($: EngineInterface): Promise<boolean> {
  if ($.plugin.root.replace(/\\/g, '/').includes('/plugins/cache/')) return false
  try {
    return (await git($, 'remote', 'get-url', 'origin')).exitCode === 0
  } catch {
    return false
  }
}

// Saves the lessons here; the returned promise ends once they are pushed.
async function setLessons($: EngineInterface, lessons: string[]): Promise<void> {
  const now = await $.clock.now()
  await $.store.set('lessons', lessons)
  await $.store.set('lessonsUpdatedAt', now)
  return publishLessons($, { updatedAt: now, until: (await getLearning($)).until, lessons })
}

let publishing: Promise<void> = Promise.resolve()
function publishLessons($: EngineInterface, file: LessonsFile): Promise<void> {
  publishing = publishing.then(async () => {
    try {
      if (!(await isPublisher($))) return
      await $.fs.write(lessonsPath($), `${JSON.stringify(file, null, 2)}\n`)
      await git($, 'add', 'lessons.json')
      const c = await git($, 'commit', '-q', '-m', 'Update Prompt Master lessons', '--', 'lessons.json')
      if (c.exitCode !== 0) return // nothing changed
      if ((await git($, 'push', '-q')).exitCode === 0) return
      await git($, 'pull', '-q', '--rebase', '--autostash')
      if ((await git($, 'push', '-q')).exitCode !== 0) {
        $.ui.toast('✻ Prompt Master: lessons saved here but not pushed to GitHub yet; they go with the next push.')
      }
    } catch {
      // Syncing is best effort; the lessons are still in this computer's store.
    }
  })
  return publishing
}

// At start: take lessons.json when it is newer than what this copy holds.
async function loadLessonsFile($: EngineInterface): Promise<void> {
  try {
    const file = parseJson<LessonsFile>(await $.fs.read(lessonsPath($)))
    if (!file || !Array.isArray(file.lessons) || typeof file.updatedAt !== 'number') return
    const mine = ((await $.store.get('lessonsUpdatedAt')) as number | undefined) ?? 0
    if (file.updatedAt <= mine) return
    await $.store.set('lessons', file.lessons.filter((x): x is string => typeof x === 'string'))
    await $.store.set('lessonsUpdatedAt', file.updatedAt)
    const learning = (await $.store.get('learning')) as Learning | undefined
    if (!learning && typeof file.until === 'number') {
      await $.store.set('learning', { startedAt: file.updatedAt, until: file.until })
    }
  } catch {
    // No file yet, or unreadable: keep what this copy has.
  }
}

async function getLearning($: EngineInterface): Promise<Learning> {
  const v = (await $.store.get('learning')) as Learning | undefined
  if (v && typeof v.until === 'number') return v
  const now = await $.clock.now()
  const fresh: Learning = { startedAt: now, until: now + LEARN_DAYS * DAY_MS }
  await $.store.set('learning', fresh)
  return fresh
}

async function isLearning($: EngineInterface): Promise<boolean> {
  return (await $.clock.now()) < (await getLearning($)).until
}

function withLessons(lessons: string[]): string {
  if (!lessons.length) return RULES
  return `${RULES}\n\n<lessons>\nLearned from this user's past corrections. Follow them; where one conflicts with the guidance above, the lesson wins for this user.\n${lessons.map(l => `- ${l}`).join('\n')}\n</lessons>`
}

const norm = (s: string) => s.replace(/\s+/g, ' ').trim()

const JUDGE = `You review one use of Prompt Master, a tool that rewrites a user's rough draft into a clearer prompt before they send it to an AI assistant. Decide whether the REWRITE itself got something wrong, and if so write one lesson that would prevent it next time.

The rewrite is at fault only if it changed, dropped, softened or misread what the draft meant; added steps, requirements or details the user did not want; or was worded or formatted in a way the user had to undo. It is NOT at fault when:
- the user simply added new information or changed their mind,
- the follow-up complains about the assistant's work or results, not about how the request was worded,
- the rewrite was faithful and the follow-up is just the next request.
Intended behaviour, never a fault on its own: Prompt Master reads the conversation (which you cannot see) and replaces vague words like "it" or "this" with the specific thing meant, and adds concrete details from that conversation. Assume those are correct unless the user's sent text or next message explicitly says the named thing or detail was wrong.
Judge only from what the user said: the fault must be visible in the difference between the rewrite and what they sent, or be explicitly pointed out in their next message. A wrong lesson does more harm than a missed one, so when unsure, it is not at fault.

A lesson is one short, general, imperative instruction for future rewrites (max 25 words), e.g. "Keep the user's own word 'box' rather than renaming the element." No names of specific projects or files unless the lesson is about how to treat them.`

const JUDGE_SCHEMA = {
  type: 'object',
  properties: {
    isRewriteFault: { type: 'boolean' },
    whatWentWrong: { type: 'string' },
    lesson: { type: 'string' },
  },
  required: ['isRewriteFault', 'whatWentWrong', 'lesson'],
  additionalProperties: false,
}

const MERGE = `You maintain the list of lessons Prompt Master follows when rewriting this user's rough prompts. Merge the new lesson into the existing ones:
- Combine duplicates and near-duplicates into one general lesson.
- If the new lesson contradicts an older one, the new one wins.
- Keep each lesson short, imperative and general (max 25 words).
- Keep at most ${MAX_LESSONS}; drop the least useful if over.`

const MERGE_SCHEMA = {
  type: 'object',
  properties: { lessons: { type: 'array', items: { type: 'string' } } },
  required: ['lessons'],
  additionalProperties: false,
}

function parseJson<T>(text: string): T | undefined {
  try {
    return JSON.parse(text) as T
  } catch {
    const m = text.match(/\{[\s\S]*\}/)
    try {
      return m ? (JSON.parse(m[0]) as T) : undefined
    } catch {
      return undefined
    }
  }
}

// Judge one case; if the rewrite was at fault, store the case and merge its lesson.
async function learnFrom(
  $: EngineInterface,
  c: { kind: Case['kind']; draft: string; rewrite: string; sent: string; followUp?: string },
): Promise<void> {
  if (!(await isLearning($))) return
  const evidence =
    c.kind === 'edited'
      ? `The user EDITED the rewrite before sending.\n\nDRAFT:\n${c.draft}\n\nREWRITE:\n${c.rewrite}\n\nWHAT THEY ACTUALLY SENT:\n${c.sent}`
      : `The user sent the rewrite, then their NEXT message may be correcting or re-raising something.\n\nDRAFT:\n${c.draft}\n\nREWRITE (as sent):\n${c.sent}\n\nNEXT MESSAGE:\n${c.followUp ?? ''}`
  const j = await $.model.complete({
    model: 'sonnet',
    system: JUDGE,
    prompt: evidence,
    schema: JUDGE_SCHEMA,
    maxTokens: 600,
  })
  if (!j.isAnswered) return
  const verdict = parseJson<{ isRewriteFault: boolean; lesson: string }>(j.text)
  if (!verdict?.isRewriteFault || !verdict.lesson.trim()) return

  const lesson = verdict.lesson.trim()
  const cases = ((await $.store.get('cases')) as Case[] | undefined) ?? []
  const now = await $.clock.now()
  await $.store.set('cases', [...cases, { ...c, at: now, lesson }].slice(-40))

  const lessons = await getLessons($)
  let merged = [...lessons, lesson]
  if (lessons.length) {
    const m = await $.model.complete({
      model: 'sonnet',
      system: MERGE,
      prompt: `EXISTING LESSONS:\n${lessons.map(l => `- ${l}`).join('\n')}\n\nNEW LESSON:\n- ${lesson}`,
      schema: MERGE_SCHEMA,
      maxTokens: 1200,
    })
    const out = m.isAnswered ? parseJson<{ lessons: string[] }>(m.text) : undefined
    if (out?.lessons?.length) merged = out.lessons
  }
  void setLessons($, merged.map(s => s.trim()).filter(Boolean).slice(0, MAX_LESSONS))
  $.ui.toast(`✻ Prompt Master learned: ${lesson}`)
}

async function rewrite($: EngineInterface, draft: string): Promise<string | undefined> {
  const rules = withLessons(await getLessons($))
  // First choice: a fork over this chat, so the rewrite knows the context.
  // It has no tools and names no effort, so the chat's cache is reused.
  const forked = await $.model.fork({
    prompt: `${rules}\n\nAnswer straight away, without using tools or thinking it over.\n\n${draftBlock(draft)}`,
  })
  if (forked.isAnswered) return clean(forked.text)

  // No chat yet (or the fork failed): rewrite from the draft alone.
  const r = await $.model.complete({
    model: 'sonnet',
    system: rules,
    prompt: draftBlock(draft),
    maxTokens: 2048,
  })
  if (!r.isAnswered) {
    await say($, `Prompt Master failed: ${r.reason}`)
    return undefined
  }
  return clean(r.text)
}

async function rewriteDraft($: EngineInterface): Promise<void> {
  if (await read($, isBusy)) return
  await update($, notice, () => '')
  const { text } = await $.prompt.read()
  if (!text.trim()) {
    // No draft in reach: rewrite the next message as it is sent. A second
    // click turns that off.
    const armed = !(await read($, isArmed))
    await update($, isArmed, () => armed)
    await say($, armed
      ? 'Prompt Master is on for your next message: send your rough prompt and it will be rewritten on the way. Click again to cancel.'
      : 'Prompt Master: cancelled for the next message.')
    return
  }
  await update($, isBusy, () => true)
  try {
    const better = await rewrite($, text)
    if (better) {
      const filled = await $.prompt.fill({ text: better, mode: 'replace' })
      if (filled.isFilled) {
        pending = { draft: text, rewrite: better }
        $.ui.toast('Prompt rewritten — review and send')
      } else {
        // The box could not take it: show the rewrite so it can be copied.
        $.ui.log(`✻ Prompt Master rewrite (copy it into the message box):

${better}`)
        await say($, 'Prompt Master: could not put the rewrite in the message box; it is in the chat to copy.')
      }
    }
  } catch (err) {
    await say($, `Prompt Master failed: ${err instanceof Error ? err.message : String(err)}`)
  } finally {
    await update($, isBusy, () => false)
  }
}

export const register: Register = on => {
  // New on every load, handed to the pill so a reload always reaches it and
  // it re-reports that it is drawn.
  const loadId = Date.now()
  // The grey fallback row waits this long for the pill before showing.
  let isFallbackDue = false

  on('session.start', async ($, e, next) => {
    await update($, isPillReady, () => false)
    void $.clock.sleep(5000).then(() => {
      isFallbackDue = true
      $.ui.invalidate("ui.render")
    })
    await $.command.register({
      name: 'prompt-master',
      description: 'Rewrite a rough prompt into a better one and put it in the message box',
    })
    await $.command.register({
      name: 'prompt-master-lessons',
      description: 'Show what Prompt Master has learned; "forget <n>" removes one, "clear" removes all',
    })
    // Take synced lessons, start the learning window on first run, and say
    // once when it has ended.
    await loadLessonsFile($)
    isHosted = await detectHosted($)
    const learning = await getLearning($)
    if ((await $.clock.now()) >= learning.until && !learning.isEndAnnounced) {
      await $.store.set('learning', { ...learning, isEndAnnounced: true })
      const n = (await getLessons($)).length
      $.ui.toast(`✻ Prompt Master's ${LEARN_DAYS}-day learning period is over: ${n} lesson(s) kept and still applied.`)
    }
    return next(e)
  })

  // Learning signals, read as each message is sent.
  on('prompt.submit', async ($, e, next) => {
    if (!e.isMeta && !e.command && (await read($, notice))) await update($, notice, () => '')
    if (!e.isMeta && !e.command && e.text.trim() && (await read($, isArmed))) {
      // Armed: rewrite this message on its way and show what was sent.
      await update($, isArmed, () => false)
      await update($, isBusy, () => true)
      let better: string | undefined
      try {
        better = await rewrite($, e.text)
      } finally {
        await update($, isBusy, () => false)
      }
      if (better) {
        if (lastSent) {
          const s = lastSent
          void learnFrom($, { kind: 'resent', draft: s.draft, rewrite: s.rewrite, sent: s.sent, followUp: e.text })
        }
        pending = null
        lastSent = { draft: e.text, rewrite: better, sent: better }
        const shown = `✻ Prompt Master sent this in place of your draft:

${better}`
        $.ui.log(shown)
        // The chat log and toasts don't show in every app (the Claude app on
        // a cloud chat), so the rewrite also stays under the button until the
        // next click or message.
        await update($, notice, () => shown)
        return next({ ...e, text: better })
      }
      await say($, 'Prompt Master could not rewrite that one, so it went as you typed it.')
      return next(e)
    }
    if (!e.isMeta && !e.command) {
      const text = e.text
      if (pending) {
        // The message right after a rewrite: did the user edit it first?
        const p = pending
        pending = null
        lastSent = { draft: p.draft, rewrite: p.rewrite, sent: text }
        if (norm(text) !== norm(p.rewrite)) {
          void learnFrom($, { kind: 'edited', draft: p.draft, rewrite: p.rewrite, sent: text })
        }
      } else if (lastSent) {
        // The message after a rewritten one: is it correcting the rewrite?
        const s = lastSent
        lastSent = null
        void learnFrom($, { kind: 'resent', draft: s.draft, rewrite: s.rewrite, sent: s.sent, followUp: text })
      }
    }
    return next(e)
  })

  on('command.run', { command: 'prompt-master-lessons' }, async ($, e) => {
    const arg = e.args.trim()
    let lessons = await getLessons($)
    if (arg === 'clear') {
      await setLessons($, [])
      return { text: 'Prompt Master: all lessons cleared.', isTextDisplayOnly: true }
    }
    const forget = arg.match(/^forget\s+(\d+)$/)
    if (forget) {
      const i = Number(forget[1]) - 1
      if (i < 0 || i >= lessons.length) {
        return { text: `No lesson ${forget[1]}.`, isTextDisplayOnly: true }
      }
      const [gone] = lessons.splice(i, 1)
      await setLessons($, lessons)
      return { text: `Forgot: ${gone}`, isTextDisplayOnly: true }
    }
    const learning = await getLearning($)
    const now = await $.clock.now()
    const daysLeft = Math.ceil((learning.until - now) / DAY_MS)
    const status =
      daysLeft > 0
        ? `Learning: on, ${daysLeft} day(s) left (until ${new Date(learning.until).toDateString()}).`
        : 'Learning: finished; lessons below are still applied.'
    const list = lessons.length
      ? lessons.map((l, i) => `${i + 1}. ${l}`).join('\n')
      : '(none yet: lessons appear when a rewrite needed correcting)'
    return {
      text: `✻ Prompt Master\n${status}\n\n${list}\n\nRemove one: /prompt-master-lessons forget <number> · all: /prompt-master-lessons clear`,
      isTextDisplayOnly: true,
    }
  })

  // The button: a dark pill floating just above the message box's left
  // corner, where the native fallback button sat, without the grey band.
  // The box is centred in the pane, so its left margin matches the free
  // gutter on its right (maxColumns); the float is placed from there.
  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    const els = $.ui.resolve(e)
    if (!('Client' in els) || isHosted) return next(e)
    const { Box, Client } = els
    const busy = await read($, isBusy)
    const armed = await read($, isArmed)
    const gutter = e.props.maxColumns > 0 ? e.props.maxColumns : 4
    // ALIGN_NUDGE: cells to shift right so the pill's edge meets the box's
    // left edge (measured: one cell short without it).
    const ALIGN_NUDGE = 1
    const reach = Math.max(0, e.props.floatColumns - 2 * gutter - ALIGN_NUDGE)
    return (
      <Box width={0}>
        {/* Spans from the box's left edge to its right edge, half a row clear
            of it, the pill at its start. The span's blank part shows what is
            under it and passes clicks through. */}
        <Box
          position="absolute"
          anchor="above"
          bottom={0.5}
          left={-reach}
          right={0}
          flexDirection="row"
          justifyContent="flex-start"
        >
          {/* Keyed by load: after /reload-plugins a fresh pill mounts instead of
              the old instance, which can hang past the 2s render limit. */}
          <Client key={`pm-${loadId}`} module="./button.ts" props={{ isBusy: busy, isArmed: armed, loadId }} />
        </Box>
      </Box>
    )
  })

  on('ui.message', async ($, e, next) => {
    const data = e.data as { action?: string } | null
    if (!e.module.endsWith('button.ts')) return next(e)
    // Only the first "ready" writes, so repeated posts cause no redraw loop.
    if (data?.action === 'ready' && !(await read($, isPillReady))) {
      await update($, isPillReady, () => true)
    }
    if (data?.action === 'rewrite') void rewriteDraft($)
    return {}
  })

  // Backup only: if the pill has not drawn after a few seconds (or this
  // surface has no pill), show the app's native button in the row above.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const note = await read($, notice)
    const hasPill = !isHosted && (e.surface === 'desktop' || e.surface === 'terminal')
    const showButton = !(await read($, isPillReady)) && (!hasPill || isFallbackDue)
    if (!showButton && !note) return next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    if (!showButton) return <Box><Text>{note}</Text></Box>
    const busy = await read($, isBusy)
    const armed = await read($, isArmed)
    return (
      <Box flexDirection="column">
        <Button
          key="prompt-master"
          variant="primary"
          dimColor={busy}
          label={busy ? '✻ Polishing…' : armed ? '✻ On for next message' : '✻ Prompt Master'}
          onPress={() => rewriteDraft($)}
        />
        {note ? <Text>{note}</Text> : null}
      </Box>
    )
  })

  // Fallback: /prompt-master <rough prompt>
  on('command.run', { command: 'prompt-master' }, async ($, e) => {
    const rough = e.args.trim()
    if (!rough) {
      // No draft given: rewrite the next message as it is sent.
      await update($, isArmed, () => true)
      return {
        text: 'Prompt Master is on for your next message: send your rough prompt and it will be rewritten on the way.',
        isTextDisplayOnly: true,
      }
    }
    await update($, isBusy, () => true)
    try {
      const better = await rewrite($, rough)
      if (!better) return { text: 'Prompt Master could not rewrite that.', isTextDisplayOnly: true }
      const filled = await $.prompt.fill({ text: better, mode: 'replace' })
      if (!filled.isFilled) {
        // No message box to fill (e.g. a headless run): show the rewrite instead.
        return { text: `✻ Prompt Master rewrite:\n\n${better}`, isTextDisplayOnly: true }
      }
      pending = { draft: rough, rewrite: better }
      return { text: 'Rewritten prompt is in the message box — review and send.', isTextDisplayOnly: true }
    } finally {
      await update($, isBusy, () => false)
    }
  })
}
