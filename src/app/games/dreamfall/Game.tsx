'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  ArrowUp,
  CircleHelp,
  CornerUpLeft,
  CornerUpRight,
  Footprints,
  Mail,
  Map as MapIcon,
  Pause,
  RotateCcw,
  Undo2,
  X,
  SkipForward,
  Stamp,
  Move,
  MoveHorizontal,
  CircleDot,
  CheckCircle2,
  Cog,
} from 'lucide-react'
import type { Display, mount } from '@/dreamfall/game'
import { clue, faceName, goal, hint } from '@/dreamfall/guide'
import { stageNames, total } from '@/dreamfall/levels'
import { drawDiagram } from '@/dreamfall/diagram'
import { checkpoints, markCount, order, type State } from '@/dreamfall/puzzle'
import RouteMap, { MiniRoute } from './RouteMap'
import Menu from './Menu'
import { mountMobileDisplay, type MobileDisplay } from './mobileDisplay'
import s from './game.module.css'

type Act = (action: string, value?: number) => void
function Diagram({ state }: { state: Display }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (ctx) drawDiagram(ctx, state.p, state.ko)
  }, [state])
  return (
    <canvas
      ref={ref}
      width={600}
      height={360}
      className={s.diagram}
      aria-label={state.ko ? '퍼즐 예상도' : 'Puzzle preview'}
    />
  )
}

function Letter({ state, act }: { state: Display; act: Act }) {
  const [tier, setTier] = useState(0)
  const { ko, p } = state
  const l = (a: string, b: string) => (ko ? a : b)
  return (
    <div className={s.veil}>
      <section className={s.sheet} role="dialog" aria-modal aria-label={l('배달 기록', 'Delivery notes')}>
        <button className={s.close} onClick={() => act('letter')} aria-label={l('닫기', 'Close')}>
          <X />
        </button>
        <small>SUPYEONG · 05:59　/　{String(p.level).padStart(2, '0')}</small>
        <h2>{l('수평동 17번지', '17 Supyeong-dong')}</h2>
        <p>{clue(p.level, ko)}</p>
        <strong>{goal(p.level, ko, p)}</strong>
        {state.guide.showMap && <Diagram state={state} />}
        {tier > 0 && <p aria-live="polite">{hint(p, ko, tier)}</p>}
        <div>
          <button
            onClick={() => setTier(tier + 1)}
            disabled={tier === (state.guide.showMap && p.stage === 6 && p.part === 1 ? 3 : 2)}
          >
            <CircleHelp size={17} />
            {tier ? l('다음 단서', 'Next hint') : l('단서 보기', 'Show hint')}
          </button>
          <button onClick={() => act('letter')}>{l('계속하기', 'Continue')}　→</button>
        </div>
      </section>
    </div>
  )
}

function progress(p: State, ko: boolean) {
  const l = (a: string, b: string) => (ko ? a : b)
  const links = l('연결', 'Links')
  switch (p.stage) {
    case 2:
    case 3:
      return `${links} ${p.part} / 2`
    case 4:
      return `${links} ${p.part} / 3`
    case 5:
    case 8:
      return `${l('엽서', 'Cards')} ${p.part} / 2`
    case 6:
      return p.part === 2 ? l('분류 완료', 'Sorted') : l('분류 중', 'Sorting')
    case 7:
      return `${l('승강기', 'Lift')} ${p.part} / 2`
    case 9:
      // Side tracks have their own node ids, not a position along the route.
      return p.lift === order(p).length ? `${links} ${p.part} / 1` : l('지붕 이동', 'Rooftops')
    default:
      return ''
  }
}

function FirstCrossing({
  cue,
  ko,
  touch,
  act,
}: {
  cue: NonNullable<Display['lesson']>
  ko: boolean
  touch: boolean
  act: Act
}) {
  const l = (k: string, en: string) => (ko ? k : en)
  const move = touch ? l('왼쪽 패드를 위로 밀기', 'Slide the left pad up') : l('앞으로 이동', 'Move forward')
  const shift = touch ? l('딛기 누르기', 'Tap Step') : l('중력 전환', 'Shift gravity')
  const {
    icon: Icon,
    title,
    keys,
    instruction,
  } = {
    walk: {
      icon: Footprints,
      title: l('은빛 발자국까지 걸어가세요', 'Walk to the silver footprints'),
      keys: ['W'],
      instruction: move,
    },
    choose: {
      icon: MoveHorizontal,
      title: l('여기서 중력을 바꿀 수 있어요', 'You can shift gravity here'),
      keys: ['A', 'D'],
      instruction: touch
        ? l('왼쪽 패드를 좌우로 밀어 벽 선택', 'Slide the left pad sideways to choose a wall')
        : l('옆으로 움직여 벽 선택', 'Move sideways to choose a wall'),
    },
    left: {
      icon: CornerUpLeft,
      title: l('왼쪽 벽이 바닥이 돼요', 'The left wall becomes your floor'),
      keys: ['F'],
      instruction: shift,
    },
    right: {
      icon: CornerUpRight,
      title: l('오른쪽 벽이 바닥이 돼요', 'The right wall becomes your floor'),
      keys: ['F'],
      instruction: shift,
    },
    band: {
      icon: CircleDot,
      title: l('금빛 띠를 지나면 표식을 얻어요', 'Cross the gold band to collect a mark'),
      keys: ['W'],
      instruction: move,
    },
    map: {
      icon: MapIcon,
      title: l('지도에서 남은 표식을 찾아보세요', 'Find the remaining marks on the map'),
      keys: ['Tab'],
      instruction: touch ? l('미니맵 누르기', 'Tap the minimap') : l('전체 지도 열기', 'Open map'),
    },
  }[cue]
  return (
    <aside className={s.lesson}>
      <Icon size={26} strokeWidth={1.75} aria-hidden />
      <div role="status" aria-atomic="true">
        <strong>{title}</strong>
        <span>
          {!touch && keys.map((key) => <kbd key={key}>{key}</kbd>)}
          {instruction}
        </span>
      </div>
      <button aria-label={l('튜토리얼 닫기', 'Dismiss tutorial')} onClick={() => act('dismissLesson')}>
        <X size={17} />
      </button>
    </aside>
  )
}

function Overlay({ state, act, mobile }: { state: Display; act: Act; mobile?: MobileDisplay }) {
  const { ko, mode, touch, waiting, p, guide } = state
  const l = (a: string, b: string) => (ko ? a : b)
  if (mode === 'title' || mode === 'pause' || mode === 'complete')
    return (
      <>
        <Menu {...state} mode={mode} canResume={mode === 'pause'} onAction={act} mobile={mobile} />
        {!state.saved && <span className={s.warning}>{l('브라우저 저장 불가', 'Storage unavailable')}</span>}
      </>
    )
  if (mode === 'map') return <RouteMap p={p} ko={ko} touch={touch} onClose={() => act('map')} />
  if (mode === 'letter') return <Letter state={state} act={act} />
  if (mode === 'story' || mode === 'restore')
    return (
      <div className={s.filmControls}>
        {mode === 'story' && waiting ? (
          <button className={s.stamp} onClick={() => act('stamp')}>
            <Stamp size={20} />
            {!touch && 'E  ·  '}
            {l('답장에 도장 찍기', 'Stamp your reply')}
          </button>
        ) : (
          <button onClick={() => act('skip')}>
            <SkipForward size={14} />
            {l('건너뛰기', 'Skip')}
          </button>
        )}
        <button
          onClick={() => act('pause')}
          aria-label={state.replay ? l('뒤로', 'Back') : l('일시정지', 'Pause')}
        >
          {state.replay ? <X size={16} /> : <Pause size={16} />}
        </button>
      </div>
    )
  const stage = String(p.level).padStart(2, '0')
  const marks = checkpoints(p)
  const collected = markCount(p)
  const allMarks = collected === marks.length
  const status = progress(p, ko)
  const mapLabel = l('전체 경로 지도', 'Full route map')
  const lesson = state.notice ? null : state.lesson
  const PadIcon =
    lesson === 'walk' || lesson === 'band' ? ArrowUp : lesson === 'choose' ? MoveHorizontal : Move
  return (
    <div className={s.hud} data-touch={touch} data-lesson={lesson ?? undefined}>
      <header className={s.tray}>
        <div>
          <small>
            {stage} / {total}　·　{stageNames[p.level - 1][ko ? 0 : 1]}
          </small>
          <p>{goal(p.level, ko, p)}</p>
          {marks.length > 0 && (
            <div className={s.progress}>
              <span data-collected={allMarks}>
                {allMarks ? <CheckCircle2 size={14} /> : <CircleDot size={14} />}
                {l('표식', 'Marks')} {collected} / {marks.length}
              </span>
              {status && <span>{status}</span>}
            </div>
          )}
        </div>
        <div className={s.tools}>
          {state.canUndo && (
            <button onClick={() => act('undo')} aria-label={l('되돌리기', 'Undo')}>
              <Undo2 size={18} />
              {!touch && 'Z'}
            </button>
          )}
          <button
            className={s.mapButton}
            onClick={() => act('map')}
            aria-label={mapLabel}
            aria-keyshortcuts="Tab"
            title={mapLabel}
          >
            <MapIcon size={18} />
            {!touch && 'Tab'}
          </button>
          <button
            onClick={() => act('letter')}
            aria-label={l('봉투와 단서', 'Letter and hints')}
            aria-keyshortcuts="H"
          >
            <Mail size={19} />
            {!touch && 'H'}
          </button>
          <button onClick={() => act('pause')} aria-label={l('일시정지', 'Pause')}>
            <Pause size={18} />
          </button>
        </div>
      </header>
      {!guide.inside && !guide.showMap && (
        <button
          className={s.routeMini}
          onClick={() => act('map')}
          aria-label={l('미니맵 확대', 'Expand minimap')}
        >
          <MiniRoute p={p} ko={ko} />
        </button>
      )}
      {guide.showMap && (
        <aside className={s.mini}>
          <Diagram state={state} />
        </aside>
      )}
      <span className={s.dot} />
      {guide.inside && (
        <div className={s.layer}>
          <small>
            {p.stage === 10
              ? l('마지막 꿈', 'LAST DREAM')
              : p.layer === 2
                ? l('꿈 Ⅲ  /  우표', 'III  /  STAMP')
                : l('꿈 Ⅱ  /  엽서', 'II  /  POSTCARD')}
          </small>
          <strong>{faceName(p.face, ko)}</strong>
          {p.layer > 0 && (
            <button onClick={() => act('cancel')}>
              <RotateCcw size={14} />
              {!touch && 'Q · '}
              {l('취소', 'Cancel')}
            </button>
          )}
        </div>
      )}
      {lesson ? (
        <FirstCrossing cue={lesson} ko={ko} touch={touch} act={act} />
      ) : (
        (state.notice || guide.message || guide.action) && (
          <div
            className={s.prompt}
            data-flash={!!state.notice}
            data-wheel={!state.notice && guide.atWheel}
            aria-live="polite"
          >
            {!state.notice && !touch && !guide.inside && guide.canUse && <kbd>E</kbd>}
            {!state.notice && !touch && guide.atWheel && !guide.canUse && <kbd>A / D</kbd>}
            {state.notice || guide.message}
            {!state.notice && guide.action && <small>{guide.action}</small>}
          </div>
        )
      )}
      {!touch && !lesson && (
        <div className={s.keys}>
          {guide.inside
            ? l('A / D 방향　 F 딛기　 E 행동', 'A / D Choose side　 F Step　 E Use')
            : l(
                'W 전진　 S 후진　 A / D 면 선택　 F 딛기　 E 행동　 Tab 지도',
                'W Forward　 S Back　 A / D Side　 F Step　 E Use　 Tab Map',
              )}
        </div>
      )}
      {touch && (
        <>
          <div className={s.pad}>
            <PadIcon size={30} />
          </div>
          <div className={s.actions}>
            {guide.canUse && (
              <button onClick={() => act('use')} data-wheel={guide.atWheel}>
                {guide.atWheel && <Cog size={18} aria-hidden />}
                {guide.name}
              </button>
            )}
            <button data-live={guide.canStep} onClick={() => act('step')}>
              <Footprints size={20} />
              {l('딛기', 'Step')}
            </button>
          </div>
        </>
      )}
    </div>
  )
}

export default function Game({ cover }: { cover: string }) {
  const root = useRef<HTMLElement>(null)
  const gpu = useRef<HTMLCanvasElement>(null)
  const flat = useRef<HTMLCanvasElement>(null)
  const story = useRef<HTMLCanvasElement>(null)
  const driver = useRef<ReturnType<typeof mount> | null>(null)
  const display = useRef<ReturnType<typeof mountMobileDisplay> | null>(null)
  const [mobile, setMobile] = useState<MobileDisplay>()
  const [state, setState] = useState<Display>()
  const [error, setError] = useState(false)
  useEffect(() => {
    if (!state?.touch || !root.current) return
    display.current = mountMobileDisplay(root.current, setMobile)
    return () => {
      display.current?.dispose()
      display.current = null
    }
  }, [state?.touch])
  const act: Act = (name, value) => {
    if (name !== 'fullscreen') driver.current?.handle(name, value)
    display.current?.handle(name)
  }
  useEffect(() => {
    let closed = false
    import('@/dreamfall/game')
      .then(({ mount }) => {
        if (closed) return
        driver.current = mount(gpu.current!, flat.current!, story.current!, setState)
      })
      .catch((err) => {
        if (!closed) {
          console.error(err)
          setError(true)
        }
      })
    return () => {
      closed = true
      driver.current?.dispose()
      driver.current = null
    }
  }, [])
  return (
    <main
      ref={root}
      className={s.game}
      lang={state?.ko ? 'ko' : 'en'}
      style={{ backgroundImage: 'url(' + cover + ')' }}
    >
      <canvas className={s.screen} ref={gpu} />
      <canvas className={s.screen} ref={flat} hidden />
      <canvas
        className={s.screen}
        ref={story}
        hidden={state?.mode !== 'story' && state?.mode !== 'restore'}
      />
      {state ? (
        <Overlay state={state} act={act} mobile={mobile} />
      ) : (
        <div className={s.loader} role="status">
          {error ? (
            <>
              <Link href="/#games">← Games</Link>
              <button onClick={() => location.reload()}>다시 시도 / Retry</button>
            </>
          ) : (
            'D R E A M F A L L'
          )}
        </div>
      )}
    </main>
  )
}
