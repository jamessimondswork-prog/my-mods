import { expect, test } from 'claude-code/testing'

// Stand-ins for the engine. `draft` is what the message box holds; `fillOk`
// whether the app takes the rewrite; `modelOk` whether the rewrite call works.
function stubs(on: any, o: { draft?: string; fillOk?: boolean; modelOk?: boolean; sleepForever?: boolean } = {}) {
  const fills: string[] = []
  const sent: string[] = []
  const store: Record<string, unknown> = {}
  const ans = o.modelOk === false ? { isAnswered: false, reason: 'api-error' } : { isAnswered: true, text: 'REWRITTEN' }
  const draft = o.draft ?? 'make it smaller'
  on('command.register', (_: any, e: any) => ({ value: { command: e.name } }))
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('session.info', () => ({ value: { isHosted: false } }))
  on('store.get', (_: any, e: any) => ({ value: store[e.key] }))
  on('store.set', (_: any, e: any) => { store[e.key] = e.value; return { value: undefined } })
  on('clock.now', () => ({ value: Date.now() }))
  on('clock.sleep', () => (o.sleepForever ? new Promise(() => {}) : { value: undefined }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  on('ui.log', () => ({ value: undefined }))
  on('process.run', () => ({ value: { code: 1, stdout: '', stderr: '' } }))
  on('fs.read', () => ({ value: '' }))
  on('fs.write', () => ({ value: undefined }))
  on('model.fork', () => ({ value: ans }))
  on('model.complete', () => ({ value: ans }))
  on('prompt.read', () => ({ value: { text: draft, cursor: draft.length } }))
  on('prompt.fill', (_: any, e: any) => {
    fills.push(e.text)
    return o.fillOk === false
      ? { isFilled: false, refusal: 'unanswered', text: '', cursor: 0 }
      : { isFilled: true, text: e.text, cursor: e.text.length }
  })
  on('prompt.submit', (_: any, e: any) => { sent.push(e.text); return { text: e.text } })
  return { fills, sent }
}

const ROW = { plugin: 'prompt-master', component: 'AbovePrompt', props: { hasSurvey: false, view: {} } } as any

test('mobile: the button rewrites the draft into the box', async ($, on) => {
  const { fills } = stubs(on)
  await $.session.start({ cwd: '/', surface: 'mobile', isInteractive: true })
  const ui = await $.ui.mount({ ...ROW, surface: 'mobile' })
  expect((await ui.find({ type: 'Button' }))?.text).toBe('✻ Prompt Master')
  await ui.press({ key: 'prompt-master' })
  expect(fills).toEqual(['REWRITTEN'])
  await ui.unmount()
})

test('mobile: a rewrite the box will not take is said under the button', async ($, on) => {
  stubs(on, { fillOk: false })
  await $.session.start({ cwd: '/', surface: 'mobile', isInteractive: true })
  const ui = await $.ui.mount({ ...ROW, surface: 'mobile' })
  await ui.press({ key: 'prompt-master' })
  expect((await ui.find({ type: 'Text', text: /could not put the rewrite/ }))?.text).toBeDefined()
  await ui.unmount()
})

test('mobile: a failed rewrite is said under the button', async ($, on) => {
  stubs(on, { modelOk: false })
  await $.session.start({ cwd: '/', surface: 'mobile', isInteractive: true })
  const ui = await $.ui.mount({ ...ROW, surface: 'mobile' })
  await ui.press({ key: 'prompt-master' })
  expect((await ui.find({ type: 'Text', text: /failed/ }))?.text).toBeDefined()
  await ui.unmount()
})

test('mobile: no draft in reach turns it on for the next message, and says so', async ($, on) => {
  const { sent } = stubs(on, { draft: '' })
  await $.session.start({ cwd: '/', surface: 'mobile', isInteractive: true })
  const ui = await $.ui.mount({ ...ROW, surface: 'mobile' })
  await ui.press({ key: 'prompt-master' })
  expect((await ui.find({ type: 'Button' }))?.text).toBe('✻ On for next message')
  expect((await ui.find({ type: 'Text', text: /next message/ }))?.text).toBeDefined()
  await ($ as any).prompt.submit({ text: 'make it smaller', isMeta: false })
  expect(sent).toEqual(['REWRITTEN'])
  expect(await ui.find({ type: 'Text', text: /next message/ })).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: /sent this in place of your draft:\s+REWRITTEN/ }))?.text).toBeDefined()
  await ui.unmount()
})

test('mobile: a next message that cannot be rewritten goes as typed, and says so', async ($, on) => {
  const { sent } = stubs(on, { draft: '', modelOk: false })
  await $.session.start({ cwd: '/', surface: 'mobile', isInteractive: true })
  const ui = await $.ui.mount({ ...ROW, surface: 'mobile' })
  await ui.press({ key: 'prompt-master' })
  await ($ as any).prompt.submit({ text: 'make it smaller', isMeta: false })
  expect(sent).toEqual(['make it smaller'])
  expect((await ui.find({ type: 'Text', text: /went as you typed it/ }))?.text).toBeDefined()
  await ui.unmount()
})

for (const surface of ['terminal', 'desktop'] as const) {
  test(`${surface}: no row while the pill may still draw and nothing to say`, async ($, on) => {
    stubs(on, { sleepForever: true })
    await $.session.start({ cwd: '/', surface, isInteractive: true })
    const ui = await $.ui.mount({ ...ROW, surface })
    expect(await ui.find({ type: 'Button' })).toBeUndefined()
    expect(await ui.find({ type: 'Text' })).toBeUndefined()
    await ui.unmount()
  })
}
