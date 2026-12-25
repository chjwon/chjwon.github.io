import type { Chapter, Mission } from './mission'

const speakers = {
  signal: ['HAN SEOJIN  /  SIGNALS', '한서진  ·  신호반'],
  dad: ['HAN JEONGHO  /  DAD', '한정호  ·  아버지'],
  control: ['EUNCHAE  /  CONTROL', '은채  ·  관제실'],
  medic: ['YUNJI  /  MEDIC', '윤지  ·  구급대원'],
  driver: ['MINJAE  /  BUS 07', '민재  ·  구조 07호'],
  crew: ['TRACK CREW', '선로 정비반'],
  log: ['INCIDENT LOG  /  23:58', '운행 기록  ·  23시 58분'],
} as const

export type Line = [keyof typeof speakers, string, string]
export const speaker = (line: Line, ko: boolean) => speakers[line[0]][ko ? 1 : 0]
export const openings: Record<Chapter, Line[]> = {
  1: [
    [
      'signal',
      'Dad, it’s Seojin. One last signal check at Haejin and I’m off. See you at Dongho.',
      '아빠, 나 서진이야. 해진역 막차 신호만 보고 퇴근할게. 동호역에서 봐.',
    ],
    [
      'control',
      'Seojin! The grid is down. Patrol drones lost their ID feed. They’re firing on civilians!',
      '서진 씨! 서울 전역 정전이에요. 식별망이 끊겨서 순찰 드론이 사람한테 쏴요!',
    ],
    [
      'medic',
      'This is Yunji, a medic at Dongho. Two people are hurt. One has your number, Seojin.',
      '동호역 구급대원 윤지입니다. 부상자가 두 분인데, 한 분이 서진 씨를 찾아요.',
    ],
    [
      'dad',
      'Seojin? I came to meet you. It was raining and you’d left your umbrella at home.',
      '서진아, 아빠야. 비가 오는데 네가 우산을 두고 갔길래… 마중 나왔지.',
    ],
    [
      'driver',
      'Bus 07 here. Both need surgery. Hangang Bridge is the last way to the field hospital.',
      '구조 07호입니다. 두 분 다 수술이 급해요. 야전병원까지 남은 길은 한강대교뿐입니다.',
    ],
    [
      'signal',
      'Dad, stay with Yunji. I’ll get the last train running. We’re crossing that bridge together.',
      '아빠, 윤지 씨랑 같이 있어. 내가 막차 살려서 갈게. 우리 같이 다리 건너자.',
    ],
  ],
  2: [
    [
      'signal',
      'Yunji, I made it to Dongho. Is my dad still awake? Where are you?',
      '윤지 씨, 동호역 도착했어요. 아버지 아직 의식 있으세요? 지금 어디예요?',
    ],
    [
      'medic',
      'He’s awake. West shelter, under the green cross. Both fuses have to be live to open the door.',
      '네, 계속 말 걸고 있어요. 서쪽 초록 십자가 아래예요. 퓨즈 두 곳을 연결해야 문이 열려요.',
    ],
    [
      'driver',
      '07 waiting at Exit 4. Keep your light on. I’ll signal from the street.',
      '07호, 4번 출구 앞입니다. 손전등 켜고 올라오세요. 제가 밖에서 신호 보낼게요.',
    ],
  ],
  3: [
    [
      'medic',
      'Both patients are aboard 07. Your dad’s pulse is fading. We need that operating room.',
      '환자 두 분 다 탔어요. 아버님 맥박이 약해지고 있어요. 빨리 수술실로 가야 해요.',
    ],
    [
      'driver',
      'The field hospital across the Han has backup power. But the drones picked up our beacon.',
      '강 건너 야전병원은 비상 전원이 살아 있대요. 그런데 놈들이 버스 신호를 잡았어요.',
    ],
    [
      'signal',
      'Keep the lights on for the ambulance crew. I’ll get us to Hangang Bridge.',
      '구급대가 찾을 수 있게 비상등 켜 두세요. 한강대교까지 제가 지킬게요.',
    ],
  ],
  4: [
    [
      'medic',
      'Seojin, your dad and the other patient are still on 07. The surgical team is waiting across the river.',
      '서진 씨, 아버님과 다른 환자분은 07호에 있어요. 강 건너에서 수술팀이 기다리고 있어요.',
    ],
    [
      'driver',
      'Every other crossing is closed. If we lose this bridge I have nowhere to take them.',
      '다른 다리는 다 막혔어요. 여기까지 무너지면 두 분을 병원에 모실 길이 없습니다.',
    ],
    [
      'control',
      'The Warden is targeting the bridge. Cut both shield relays before it takes out the deck.',
      '지휘기가 다리를 조준해요. 도로가 무너지기 전에 A와 B 전원을 끊고 보호막을 벗겨요.',
    ],
    [
      'signal',
      'Dad, I promised we’d cross together. Minjae, wait for my all-clear at the north end.',
      '아빠, 우리 같이 건너기로 했잖아. 민재 씨, 제가 북단에서 신호 보낼 때까지 기다려요.',
    ],
  ],
}
export const introSeconds = (chapter: Chapter) => openings[chapter].length * 4.4

// Keep dialogue on the simulation clock, so a pause freezes a line and an
// optional discovery can interrupt chatter without hiding the objective.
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
    if (
      (playing === 'dark' && m.flashlight) ||
      (playing === 'danger' && !m.holdForDrones) ||
      (playing === 'damage' && m.busHP >= 65) ||
      (playing === 'near' && !m.flashlight)
    )
      until = 0
    function cue(id: string, condition: boolean, line: Line, importance = 1) {
      if (!condition || heard.has(id) || (m.time < until && priority >= importance)) return
      heard.add(id)
      playing = id
      active = line
      until = m.time + 4.8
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
        m.rescued,
        [
          'medic',
          'Stay close with your light on. The two behind me can’t see the steps.',
          '불 켜고 가까이 계셔 주세요. 뒤에 두 분이 바닥 턱을 못 보세요.',
        ],
        4,
      )
      cue(
        'dark',
        m.rescued && !m.flashlight && !m.evacArrived,
        ['medic', 'We lost the light. We’ll wait right here.', '불빛이 안 보여요. 여기서 기다릴게요.'],
        5,
      )
      cue(
        'danger',
        m.holdForDrones,
        [
          'signal',
          'Get down behind the shutters. I’ll clear the aisle.',
          '셔터 뒤에 몸 숙이세요. 제가 통로부터 비울게요.',
        ],
        2,
      )
      cue('near', m.evacStep >= 4 && m.flashlight && !m.evacArrived, [
        'driver',
        'I see your light through the grate. I’m right above you.',
        '철망 사이로 불빛이 보여요. 제가 바로 위에 있어요.',
      ])
      cue(
        'stairs',
        m.evacArrived,
        [
          'medic',
          'Both patients are here. One last push to the bus.',
          '두 분 다 계단 앞에 왔어요. 조금만 더 가면 버스예요.',
        ],
        3,
      )
    } else if (m.chapter === 3) {
      cue('start', m.time < 5, [
        'driver',
        'I’ll stop at each ambush. Stay close. You can patch us up from either side.',
        '매복이 보이면 멈출게요. 버스 가까이에서 호위하고 차체를 수리해 주세요.',
      ])
      cue(
        'damage',
        m.busHP < 65 && m.repairs > 0,
        ['driver', 'We’ve taken a hit. Can you patch up the bus?', '차체가 많이 상했어요. 지금 수리 부탁해요.'],
        3,
      )
      cue('mid', m.ambush >= 2 && m.ambush < 4, [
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
        m.busZ <= -44,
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
        'one',
        m.rebootPylon === 0,
        [
          'control',
          'Missiles! Keep moving. Relay A is repairing it. Overload A!',
          '미사일이에요! 멈추지 마세요. A가 지휘기를 수리하고 있어요. 돌아가서 과부하시키세요!',
        ],
        3,
      )
      cue(
        'two',
        m.rebootPylon === 1,
        [
          'signal',
          'The centre lane held! I’ll cut through the wreckage and overload B.',
          '가운데 차로는 살아 있어요! 잔해 사이로 들어가 B를 과부하시킬게요.',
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
