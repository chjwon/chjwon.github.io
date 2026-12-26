import { useState, type PointerEvent } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronRight,
  Film,
  ChevronsRight,
  Maximize,
  Minimize,
  Pause,
  Play,
  Rewind,
  RotateCcw,
  Settings2,
  StepForward,
  SkipForward,
  Triangle,
} from 'lucide-react'
import type { Controller, Options } from '@/one-more/controller'
import { deviceName, endings, goal, headlines, help, logbook, names, timecode } from '@/one-more/brief'
import { reelNames, type Sequence } from '@/one-more/film'
import { beatTime } from '@/one-more/performance'
import { Guide, Panel, Settings } from './Panels'
import s from './game.module.css'

const tracks = ['A', 'B'] as const
type Props = {
  game: Controller
  home: () => void
  options: Options
  apply: (o: Options) => void
  fullscreen: () => void
  full: boolean
}

function Stick({ game: g }: { game: Controller }) {
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget
    if (!el.hasPointerCapture(e.pointerId)) return
    const { left, top, width } = el.getBoundingClientRect()
    const x = e.clientX - left - width / 2,
      z = -(e.clientY - top - width / 2)
    const k = Math.max(Math.hypot(x, z), width * 0.32)
    g.sticks = { x: x / k, z: z / k }
    el.style.setProperty('--dx', g.sticks.x * 31 + 'px')
    el.style.setProperty('--dy', -g.sticks.z * 31 + 'px')
  }
  return (
    <div
      className={s.stick}
      aria-label="이동"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        move(e)
      }}
      onPointerMove={move}
      onLostPointerCapture={(e) => {
        g.sticks = { x: 0, z: 0 }
        e.currentTarget.style.cssText = ''
      }}
    >
      <b />
    </div>
  )
}
function Notes({ game: g }: { game: Controller }) {
  const [n, set] = useState(0)
  const room = g.sim.room
  const [title, ...sections] = logbook[room]
  return (
    <Panel title={title} tag={'점검표　/　0' + room + '　' + names[room]} close={() => g.back()}>
      {sections.map((p) => (
        <p key={p}>{p}</p>
      ))}
      {!!n && <p className={s.tip}>{help[room][n - 1]}</p>}
      <div className={s.row}>
        <button disabled={n === 2} onClick={() => set(n + 1)}>
          {n === 1 ? '풀이 보기' : '힌트 보기'}
        </button>
        <button className={s.primary} onClick={() => g.back()}>
          돌아가기
        </button>
      </div>
    </Panel>
  )
}
function Reels({ game: g }: { game: Controller }) {
  const t = g.sim
  const recording = g.layer === 'rewind'
  const [jog, setJog] = useState(t.jogTime)
  return (
    <Panel
      title={recording ? '기록하고 되감기' : '재생 데크'}
      tag={recording ? 'REC　/　' + timecode(t.time) : 'VTR　/　재생 ' + t.count + '　 재실 ' + t.occupants}
      close={t.expired ? undefined : () => g.back()}
    >
      {recording ? (
        <p>
          {t.held
            ? deviceName[t.held] + '에 손을 얹은 상태로 05:00까지 기록합니다.'
            : t.expired
              ? '5분이 지났습니다. 이번 기록을 보관할까요?'
              : '현재 손을 놓은 상태입니다. 저장된 동작만 재생됩니다.'}
        </p>
      ) : (
        <p>{t.room === 4 ? '테이프를 하나씩 꺼내고 재실 인원을 확인하세요.' : goal(t)}</p>
      )}
      <div className={s.reels}>
        {tracks.map((k) => {
          const grip = t.recorded(k)
          const inserted = t.inserted(k)
          return (
            <button
              key={k}
              disabled={!recording && !t.has(k)}
              onClick={() => (recording ? g.rewind(k) : g.eject(k))}
              aria-label={k + (recording ? '에 저장' : inserted ? ' 꺼내기' : ' 넣기')}
            >
              <strong>{k}</strong>
              <div>
                <b>{t.has(k) ? (grip ? deviceName[grip] : '이동 기록') : '빈 테이프'}</b>
                <small>
                  {recording
                    ? g.overwrite === k
                      ? '다시 눌러 덮어쓰기'
                      : t.has(k)
                        ? '기존 기록 교체'
                        : '저장 후 되감기'
                    : inserted
                      ? '테이프 꺼내기'
                      : '다시 삽입'}
                </small>
              </div>
              {recording ? <Rewind /> : <Triangle size={13} />}
            </button>
          )
        })}
      </div>
      {!recording && t.room === 4 && t.count > 0 && (
        <>
          <label className={s.scrub}>
            재생 위치　{timecode(jog)}
            <input
              aria-label="조그 다이얼"
              type="range"
              min="0"
              max={t.time}
              value={jog}
              step=".1"
              onChange={(e) => {
                setJog(+e.target.value)
                t.jog(+e.target.value)
              }}
            />
          </label>
          <div className={s.scope}>
            {tracks.map((k) => {
              const d = t.echo(k)
              return (
                <div key={k}>
                  {k}　{d ? (d.held ? deviceName[d.held] + ' 유지' : '이동 중') : '분리됨'}
                  <i style={{ left: (((d?.x ?? 0) + 4.3) / 8.6) * 100 + '%', opacity: d ? 1 : 0 }} />
                </div>
              )
            })}
          </div>
        </>
      )}
      {g.error && <p className={s.error}>{g.error}</p>}
      {recording ? (
        <button className={s.textButton} onClick={() => g.rewind('discard')}>
          <RotateCcw />
          저장 없이 되감기
        </button>
      ) : (
        <button className={s.primary} onClick={() => g.back()}>
          데크 닫기
        </button>
      )}
    </Panel>
  )
}
function Signal({ game: g }: { game: Controller }) {
  const t = g.sim,
    n = t.signal,
    received = g.answer && t.reply ? t.reply : n,
    max = n ? 4 : 3
  return (
    <Panel
      title={n ? '응답 바랍니다' : '유선 호출기'}
      tag={t.room === 2 ? '수신 시험　/　0' + (Math.min(t.index, 2) + 1) + ' · 03' : 'B3　/　INTERCOM'}
      close={() => g.back()}
    >
      <div className={s.signal}>
        <div key={g.pulse}>
          <span>{n && !g.answer ? '수신' : '응답'}</span>
          {[0, 1, 2, 3].map((i) => (
            <i
              key={i}
              className={i < received ? s.on : ''}
              style={{ animationDelay: beatTime(i, received, !!g.answer && !!t.reply) + 's' }}
            />
          ))}
          <b>{received || '–'} 회</b>
        </div>
        <div>
          <span>송신</span>
          {[0, 1, 2, 3].map((i) => (
            <i key={i} className={i < g.knocks ? s.hit : ''} />
          ))}
          <b>{g.knocks} 회</b>
        </div>
      </div>
      <p role="status" className={g.error ? s.error : ''}>
        {g.error ||
          g.answer ||
          (n ? '점검표　 ● → ●●　　●● → ●●●' : '호출 버튼을 1~3회 누르고 신호를 보내세요.')}
      </p>
      <div className={s.row}>
        <button aria-label="다시" disabled={!!g.answer} onClick={() => g.clearSignal()}>
          <RotateCcw size={18} />
        </button>
        <button disabled={g.knocks === max || !!g.answer} onClick={() => g.hit()}>
          두드리기
        </button>
        <button className={s.primary} disabled={!g.knocks || !!g.answer} onClick={() => g.send()}>
          송신
        </button>
      </div>
    </Panel>
  )
}

const historyOrder: Sequence[] = [1, 2, 3, 4, 'intercom', 5]

function Screening({ game: g }: { game: Controller }) {
  const reel = g.reel!
  const { shot, index, scene } = reel
  const label = typeof scene === 'number' ? '0' + scene : scene === 'intercom' ? '00' : 'END'
  const progress = reel.elapsed / shot.seconds
  return (
    <div role="region" className={s.cinema} aria-label={reelNames[scene]} data-view={shot.view}>
      <header>
        <small>
          <i /> {label}　/　{reelNames[scene]}
        </small>
        <button onClick={() => g.endFilm()} aria-label="장면 건너뛰기">
          건너뛰기 <SkipForward size={15} />
        </button>
      </header>
      <div role="status" aria-atomic="true" className={s.caption}>
        <div key={String(scene) + index}>
          <small>{shot.speaker}</small>
          {shot.line}
        </div>
      </div>
      <footer>
        <div className={s.strip} aria-hidden>
          {reel.shots.map((segment, i) => (
            <i key={i} style={{ flex: segment.seconds }}>
              <b style={{ transform: 'scaleX(' + (index > i ? 1 : index === i ? progress : 0) + ')' }} />
            </i>
          ))}
        </div>
        <button
          onClick={(e) => {
            e.currentTarget.blur()
            g.pauseFilm()
          }}
          aria-label={reel.paused ? '장면 재생' : '장면 일시정지'}
          title="스페이스"
        >
          {reel.paused ? <Play size={16} fill="currentColor" /> : <Pause size={16} fill="currentColor" />}
        </button>
        <button
          onClick={(e) => {
            e.currentTarget.blur()
            g.nextShot()
          }}
          aria-label="다음 대사"
          title="Enter"
        >
          다음 <StepForward size={16} />
        </button>
      </footer>
    </div>
  )
}

function Hud({ game: g }: { game: Controller }) {
  const t = g.sim
  const active = g.focus
  const task = goal(t)
  const clock = 2 * 3600 + 13 * 60 + Math.floor(t.time)
  return (
    <>
      {!!g.flash && !g.options.steady && <div key={g.flash} className={s.flash} />}
      <header className={s.info}>
        <div className={s.mission}>
          <small>
            0{t.room}　/　{names[t.room]}
          </small>
          <b>{task}</b>
        </div>
        <div className={s.clock}>
          <div>
            <i className={t.canRewind ? s.red : ''} />
            02:{timecode(clock % 3600)}
          </div>
          <small>{t.canRewind ? '남은 시간　' + timecode(Math.ceil(300 - t.time)) : '점검 모드'}</small>
        </div>
        <button className={s.icon} title="점검표" aria-label="점검표" onClick={() => g.show('notes')}>
          <BookOpen />
        </button>
        <button className={s.icon} title="일시정지" aria-label="일시정지" onClick={() => g.show('pause')}>
          <Pause fill="currentColor" />
        </button>
      </header>
      {t.room === 3 && t.airTime >= 0 && !t.doorOpen && (
        <div className={s.pressure}>
          <small>
            {t.locked
              ? '고정 완료'
              : t.inBand
                ? '지금 당기세요'
                : t.airTime < 8
                  ? '급기 중　' + Math.ceil(8 - t.airTime)
                  : '고정 시간 초과'}
          </small>
          <div>
            <u
              style={{ left: t.locked ? '50%' : Math.min((t.airTime / 24) * 100, t.assist ? 65 : 100) + '%' }}
            />
          </div>
        </div>
      )}
      <div className={s.cross} />
      {!t.held &&
        g.markers.map(
          (m) =>
            (g.options.guide || active === m.id) && (
              <button
                key={m.id}
                className={s.marker}
                data-focus={active === m.id}
                data-device={m.id}
                style={{ left: m.x * 100 + '%', top: m.y * 100 + '%' }}
                aria-label={deviceName[m.id]}
                title={deviceName[m.id]}
                onClick={() => g.use(m.id)}
              >
                <i />
                <span>{deviceName[m.id]}</span>
              </button>
            ),
        )}
      <div className={s.prompt}>
        {g.toast && (
          <div role="status" className={s.toast}>
            {g.toast}
          </div>
        )}
        {t.progress > 0 && <progress value={t.progress} max={1} />}
        {!!active && (
          <button className={s.use} onClick={() => g.use()}>
            <kbd>E</kbd>
            {t.held ? '손 놓기' : deviceName[active]} <ChevronRight size={15} />
          </button>
        )}
      </div>
      <Stick game={g} />
      <footer className={s.controls}>
        <div className={s.tracks}>
          {tracks.map((k) => {
            const holding = t.echo(k)?.held
            const next = t.next(k)
            return (
              <div key={k} data-active={t.inserted(k)}>
                <b>{k}</b>
                {!t.has(k)
                  ? '빈 기록'
                  : !t.inserted(k)
                    ? '분리'
                    : holding
                      ? deviceName[holding]
                      : next !== null
                        ? timecode(next)
                        : '대기'}
              </div>
            )
          })}
        </div>
        {t.canSkip && (
          <button onClick={() => g.skip()} aria-label="빨리 감기">
            <ChevronsRight size={19} />
            <span>빨리 감기</span>
            <kbd>F</kbd>
          </button>
        )}
        {t.canRewind && (
          <button className={t.held ? s.hot : ''} onClick={() => g.rewindMenu()}>
            <Rewind size={16} fill="currentColor" />
            되감기<kbd>R</kbd>
          </button>
        )}
        {t.room >= 4 && <button onClick={() => g.show('deck')}>데크</button>}
      </footer>
      {!g.progressSaved && <div className={s.offline}>저장 공간 부족 · 현재 탭에서만 유지됩니다</div>}
    </>
  )
}

export default function Interface({ game: g, home, options, apply, fullscreen, full }: Props) {
  const t = g.sim
  const back = () => g.back()
  const end = t.ending && endings[t.ending]
  const title = '0' + t.room + '　/　' + names[t.room]
  switch (g.layer) {
    case 'play':
      return <Hud game={g} />
    case 'film':
      return <Screening game={g} />
    case 'archive':
      return (
        <Panel tag="VTR　/　047" title="지난 장면" close={back}>
          <div className={s.list}>
            {historyOrder
              .filter((seq) => (typeof seq === 'number' ? seq <= t.room : t.room === 5))
              .map((seq) => (
                <button key={seq} onClick={() => g.project(seq)}>
                  <Play size={16} /> {reelNames[seq]}
                </button>
              ))}
          </div>
          <button className={s.primary} onClick={back}>
            돌아가기
          </button>
        </Panel>
      )
    case 'pause':
      return (
        <Panel title="일시정지" tag={title} close={back}>
          <div className={s.list}>
            <button className={s.primary} onClick={back}>
              <Play fill="currentColor" />
              계속하기
            </button>
            <button onClick={() => g.archive()}>
              <Film />
              지난 장면
            </button>
            <button onClick={() => g.show('guide')}>
              <BookOpen />
              조작 방법
            </button>
            <button onClick={() => g.show('options')}>
              <Settings2 />
              환경 설정
            </button>
            <button onClick={fullscreen}>{full ? <Minimize /> : <Maximize />}전체 화면</button>
            <button onClick={home}>
              <ArrowLeft />
              제목 화면
            </button>
          </div>
          <small>
            {g.progressSaved
              ? '확정한 기록과 완료한 점검은 자동 저장됩니다.'
              : '저장할 수 없습니다. 제목 화면으로 돌아가면 진행 상황이 사라집니다.'}
          </small>
        </Panel>
      )
    case 'options':
      return (
        <Panel title="환경 설정" tag={title} close={back}>
          <Settings options={options} apply={apply} />
        </Panel>
      )
    case 'guide':
      return (
        <Panel title="조작 방법" tag={title} close={back}>
          <Guide />
        </Panel>
      )
    case 'notes':
      return <Notes game={g} />
    case 'deck':
    case 'rewind':
      return <Reels game={g} />
    case 'signal':
      return <Signal game={g} />
    case 'intro':
      return (
        <div className={s.interlude}>
          <div>
            <small>
              제 {t.room} 실　 /　 {names[t.room]}
            </small>
            <h2>{headlines[t.room]}</h2>
            <p>{t.room === 1 && !t.count ? '야간 단독 운전 시험을 시작합니다.' : goal(t)}</p>
            {t.room === 1 && <p className={s.quick}>WASD · 이동　　드래그 · 시점　　표시 선택 · 조작</p>}
            <button onClick={() => g.next()}>
              입실 <ArrowRight />
            </button>
            <button className={s.rewatch} onClick={() => g.archive()}>
              지난 장면 <Film />
            </button>
          </div>
        </div>
      )
    case 'file':
      return (
        <Panel title="입회 기록 대조" tag="서림산업기술원　/　시험 047">
          <div className={s.paper}>
            <b>1998. 12. 23.　야간 근무 일지</b>
            <p>02:12　 문태경　 퇴근 처리</p>
            <p>02:13　 행동 재현 설비 가동</p>
            <hr />
            <p>작업자　 문태경　 047　 기억 초기화</p>
            <p>입회자　 문태경　 000　 기억 유지</p>
            <em>내일은 한 명 더 보내 주세요.</em>
          </div>
          <button className={s.primary} onClick={() => g.next()}>
            인터폰 연결 <ArrowRight />
          </button>
        </Panel>
      )
    case 'confirm':
      return (
        <Panel
          title={g.confirmation === 'swap' ? '입회자를 교대할까요?' : '퇴실선을 넘을까요?'}
          tag="주의　/　기억 초기화"
          close={back}
        >
          <p>
            {g.confirmation === 'swap'
              ? '00번의 기억이 사라집니다. 당신은 입회자로 남습니다.'
              : '당신의 기억이 사라집니다. 유리 너머의 00번은 이곳에 남습니다.'}
          </p>
          <div className={s.row}>
            <button onClick={back}>취소</button>
            <button className={s.primary} onClick={() => g.use(g.confirmation, true)}>
              {g.confirmation === 'swap' ? '교대' : '퇴실'}
            </button>
          </div>
        </Panel>
      )
    case 'final':
      return end ? (
        <div className={s.interlude}>
          <div>
            <small>시험 047　 /　 {end.stamp}</small>
            <h2>{end.title}</h2>
            <p>{end.body}</p>
            <p className={s.last}>{end.last}</p>
            <button onClick={() => g.again()}>
              인계실로 돌아가기 <RotateCcw />
            </button>
            <button onClick={home}>
              제목 화면 <ArrowRight />
            </button>
          </div>
        </div>
      ) : null
  }
}
