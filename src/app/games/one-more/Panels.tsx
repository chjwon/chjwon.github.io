import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import type { Options } from '@/one-more/controller'
import s from './game.module.css'

export function Panel({
  children,
  title,
  tag,
  close,
}: {
  children: ReactNode
  title: string
  tag: string
  close?: () => void
}) {
  return (
    <div className={s.shade}>
      <section className={s.panel} role="dialog" aria-label={title} aria-modal>
        <header>
          <small>{tag}</small>
          {close && (
            <button className={s.icon} aria-label="닫기" onClick={close}>
              <X />
            </button>
          )}
        </header>
        <h2>{title}</h2>
        {children}
      </section>
    </div>
  )
}
export function Guide() {
  return (
    <>
      <p>5분 동안 당신이 걸어간 길과 손동작을 기록합니다. 확정한 두 기록은 되감을 때마다 함께 출발합니다.</p>
      <div className={s.bindings}>
        <span>이동</span>
        <b>W A S D　/　왼쪽 패드</b>
        <span>둘러보기</span>
        <b>드래그　/　방향키</b>
        <span>잡기 · 놓기</span>
        <b>E　/　장치 표시 누르기</b>
        <span>기록 · 되감기</span>
        <b>R　/　되감기</b>
        <span>다음 동작까지 감기</span>
        <b>F　/　빨리 감기</b>
        <span>점검표 · 힌트</span>
        <b>H　/　점검표</b>
        <span>정면 · 일시정지</span>
        <b>C　/　Esc</b>
      </div>
      <p>
        장치를 잡은 채로 되감으면 기록이 끝까지 잡고 있습니다. 화면의 작은 원을 누르면 그곳까지 걸어가 조작합니다.
      </p>
    </>
  )
}
export function Settings({ options, apply }: { options: Options; apply: (o: Options) => void }) {
  const set = (v: Partial<Options>) => apply({ ...options, ...v })
  return (
    <div className={s.settings}>
      <label>
        음량 {Math.round(options.volume * 100)}%
        <input
          type="range"
          min="0"
          max="1"
          step=".02"
          value={options.volume}
          onChange={(e) => set({ volume: +e.target.value })}
        />
      </label>
      <label>
        시점 감도
        <input
          type="range"
          min=".4"
          max="2"
          step=".1"
          value={options.sensitivity}
          onChange={(e) => set({ sensitivity: +e.target.value })}
        />
      </label>
      <label>
        그래픽
        <select value={options.quality} onChange={(e) => set({ quality: e.target.value as Options['quality'] })}>
          <option value="auto">자동</option>
          <option value="high">고화질</option>
          <option value="low">성능 우선</option>
        </select>
      </label>
      <label>
        장치 위치 표시
        <input type="checkbox" checked={options.guide} onChange={(e) => set({ guide: e.target.checked })} />
      </label>
      <label>
        화면 흔들림 줄이기
        <input type="checkbox" checked={options.steady} onChange={(e) => set({ steady: e.target.checked })} />
      </label>
      <label>
        압력계 시간 제한 완화
        <input type="checkbox" checked={options.assist} onChange={(e) => set({ assist: e.target.checked })} />
      </label>
    </div>
  )
}
