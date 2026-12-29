'use client'

import { useEffect, useId, useRef } from 'react'
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Crosshair,
  Flashlight,
  Focus,
  Move,
  Pause,
  RotateCw,
} from 'lucide-react'
import s from './briefing.module.css'

function MouseDiagram({ ko }: { ko: boolean }) {
  return (
    <div className={s.mouse}>
      <div>
        <strong>{ko ? '좌클릭' : 'Left click'}</strong>
        {ko ? '사격 / 베기' : 'Fire / slash'}
      </div>
      <svg viewBox="0 0 102 146" fill="none" aria-hidden="true">
        <path
          d="M51 3C17 3 9 19 7 48L4 92Q3 143 51 143T98 92L95 48C93 19 85 3 51 3Z"
          fill="#101e27"
          stroke="#a5b7bf"
          strokeWidth="2"
        />
        <path d="M9 60L11 43Q13 8 48 7V23Q39 27 39 37V59Z" fill="#ff6139" />
        <path d="M93 60L91 43Q89 8 54 7V23Q63 27 63 37V59Z" fill="#7a969f" />
        <path d="M9 65L8 93Q8 137 51 137T94 93L93 65Z" fill="#20333f" />
        <rect x="45" y="28" width="12" height="24" rx="6" fill="#bfd2da" />
        <path d="M46 37H56M46 42H56" stroke="#334856" strokeWidth="2" />
        <path d="M39 106L51 113L63 106M39 113L51 120L63 113" stroke="#73939d" strokeWidth="2" />
      </svg>
      <div>
        <strong>{ko ? '우클릭' : 'Right click'}</strong>
        {ko ? '조준 / 찌르기' : 'Aim / thrust'}
      </div>
      <span>
        <Move size={15} aria-hidden="true" />
        {ko ? '마우스로 시점 이동' : 'Move the mouse to look'}
      </span>
    </div>
  )
}

function TouchDiagram({ ko }: { ko: boolean }) {
  return (
    <div className={s.gestures}>
      <div>
        <Move size={28} aria-hidden="true" />
        <strong>{ko ? '왼쪽 드래그' : 'Drag on left'}</strong>
        {ko ? '이동' : 'Move'}
      </div>
      <div>
        <Crosshair size={28} aria-hidden="true" />
        <strong>{ko ? '오른쪽 드래그' : 'Drag on right'}</strong>
        {ko ? '시점 이동' : 'Look around'}
      </div>
    </div>
  )
}

function Bindings({ ko, brief, jumpStage }: { ko: boolean; brief?: boolean; jumpStage?: boolean }) {
  const l = (en: string, kr: string) => (ko ? kr : en)
  const fire = l('Fire / slash', '사격 / 베기')
  const aim = l('Aim / thrust', '조준 / 찌르기')
  const reload = l('Reload', '재장전')
  const use = l('Interact', '상호작용')
  const pause = l('Pause', '일시정지')
  const swap = l('Switch weapon', '무기 변경')
  const torch = l('Flashlight · Ch. 2', '손전등 · 2장')
  const grenade = l('EMP grenade', 'EMP 수류탄')
  const boost = brief ? l('Double jump with boots', '부츠 착용 시 2단 점프') : l('Double jump', '2단 점프')
  const showJump = !brief || jumpStage
  const keyboard = [
    [brief ? 'W A S D' : 'WASD / ↑↓←→', l('Move', '이동')],
    ['Shift', l('Sprint', '달리기')],
    ['1 2 3', l('Rifle / pistol / knife', '소총 / 권총 / 칼')],
    ['R', reload],
    ['G', grenade],
    ['E', use],
    ...(showJump ? [['Space × 2', boost]] : []),
    ['Esc / P', pause],
  ]
  const touch = [
    [<Crosshair key="fire" />, fire],
    [<Focus key="aim" />, aim],
    [<ArrowLeftRight key="swap" />, swap],
    [<RotateCw key="reload" />, reload],
    ['G', grenade],
    ['◈', use],
    ...(showJump ? [[l('JUMP × 2', '점프 × 2'), boost]] : []),
    [<Pause key="pause" />, pause],
  ] as const
  const desktop = brief
    ? keyboard
    : [
        [l('Left click / F', '좌클릭 / F'), fire],
        [l('Right click', '우클릭'), aim],
        ...keyboard,
        [l('Mouse', '마우스'), l('Look around', '시점 이동')],
        [l('Q / wheel', 'Q / 휠'), swap],
        ['C', l('Crouch / slide', '앉기 / 슬라이딩')],
        ['Space', l('Jump / skip cutscene', '점프 / 컷신 건너뛰기')],
        ['L', torch],
      ]
  const mobile = brief ? touch : [...touch, [<Flashlight key="torch" />, torch]]
  return (
    <>
      <dl className={s.desktop}>
        {desktop.map(([key, action]) => (
          <div key={key}>
            <dt>
              <kbd>{key}</kbd>
            </dt>
            <dd>{action}</dd>
          </div>
        ))}
      </dl>
      <dl className={s.mobile}>
        {mobile.map(([key, action]) => (
          <div key={String(action)}>
            <dt>{key}</dt>
            <dd>{action}</dd>
          </div>
        ))}
      </dl>
    </>
  )
}

function FireTip({ ko }: { ko: boolean }) {
  return (
    <p>
      {ko
        ? '소총은 길게 눌러 연사하고 권총은 한 발씩 눌러 쏘세요.'
        : 'Hold to fire the rifle. Tap once per shot with the pistol.'}
    </p>
  )
}

function MouseTip({ ko }: { ko: boolean }) {
  return (
    <div className={s.mouseTip}>
      <kbd>F</kbd>
      <p>
        <strong>{ko ? 'F 키로도 사격할 수 있습니다.' : 'You can also press F to fire.'}</strong>
        {ko
          ? '마우스 잠금이 안 되면 좌클릭 드래그로 시점을 돌리고 짧게 클릭해 쏘세요. 소총은 F를 길게 눌러 연사하세요.'
          : 'If the mouse won’t lock, drag with the left button to look. Click once for a single shot or hold F for automatic rifle fire.'}
      </p>
    </div>
  )
}

export function Controls({ ko }: { ko: boolean }) {
  return (
    <div className={s.reference}>
      <div className={s.touchTip}>
        {ko
          ? '왼쪽을 드래그해 이동하고 위로 길게 밀어 달리세요. 오른쪽을 드래그하면 시점이 바뀝니다.'
          : 'Drag on the left to move. Push farther up to sprint. Drag on the right to look.'}
      </div>
      <Bindings ko={ko} />
      <p>
        {ko
          ? '4장에서 구조용 부츠를 장착하면 첫 점프의 정점에서 한 번 더 뛸 수 있습니다. 5장에서는 처음부터 부츠를 착용합니다.'
          : 'Equip the boots in Chapter 4 and jump again at the top of your leap. You start Chapter 5 wearing them.'}
      </p>
      <MouseTip ko={ko} />
      <FireTip ko={ko} />
      <p>
        {ko
          ? '무기고에서 파츠를 고르고 사격장을 누르면 저장 전에 시험 사격을 할 수 있습니다.'
          : 'Choose parts in the Armory and open the firing range to try them before saving.'}
      </p>
    </div>
  )
}

type BriefingProps = { ko: boolean; jumpStage: boolean; onStart: () => void; onBack: () => void }

export function Briefing({ ko, jumpStage, onStart, onBack }: BriefingProps) {
  const modal = useRef<HTMLDialogElement>(null)
  const start = useRef<HTMLButtonElement>(null)
  const heading = useId()
  useEffect(() => {
    const dialog = modal.current!
    dialog.showModal()
    start.current?.focus({ preventScroll: true })
    return () => dialog.close()
  }, [])

  return (
    <dialog
      className={s.dialog}
      ref={modal}
      aria-labelledby={heading}
      onCancel={(e) => {
        e.preventDefault()
        onBack()
      }}
    >
      <div className={s.heading}>
        <div>
          <span>Seoul Blackout</span>
          <h2 id={heading}>{ko ? '기본 조작' : 'Basic controls'}</h2>
        </div>
        <button type="button" onClick={onBack}>
          <ArrowLeft />
          {ko ? '돌아가기' : 'Back'}
        </button>
      </div>
      <div className={s.layout}>
        <div className={s.diagram}>
          <MouseDiagram ko={ko} />
          <TouchDiagram ko={ko} />
          <FireTip ko={ko} />
        </div>
        <Bindings ko={ko} brief jumpStage={jumpStage} />
      </div>
      <div className={s.actions}>
        <MouseTip ko={ko} />
        <div className={s.touchTip}>
          {ko
            ? '사격 버튼을 누른 채 드래그하면 쏘면서 조준할 수 있습니다.'
            : 'Drag the fire button to track your target while shooting.'}
        </div>
        <button
          type="button"
          ref={start}
          className={s.start}
          onClick={() => {
            // Make the play canvas active before requesting pointer lock in this click.
            modal.current?.close()
            onStart()
          }}
        >
          {ko ? '작전 투입' : 'Enter mission'} <ArrowRight />
        </button>
      </div>
    </dialog>
  )
}
