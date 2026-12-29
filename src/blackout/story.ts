import type { Chapter, Mission } from './mission'

const speakers = {
  signal: ['HAN SEOJIN  /  SIGNALS', '한서진  ·  신호반'],
  dad: ['HAN JEONGHO  /  DAD', '한정호  ·  아버지'],
  control: ['EUNCHAE  /  CONTROL', '은채  ·  관제실'],
  medic: ['YUNJI  /  MEDIC', '윤지  ·  구급대원'],
  driver: ['MINJAE  /  BUS 07', '민재  ·  구조 07호'],
  rescue: ['SORA  /  RESCUE', '소라  ·  구조대장'],
  crew: ['TRACK CREW', '선로 정비반'],
  log: ['INCIDENT LOG  /  23:58', '운행 기록  ·  23시 58분'],
} as const

export type Line = [keyof typeof speakers, string, string]
export const speaker = (line: Line, ko: boolean) => speakers[line[0]][ko ? 1 : 0]
export const openings: Record<Chapter, Line[]> = {
  1: [
    [
      'signal',
      'Dad, it’s Seojin. One last signal check at Haejin. Don’t wait up.',
      '아빠, 나 서진이야. 해진역 막차 신호만 확인하면 끝나. 먼저 자.',
    ],
    [
      'control',
      'Seojin! Citywide blackout. Patrols lost the ID feed. They’re shooting civilians!',
      '서진 씨! 서울 전역이 정전이에요. 식별망이 끊겨 드론이 사람을 쏴요!',
    ],
    [
      'medic',
      'Yunji, Dongho medic. Two wounded. One keeps calling your name, Seojin.',
      '동호역 구급대원 윤지예요. 부상자 두 분 중 한 분이 자꾸 서진 씨를 찾아요.',
    ],
    [
      'dad',
      'Seojin? It’s Dad. You forgot your yellow umbrella. I came to meet you.',
      '서진아, 아빠야. 비 오는데 노란 우산을 두고 갔길래… 마중 왔지.',
    ],
    [
      'driver',
      'Bus 07 here. Both need surgery. Only Hangang Bridge gets us to the hospital.',
      '구조 07호입니다. 두 분 다 수술이 급해요. 병원 가는 길은 한강대교뿐이에요.',
    ],
    [
      'control',
      'Patrols guard the relays. Take them down or the last train can’t stop here.',
      '드론이 배전반을 지켜요. 격추하고 전기를 넣어야 막차가 서요.',
    ],
    [
      'signal',
      'Dad, stay with Yunji. I’ll get that train running. We’ll cross together.',
      '아빠, 윤지 씨랑 있어. 내가 막차 타고 갈게. 다리도 같이 건너자.',
    ],
  ],
  2: [
    [
      'signal',
      'Yunji, I’m at Dongho. Can Dad still hear me?',
      '윤지 씨, 동호역에 도착했어요. 아버지 아직 제 말 들으세요?',
    ],
    [
      'medic',
      'He nodded! West shelter, green cross. Wire both fuses to unlock the door.',
      '고개 끄덕이셨어요! 서쪽 대피소, 초록 십자가 아래예요. 퓨즈 둘을 연결해 주세요.',
    ],
    [
      'driver',
      '07 is at Exit 4. Use your flashlight to guide them to the shutter.',
      '07호는 4번 출구에 있어요. 손전등으로 두 분 발밑을 셔터까지 비춰 주세요.',
    ],
  ],
  3: [
    [
      'rescue',
      'Under the clock! The Warden caught all three of us in that red scanner.',
      '시계 아래예요! 지휘기가 우리 셋을 저 빨간 스캐너에 가뒀어요.',
    ],
    [
      'medic',
      'That’s the key to Exit 4. I’ll stay with the patients. Get the crew out!',
      '저게 4번 출구 열쇠예요. 환자들은 제가 지킬게요. 구조대부터 구해 주세요!',
    ],
    [
      'rescue',
      'Left console. When that red light goes out, every drone here will fire at us.',
      '왼쪽 단말기로 스캔을 끄세요. 저 빨간 불이 꺼지면 드론들이 우릴 쏠 거예요.',
    ],
    [
      'signal',
      'Heads down. I’ll draw their fire. When it stops, make for Exit 4.',
      '숙이세요. 제가 시선을 끌게요. 사격이 멎으면 4번 출구로 뛰세요.',
    ],
  ],
  4: [
    [
      'medic',
      'Both aboard. Your dad’s pulse is weak. He keeps looking out the window.',
      '두 분 다 탔어요. 아버님 맥박이 아직 약해요. 자꾸 창밖을 살피세요.',
    ],
    [
      'driver',
      'The hospital across the river has power. Drones just locked on to 07!',
      '강 건너 야전병원은 전기가 들어와요. 드론들이 07호를 조준해요!',
    ],
    [
      'rescue',
      'Our boots are in the case on the right. Jump again in midair.',
      '오른쪽 상자에 저희 부츠가 있어요. 신고 뛰면 공중에서 한 번 더 뛸 수 있어요.',
    ],
    [
      'driver',
      'The barrier’s stuck. The manual switch is up on the third platform.',
      '차단기가 꼼짝도 안 해요. 세 번째 발판 위에 수동 스위치가 있어요.',
    ],
    [
      'signal',
      'Tell Dad to look for my light. I’ll open the road for 07.',
      '아버지한테 제 불빛 보고 계시라고 해 주세요. 제가 길을 열게요.',
    ],
  ],
  5: [
    [
      'medic',
      'Your dad’s watching for your light. The surgeons are waiting across the river.',
      '아버님이 서진 씨 불빛을 찾으세요. 강 건너엔 수술팀이 기다려요.',
    ],
    [
      'driver',
      'Every other bridge is shut. Keep one lane open for 07. One is enough.',
      '다른 다리는 다 막혔어요. 07호가 건널 차로 하나만 지켜 주세요.',
    ],
    [
      'control',
      'The Warden controls all the drones. Cut A and B, then shoot out its eye.',
      '저 지휘기가 봉쇄 신호를 보내요. A와 B를 끊고 눈을 쏘면 드론이 다 멎어요.',
    ],
    [
      'signal',
      'We’ll cross together, Dad. Minjae, wait till I signal from the north end.',
      '아빠, 같이 건너자. 민재 씨, 북단에서 신호 보낼 때까지 기다려 주세요.',
    ],
  ],
}
export const interludes: Record<Chapter, Line[]> = {
  1: [
    ['signal', 'I’m on the last train. Yunji, where do I go when I get there?', '막차 탔어요. 윤지 씨, 내리면 어디로 갈까요?'],
    [
      'medic',
      'He squeezed my hand. Follow the green crosses at Dongho.',
      '아버님이 제 손을 꼭 잡으셨어요. 동호역에서 초록 십자가를 따라오세요.',
    ],
  ],
  2: [
    [
      'dad',
      'Upstairs. Three short, three long… They’re calling for help!',
      '계단 위야. 짧게 셋, 길게 셋… 구조 신호야!',
    ],
    [
      'rescue',
      'Rescue One, trapped in the transfer hall! Keep the patients back!',
      '구조 1팀입니다! 환승홀에 갇혔어요. 환자들 데려오지 마세요!',
    ],
  ],
  3: [
    [
      'rescue',
      'Exit 4 is open! Yunji, bring them out. We’ll help them up the ramp.',
      '4번 출구 열었어요! 윤지 씨, 나오세요. 저희가 한 분씩 부축할게요.',
    ],
    [
      'driver',
      'Easy on the ramp. Sora, the road’s blocked. Can we borrow your boots?',
      '경사로 조심하세요. 소라 대장님, 도로가 막혔어요. 부츠 좀 빌립시다.',
    ],
  ],
  4: [
    [
      'dad',
      'Seojin… I see your light. Here. Put your hand against mine.',
      '서진아… 네 불빛 보인다. 여기, 아빠 손에 네 손 좀 대 봐.',
    ],
    [
      'signal',
      'I’m here, Dad. I’ll go first and shine my light from the other side.',
      '여기 있어, 아빠. 내가 먼저 건너가서 불빛 비춰 줄게.',
    ],
  ],
  5: [
    [
      'signal',
      'North end clear. See my light, Dad? Minjae, bring them across.',
      '북단 이상 없어요. 아빠, 내 불빛 보이지? 민재 씨, 건너오세요.',
    ],
    [
      'medic',
      'We’re across! The surgeons are here. I’ll call when he wakes up.',
      '서진 씨, 건넜어요! 수술팀이 왔어요. 아버님 깨시면 연락드릴게요.',
    ],
    ['dad', 'Seojin? It’s Dad. Did you find your umbrella? The yellow one.', '서진아, 아빠야. 우산은 찾았니? 노란 거.'],
    [
      'signal',
      'Right here, Dad. When you get out, I’ll come meet you. We’ll walk home.',
      '응, 여기 있어. 퇴원하는 날엔 내가 마중 갈게. 같이 걸어가자, 아빠.',
    ],
  ],
}
// Only off-camera speakers have alternate lines. Keep the speaking faces
// on their authored performances, including Jeongho at the bus window.
const replies = {
  crew: [
    'signal',
    'The track crew made it out! I’m on the train. Where do I go at Dongho?',
    '정비반은 무사해요! 저도 막차 탔어요. 동호역에서 어디로 갈까요?',
  ],
  recorder: [
    'control',
    'Your log puts the Warden on Hangang Bridge. Follow the green crosses at Dongho.',
    '기록 확인했어요. 지휘기는 한강대교에 있어요. 동호역 초록 십자가를 찾으세요.',
  ],
  phone: [
    'rescue',
    'We heard that payphone! We’re trapped in the hall. Keep the patients back!',
    '공중전화 벨 소리 들었어요! 환승홀에 갇혔어요. 환자들 데려오지 마세요!',
  ],
  pod: [
    'driver',
    'That crew you saved from the pod? They’re getting your dad aboard.',
    '파쇄기 막아 주셔서 살았대요. 이젠 저분들이 아버님을 모시네요.',
  ],
  repair: [
    'signal',
    'I fixed the bus, Dad. Watch for my light on the other side.',
    '버스 고쳐 놨어, 아빠. 건너편에서 내가 불빛 비춰 줄게.',
  ],
  intercept: [
    'medic',
    'We saw you shoot down that missile! We made it. The surgeons are here.',
    '미사일 격추하는 거 봤어요! 무사히 건넜어요. 수술팀도 왔어요.',
  ],
} satisfies Record<string, Line>

type Outcome = Pick<
  Mission,
  'chapter' | 'recovered' | 'logRead' | 'phoneAt' | 'time' | 'disarmed' | 'repairFrom' | 'interceptions'
>

// Read only the mission that actually reached this cut. Transient cues
// (podResult, repairAt) expire or clear on retry, while these facts rewind
// with the checkpoint. The radio archive and the live caption share a line.
export function departureLine(m: Outcome, index: number): Line {
  if (m.chapter === 1) {
    if (index === 0 && m.recovered) return replies.crew
    if (index === 1 && m.logRead) return replies.recorder
  }
  if (index === 1) {
    // A silent dial on its own is not a ring. Let the delayed call play.
    if (m.chapter === 2 && m.phoneAt >= 0 && m.time - m.phoneAt >= 3) return replies.phone
    if (m.chapter === 3 && m.disarmed > 0) return replies.pod
    if (m.chapter === 4 && m.repairFrom < 100) return replies.repair
    if (m.chapter === 5 && m.interceptions > 0) return replies.intercept
  }
  return interludes[m.chapter][index]
}

export const shotSeconds = 4
export const paneTouch = 3.56
export const windowCut = 5.74
// The only exchange at the shelter door. These two lines belong to the
// rescue checkpoint and stay in its radio log even if the cut is skipped.
export const reunion: Line[] = [
  ['signal', 'Dad, I’m here. You came all this way just to bring me an umbrella?', '아빠, 나 왔어. 우산 하나 주려고 여기까지 왔어?'],
  ['dad', 'That was my excuse. I didn’t want you walking home alone.', '우산은 핑계지. 너 혼자 걸어갈까 봐.'],
]
export const reunionSeconds = 6.8
export const crossingSeconds = 2 * shotSeconds
// The spoken answer starts over the joined hands. Dissolve on the
// physical cut to the far side of the bus, later than the subtitle.
export function windowBeat(progress: number) {
  const cut = windowCut / crossingSeconds
  return progress < cut ? progress / cut : 1 + (progress - cut) / (1 - cut)
}
export const outroSeconds = (chapter: Chapter) => interludes[chapter].length * shotSeconds
export const introSeconds = (chapter: Chapter) => openings[chapter].length * 4.4

// A newly arrived threat takes priority over distance and light. Use
// the mission's actual hold rules for dialogue, lamps and instruments.
export function partySignal(m: Mission) {
  if (m.chapter !== 2 || !m.rescued) return
  if (m.holdForDrones) return 'cover'
  if (m.evacArrived) return 'stairs'
  if (!m.flashlight) return 'dark'
  return m.evacMoving ? 'together' : 'lost'
}
export function coachSignal(m: Mission) {
  if (m.chapter !== 4) return
  if (m.busZ <= -44) return 'finish'
  if (m.enemies.length || m.pods.length) return 'attack'
  if (m.atGate) return 'gate'
  if (m.blocked) return 'lane'
  if (m.busGap > 10) return 'regroup'
  return 'escort'
}

// Keep dialogue on the simulation clock, so a pause freezes a line and an
// optional discovery can interrupt chatter without hiding the objective.
export const radioSeconds = 4.8
export type Transmission = { line: Line; since: number }
export function conversation() {
  let current: Mission | undefined
  let until = 0
  let active: Line | undefined
  let playing = ''
  let priority = 0
  const heard = new Set<string>()
  return (m: Mission) => {
    if (m !== current) {
      heard.clear()
      current = m
      until = priority = 0
      active = undefined
      playing = ''
    }
    const party = partySignal(m)
    const bus = coachSignal(m)
    const rolling = bus === 'escort'
    const damaged = m.chapter === 4 && m.busHP < 65 && m.repairs > 0 && bus !== 'finish'
    const coachHit = m.lastCoachHit
    const patched = m.repairAt >= 0 && m.repairAt >= (coachHit?.at ?? -1)
    // Don't squeeze a tutorial caption into the half second before the
    // wrench clicks. A live breach or other urgent radio call still wins.
    const listening = patched && !damaged && !heard.has('atWindow') && m.time - m.repairAt < 0.52
    const canLure =
      m.chapter === 2 && !m.rescued && !m.flashlight && m.weapon !== 'knife' && m.parts.muzzle === 'suppressor'
    if (
      (playing === 'rear' && !m.enemies.some(e => e.carrier)) ||
      (playing === 'pod' && !m.pods.length) ||
      (playing === 'lure' && !canLure) ||
      (playing === 'quiet' && (m.rescued || m.flashlight)) ||
      (playing === 'dark' && party !== 'dark') ||
      (playing === 'lost' && party !== 'lost') ||
      (playing === 'lane' && bus !== 'lane') ||
      (playing === 'regroup' && bus !== 'regroup') ||
      (playing === 'open' && !rolling) ||
      (playing === 'mid' && !rolling) ||
      (playing === 'gear' && m.boots) ||
      (playing === 'boost' && m.gateOpen) ||
      (playing === 'danger' && !m.holdForDrones) ||
      (playing === 'damage' && !damaged) ||
      (playing === 'underFire' && (bus !== 'attack' || patched)) ||
      ((playing === 'atWindow' || playing === 'rightHere') && (!patched || bus === 'finish')) ||
      ((playing === 'umbrella' || playing === 'near' || playing === 'rescue') && party !== 'together')
    )
      until = 0
    function cue(id: string, condition: boolean, line: Line, importance = 1, duration = radioSeconds) {
      if (listening && importance <= 2) return
      if (!condition || heard.has(id) || (m.time < until && priority >= importance)) return
      heard.add(id)
      playing = id
      active = line
      until = m.time + duration
      priority = importance
    }
    if (m.chapter === 1) {
      cue('start', m.time < 4, [
        'control',
        'Clear the patrols, then switch on A and B. That gets power back to the platform.',
        '드론부터 정리하세요. A와 B 배전반을 올려야 승강장에 전기가 들어와요.',
      ])
      cue(
        'a',
        m.power === 1,
        [
          'signal',
          'A is live. I see the second relay across the platform.',
          'A 복구됐어요. 승강장 건너편에 두 번째 배전반이 보여요.',
        ],
        2,
      )
      cue(
        'b',
        m.power === 2 && !m.routed,
        [
          'control',
          'The train is moving, but the points are set for the depot. Throw switch C on the west side.',
          '막차가 움직이는데 선로가 차고지로 향해요. 서쪽 C 전환기를 돌려 주세요.',
        ],
        3,
      )
      cue(
        'c',
        m.routed && !m.recovered && m.eta > 12,
        [
          'signal',
          'Route set for Dongho. Wait, there’s a second voice on the maintenance channel.',
          '동호 방면으로 바꿨어요. 잠깐, 정비반 주파수에 다른 목소리가 들려요.',
        ],
        2,
      )
      cue(
        'crew',
        m.recovered,
        [
          'crew',
          'We’re clear of the tracks! We’ll flag the train down. Thank you, Seojin.',
          '선로 밖으로 빠져나왔습니다! 여기서 막차에 수신호 보낼게요. 고마워요, 서진 씨.',
        ],
        4,
      )
      cue(
        'log',
        m.logRead,
        [
          'log',
          '23:58. Civilian IDs offline. Hangang command unit overrides the safety stop. Lockdown repeated.',
          '시민 식별망 단절. 한강대교 지휘기가 안전 정지를 무시하고 봉쇄 명령을 반복 송신함.',
        ],
        4,
      )
      cue('record', m.routed && !m.logRead && m.eta < 39 && m.eta > 15, [
        'control',
        'The recorder is on a crate near the north end. Take the medical supplies with it.',
        '북쪽 화물 상자 위에 운행 기록기가 있어요. 옆에 있는 구급품도 챙겨요.',
      ])
      cue('wait', m.routed && m.eta < 25 && m.eta > 11, [
        'medic',
        'Your dad keeps asking if that’s the last train he can hear. What should I tell him?',
        '아버님이 자꾸 저 소리가 막차냐고 물으세요. 뭐라고 말씀드릴까요?',
      ])
      cue(
        'train',
        m.routed && m.eta <= 11,
        [
          'signal',
          'Tell him to listen for the brakes. I’ll be on that train.',
          '곧 브레이크 소리 들릴 거라고 해 주세요. 제가 그 차 타고 갑니다.',
        ],
        3,
      )
    } else if (m.chapter === 2) {
      cue('start', m.time < 4, [
        'control',
        'Shine the flashlight into a drone’s lens to interrupt its lock.',
        '손전등으로 드론 렌즈를 정면에서 비추세요. 잠깐 조준을 못 할 거예요.',
      ])
      cue(
        'quiet',
        !m.rescued && !m.flashlight,
        [
          'control',
          'You’re harder to spot in the dark. They can still hear sprinting and gunfire.',
          '불을 끄면 멀리선 못 봐요. 그래도 뛰는 소리랑 총성은 들어요.',
        ],
        2,
      )
      cue('lure', canLure && m.time > 4 && !m.brokenWindows.size, [
        'control',
        'With that suppressor, you can break a window across the aisle. They’ll follow the sound of the glass.',
        '소음기 달았죠? 건너편 유리창을 깨 봐요. 드론이 깨지는 소리를 따라갈 거예요.',
      ])
      cue(
        'fuse',
        m.power === 1,
        [
          'medic',
          'The shelter intercom just lit up! We still need the second circuit for the lock.',
          '대피소 인터폰에 불 들어왔어요! 잠금장치는 두 번째 회로에 연결돼 있어요.',
        ],
        2,
      )
      cue(
        'two',
        m.power === 2 && !m.rescued,
        [
          'medic',
          'I can hear you. West wall, under the green cross. Open it from outside!',
          '발소리 들려요. 서쪽 벽에 초록 십자가 보이세요? 밖에서 열어 주세요!',
        ],
        3,
      )
      cue(
        'rescue',
        party === 'together' && m.evacStep < 2,
        [
          'medic',
          'Stay close with your light on. The two behind me can’t see the steps.',
          '불 켜고 가까이 계셔 주세요. 뒤에 두 분이 바닥 턱을 못 보세요.',
        ],
        4,
      )
      cue(
        'dark',
        party === 'dark',
        ['medic', 'We lost the light. We’ll wait right here.', '불빛이 안 보여요. 여기서 기다릴게요.'],
        5,
      )
      cue(
        'lost',
        party === 'lost',
        [
          'medic',
          'Seojin, slow down! Look for my amber light. We need you back here.',
          '서진 씨, 잠깐만요! 제 노란 불빛 보이세요? 여기까지 좀 와 주세요.',
        ],
        5,
      )
      cue(
        'danger',
        party === 'cover',
        [
          'signal',
          'Get down behind the shutters. I’ll clear the aisle.',
          '셔터 뒤에 몸 숙이세요. 제가 통로부터 비울게요.',
        ],
        2,
      )
      cue('umbrella', m.evacStep >= 1 && m.evacStep < 4 && party === 'together', [
        'dad',
        'I’m right behind you, Seojin. I can see the light. I still have your umbrella.',
        '서진아, 아빠 여기 있어. 네 불빛 잘 보여. 우산도 꼭 쥐고 있어.',
      ])
      cue('near', m.evacStep >= 4 && party === 'together', [
        'driver',
        'I see your light through the grate. I’m right above you.',
        '철망 사이로 불빛이 보여요. 제가 바로 위에 있어요.',
      ])
      cue(
        'stairs',
        party === 'stairs',
        [
          'medic',
          'Both patients are here. One last push to the bus.',
          '두 분 다 계단 앞에 왔어요. 조금만 더 가면 버스예요.',
        ],
        3,
      )
    } else if (m.chapter === 3) {
      cue('pod', m.pods.length > 0, [
        'rescue',
        'Breach pod! Shoot the red core before it goes off!',
        '파쇄기다! 터지기 전에 빨간 코어를 쏴요!',
      ], 6)
      cue('savedPod', m.podResult > 0 && m.freedom === 1, [
        'rescue',
        'It stopped! All three of us are okay.',
        '멈췄어요! 우리 셋 다 무사해요.',
      ], 4)
      cue('start', !m.freedom, [
        'rescue',
        'The release is on the left, by the scanner. We’ll wait for your signal.',
        '스캐너 왼쪽에 해제 단말기가 있어요. 신호 기다릴게요.',
      ])
      cue(
        'unlock',
        m.freedom === 1,
        [
          'signal',
          'I’ll hit their hulls to draw fire. A shot to the lens breaks the lock.',
          '기체를 쏴서 저한테 시선을 돌릴게요. 렌즈를 맞히면 조준도 끊을 수 있어요.',
        ],
        2,
      )
      cue(
        'rear',
        m.wave === 2 && m.enemies.some(e => e.carrier),
        [
          'control',
          'If the sniper targets you, sidestep! Shoot the pod under the carrier!',
          '저격형이 노리면 옆으로 피해요! 장갑 드론 밑의 파쇄기를 쏴요!',
        ],
        3,
      )
      cue(
        'last',
        m.wave === 3,
        [
          'rescue',
          'One last group. Keep them off us while I turn the key.',
          '마지막 무리예요. 제가 열쇠를 돌리는 동안 저놈들 좀 막아 주세요.',
        ],
        3,
      )
      cue(
        'safe',
        m.freedom === 2,
        [
          'rescue',
          'All three accounted for! Meet me at the yellow 4.',
          '세 명 모두 무사합니다! 노란색 4번 출구에서 만나요.',
        ],
        5,
      )
    } else if (m.chapter === 4) {
      cue('pod', m.pods.length > 0, [
        'driver',
        'A breach pod on our flank! Shoot it or cut it loose!',
        '버스 옆에 파쇄기예요! 쏘거나 칼로 떼어 내세요!',
      ], 6)
      cue('savedPod', m.podResult > 0, [
        'driver',
        'That got it! The door is still holding.',
        '떨어졌어요! 옆문은 멀쩡합니다.',
      ], 4)
      cue(
        'underFire',
        !!coachHit && !coachHit.heavy && !patched && bus === 'attack' && m.time - coachHit.at < 1.5,
        [
          'medic',
          'Stay clear of the windows! Seojin, one hit will draw their fire off the bus.',
          '창가에서 떨어지세요! 서진 씨, 버스를 노리는 드론은 한 발만 맞혀도 조준이 풀려요.',
        ],
        2,
      )
      // If an emergency interrupts the question, skip the answer as well.
      if (patched && !damaged && bus !== 'finish') {
        // Let the cam lock finish turning before Jeongho reacts to the click.
        const elapsed = m.time - m.repairAt
        cue('atWindow', elapsed >= 0.52 && elapsed < 2.4, [
          'dad',
          'I heard a wrench outside. Seojin, was that you?',
          '밖에서 딸깍 소리가 나네. 서진아, 너니?',
        ], 2, 3.2)
        cue('rightHere', playing === 'atWindow' && m.time >= until, [
          'signal',
          'Yeah, Dad. I’m right beside you.',
          '응, 아빠. 나 바로 옆에 있어.',
        ], 2, 3.2)
      }
      cue(
        'gear',
        m.atGate && !m.boots && m.nearby !== 'boots',
        [
          'rescue',
          'The manual switch is up high. Grab the boots to the right of 07.',
          '스위치가 높이 있어요. 07호 오른쪽 상자에서 부츠를 챙기세요.',
        ],
        2,
      )
      cue(
        'boost',
        m.boots && !m.gateOpen,
        [
          'rescue',
          'Jump again before you start to fall. Land on each yellow edge to recharge.',
          '뛰어올라 몸이 내려오기 전에 한 번 더 뛰세요. 착지하면 다시 쓸 수 있어요.',
        ],
        4,
      )
      cue(
        'open',
        m.gateOpen && m.ambush === 1 && rolling,
        [
          'driver',
          'The road’s clear! Come back down to the bus. We move together.',
          '차단기 열렸어요! 버스 옆으로 내려오세요. 같이 출발합니다.',
        ],
        5,
      )
      cue('start', m.time < 5, [
        'driver',
        'I’ll stop at each ambush. Stay close. You can patch us up from either side.',
        '매복이 보이면 멈출게요. 버스 가까이에서 호위하고 차체를 수리해 주세요.',
      ])
      cue(
        'damage',
        damaged,
        ['driver', 'We’ve taken a hit. Can you patch up the bus?', '차체가 많이 상했어요. 지금 수리 부탁해요.'],
        3,
      )
      cue(
        'lane',
        bus === 'lane',
        [
          'driver',
          'You’re right in front of me! Step to either side so I can move.',
          '서진 씨, 바로 차 앞이에요! 옆으로 비켜 주시면 출발할게요.',
        ],
        6,
      )
      cue(
        'regroup',
        bus === 'regroup',
        [
          'driver',
          'I’ve pulled over. Come within ten metres of 07 and I’ll get us moving.',
          '07호 세웠어요. 차에서 10미터 안으로 들어오시면 출발할게요.',
        ],
        6,
      )
      cue('divider', m.ambush === 1 && m.time > 5 && !m.boots, [
        'driver',
        'Those orange panels come apart under fire. Shoot a gap if you need a way through.',
        '주황색 방호벽은 총에 맞으면 부서져요. 길이 막히면 한쪽을 쏴서 뚫으세요.',
      ])
      cue('mid', rolling && m.ambush >= 2 && m.ambush < 4, [
        'medic',
        'Your dad is holding on to that yellow umbrella. Won’t let me put it down.',
        '아버님이 노란 우산을 꼭 쥐고 계세요. 제가 들어 드린다고 해도 안 놓으시네요.',
      ])
      cue(
        'bridge',
        m.ambush >= 4,
        [
          'control',
          'Every patrol is answering the same signal. It’s coming from Hangang Bridge.',
          '모든 순찰기가 같은 신호에 반응해요. 발신지는 한강대교예요.',
        ],
        2,
      )
      cue(
        'stop',
        bus === 'finish',
        ['driver', 'I’ll get everyone under cover. Meet me at the bus.', '사람들을 엄폐시킬게요. 버스로 돌아오세요.'],
        3,
      )
    } else {
      cue('start', m.power < 2 && !m.bossPhase, [
        'control',
        'Keep one lane open for 07. Cut A and B, and get out of the impact circles.',
        '07호가 지나갈 차로를 확보해요. 붉은 폭격 지점을 피해 A와 B 전원을 끊으세요.',
      ])
      cue(
        'breach',
        !m.bossPhase && m.barriers.some((b) => b.broken && b.broken.blast && m.time - b.broken.at < 2),
        ['driver', 'That blast took the barrier out! Find new cover.', '방호벽이 무너졌어요! 다른 엄폐물을 찾으세요.'],
        2,
      )
      cue(
        'one',
        m.rebootPylon === 0,
        [
          'control',
          'A is repairing it! Overload A. Dodge the missiles or shoot them down!',
          'A가 지휘기를 수리하고 있어요! A를 과부하시키세요. 미사일은 피하거나 쏴서 터뜨리세요!',
        ],
        3,
      )
      cue(
        'arc',
        m.bossPhase === 1 && (m.waveCharge > 0 || m.waveETA < 4),
        [
          'rescue',
          'The deck is conducting the surge! Double jump when the wave reaches you.',
          '다리 바닥에 전류가 흘러요! 충격파가 닿기 전에 2단 점프하세요.',
        ],
        4,
      )
      cue(
        'climb',
        !!m.boss && m.bossPhase === 2 && m.power === 2,
        [
          'rescue',
          'See those three fallen beams on the right? Your boots can reach the top. Shoot from there!',
          '오른쪽에 철골 세 개가 걸렸어요. 부츠로 맨 위에 올라가면 코어를 쏠 수 있어요!',
        ],
        5,
      )
      cue(
        'two',
        m.rebootPylon === 1,
        [
          'signal',
          'Minjae, the centre lane held! I’ll overload B first.',
          '민재 씨, 가운데 차로가 남았어요! 제가 B부터 끊을게요.',
        ],
        4,
      )
      cue(
        'clear',
        !m.boss,
        [
          'driver',
          'The Warden is down! Signal from the north end so I can bring 07 across.',
          '지휘기가 멈췄어요! 북단에서 신호 주세요. 바로 07호 출발시킬게요.',
        ],
        5,
      )
    }
    return m.time < until ? active : undefined
  }
}

// Both the facial pose and the caption read this single cue. Rendering
// twice on the same tick cannot restart the line or advance its clock.
export function timedConversation() {
  const next = conversation()
  let owner: Mission | undefined
  let current: Transmission | undefined
  let sampled = -1
  return (m: Mission) => {
    if (owner === m && sampled === m.time) return current
    const line = next(m)
    if (!line) current = undefined
    else if (m !== owner || current?.line !== line) current = { line, since: m.time }
    owner = m
    sampled = m.time
    return current
  }
}

// Only the active chapter is archived. Read the film script up to its
// current cut, including skipped lines once the player has taken control.
export class RadioLog {
  private records: { time: number; line: Line }[] = []
  reset(at?: number) {
    this.records = at === undefined ? [] : this.records.filter((record) => record.time <= at)
  }
  receive(time: number, line: Line) {
    if (this.records.at(-1)?.line[1] !== line[1]) this.records.push({ time, line })
  }
  read(m: Outcome & Pick<Mission, 'status'>, progress: number) {
    const start = openings[m.chapter]
    const end = interludes[m.chapter]
    const won = m.status === 'won'
    const message = (line: Line, time: string) => ({ time, from: speakers[line[0]], text: [line[1], line[2]] })
    const elapsed = (t: number) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0')
    return [
      ...start
        .slice(0, won ? start.length : Math.floor(progress * start.length) + 1)
        .map((line) => message(line, 'start')),
      ...this.records.map(({ time, line }) => message(line, elapsed(time))),
      ...end
        .slice(0, won ? Math.floor(progress * end.length) + 1 : 0)
        .map((_, index) =>
          message(departureLine(m, index), m.chapter === 5 && index * shotSeconds >= crossingSeconds ? 'ward' : 'end'),
        ),
    ].reverse()
  }
}
