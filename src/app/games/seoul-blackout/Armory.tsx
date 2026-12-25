import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, Minus, Plus, RotateCcw, Rotate3D, Scan, Target, Wrench } from 'lucide-react'
import { defaultLoadout, gunStats, type Gun, type GunParts, type Loadout } from '@/blackout/mission'
import type { createWorkbench } from '@/blackout/workbench'
import s from './armory.module.css'

const slots = ['optic', 'muzzle', 'magazine', 'finish'] as const
type Slot = (typeof slots)[number]
const stock = defaultLoadout()
type Translate = (english: string, korean: string) => string
type Choice = { value: GunParts[Slot]; title: string; detail?: string; color?: string }

function choices(l: Translate, gun: Gun): Record<Slot, { title: string; options: Choice[] }> {
  const rifle = gun === 'rifle'
  return {
    optic: {
      title: l('Optic', '조준기'),
      options: [
        {
          value: 'standard',
          title: rifle ? l('2.45× scope', '2.45배율 조준경') : l('Iron sights', '기계식 조준기'),
          detail: rifle
            ? l('Magnifies the center of your sight for precise fire.', '렌즈 안쪽만 확대해 먼 표적을 겨냥합니다.')
            : l('Open sights with luminous aiming dots.', '가늠자와 가늠쇠의 발광점을 맞춰 조준합니다.'),
        },
        {
          value: 'reflex',
          title: l('Red dot', '레드닷'),
          detail: l('Unmagnified sight. Aim 30% faster.', '무배율 조준기입니다. 조준 속도가 30% 빨라집니다.'),
        },
      ],
    },
    muzzle: {
      title: l('Muzzle', '총구'),
      options: [
        {
          value: 'standard',
          title: l('Standard', '기본형'),
          detail: l('Original muzzle flash and recoil.', '기본 총구 화염과 반동을 유지합니다.'),
        },
        {
          value: 'brake',
          title: l('Brake', '제동기'),
          detail: l('Reduces recoil and spread. Increases flash.', '반동과 탄 퍼짐이 줄고 총구 화염은 커집니다.'),
        },
        {
          value: 'suppressor',
          title: l('Suppressor', '소음기'),
          detail: l(
            'Quieter shots, less flash and recoil. Slower aim.',
            '총성·화염·반동이 줄고 조준 속도는 느려집니다.',
          ),
        },
      ],
    },
    magazine: {
      title: l('Magazine', '탄창'),
      options: [
        {
          value: 'standard',
          title: l('Standard', '기본형'),
          detail: l('Standard capacity and reload time.', '기본 장탄 수와 재장전 시간을 유지합니다.'),
        },
        {
          value: 'extended',
          title: l('Extended', '확장형'),
          detail: l(
            'More rounds from reserve. Reload takes 20% longer.',
            '예비 탄약을 더 담는 대신 재장전 시간이 20% 늘어납니다.',
          ),
        },
        {
          value: 'quick',
          title: l('Fast reload', '고속 장전'),
          detail: l('Reload time drops 25%. Slightly wider spread.', '재장전 시간이 25% 줄고 탄 퍼짐은 조금 커집니다.'),
        },
      ],
    },
    finish: {
      title: l('Finish', '도색'),
      options: [
        { value: 'graphite', title: l('Graphite', '흑연'), color: '#525b60' },
        { value: 'sand', title: l('Sand', '사막색'), color: '#bf9a68' },
        { value: 'arctic', title: l('Arctic', '설원색'), color: '#d0e0e7' },
      ],
    },
  }
}

function Stats({ gun, parts, l }: { gun: Gun; parts: GunParts; l: Translate }) {
  const base = gunStats(gun, stock[gun])
  const tune = gunStats(gun, parts)
  const metrics: [keyof typeof tune, string, boolean][] = [
    ['capacity', l('Capacity', '장탄 수'), true],
    ['reload', l('Reload', '재장전'), false],
    ['aimSpeed', l('Aim speed', '조준 속도'), true],
    ['recoil', l('Recoil', '반동'), false],
    ['spread', l('Spread', '탄 퍼짐'), false],
    ['flash', l('Flash', '총구 화염'), false],
  ]
  return (
    <dl className={s.stats} aria-live="polite">
      {metrics.map(([k, title, higher]) => {
        const diff = Math.round((tune[k] / base[k] - 1) * 100)
        const value =
          k === 'capacity'
            ? tune[k] + l(' RDS', '발')
            : k === 'reload'
              ? tune[k].toFixed(2) + l(' s', '초')
              : diff === 0
                ? l('Stock', '기본')
                : (diff > 0 ? '+' : '') + diff + '%'
        const measure = k === 'capacity' || k === 'reload'
        const improved = higher ? diff > 0 : diff < 0
        return (
          <div key={k} data-impact={diff === 0 ? 'same' : improved ? 'gain' : 'cost'}>
            <dt>{title}</dt>
            <dd>
              {measure && diff !== 0 && <small>{k === 'reload' ? base[k].toFixed(2) : base[k]} → </small>}
              {value}
            </dd>
          </div>
        )
      })}
    </dl>
  )
}

type Props = {
  ko: boolean
  initial: Loadout
  ready: boolean
  testing: boolean
  onTest: (draft: Loadout, gun: Gun) => void
  onSave: (value: Loadout) => void
  onBack: () => void
}
export default function Armory({ ko, initial, ready, testing, onTest, onSave, onBack }: Props) {
  const l: Translate = (en, kr) => (ko ? kr : en)
  const [gun, setGun] = useState<Gun>('rifle')
  const [draft, setDraft] = useState(initial)
  const [slot, setSlot] = useState<Slot>('optic')
  const [failed, setFailed] = useState(false)
  const [preview, setPreview] = useState<ReturnType<typeof createWorkbench>>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const panel = useRef<HTMLElement>(null)
  const back = useRef<HTMLButtonElement>(null)
  const parts = draft[gun]
  const menu = choices(l, gun)
  useEffect(() => {
    let mounted = true
    let view: ReturnType<typeof createWorkbench> | undefined
    back.current?.focus({ preventScroll: true })
    import('@/blackout/workbench')
      .then(({ createWorkbench }) => {
        if (!mounted || !canvas.current) return
        view = createWorkbench(canvas.current)
        setPreview(view)
      })
      .catch(() => {
        if (mounted) setFailed(true)
      })
    return () => {
      mounted = false
      view?.dispose()
    }
  }, [])
  useEffect(() => {
    if (!preview) return
    try {
      preview.change(gun, parts)
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [preview, gun, parts])
  useEffect(() => {
    if (testing) return
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.repeat) onBack()
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [testing, onBack])
  function focusSlot(key: Slot) {
    setSlot(key)
    const selected = panel.current?.querySelector<HTMLButtonElement>(
      '[data-slot="' + key + '"] button[aria-pressed=true]',
    )
    selected?.focus({ preventScroll: true })
    selected?.scrollIntoView({ block: 'nearest' })
  }
  function install(key: Slot, value: GunParts[Slot]) {
    setSlot(key)
    setDraft({ ...draft, [gun]: { ...parts, [key]: value } })
  }
  return (
    <div className={s.armory} hidden={testing} role="dialog" aria-modal="true" aria-label={l('Armory', '무기고')}>
      <header className={s.bar}>
        <button onClick={onBack} ref={back} className={s.back}>
          <ArrowLeft />
          {l('Back', '돌아가기')}
        </button>
        <h2>
          <Wrench />
          {l('ARMORY', '무기고')}
        </h2>
        <button
          className={s.test}
          disabled={!ready}
          title={l('Try these parts without saving', '저장하지 않고 현재 파츠로 시험 사격')}
          onClick={() => onTest(draft, gun)}
        >
          <Target />
          {l('Firing range', '사격장')}
        </button>
        <button className={s.apply} onClick={() => onSave(draft)}>
          <Check />
          {l('Save & equip', '저장 및 장착')}
        </button>
      </header>
      <div className={s.layout}>
        <section className={s.studio} aria-label={l('Weapon preview', '무기 미리보기')}>
          <div className={s.tabs} role="group" aria-label={l('Choose weapon', '무기 선택')}>
            {(['rifle', 'pistol'] as const).map((item, i) => (
              <button key={item} onClick={() => setGun(item)} aria-pressed={gun === item}>
                <span>0{i + 1}</span> <b>{item === 'rifle' ? 'AR–08' : 'SP–12'}</b>
                {item === 'rifle' ? l('Rifle', '소총') : l('Pistol', '권총')}
              </button>
            ))}
          </div>
          <div className={s.stage}>
            <div className={s.viewer}>
              <canvas
                ref={canvas}
                tabIndex={0}
                aria-label={l('Rotate weapon by dragging or using arrow keys', '드래그 또는 방향키로 무기 회전')}
              />
              {slots.slice(0, 3).map((name, i) => (
                <button
                  key={name}
                  className={s.pin}
                  hidden
                  data-pin={name}
                  aria-label={menu[name].title + ' ' + l('options', '옵션')}
                  aria-pressed={slot === name}
                  onClick={() => focusSlot(name)}
                >
                  0{i + 1}
                </button>
              ))}
              {(!preview || failed) && (
                <div className={s.pending}>
                  {failed
                    ? l('Preview unavailable', '미리보기를 불러오지 못했습니다')
                    : l('Preparing model…', '모델 준비 중…')}
                </div>
              )}
            </div>
            <div className={s.tools}>
              <span>
                <Rotate3D />
                {l('Drag to rotate', '드래그로 회전')}
              </span>
              <button aria-label={l('Zoom out', '축소')} onClick={() => preview?.magnify(-0.15)}>
                <Minus />
              </button>
              <button aria-label={l('Zoom in', '확대')} onClick={() => preview?.magnify(0.15)}>
                <Plus />
              </button>
              <button aria-label={l('Reset view', '시점 초기화')} onClick={() => preview?.reset()}>
                <Scan />
              </button>
            </div>
          </div>
          <div className={s.readout}>
            <h3>
              {l('Performance', '성능')} <span>{l('Compared with standard parts', '기본 장비 대비')}</span>
            </h3>
            <Stats gun={gun} parts={parts} l={l} />
          </div>
        </section>
        <aside className={s.parts} ref={panel} aria-label={l('Parts', '파츠')}>
          <div className={s.heading}>
            <h3>{l('Attachments', '파츠 구성')}</h3>
            <button onClick={() => setDraft({ ...draft, [gun]: stock[gun] })}>
              <RotateCcw />
              {l('Reset weapon', '이 무기 초기화')}
            </button>
          </div>
          {slots.map((key, index) => {
            const { title, options } = menu[key]
            const selected = options.find((o) => o.value === parts[key])!
            return (
              <div
                role="group"
                aria-label={title}
                key={key}
                data-slot={key}
                data-active={slot === key}
                className={s.slot}
              >
                <h4>
                  <span>0{index + 1}</span>
                  {title}
                </h4>
                <div className={s.options}>
                  {options.map((o) => (
                    <button key={o.value} aria-pressed={o === selected} onClick={() => install(key, o.value)}>
                      {o.color && <i style={{ backgroundColor: o.color }} />}
                      {o.title}
                    </button>
                  ))}
                </div>
                {selected.detail && <p>{selected.detail}</p>}
              </div>
            )
          })}
        </aside>
      </div>
    </div>
  )
}
