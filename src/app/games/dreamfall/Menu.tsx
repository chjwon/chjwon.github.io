'use client'

import { useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  LockKeyhole,
  Maximize,
  Minimize,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react'
import type { MenuProps as BaseMenuProps } from '@/dreamfall/interface'
import { firstLevel, groupOf, milestones, restorationStart, stageNames, total } from '@/dreamfall/levels'
import type { MobileDisplay } from './mobileDisplay'
import m from './menu.module.css'

type Names = [string, string][]
type MenuProps = BaseMenuProps & { mobile?: MobileDisplay }
const chapters: Names = [
  ['사라진 주소', 'The Missing Address'],
  ['엽서 안쪽', 'Inside the Postcard'],
  ['낯익은 골목', 'A Familiar Alley'],
  ['답장', 'The Reply'],
]
const chaptersAt = [1, 4, 7, 10].map(firstLevel)

const storyNames: Names = [
  ['주소 없음', 'Address Unknown'],
  ['창 너머의 그림자', 'A Passing Shadow'],
  ['끊어진 길', 'A Broken Route'],
  ['별을 붙여 두면', 'A Star in the Window'],
  ['금빛 소인', 'A Golden Mark'],
  ['유리를 두드리는 소리', 'A Tap on Glass'],
  ['키를 잰 흔적', 'Growing Taller'],
  ['연필 소리', 'Pencil on Paper'],
  ['종이 고래', 'The Paper Whale'],
  ['아홉 살의 편지', 'The Letter'],
  ['답장', 'The Reply'],
]

const sceneNames: Names = storyNames.flatMap((story, i) => {
  const place = stageNames[milestones[i] - 1]
  return place ? [story, [place[0] + ' · 복구', place[1] + ' · Restored']] : [story]
})
const sceneId = (i: number) => (i % 2 ? restorationStart + (i - 1) / 2 : i / 2)
const number = (value: number) => String(value).padStart(2, '0')
type Page = 'home' | 'settings' | 'controls' | 'levels' | 'scenes' | 'new' | 'restart'

function Postmark({ dawn = false }) {
  return (
    <svg className={m.postmark} viewBox="0 0 126 60" aria-hidden="true" fill="none" stroke="currentColor">
      <circle cx="30" cy="30" r="28" strokeWidth="1.6" />
      <circle cx="30" cy="30" r="24.5" strokeDasharray="1.2 2.5" />
      <path
        d="M30 8 32.8 20.2 45 23 32.8 25.8 30 38 27.2 25.8 15 23 27.2 20.2Z"
        fill="currentColor"
        stroke="none"
      />
      <path d="m22 15 3 3m10 10 3 3m0-16-3 3M25 28l-3 3M11 35h12m14 0h12" />
      <text
        x="30"
        y="45"
        fill="currentColor"
        textAnchor="middle"
        stroke="none"
        fontSize="8"
        fontFamily="monospace"
        letterSpacing="0.7"
      >
        {dawn ? '06:00' : '05:59'}
      </text>
      {[0, 6, 12, 18].map((y) => (
        <path key={y} transform={`translate(0 ${y})`} d="M53 21q9-6 18 0t18 0 18 0 18 0" strokeWidth="1.25" />
      ))}
    </svg>
  )
}

// Reset the subpage when returning to the title, but preserve it on preference changes.
export default function Menu(props: MenuProps) {
  return <MenuScreen key={props.mode} {...props} />
}

function MenuScreen({
  mode,
  current,
  unlocked,
  completedLevels = [],
  seenIntros,
  testMode,
  finished,
  canResume,
  ko,
  sound,
  voice,
  reduced,
  quality,
  mobile,
  onAction,
}: MenuProps) {
  const [page, setPage] = useState<Page>('home')
  const [chapter, setChapter] = useState(
    () => chaptersAt.filter((start) => start <= (current || unlocked)).length - 1,
  )
  const [touch, setTouch] = useState(false)
  const scroll = useRef<HTMLDivElement>(null)
  const clearedLabel = useId()
  const l = (kr: string, en: string) => (ko ? kr : en)
  const pause = mode === 'pause'
  const hasSave = current > 0
  const main = page === 'home'
  const fullscreen = mobile === 'active'
  const fullLabel = fullscreen ? l('전체화면 종료', 'Exit fullscreen') : l('전체화면', 'Enter fullscreen')
  const displayHint =
    mobile === 'ios'
      ? l(
          '화면을 넓게 쓰려면 Safari에서 공유 → 홈 화면에 추가 후 웹 앱으로 여세요.',
          'For a larger view in Safari, tap Share → Add to Home Screen, then open as a web app.',
        )
      : mobile === 'blocked'
        ? l(
            '전체화면이 차단됐어요. 소리 옆 버튼으로 다시 시도하세요.',
            'Fullscreen was blocked. Tap the button next to sound to retry.',
          )
        : mobile === 'unsupported'
          ? l('이 브라우저에서는 창 크기에 맞춰 플레이합니다.', 'The game will fit your browser window.')
          : ''
  const library = page === 'levels' || page === 'scenes'
  const scenes = page === 'scenes'
  const sceneLocked = (id: number) => {
    if (id >= restorationStart) return !completedLevels.includes(milestones[id - restorationStart])
    if (id === milestones.length) return !finished
    return (
      id >= groupOf(unlocked) &&
      !seenIntros.includes(id) &&
      !completedLevels.some((level) => groupOf(level) === id + 1)
    )
  }
  const first = scenes ? 1 : chaptersAt[chapter]
  const last = scenes ? sceneNames.length : (chaptersAt[chapter + 1] ?? total + 1) - 1
  const currentName = stageNames[current - 1]?.[ko ? 0 : 1]
  const title = {
    home: pause ? l('일시정지', 'Paused') : 'DREAMFALL',
    controls: l('조작법', 'Controls'),
    settings: l('설정', 'Settings'),
    levels: l('스테이지 선택', 'Stage Select'),
    scenes: l('장면 다시 보기', 'Story Archive'),
    new: l('처음부터 시작할까요?', 'Start a new game?'),
    restart: l('다시 시작할까요?', 'Restart this stage?'),
  }[page]

  useEffect(() => {
    setTouch(window.matchMedia('(pointer: coarse)').matches)
  }, [])

  useEffect(() => {
    const container = scroll.current
    if (!container) return
    container.scrollTop = 0
    container.focus({ preventScroll: true })
  }, [page])

  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (event.key === 'Escape' && !event.repeat) {
        if (!main) setPage('home')
        else if (pause && canResume) onAction('back')
        else if (mode === 'complete') onAction('title')
        else return
        event.preventDefault()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [main, pause, canResume, mode, onAction])

  const controls = touch
    ? [
        [
          l('왼쪽 패드', 'Left pad'),
          l('이동 · 갈림길에서는 좌우로 길 선택', 'Walk or move sideways to pick a branch'),
        ],
        [l('오른쪽 드래그', 'Drag right side'), l('둘러보기', 'Look around')],
        [l('딛기', 'Step'), l('발자국에서 눌러 중력 전환', 'Tap at the footprints to shift gravity')],
        [l('행동 버튼', 'Action'), l('돌리기, 꿈에 들어가기, 깨기', 'Turn, enter a dream, or wake up')],
        [l('지도', 'Map'), l('전체 경로 지도 열기', 'Open the full route map')],
        [
          l('봉투', 'Envelope'),
          l('목표 확인 · 필요할 때 힌트 보기', 'Read your objective and optional hints'),
        ],
        [l('되돌리기', 'Undo'), l('한 수 되돌리기', 'Undo the last move')],
        [l('취소', 'Cancel'), l('꿈에 들어가기 전으로 돌아가기', 'Leave the dream without changes')],
        [l('일시정지', 'Pause'), l('잠시 멈추고 메뉴 열기', 'Pause and open the menu')],
      ]
    : [
        ['W A S D', l('이동', 'Walk')],
        [l('마우스 / 드래그', 'Mouse / drag'), l('둘러보기', 'Look around')],
        ['A / D', l('갈림길에서 왼쪽 또는 오른쪽 선택', 'Choose left or right at a fork')],
        [l('F / 좌클릭', 'F / Left click'), l('발자국에서 중력 전환', 'Shift gravity at the footprints')],
        ['E', l('돌리기, 꿈에 들어가기, 깨기', 'Turn, enter a dream, or wake up')],
        ['Tab', l('전체 경로 지도 열기와 닫기', 'Toggle the full route map')],
        ['H', l('목표 확인 · 필요할 때 힌트 보기', 'Read your objective and optional hints')],
        ['Z', l('한 수 되돌리기', 'Undo the last move')],
        ['Q', l('꿈에 들어가기 전으로 돌아가기', 'Leave the dream without changes')],
        ['Esc', l('일시정지 / 계속하기', 'Pause or resume')],
      ]

  const primary = (label: string, action: string, detail?: string) => (
    <button className={m.primary} onClick={() => onAction(action)}>
      <span>
        {label}
        {detail && <small>{detail}</small>}
      </span>
      <ArrowRight size={21} strokeWidth={1.4} aria-hidden />
    </button>
  )
  const open = (p: Page, label: string) => (
    <button
      className={m.item}
      aria-label={label}
      onClick={() => {
        if (p === 'levels') setChapter(chaptersAt.filter((n) => n <= (current || unlocked)).length - 1)
        setPage(p)
      }}
    >
      {label}
      {p === 'levels' && testMode && <small className={m.playtest}>Playtest</small>}
    </button>
  )

  return (
    <div className={m.overlay} lang={ko ? 'ko' : 'en'} data-still={reduced} data-dim={!main || pause}>
      <div className={m.top}>
        {!main ? (
          <button className={m.back} onClick={() => setPage('home')}>
            <ArrowLeft size={16} />
            {l('뒤로', 'Back')}
          </button>
        ) : pause ? (
          <span className={m.wordmark}>DREAMFALL</span>
        ) : (
          <Link className={m.back} href="/#games" prefetch={false}>
            <ArrowLeft size={16} />
            {l('게임 목록', 'Games')}
          </Link>
        )}
        <div className={m.quick}>
          <button onClick={() => onAction('sound')} aria-pressed={sound} aria-label={l('소리', 'Sound')}>
            {sound ? <Volume2 size={18} aria-hidden /> : <VolumeX size={18} aria-hidden />}
          </button>
          {(fullscreen || mobile === 'ready' || mobile === 'blocked') && (
            <button onClick={() => onAction('fullscreen')} aria-label={fullLabel} title={fullLabel}>
              {fullscreen ? <Minimize size={18} aria-hidden /> : <Maximize size={18} aria-hidden />}
            </button>
          )}
          <i aria-hidden />
          <button
            onClick={() => ko && onAction('language')}
            aria-pressed={!ko}
            lang="en"
            aria-label="English"
          >
            EN
          </button>
          <button onClick={() => !ko && onAction('language')} aria-pressed={ko} lang="ko" aria-label="한국어">
            한국어
          </button>
        </div>
      </div>
      {mobile && (main || page === 'levels' || page === 'new') && (
        <div className={m.rotate}>
          <svg
            width="32"
            height="26"
            viewBox="0 0 32 26"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden
          >
            <rect x="3" y="10" width="26" height="14" rx="3" />
            <path d="M25 15v4M6 7a11 11 0 0 1 18 0m-5 0h5V2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {l('휴대폰을 가로로 돌려 보세요', 'Turn your phone sideways for a wider view')}
        </div>
      )}
      <div className={m.scroll} ref={scroll} tabIndex={-1} aria-label={title}>
        <div key={page} className={main ? m.home : m.inner}>
          {main && (
            <>
              {mode === 'title' && (
                <div className={m.logo}>
                  <Postmark />
                  <h1 lang="en">DREAMFALL</h1>
                  <p>{l('수평동 17번지', '17 Supyeong-dong')}</p>
                  {displayHint && <div className={m.displayHint}>{displayHint}</div>}
                </div>
              )}
              {pause && (
                <div className={m.paused}>
                  {currentName && (
                    <p>
                      {number(current)} &nbsp; / &nbsp; {currentName}
                    </p>
                  )}
                  <h1>{title}</h1>
                  {displayHint && <div className={m.displayHint}>{displayHint}</div>}
                </div>
              )}
              {mode === 'complete' && (
                <div className={m.postcard}>
                  <Postmark dawn />
                  <p>{l('수평동 17번지', '17 Supyeong-dong')}</p>
                  <h1>{l('찾았어.', 'I found it.')}</h1>
                  <small>{l('답장을 보냈습니다', 'Reply delivered')}</small>
                </div>
              )}
              <div className={m.options}>
                {mode === 'title' &&
                  (hasSave
                    ? primary(l('이어하기', 'Continue'), 'continue', number(current) + '  /  ' + currentName)
                    : primary(l('새 게임', 'New Game'), 'new'))}
                {pause && canResume && primary(l('계속하기', 'Resume'), 'back')}
                {mode === 'complete' && primary(l('처음 화면으로', 'Return to Title'), 'title')}
                {open('levels', l('스테이지 선택', 'Stage Select'))}
                {mode === 'title' && hasSave && open('new', l('새 게임', 'New Game'))}
                {pause && canResume && open('restart', l('스테이지 다시 시작', 'Restart Stage'))}
                {(hasSave || finished || pause) && open('scenes', l('장면 다시 보기', 'Story Archive'))}
                {mode !== 'complete' && open('controls', l('조작법', 'Controls'))}
                {mode !== 'complete' && open('settings', l('설정', 'Settings'))}
                {pause && (
                  <button className={m.item} onClick={() => onAction('title')}>
                    {l('처음 화면으로', 'Return to Title')}
                  </button>
                )}
                {mode === 'complete' && (
                  <small className={m.credit}>DREAMFALL &nbsp; / &nbsp; Jae Won Choi</small>
                )}
              </div>
            </>
          )}
          {!main && <h2>{title}</h2>}
          {library && (
            <>
              {!scenes && testMode && (
                <p className={m.progress}>
                  <span className={m.playtest}>Playtest</span>
                  {l('모든 스테이지 선택 가능', 'All stages available')}
                  <span>
                    {completedLevels.length} / {total} {l('완료', 'cleared')}
                  </span>
                </p>
              )}
              <p className={m.note}>
                {scenes
                  ? l('열린 장면을 다시 감상합니다.', 'Revisit the scenes you’ve unlocked.')
                  : l(
                      '선택한 스테이지의 시작 지점에 자동 저장됩니다.',
                      'Your checkpoint moves to the start of the stage you choose.',
                    )}
              </p>
              {!scenes && (
                <div className={m.chapters}>
                  <div className={m.choices} role="group" aria-label={l('챕터', 'Chapter')}>
                    {chaptersAt.map((start, i) => (
                      <button
                        key={i}
                        aria-pressed={chapter === i}
                        aria-label={l(`${i + 1}장`, `Chapter ${i + 1}`)}
                        title={chapters[i][ko ? 0 : 1]}
                        onClick={() => setChapter(i)}
                      >
                        {['I', 'II', 'III', 'IV'][i]}
                        <small>
                          {number(start)}–{number((chaptersAt[i + 1] ?? total + 1) - 1)}
                        </small>
                      </button>
                    ))}
                  </div>
                  <p aria-live="polite">{chapters[chapter][ko ? 0 : 1]}</p>
                </div>
              )}
              <span hidden id={clearedLabel}>
                {l('클리어한 스테이지', 'Stage cleared')}
              </span>
              <div className={m.library}>
                {(scenes ? sceneNames : stageNames).slice(first - 1, last).map((names, index) => {
                  const i = first + index - 1
                  const locked = scenes ? sceneLocked(sceneId(i)) : !testMode && i >= unlocked
                  const selected = !scenes && current === i + 1
                  const cleared = !scenes && completedLevels.includes(i + 1)
                  return (
                    <button
                      key={i}
                      disabled={locked}
                      aria-current={selected || undefined}
                      aria-describedby={cleared ? clearedLabel : undefined}
                      onClick={() => onAction(scenes ? 'replay' : 'level', scenes ? sceneId(i) : i + 1)}
                    >
                      <span className={m.index}>{number(i + 1)}</span>
                      {locked ? l('잠김', 'Locked') : names[ko ? 0 : 1]}
                      <span className={m.status} aria-hidden>
                        {locked && <LockKeyhole size={14} />}
                        {!locked && scenes && <Play size={14} />}
                        {cleared && <Check size={16} />}
                        {selected && <ArrowRight size={16} />}
                      </span>
                    </button>
                  )
                })}
              </div>
            </>
          )}
          {page === 'settings' && (
            <div className={m.settings}>
              <div>
                <span>
                  {l('소리', 'Sound')}
                  <small>{l('전체 소리', 'Master audio')}</small>
                </span>
                <button
                  role="switch"
                  aria-checked={sound}
                  aria-label={l('소리', 'Sound')}
                  onClick={() => onAction('sound')}
                >
                  {sound ? l('켜짐', 'On') : l('꺼짐', 'Off')}
                  <i />
                </button>
              </div>
              <div>
                <span>
                  {l('영어 대사 음성', 'English dialogue')}
                  <small>
                    {l('자막은 선택한 언어로 표시됩니다.', 'Subtitles follow the selected language.')}
                  </small>
                </span>
                <button
                  role="switch"
                  aria-checked={voice}
                  aria-label={l('영어 대사 음성', 'English dialogue')}
                  onClick={() => onAction('voice')}
                >
                  {voice ? l('켜짐', 'On') : l('꺼짐', 'Off')}
                  <i />
                </button>
              </div>
              <div>
                {l('화질', 'Quality')}
                <div className={m.choices} role="group" aria-label={l('화질', 'Quality')}>
                  {[l('자동', 'Auto'), l('높음', 'High'), l('낮음', 'Low')].map((name, i) => (
                    <button
                      key={i}
                      aria-pressed={['auto', 'high', 'low'][i] === quality}
                      onClick={() => onAction('quality', i)}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                {l('화면 움직임 줄이기', 'Reduce motion')}
                <button
                  role="switch"
                  aria-checked={reduced}
                  aria-label={l('화면 움직임 줄이기', 'Reduce motion')}
                  onClick={() => onAction('reduced')}
                >
                  {reduced ? l('켜짐', 'On') : l('꺼짐', 'Off')}
                  <i />
                </button>
              </div>
              <p className={m.note}>
                {l(
                  '화면이 회전할 때 어지러우면 움직임 줄이기를 켜세요.',
                  'Turn on reduced motion if camera rotations feel uncomfortable.',
                )}
              </p>
            </div>
          )}
          {page === 'controls' && (
            <>
              <div className={m.choices} role="group" aria-label={l('조작 기기', 'Input device')}>
                <button aria-pressed={!touch} onClick={() => setTouch(false)}>
                  {l('키보드와 마우스', 'Keyboard & mouse')}
                </button>
                <button aria-pressed={touch} onClick={() => setTouch(true)}>
                  {l('터치', 'Touch')}
                </button>
              </div>
              <p className={m.note}>
                {l(
                  '갈림길에서는 가고 싶은 쪽으로 움직인 뒤 디디세요. 표식이 있는 면을 걸어 지나가면 표식을 모을 수 있습니다.',
                  'At a fork, move toward the side you want, then step. Collect each mark by walking over it on its surface.',
                )}
              </p>
              <dl className={m.controls}>
                {controls.map(([key, text]) => (
                  <div key={key}>
                    <dt>{key}</dt>
                    <dd>{text}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
          {(page === 'new' || page === 'restart') && (
            <>
              <p className={m.note}>
                {page === 'new'
                  ? l(
                      '첫 스테이지부터 다시 시작합니다. 클리어 기록과 이미 열린 장면은 유지됩니다.',
                      'Start again at the first stage. Cleared stages and unlocked scenes are kept.',
                    )
                  : l(
                      '이 스테이지에서 푼 퍼즐이 초기화됩니다.',
                      'Puzzles in this stage will return to their starting positions.',
                    )}
              </p>
              <div className={m.options}>
                {primary(
                  page === 'new' ? l('새 게임 시작', 'Start New Game') : l('다시 시작', 'Restart Stage'),
                  page,
                )}
                {open('home', l('취소', 'Cancel'))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
