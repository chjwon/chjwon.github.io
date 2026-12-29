'use client'

import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowLeftRight,
  Sword,
  Swords,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Expand,
  Focus,
  Flashlight,
  Check,
  Maximize2,
  Minimize2,
  Pause,
  Radio,
  Captions,
  SunDim,
  Monitor,
  ChevronDown,
  RotateCw,
  RotateCcw,
  Settings2,
  Wrench,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import Link from 'next/link'
import { chapters, hospital, order } from '@/blackout/chapters'
import { describeHit } from '@/blackout/protection'
import { defaultLoadout, parseLoadout, type Chapter, type Weapon, type Loadout } from '@/blackout/mission'
import { Briefing, Controls } from './Briefing'
import Armory from './Armory'
import type { createGame, Screen, Settings, Summary } from '@/blackout/game'
import '@fontsource/anton/latin-400.css'
import s from './game.module.css'

const defaults: Settings = {
  ko: false,
  muted: false,
  quality: 'auto',
  largeCaptions: false,
  reducedFlashes: false,
  sensitivity: 1,
  difficulty: 'standard',
  chapter: 1,
}
const levels = ['recruit', 'standard', 'veteran'] as const
const quality = ['auto', 'high', 'low'] as const
const pref = 'sb-settings-v1'
const armoryKey = 'sb-loadout-v1'
const guideKey = 'sb-briefing-v1'
// Keep scores tied to the original locations when inserting the transfer hall.
const scoreSuffix: Record<Chapter, string> = { 1: '', 2: '-2', 3: '-hall', 4: '-3', 5: '-4' }
function scoreKey(level: string, chapter: Chapter) {
  return 'sb-best-' + level + scoreSuffix[chapter]
}
function readBest(level: string, chapter: Chapter) {
  try {
    return Number(localStorage.getItem(scoreKey(level, chapter))) || 0
  } catch {
    return 0
  }
}
function saveSettings(settings: Settings) {
  try {
    localStorage.setItem(pref, JSON.stringify({ ...settings, campaign: 2 }))
  } catch {}
}
export default function Game({ cover }: { cover: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const engine = useRef<ReturnType<typeof createGame> | null>(null)
  const [weapon, setWeapon] = useState<Weapon>('rifle')
  const [screen, setScreen] = useState<Screen>('menu')
  const [ready, setReady] = useState(false)
  const [settings, setSettings] = useState(defaults)
  const [messages, setMessages] = useState<ReturnType<ReturnType<typeof createGame>['transcript']>>()
  const [pausedCut, setPausedCut] = useState<ReturnType<ReturnType<typeof createGame>['pausedCut']>>()
  const logToggle = useRef<HTMLButtonElement>(null)
  const logPane = useRef<HTMLOListElement>(null)
  const [help, setHelp] = useState(false)
  const settingsToggle = useRef<HTMLButtonElement>(null)
  const settingsClose = useRef<HTMLButtonElement>(null)
  const [guide, setGuide] = useState(false)
  const seenGuide = useRef(false)
  const [armory, setArmory] = useState(false)
  const [loadout, setLoadout] = useState(defaultLoadout)
  const [savedParts, setSavedParts] = useState<'local' | 'session' | null>(null)
  const [full, setFull] = useState(false)
  const [fullscreenAvailable, setFullscreenAvailable] = useState(false)
  const [result, setResult] = useState<Summary>()
  const [best, setBest] = useState(0)
  const [cleared, setCleared] = useState<number[]>([])
  const { ko, muted, difficulty, chapter } = settings
  const stage = chapters[chapter]
  const language = ko ? 1 : 0
  const l = (en: string, kr: string) => (ko ? kr : en)
  useEffect(() => {
    let alive = true
    let saved: Settings = { ...defaults, ko: navigator.language.startsWith('ko') }
    try {
      const p = JSON.parse(localStorage.getItem(pref) || 'null')
      if (
        p &&
        typeof p.sensitivity === 'number' &&
        typeof p.ko === 'boolean' &&
        typeof p.muted === 'boolean' &&
        levels.includes(p.difficulty) &&
        quality.includes(p.quality) &&
        p.sensitivity >= 0.25 &&
        p.sensitivity <= 2
      ) {
        const legacy = !p.campaign || p.campaign === 1
        const chapter = legacy && (p.chapter === 3 || p.chapter === 4) ? p.chapter + 1 : p.chapter
        saved = {
          ...saved,
          ...p,
          largeCaptions: p.largeCaptions === true,
          reducedFlashes: p.reducedFlashes === true,
          chapter: order.includes(chapter) ? chapter : 1,
        }
        if (legacy) saveSettings(saved)
      }
    } catch {}
    try {
      seenGuide.current = localStorage.getItem(guideKey) === '1'
      setLoadout(parseLoadout(JSON.parse(localStorage.getItem(armoryKey) || 'null')))
    } catch {}
    setSettings(saved)
    setBest(readBest(saved.difficulty, saved.chapter))
    setCleared(order.filter((n) => levels.some((d) => readBest(d, n) > 0)))
    setFullscreenAvailable(!!document.fullscreenEnabled)
    const onFull = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onFull)
    import('@/blackout/game')
      .then(({ createGame }) => {
        if (!alive || !canvas.current || !overlay.current) return
        engine.current = createGame(
          canvas.current,
          overlay.current,
          (screen, stats) => {
            setScreen(screen)
            setPausedCut(screen === 'paused' ? engine.current?.pausedCut() : undefined)
            if (screen === 'error' || screen === 'recovering') {
              setArmory(false)
              setHelp(false)
              setMessages(undefined)
              setGuide(false)
            }
            if (stats) {
              setResult(stats)
              if (screen === 'won') setCleared((c) => (c.includes(stats.chapter) ? c : [...c, stats.chapter]))
              if (screen === 'won' && stats.score > readBest(stats.difficulty, stats.chapter)) {
                setBest(stats.score)
                try {
                  localStorage.setItem(scoreKey(stats.difficulty, stats.chapter), String(stats.score))
                } catch {}
              }
            }
          },
          saved.chapter,
          setWeapon,
        )
        setReady(true)
      })
      .catch((e) => {
        if (alive) {
          console.error(e)
          setScreen('error')
        }
      })
    return () => {
      alive = false
      document.removeEventListener('fullscreenchange', onFull)
      engine.current?.dispose()
      engine.current = null
    }
  }, [])
  useEffect(() => {
    if (!help && !messages) return
    if (messages) logPane.current?.focus()
    if (help) settingsClose.current?.focus()
    const close = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (messages) {
        setMessages(undefined)
        logToggle.current?.focus()
      } else closeSettings()
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [help, messages])
  useEffect(() => {
    if (!guide || muted) return
    const game = engine.current
    const frame = requestAnimationFrame(() => game?.brief(true))
    return () => {
      cancelAnimationFrame(frame)
      game?.brief(false)
    }
  }, [guide, muted])
  function closeSettings() {
    setHelp(false)
    requestAnimationFrame(() => settingsToggle.current?.focus())
  }
  function update(p: Partial<Settings>) {
    const next = { ...settings, ...p }
    setSettings(next)
    if (p.chapter && p.chapter !== settings.chapter) engine.current?.preloadChapter(p.chapter)
    if (p.difficulty || p.chapter) setBest(readBest(next.difficulty, next.chapter))
    if (p.muted !== undefined) engine.current?.mute(p.muted)
    saveSettings(next)
  }
  const cycle = (d: number) => update({ difficulty: levels[(levels.indexOf(difficulty) + d + 3) % 3] })
  function saveParts(parts: Loadout) {
    setLoadout(parts)
    setArmory(false)
    try {
      localStorage.setItem(armoryKey, JSON.stringify(parts))
      setSavedParts('local')
    } catch {
      setSavedParts('session')
    }
  }
  useEffect(() => {
    if (!savedParts) return
    const timeout = window.setTimeout(() => setSavedParts(null), 3400)
    return () => window.clearTimeout(timeout)
  }, [savedParts])
  const play = (resume: boolean, next?: Chapter, checkpoint = false) => {
    if (screen === 'menu' && !seenGuide.current) {
      setGuide(true)
      return
    }
    if (next) update({ chapter: next })
    engine.current?.start(
      next ? { ...settings, chapter: next } : settings,
      resume,
      loadout,
      undefined,
      checkpoint ? 'checkpoint' : screen === 'lost',
    )
  }
  function enterMission() {
    seenGuide.current = true
    try {
      localStorage.setItem(guideKey, '1')
    } catch {}
    setGuide(false)
    play(false)
  }
  const toggleFull = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      setFullscreenAvailable(false)
    }
  }
  const levelName = { recruit: l('Recruit', '신병'), standard: l('Standard', '보통'), veteran: l('Veteran', '베테랑') }
  const paused = screen === 'paused',
    won = screen === 'won',
    failed = screen === 'lost',
    range = screen === 'range',
    playing = screen === 'playing' || range
  const locationInfo = paused && pausedCut?.time === 'ward' ? hospital : stage
  const next = order[chapter]
  const headline = paused
    ? l('Paused', '일시정지')
    : won
      ? chapter === 5
        ? l('Daybreak', '새벽')
        : chapter === 1
          ? l('Extracted', '탈출 성공')
          : l('Sector clear', '구역 돌파')
      : l('Signal lost', '작전 실패')
  const board = result && (won || failed)
  const lastHit = failed && result?.fatalHit ? describeHit(result.fatalHit, ko) : undefined
  const canRecover = !!(failed && result?.checkpoint && result.chapter === chapter && result.difficulty === difficulty)
  const jumpStage = chapter === 4 || chapter === 5
  function completionText() {
    const end = stage.complete[language]
    if (chapter === 1)
      return (result?.recovered
        ? l('Track crew rescued. ', '선로 정비반 구조 완료. ')
        : l('Track crew signal missed. ', '정비반 무전 미수신. ')) + end
    const n = result?.disarmed
    if (!n) return end
    return end + l(` ${n} breach ${n === 1 ? 'pod' : 'pods'} disarmed.`, ` 파쇄기 ${n}개 제거.`)
  }
  function failureHint() {
    if (lastHit) return lastHit.tip
    if (result?.podLoss)
      return result.busHP <= 0
        ? l(
            'A breach pod destroyed the bus. Shoot its red core in flight or cut it off the bus with your knife.',
            '파쇄기 폭발로 버스가 파괴됐습니다. 날아오는 붉은 코어를 쏘거나 버스에 붙으면 칼로 떼어 내세요.',
          )
        : l(
            'A breach pod killed the rescue team. Shoot the red core under the drone or cut it off the booth.',
            '파쇄기 폭발로 구조대원을 잃었습니다. 드론 아래 붉은 코어를 쏘거나 부스에 붙으면 칼로 떼어 내세요.',
          )
    if (result && result.hostageHP <= 0)
      return l(
        'The rescue team didn’t make it. Shoot the drones aiming at the hostages first.',
        '구조대원을 지키지 못했습니다. 인질을 조준하는 드론부터 격추하세요.',
      )
    if (result && result.busHP <= 0)
      return l(
        'The rescue bus was destroyed. Move close and press E or tap ◈ to repair it.',
        '구조 버스가 파괴되었습니다. 버스 가까이에서 E 키나 ◈ 버튼을 눌러 수리하세요.',
      )
    if (chapter === 5)
      return l(
        'Double jump over the blue wall. When the bridge breaks, overload B and shoot the core from the highest beam.',
        '푸른 전류 벽은 2단 점프로 넘으세요. 다리가 무너지면 B를 과부하시키고 가장 높은 철골에 올라 코어를 쏘세요.',
      )
    return l(
      'Break line of sight. Sidestep amber divers and take cover from blue sniper beams.',
      '주황색 돌격기는 옆으로 피하고 파란 조준선이 보이면 엄폐하세요.',
    )
  }
  const accessibility = [
    {
      key: 'largeCaptions',
      icon: <Captions />,
      name: l('Large captions', '큰 자막'),
      detail: l('Cutscenes and radio messages', '컷신과 무전의 글자를 키웁니다.'),
    },
    {
      key: 'reducedFlashes',
      icon: <SunDim />,
      name: l('Reduce flashes', '섬광 줄이기'),
      detail: l('Dim gunfire, sparks and hit effects', '총구 화염과 불꽃, 피격 효과를 줄입니다.'),
    },
  ] as const
  return (
    <main
      lang={ko ? 'ko' : 'en'}
      className={s.root}
      data-playing={playing}
      data-range={range}
      data-large-captions={settings.largeCaptions}
    >
      <canvas className={s.world} ref={canvas} aria-label="Seoul Blackout" />
      <canvas className={s.hud} ref={overlay} aria-hidden />
      <div className={s.touch} hidden={!playing}>
        <div className={s.stick}>
          <i data-stick />
        </div>
        {!range && chapter === 2 && (
          <button data-action="torch" aria-label={l('Flashlight', '손전등')}>
            <Flashlight />
          </button>
        )}
        {!range && jumpStage && (
          <button data-action="jump" aria-label={l('Jump', '점프')}>
            {l('JUMP', '점프')}
          </button>
        )}
        <button
          hidden={range}
          data-action="pause"
          aria-label={l('Pause', '일시정지')}
          onClick={() => engine.current?.pause()}
        >
          <Pause />
        </button>
        <button data-action="swap" aria-label={l('Cycle weapon', '무기 변경')}>
          <ArrowLeftRight />
        </button>
        <button data-action="fire" aria-label={weapon === 'knife' ? l('Slash', '베기') : l('Fire', '사격')}>
          {weapon === 'knife' ? <Swords /> : <Crosshair />}
        </button>
        <button data-action="aim" aria-label={weapon === 'knife' ? l('Thrust', '찌르기') : l('Aim', '조준')}>
          {weapon === 'knife' ? <Sword /> : <Focus />}
        </button>
        <button hidden={weapon === 'knife'} data-action="reload" aria-label={l('Reload', '재장전')}>
          <RotateCw />
        </button>
        <button hidden={range} data-action="grenade" aria-label={l('Grenade', '수류탄')}>
          G
        </button>
        <button hidden={range} data-action="use" aria-label={l('Interact', '상호작용')}>
          ◈
        </button>
      </div>
      {guide && <Briefing ko={ko} jumpStage={jumpStage} onStart={enterMission} onBack={() => setGuide(false)} />}
      {armory && (
        <Armory
          ko={ko}
          initial={loadout}
          onSave={saveParts}
          onBack={() => setArmory(false)}
          testing={range}
          ready={ready}
          onTest={(draft, gun) => engine.current?.start(settings, false, draft, gun)}
        />
      )}
      {range && (
        <div className={s.rangeActions}>
          <button onClick={() => engine.current?.resetRange()} aria-label={l('Reset range', '사격장 초기화')}>
            <RotateCcw /> <span>{l('Reset', '초기화')}</span>
            <kbd>T</kbd>
          </button>
          <button onClick={() => engine.current?.pause()} aria-label={l('Back to armory', '무기고로 돌아가기')}>
            <Wrench /> {l('Armory', '무기고')}
            <kbd>Esc</kbd>
          </button>
        </div>
      )}
      {!playing && !armory && (
        <div
          className={s.menu}
          style={
            paused || board
              ? undefined
              : {
                  backgroundImage:
                    chapter === 1
                      ? 'url(' + cover + ')'
                      : 'linear-gradient(90deg,#03090dd9,#03070b12),url(/games/seoul-blackout/chapter-' +
                        chapter +
                        '.webp)',
                }
          }
        >
          <div className={s.tint} />
          <header>
            <Link href="/#games" prefetch={false}>
              <ArrowLeft size={16} />
              {l('Games', '게임 목록')}
            </Link>
            <div className={s.icons}>
              {(paused || board) && !help && (
                <button
                  ref={logToggle}
                  className={s.logToggle}
                  aria-pressed={!!messages}
                  aria-label={l('Radio log', '무전 기록')}
                  onClick={() => setMessages(messages ? undefined : engine.current?.transcript())}
                >
                  <Radio size={17} />
                  <span>{l('Radio log', '무전 기록')}</span>
                </button>
              )}
              <button onClick={() => update({ ko: !ko })}>{l('한국어', 'EN')}</button>
              <button
                aria-label={muted ? l('Unmute', '소리 켜기') : l('Mute', '음소거')}
                onClick={() => update({ muted: !muted })}
              >
                {muted ? <VolumeX /> : <Volume2 />}
              </button>
              {fullscreenAvailable && (
                <button aria-label={l('Toggle fullscreen', '전체 화면 전환')} onClick={toggleFull}>
                  {full ? <Minimize2 /> : <Maximize2 />}
                </button>
              )}
            </div>
          </header>
          <section className={s.content} data-settings={help} data-loss={failed && !help && !messages}>
            {messages ? (
              <div className={s.panel + ' ' + s.archive}>
                <div className={s.row}>
                  <h2>{l('Radio log', '무전 기록')}</h2>
                  <button
                    onClick={() => {
                      setMessages(undefined)
                      logToggle.current?.focus()
                    }}
                    aria-label={l('Close', '닫기')}
                  >
                    <X />
                  </button>
                </div>
                <ol ref={logPane} tabIndex={0} aria-label={l('Most recent first', '최근 무전부터 보기')}>
                  {messages.map(({ time, from, text }, index) => (
                    <li key={index}>
                      <span>{from[language]}</span>
                      <small>
                        {time === 'start'
                          ? l('Opening', '작전 개시')
                          : time === 'end'
                            ? l('Departure', '구역 확보')
                            : time === 'ward'
                              ? hospital.hour + ' KST'
                              : time}
                      </small>
                      <p>{text[language]}</p>
                    </li>
                  ))}
                </ol>
              </div>
            ) : help ? (
              <div className={s.panel + ' ' + s.settings}>
                <div className={s.row}>
                  <h2>{l('Controls & settings', '조작 및 설정')}</h2>
                  <button ref={settingsClose} onClick={closeSettings} aria-label={l('Close', '닫기')}>
                    <X />
                  </button>
                </div>
                <div className={s.options}>
                  <div className={s.preferences}>
                    {accessibility.map(({ key, icon, name, detail }) => (
                      <button
                        key={key}
                        role="switch"
                        aria-checked={!!settings[key]}
                        aria-label={name}
                        aria-describedby={key + '-description'}
                        onClick={() => update({ [key]: !settings[key] })}
                      >
                        {icon}
                        <span>
                          {name}
                          <small id={key + '-description'}>{detail}</small>
                        </span>
                        <i aria-hidden />
                      </button>
                    ))}
                    <div className={s.sample} aria-label={l('Caption preview', '자막 미리보기')}>
                      <strong>{l('EUNCHAE  /  CONTROL', '은채  ·  관제실')}</strong>
                      {l('The last train is here.', '막차가 들어옵니다.')}
                    </div>
                    <label>
                      <Monitor /> {l('Graphics', '그래픽')}
                      <select
                        value={settings.quality}
                        onChange={(e) => update({ quality: e.target.value as Settings['quality'] })}
                      >
                        <option value="auto">{l('Auto', '자동')}</option>
                        <option value="high">{l('High', '높음')}</option>
                        <option value="low">{l('Performance', '성능 우선')}</option>
                      </select>
                    </label>
                    <label>
                      <Crosshair /> {l('Sensitivity', '감도')}
                      <input
                        type="range"
                        aria-label={l('Sensitivity', '감도')}
                        min=".25"
                        max="2"
                        step=".05"
                        value={settings.sensitivity}
                        onChange={(e) => update({ sensitivity: Number(e.target.value) })}
                      />
                      <span>{settings.sensitivity.toFixed(2)}</span>
                    </label>
                  </div>
                  <details className={s.bindings} open={matchMedia('(min-width: 940px) and (min-height: 600px)').matches}>
                    <summary>
                      <span>{l('Controls', '조작법')}</span>
                      <ChevronDown size={17} />
                    </summary>
                    <Controls ko={ko} />
                  </details>
                </div>
                <button className={s.cta} onClick={closeSettings}>
                  {l('Done', '완료')} <ArrowRight />
                </button>
              </div>
            ) : screen === 'recovering' ? (
              <div role="status">
                <h2>{l('Restoring graphics', '그래픽 복구 중')}</h2>
                <p>
                  {l(
                    'The game is paused. You can resume when the browser restores the display.',
                    '게임을 일시정지했습니다. 브라우저가 화면을 복구하면 이어서 플레이할 수 있습니다.',
                  )}
                </p>
                <button className={s.secondary} onClick={() => location.reload()}>
                  {l('Reload and reset mission', '임무를 초기화하고 새로고침')} <RotateCw />
                </button>
              </div>
            ) : screen === 'error' ? (
              <>
                <h2>{l('Unable to start', '게임을 시작할 수 없습니다')}</h2>
                <p>
                  {l(
                    'Check your connection and enable WebGL 2 and hardware acceleration in your browser.',
                    '인터넷 연결과 브라우저의 WebGL 2 및 하드웨어 가속 설정을 확인하세요.',
                  )}
                </p>
                <button className={s.cta} onClick={() => location.reload()}>
                  {l('Reload', '새로고침')} <RotateCw />
                </button>
              </>
            ) : (
              <>
                <div className={s.kicker}>
                  <i /> {l('Chapter', '챕터')} 0{chapter} / {locationInfo.title[language]}
                </div>
                {paused || board ? (
                  <h2 className={s.end}>{headline}</h2>
                ) : (
                  <h1>
                    SEOUL
                    <br />
                    BLACKOUT
                  </h1>
                )}
                {lastHit && (
                  <div className={s.lastHit}>
                    <Crosshair size={16} aria-hidden />
                    <strong>{lastHit.source}</strong>
                    <span>{lastHit.direction}</span>
                  </div>
                )}
                <p className={s.blurb}>
                  {won
                    ? completionText()
                    : failed
                      ? failureHint()
                      : paused && pausedCut
                        ? pausedCut.text[language] + ' — ' + pausedCut.from[language]
                        : stage.mission[language]}
                </p>
                {board && (
                  <div className={s.stats}>
                    {[
                      [l('Score', '점수'), result.score],
                      [l('Drones', '격추'), result.frags],
                      [l('Accuracy', '명중률'), result.accuracy + '%'],
                      [
                        l('Time', '시간'),
                        Math.floor(result.time / 60) + ':' + String(Math.floor(result.time % 60)).padStart(2, '0'),
                      ],
                    ].map(([label, n]) => (
                      <div key={label}>
                        {label}
                        <strong>{n}</strong>
                      </div>
                    ))}
                  </div>
                )}
                {!paused && (
                  <div className={s.level}>
                    <button onClick={() => cycle(-1)} aria-label={l('Previous difficulty', '이전 난이도')}>
                      <ChevronLeft />
                    </button>
                    <span>{levelName[difficulty]}</span>
                    <button onClick={() => cycle(1)} aria-label={l('Next difficulty', '다음 난이도')}>
                      <ChevronRight />
                    </button>
                  </div>
                )}
                <div className={s.actions} data-title={screen === 'menu'}>
                  <button
                    className={s.cta}
                    disabled={!ready}
                    onClick={() => play(paused, won ? next : undefined, canRecover)}
                  >
                    {!ready
                      ? l('Loading…', '불러오는 중…')
                      : paused
                        ? l('Resume', '계속하기')
                        : won && next
                          ? l('Next chapter', '다음 챕터')
                          : canRecover
                            ? l('From checkpoint', '체크포인트에서 계속')
                            : board
                              ? l('Play again', '다시 시작')
                              : l('Start mission', '임무 시작')}{' '}
                    <ArrowRight />
                  </button>
                  {screen === 'menu' && (
                    <button className={s.secondary} onClick={() => setArmory(true)}>
                      <Wrench />
                      {l('Armory', '무기고')}
                    </button>
                  )}
                  {canRecover || (won && next) ? (
                    <button className={s.secondary} onClick={() => play(false)}>
                      <RotateCw />
                      {l('Replay', '다시 시작')}
                    </button>
                  ) : (
                    <button ref={settingsToggle} className={s.secondary} onClick={() => setHelp(true)}>
                      <Settings2 />
                      {l('Settings', '조작 및 설정')}
                    </button>
                  )}
                </div>
                {screen === 'menu' && savedParts && (
                  <div role="status" className={s.saved}>
                    <Check />
                    {savedParts === 'local'
                      ? l('Loadout saved', '무기 설정을 저장했습니다')
                      : l('Equipped for this session', '이번 접속에만 적용됩니다')}
                  </div>
                )}
                {(paused || board) && (
                  <button
                    className={s.return}
                    onClick={() => {
                      engine.current?.title()
                      setScreen('menu')
                    }}
                  >
                    {l('Return to title', '타이틀로 돌아가기')}
                  </button>
                )}
              </>
            )}
          </section>
          {screen === 'menu' && !help && (
            <div className={s.chapters} role="group" aria-label={l('Chapter select', '챕터 선택')}>
              {order.map((n) => (
                <button key={n} aria-pressed={chapter === n} onClick={() => update({ chapter: n })}>
                  <span>0{n}</span>
                  <strong>{chapters[n].title[language]}</strong>
                  {cleared.includes(n) && <Check aria-label={l('Completed', '완료')} />}
                </button>
              ))}
            </div>
          )}
          <footer>
            <span className={s.pcInfo}>
              <Expand size={14} />
              {l('Mouse + keyboard', '마우스 + 키보드')}
            </span>
            <span className={s.mobileInfo}>{l('Landscape recommended', '가로 모드 권장')}</span>
            <span>{best ? l('Personal best  ', '최고 점수  ') + best : '서울  ·  ' + locationInfo.hour + ' KST'}</span>
          </footer>
        </div>
      )}
    </main>
  )
}
