declare module 'claude-code' {
  interface PluginState {
    'prompt-master': { isBusy: boolean; isPillReady: boolean; isArmed: boolean; notice: string }
  }
}
