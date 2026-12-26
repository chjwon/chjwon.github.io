import type { Ending, Room } from './simulation'

export type Sequence = Room | 'intercom' | Ending
export const voiceLead = 0.2
export type View =
  | 'drawing'
  | 'pledge'
  | 'badge'
  | 'receipt'
  | 'alert'
  | 'bolt'
  | 'switch'
  | 'receiver'
  | 'booth'
  | 'gauge'
  | 'valve'
  | 'monitor'
  | 'room'
  | 'breath'
  | 'eyes'
  | 'hand'
  | 'listen'
  | 'speaker'
  | 'exit'
  | 'exchange'
  | 'time'
  | 'next'
  | 'empty'
export type Sound =
  | 'knock'
  | 'reply'
  | 'two'
  | 'three'
  | 'relay'
  | 'door'
  | 'cough'
  | 'rewind'
  | 'button'
  | 'eject'
  | 'tick'
type Speaker = '문태경' | '구내 방송' | '00번' | '작업자 048' | '시험 기록' | '기억 속의 은서'
export type Shot = {
  view: View
  seconds: number
  speaker: Speaker
  voice?: string
  // Vowel centres in hundredths of a second, relative to the edited recording.
  vowels?: readonly number[]
  line: string
  sound?: Sound
}
export type Frame = {
  scene: Sequence
  shot: Shot
  fraction: number
  elapsed: number
}
export const reelNames: Record<Sequence, string> = {
  1: '새벽 두 시 십삼 분',
  2: '한 박자 늦게',
  3: '퇴근 도장',
  4: '재실 인원',
  intercom: '같은 기억',
  5: '문 앞에 남은 사람',
  exit: '다음 근무자',
  swap: '입회자 교대',
  stop: '5분이 지나고',
}

// Each cut has a real camera in the current room. No simulation time elapses
// while the reel is running. Keep the count chosen in the first room.
export function screenplay(scene: Sequence, firstCall: number): Shot[] {
  const count = ['', '한', '두', '세', '네']
  const call = count[firstCall]
  const reply = count[firstCall + 1]
  switch (scene) {
    case 1:
      return [
        {
          view: 'drawing',
          seconds: 4.3,
          speaker: '기억 속의 은서',
          line: '아빠, 늦게 와도 내 방문은 꼭 두드려 줘.',
          sound: 'two',
        },
        {
          view: 'pledge',
          seconds: 4.5,
          speaker: '기억 속의 은서',
          line: '아빠가 두 번 하면 나는 세 번.\n마지막 한 번은…… 이만큼 있다가.',
          sound: 'three',
        },
        {
          view: 'badge',
          seconds: 4.7,
          voice: '1-3',
          speaker: '문태경',
          line: '지금 몇 시죠?\n분명히 퇴근 카드를 찍었는데.',
          sound: 'relay',
        },
        {
          view: 'alert',
          seconds: 7.7,
          voice: '1-4',
          speaker: '구내 방송',
          line: '문태경 기사님. 5분 뒤, 오늘 밤의 작업 기억을 지우고\n시험을 처음부터 다시 시작합니다.',
          sound: 'rewind',
        },
        {
          view: 'bolt',
          seconds: 6.3,
          voice: '1-5',
          speaker: '구내 방송',
          line: '퇴실을 원하시면 각 구역의 점검을 마치고\n인계실로 이동하십시오.',
          sound: 'door',
        },
        {
          view: 'switch',
          seconds: 7.2,
          voice: '1-6',
          speaker: '문태경',
          line: '은서가 또 자는 척하면서 내 발소릴 기다릴 텐데.\n기억을 잃기 전에 여기서 나가야 해.',
          sound: 'button',
        },
      ]
    case 2:
      return [
        {
          view: 'alert',
          seconds: 5.5,
          voice: '2-1',
          speaker: '문태경',
          line: '또 두 시 십삼 분이다.\n문을 지날 때마다 같은 5분이 돌아온다.',
          sound: 'rewind',
        },
        {
          view: 'receiver',
          seconds: 3.2,
          voice: '2-2-' + firstCall,
          speaker: '문태경',
          line: '아까 내가 보낸 신호는 ' + call + ' 번.',
          sound: 'knock',
        },
        {
          view: 'booth',
          seconds: 6.6,
          voice: '2-3-' + firstCall,
          speaker: '문태경',
          line: '답은 ' + reply + ' 번. 마지막에 딱 한 박자를 쉬었다.\n은서랑 나만 아는 버릇인데.',
          sound: 'reply',
        },
        {
          view: 'receiver',
          seconds: 5.5,
          voice: '2-4',
          speaker: '문태경',
          line: '이 수신기, 벽 건너편으로 연결돼 있다.\n다시 한 번 불러 보자.',
          sound: 'relay',
        },
      ]
    case 3:
      return [
        {
          view: 'receipt',
          seconds: 6.3,
          voice: '3-1',
          speaker: '문태경',
          line: '문태경. 새벽 두 시 십이 분에 퇴근.\n시험이 시작되기 일 분 전이다.',
          sound: 'eject',
        },
        {
          view: 'badge',
          seconds: 5.4,
          voice: '3-2',
          speaker: '문태경',
          line: '내가 벌써 나갔다면……\n지금 이걸 보고 있는 나는 누구지?',
          sound: 'relay',
        },
        {
          view: 'gauge',
          seconds: 6.9,
          voice: '3-3',
          speaker: '구내 방송',
          line: '단독 운전 적합 판정까지 한 단계 남았습니다.\n압력을 고정하고 격벽을 여십시오.',
          sound: 'button',
        },
        {
          view: 'valve',
          seconds: 6.8,
          voice: '3-4',
          speaker: '문태경',
          line: '격벽 뒤에서 기침 소리가 난다.\n저 사람은 내가 여기 있는 이유를 알지도 모른다.',
          sound: 'cough',
        },
      ]
    case 4:
      return [
        {
          view: 'monitor',
          seconds: 4.4,
          voice: '4-1',
          speaker: '문태경',
          line: '테이프 둘에 나까지 셋.\n그런데 왜 네 명이지?',
          sound: 'relay',
        },
        {
          view: 'room',
          seconds: 4.2,
          voice: '4-2',
          speaker: '문태경',
          line: '저 사람…… 내 작업복을 입고 있다.',
          sound: 'cough',
        },
        {
          view: 'speaker',
          seconds: 4.6,
          voice: '4-3',
          speaker: '문태경',
          line: '녹화해 둔 나라면 테이프를 빼는 순간 사라질 거야.',
          sound: 'button',
        },
      ]
    case 'intercom':
      return [
        {
          view: 'hand',
          seconds: 5.2,
          voice: 'intercom-1',
          vowels: [
            23, 40, 62, 143, 164, 180, 197, 236, 263, 282, 336, 356, 366, 375, 385, 396, 410, 422, 436,
          ],
          speaker: '00번',
          line: '은서가 왜 마지막 한 번을 늦게 두드리는지 알아?',
          sound: 'three',
        },
        {
          view: 'listen',
          seconds: 4.7,
          voice: 'intercom-2',
          speaker: '문태경',
          line: '……내가 대답을 기다리느라\n자기 방문 앞에 조금 더 서 있으라고.',
        },
        {
          view: 'eyes',
          seconds: 6.9,
          voice: 'intercom-3',
          vowels: [
            22, 34, 51, 60, 75, 86, 113, 129, 144, 276, 294, 311, 321, 337, 353, 365, 378, 397, 419, 427, 441,
            453, 518, 529, 541, 551, 563, 589, 605,
          ],
          speaker: '00번',
          line: '나도 그날 밤이 기억나.\n집에 간 문태경이 남긴 기억으로 우릴 만들었거든.',
        },
        {
          view: 'monitor',
          seconds: 7.3,
          voice: 'intercom-4',
          vowels: [
            19, 35, 44, 66, 150, 165, 180, 192, 203, 215, 225, 237, 248, 260, 278, 293, 307, 325, 339, 363,
            375, 385, 409, 507, 516, 527, 540, 555, 565, 576, 599, 610, 638,
          ],
          speaker: '00번',
          line: '회사에선 혼자서도 야간 근무가 된다는 증거가 필요했어.\n그래서 날 여기에 숨겼지.',
          sound: 'relay',
        },
        {
          view: 'breath',
          seconds: 6.7,
          voice: 'intercom-5',
          vowels: [
            18, 31, 48, 58, 75, 91, 106, 164, 179, 191, 202, 212, 224, 243, 337, 368, 432, 445, 460, 477, 492,
            504, 513, 527, 543, 564, 588,
          ],
          speaker: '00번',
          line: '네가 문을 지나면 넌 오늘 일을 잊어.\n난 또 “지금 몇 시죠?”라는 말을 듣고.',
        },
        {
          view: 'listen',
          seconds: 5.6,
          voice: 'intercom-6',
          vowels: [
            20, 39, 52, 115, 130, 141, 155, 175, 198, 211, 309, 332, 343, 355, 378, 418, 435, 446, 471,
          ],
          speaker: '00번',
          line: '오늘이 마흔일곱 번째야.\n은서는 이제 몇 살일까?',
        },
        {
          view: 'hand',
          seconds: 7.1,
          voice: 'intercom-7',
          speaker: '문태경',
          line: '잠깐. 우리가 서로 다른 대답을 남기면?\n혼자 일했다는 보고서는 못 쓰잖아.',
          sound: 'knock',
        },
        {
          view: 'eyes',
          seconds: 5.7,
          voice: 'intercom-8',
          vowels: [
            25, 35, 158, 166, 180, 203, 222, 234, 241, 251, 276, 288, 349, 359, 379, 388, 401, 423, 433, 442,
            451, 463, 480,
          ],
          speaker: '00번',
          line: '그래. 둘이 같이 시험을 멈추면\n우리 기억은 증언으로 남아.',
          sound: 'reply',
        },
      ]
    case 5:
      return [
        {
          view: 'exit',
          seconds: 7.6,
          voice: '5-1',
          vowels: [
            18, 30, 40, 49, 57, 68, 94, 180, 190, 203, 225, 242, 252, 266, 376, 389, 403, 542, 552, 562, 572,
            581, 594, 602, 615, 639, 666,
          ],
          speaker: '00번',
          line: '너부터 나가도 돼. 내가 잡고 있을게.\n아니면…… 오늘은 내가 잊어도 될까?',
          sound: 'door',
        },
        {
          view: 'exchange',
          seconds: 6.5,
          voice: '5-2',
          speaker: '문태경',
          line: '한 사람을 여기 남겨 두고 갈 수도 있다.\n둘 다 기억하려면, 같이 멈춰야 한다.',
          sound: 'relay',
        },
      ]
    case 'exit':
      return [
        {
          view: 'empty',
          seconds: 4.4,
          voice: 'exit-1',
          speaker: '구내 방송',
          line: '단독 운전 적합. 작업 기억을 초기화합니다.',
          sound: 'door',
        },
        {
          view: 'next',
          seconds: 3.9,
          voice: 'exit-2',
          speaker: '작업자 048',
          line: '지금 몇 시죠?',
          sound: 'rewind',
        },
      ]
    case 'swap':
      return [
        {
          view: 'breath',
          seconds: 3.6,
          voice: 'swap-1',
          vowels: [20, 36, 52, 163, 176, 186, 204, 225],
          speaker: '00번',
          line: '이번엔 내가 잊을게.',
          sound: 'door',
        },
        {
          view: 'empty',
          seconds: 3.5,
          speaker: '작업자 048',
          line: '[유리 건너에서 ' + call + ' 번 두드린다.]',
          sound: 'knock',
        },
        {
          view: 'next',
          seconds: 4.2,
          voice: 'swap-3',
          speaker: '문태경',
          line: '나는 마지막 한 번을 조금 늦게 두드렸다.',
          sound: 'reply',
        },
      ]
    case 'stop':
      return [
        {
          view: 'hand',
          seconds: 3.8,
          voice: 'stop-1',
          speaker: '문태경',
          line: '아직 거기 있어요?',
          sound: 'two',
        },
        {
          view: 'eyes',
          seconds: 4.1,
          voice: 'stop-2',
          vowels: [31, 159, 177, 193, 206, 221],
          speaker: '00번',
          line: '응. 나 여기 있어.',
          sound: 'three',
        },
        {
          view: 'time',
          seconds: 4.7,
          voice: 'stop-3',
          speaker: '시험 기록',
          line: '두 사람의 증언을 보존합니다.',
          sound: 'tick',
        },
      ]
  }
}

export class Reel {
  readonly shots: Shot[]
  index = 0
  elapsed = 0
  paused = false
  constructor(
    readonly scene: Sequence,
    firstCall: number,
  ) {
    this.shots = screenplay(scene, firstCall)
  }
  get shot() {
    return this.shots[this.index]
  }
  get frame(): Frame {
    return {
      scene: this.scene,
      shot: this.shot,
      elapsed: this.elapsed,
      fraction: Math.min(1, this.elapsed / this.shot.seconds),
    }
  }
  advance() {
    if (this.index + 1 === this.shots.length) return false
    this.index++
    this.elapsed = 0
    return true
  }
}
