'use client'

import Link from 'next/link'
import { useEffect, useReducer, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  CircleHelp,
  Maximize,
  Minimize,
  Play,
  Settings2,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { Simulation } from '@/one-more/simulation'
import { LabAudio } from '@/one-more/audio'
import { configKey, defaults, saveKey, type Controller, type Options } from '@/one-more/controller'
import { names } from '@/one-more/brief'
import Interface from './Interface'
import { Guide, Panel, Settings } from './Panels'
import '@fontsource/anton/400.css'
import s from './game.module.css'

export default function Game({ cover }: { cover: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const root = useRef<HTMLElement>(null)
  const instance = useRef<Controller | null>(null)
  const [layer, setLayer] = useState<'title' | 'loading' | 'options' | 'guide' | 'run' | 'restart' | 'fail'>(
    'title',
  )
  const [save, setSave] = useState<Simulation | null>(null)
  const [options, setOptions] = useState(defaults)
  const [full, setFull] = useState(false)
  const [, refresh] = useReducer((n) => n + 1, 0)
  const previousVolume = useRef(0.62)
  const ticket = useRef<{ id: number; loading?: LabAudio }>({ id: 0 })
  const read = () => {
    try {
      setSave(Simulation.restore(localStorage.getItem(saveKey)))
    } catch {
      setSave(null)
    }
  }
  useEffect(() => {
    read()
    try {
      const stored = JSON.parse(localStorage.getItem(configKey) || '{}')
      if (typeof stored.volume === 'number' && typeof stored.sensitivity === 'number')
        setOptions({ ...defaults, ...stored })
    } catch {}
    const generation = ticket.current
    const sync = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', sync)
    return () => {
      document.removeEventListener('fullscreenchange', sync)
      generation.id++
      generation.loading?.dispose()
      instance.current?.dispose()
    }
  }, [])
  const apply = (o: Options) => {
    setOptions(o)
    instance.current?.configure(o)
    try {
      localStorage.setItem(configKey, JSON.stringify(o))
    } catch {}
  }
  const home = () => {
    ticket.current.id++
    instance.current?.dispose()
    instance.current = null
    read()
    setLayer('title')
  }
  const start = async (resume = false) => {
    if (ticket.current.loading || instance.current || !canvas.current) return
    const session = ++ticket.current.id
    setLayer('loading')
    // Unlock on the actual click, before the 3D assets load and mobile
    // browsers lose user activation for the opening line.
    const audio = new LabAudio()
    ticket.current.loading = audio
    audio.volume = options.volume
    audio.unlock()
    try {
      const simulation = resume && save ? save : new Simulation()
      const [{ createStage }, { Controller }] = await Promise.all([
        import('@/one-more/stage'),
        import('@/one-more/controller'),
      ])
      const view = await createStage(canvas.current, simulation.room)
      if (ticket.current.id !== session) {
        view.dispose()
        return
      }
      instance.current = new Controller(canvas.current, view, simulation, options, refresh, resume, audio)
      setLayer('run')
    } catch (error) {
      audio.dispose()
      console.error('ONE MORE', error)
      if (session === ticket.current.id) setLayer('fail')
    } finally {
      if (ticket.current.loading === audio) ticket.current.loading = undefined
    }
  }
  function fullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen()
    else root.current?.requestFullscreen?.().catch(() => {})
  }
  function mute() {
    if (options.volume > 0) previousVolume.current = options.volume
    apply({ ...options, volume: options.volume > 0 ? 0 : previousVolume.current })
  }
  const close = () => setLayer('title')
  return (
    <main
      className={s.game}
      lang="ko"
      ref={root}
      onKeyDown={(e) => {
        if (e.code === 'Escape' && ['guide', 'options', 'restart'].includes(layer)) close()
      }}
    >
      <canvas ref={canvas} className={s.world} aria-label="서림산업기술원 지하 실험실" />
      {layer === 'run' && instance.current ? (
        <Interface
          game={instance.current}
          home={home}
          options={options}
          apply={apply}
          fullscreen={fullscreen}
          full={full}
        />
      ) : (
        <>
          <div className={s.cover} style={{ backgroundImage: 'url(' + cover + ')' }} />
          <div className={s.titleShade} />
          <div className={s.grain} />
          <div className={s.menu} inert={layer !== 'title'}>
            <div className={s.bar}>
              <Link href="/#games">
                <ArrowLeft size={17} /> GAMES
              </Link>
              <div>
                <button className={s.icon} onClick={mute} title={options.volume ? '음소거' : '소리 켜기'}>
                  {options.volume ? <Volume2 /> : <VolumeX />}
                </button>
                <button className={s.icon} title="전체 화면" onClick={fullscreen}>
                  {full ? <Minimize /> : <Maximize />}
                </button>
              </div>
            </div>
            <div className={s.brand}>
              <div className={s.eyebrow}>
                <i />
                서림산업기술원　/　지하 3층
              </div>
              <h1>ONE MORE</h1>
              <div className={s.subtitle}>야간 근무자 1인</div>
              <section className={s.actions}>
                <button className={s.primary} onClick={() => start(!!save)}>
                  <Play size={16} fill="currentColor" />
                  {save ? '이어하기' : '시험 시작'}
                  <span>{save ? '0' + save.room + '　' + names[save.room] : 'START'}</span>
                </button>
                {save && (
                  <button onClick={() => setLayer('restart')}>
                    <ArrowRight />
                    새로 시작
                  </button>
                )}
                <button onClick={() => setLayer('guide')}>
                  <CircleHelp />
                  조작 방법
                </button>
                <button onClick={() => setLayer('options')}>
                  <Settings2 />
                  환경 설정
                </button>
              </section>
            </div>
            <footer className={s.titleBar}>
              <span>
                <i /> REC　 1998.12.23　 02:13:00
              </span>
              <span>
                <AudioLines size={17} /> 헤드폰 착용 권장
              </span>
            </footer>
          </div>
          {layer === 'options' && (
            <Panel title="환경 설정" tag="SYSTEM　/　SETTINGS" close={close}>
              <Settings options={options} apply={apply} />
            </Panel>
          )}
          {layer === 'guide' && (
            <Panel title="조작 방법" tag="B3　/　OPERATOR MANUAL" close={close}>
              <Guide />
            </Panel>
          )}
          {layer === 'loading' && (
            <div className={s.loading} role="status">
              <i />
              실험실 준비 중
            </div>
          )}
          {layer === 'restart' && (
            <Panel title="처음부터 시작할까요?" tag="RESET　/　047" close={close}>
              <p>이 브라우저의 기존 기록을 지우고 기상실부터 다시 시작합니다.</p>
              <button className={s.primary} onClick={() => start()}>
                새로 시작
              </button>
            </Panel>
          )}
          {layer === 'fail' && (
            <Panel title="실험실을 불러오지 못했습니다" tag="LOAD ERROR" close={close}>
              <p>WebGL 2와 그래픽 가속이 켜져 있는지 확인하고 다시 시도하세요. 저장된 기록은 유지됩니다.</p>
              <button className={s.primary} onClick={() => start(!!save)}>
                다시 시도
              </button>
            </Panel>
          )}
        </>
      )}
    </main>
  )
}
