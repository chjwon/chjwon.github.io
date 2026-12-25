import type { Chapter, Mission } from './mission'

const speakers = {
  signal: ['HAN SEOJIN  /  SIGNALS', '한서진  ·  신호반'],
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
      'Control, Han Seojin here. Finishing my night check on the last train signal at Haejin.',
      '관제실, 여기는 신호반 한서진. 해진역 막차 신호 점검 마칩니다.',
    ],
    [
      'control',
      'Seojin, the grid just went down. Patrol drones lost their ID feed. They’re firing on everyone!',
      '서진 씨, 서울 전역 정전이에요. 순찰 드론이 사람을 구별 못 해요. 다들 피해요!',
    ],
    [
      'medic',
      'This is Yunji, a medic. I’m trapped with two patients under Dongho Station.',
      '구급대원 윤지입니다. 동호역 지하에 환자 두 분과 갇혔어요. 들리세요?',
    ],
    [
      'driver',
      'Bus 07 here. I can get to Exit 4, but the stairs are sealed from inside.',
      '구조 07호입니다. 4번 출구까지 갈 수 있는데, 안에서 열어 줘야 해요.',
    ],
    [
      'signal',
      'I can bring the last train through the tunnel. Yunji, keep your radio on.',
      '제가 막차를 살려서 터널로 갈게요. 윤지 씨, 무전기 끄지 마세요.',
    ],
  ],
  2: [
    [
      'signal',
      'Dongho Station. Yunji, I’m in the shopping arcade. Where are you?',
      '동호역 도착했어요. 윤지 씨, 지금 상가 안인데 어디 계세요?',
    ],
    [
      'medic',
      'West shelter. The door locked when the power failed. Both fuse boxes have to come back on.',
      '서쪽 대피소예요. 정전 때 문이 잠겼어요. 퓨즈 두 곳을 다 연결해야 열려요.',
    ],
    [
      'driver',
      'I’m outside Exit 4. Bring them up. I’ll wait here however long it takes.',
      '07호, 4번 출구 앞입니다. 세 분 모시고 오세요. 얼마나 걸리든 기다릴게요.',
    ],
  ],
  3: [
    [
      'medic',
      'Seojin, the three of us made it onto 07. One patient’s pulse is getting weaker.',
      '서진 씨, 저희 셋 다 07호에 탔어요. 한 분 맥박이 점점 약해져요.',
    ],
    [
      'driver',
      'The field hospital north of the river still has power. The drones are following my beacon.',
      '강북 야전병원엔 전기가 들어온대요. 그런데 놈들이 버스 비상등을 따라와요.',
    ],
    [
      'signal',
      'Keep the lights on. I’ll cover you all the way to the bridge.',
      '비상등 끄지 마세요. 한강대교까지 제가 옆에서 지킬게요.',
    ],
  ],
  4: [
    [
      'driver',
      '07 holding at the south ramp. The bridge is our only route to the hospital.',
      '07호, 다리 남단에서 대기 중입니다. 병원까지 갈 길은 이 다리뿐이에요.',
    ],
    [
      'control',
      'That’s the Warden. It’s sending the lockdown order. Two relays feed its shield.',
      '저 지휘기가 봉쇄 명령을 보내고 있어요. 양쪽 전력 장치가 보호막을 유지해요.',
    ],
    [
      'signal',
      'I’ll go first. When that signal drops, drive. Don’t wait for me.',
      '제가 먼저 건널게요. 신호가 끊기면 바로 출발하세요. 저 기다리지 말고요.',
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
        'The man next to me is counting the seconds between trains. Can I tell him you’re coming?',
        '옆에 계신 분이 기차 소리만 기다려요. 이제 오신다고 말씀드려도 돼요?',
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
        'He remembers your voice, Seojin. He heard you on the radio at the station.',
        '아저씨가 서진 씨 목소리를 알아보세요. 역에서 무전으로 들으셨대요.',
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
        'Cut the power at A and B. Watch the red impact circles on the road.',
        'A와 B 전원을 끊어요. 바닥에 빨간 원이 뜨면 바로 벗어나세요.',
      ])
      cue(
        'one',
        m.rebootPylon === 0,
        [
          'control',
          'A just restarted on backup power! It’s repairing the Warden. Go back and overload A.',
          'A가 예비 전원으로 재가동됐어요! 지휘기가 수리 중이에요. 돌아가서 A를 과부하시키세요.',
        ],
        3,
      )
      cue(
        'two',
        m.rebootPylon === 1,
        [
          'signal',
          'B is back online. I’ll burn out its last backup.',
          'B도 다시 켜졌어요. 마지막 예비 회로까지 끊고 올게요.',
        ],
        4,
      )
      cue(
        'clear',
        !m.boss,
        [
          'driver',
          'The patrols went dark. 07 is crossing now. We saved you a seat.',
          '순찰기 불이 다 꺼졌어요. 07호 진입합니다. 서진 씨 자리도 비워 뒀어요.',
        ],
        5,
      )
    }
    return m.time < until ? active : undefined
  }
}
