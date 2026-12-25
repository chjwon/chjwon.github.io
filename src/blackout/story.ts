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
      'control',
      'The patrols shoot at anyone near the relays. Take them down or the train can’t stop here.',
      '배전반에 다가가면 드론이 쏴요. 드론을 격추하고 전기를 넣어야 막차가 여기 서요.',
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
      'I’m outside Exit 4. The crew went down to unlock it. Can you guide the patients to the shutter?',
      '4번 출구를 열러 구조대가 내려갔어요. 손전등으로 환자들을 셔터까지 안내해 주세요.',
    ],
  ],
  3: [
    [
      'rescue',
      'Seojin, see the red scanner? Three of us came for the patients. The Warden locked us in.',
      '서진 씨, 빨간 스캐너 보이세요? 환자 모시러 온 저희 셋을 지휘기가 가뒀어요.',
    ],
    [
      'medic',
      'They have the exit key. I’ll keep the patients behind the shutter. Please get them out.',
      '4번 출구 열쇠가 저분들한테 있어요. 환자들은 제가 셔터 뒤에서 지킬게요.',
    ],
    [
      'rescue',
      'Use the console on your left. The patrols will fire on us as soon as the scan stops.',
      '왼쪽 단말기로 감시망을 끌 수 있어요. 스캔이 멈추면 드론들이 우리를 쏠 거예요.',
    ],
    [
      'signal',
      'Stay low. I’ll draw their fire. Once it’s clear, run for Exit 4.',
      '몸 낮추세요. 제가 시선을 끌게요. 사격이 멎으면 4번 출구로 뛰세요.',
    ],
  ],
  4: [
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
      'rescue',
      'That case on the right is ours. Put the boots on and kick again in midair.',
      '오른쪽 상자에 저희 부츠가 있어요. 신고 뛰어오른 다음, 공중에서 한 번 더 발을 굴러요.',
    ],
    [
      'driver',
      'The barrier won’t lift from here. The manual switch is on the third platform.',
      '차단기가 여기선 안 열려요. 세 번째 발판 위에 수동 스위치가 보입니다.',
    ],
    [
      'signal',
      'I’ll open the road. Keep Dad talking until we reach the bridge.',
      '길은 제가 열게요. 다리 도착할 때까지 아버지한테 계속 말 좀 걸어 주세요.',
    ],
  ],
  5: [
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
      'That’s the Warden broadcasting the lockdown. Cut A and B, then shoot it down to stop every drone.',
      '저게 봉쇄 명령을 내리는 지휘기예요. A와 B를 끊고 저걸 격추하면 드론이 전부 멎어요.',
    ],
    [
      'signal',
      'Dad, I promised we’d cross together. Minjae, wait for my all-clear at the north end.',
      '아빠, 우리 같이 건너기로 했잖아. 민재 씨, 제가 북단에서 신호 보낼 때까지 기다려요.',
    ],
  ],
}
export const interludes: Record<Chapter, Line[]> = {
  1: [
    ['signal', 'I’m on the last train. Dad? Can you hear me?', '막차 탔어. 아빠? 내 말 들려?'],
    [
      'medic',
      'He squeezed my hand. Get off at Dongho and follow the green crosses underground.',
      '지금 제 손을 꼭 잡으셨어요. 동호역에서 내려 지하상가의 초록 십자가를 찾아오세요.',
    ],
  ],
  2: [
    [
      'dad',
      'That tapping on the other side… Three short, three long. Someone’s calling for help.',
      '서진아, 저쪽에서 문 두드리는 소리… 짧게 셋, 길게 셋. 저거 구조 신호야.',
    ],
    [
      'rescue',
      'Rescue One to 07. We’re trapped in the transfer hall. Don’t bring the patients through!',
      '구조 1팀, 07호 들리십니까? 환승홀에 갇혔습니다. 환자들 데려오지 마세요!',
    ],
  ],
  3: [
    [
      'rescue',
      'Exit 4 unlocked. Yunji, bring them through. We’ll help them up the ramp.',
      '4번 출구 열었습니다. 윤지 씨, 이제 나오세요. 경사로부터는 저희가 부축할게요.',
    ],
    [
      'driver',
      'Patients boarding. The road is sealed. Sora, we’re going to need those boots.',
      '환자 두 분 탑승 중입니다. 그런데 도로에 차단기가 내려왔어요. 소라 대장님, 부츠 좀 빌립시다.',
    ],
  ],
  4: [
    [
      'dad',
      'Seojin… you’re still out there? I can see your light in the rain.',
      '서진아… 아직 밖에 있니? 빗속에 네 불빛이 보인다.',
    ],
    [
      'signal',
      'Follow that light, Dad. I’ll take it across the bridge first.',
      '아빠, 그 불빛만 보고 있어. 내가 먼저 다리 건너가서 비춰 줄게.',
    ],
  ],
  5: [
    [
      'signal',
      'North end clear. Minjae, follow my light. Bring them home.',
      '북단 이상 없습니다. 민재 씨, 제 불빛 보이시죠? 이제 건너오세요.',
    ],
    [
      'medic',
      'We made it, Seojin. The surgeons are here. I’ll call as soon as he wakes up.',
      '서진 씨, 우리 건넜어요. 수술팀이 마중 나왔어요. 아버님 깨시면 바로 연락드릴게요.',
    ],
  ],
}
export const outroSeconds = (chapter: Chapter) => interludes[chapter].length * 4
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
          'I’ve started the override. Watch for lasers aimed into the pen.',
          '수동 해제 시작합니다. 안쪽으로 뻗는 조준선부터 끊을게요.',
        ],
        2,
      )
      cue(
        'rear',
        m.wave === 2,
        ['control', 'Patrols behind you! They came through the mall.', '뒤쪽이요! 지하상가 쪽에서도 드론이 들어와요.'],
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
      cue(
        'gear',
        m.atGate && !m.boots,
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
        m.gateOpen,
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
