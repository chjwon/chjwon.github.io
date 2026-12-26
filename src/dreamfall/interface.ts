export interface Settings {
  ko: boolean
  reduced: boolean
  sound: boolean
  voice: boolean
  quality: 'auto' | 'high' | 'low'
}

export interface MenuProps extends Settings {
  mode: 'title' | 'pause' | 'complete'
  testMode: boolean
  completedLevels: number[]
  seenIntros: number[]
  unlocked: number
  current: number
  finished: boolean
  canResume: boolean
  onAction: (action: string, value?: number) => void
}
