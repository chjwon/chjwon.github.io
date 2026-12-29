import type { Chapter } from './mission'

export const hospital = { title: ['Field Hospital', '북단 야전병원'], hour: '08:14' } as const
export const order: Chapter[] = [1, 2, 3, 4, 5]
export const chapters = {
  1: {
    title: ['Haejin Station', '해진역'],
    hour: '23:58',
    mission: [
      'You’re Han Seojin, night signal technician. Your father is trapped at Dongho. Restart the last train and get him to the only hospital still operating, across Hangang Bridge.',
      '야간 신호 담당자 한서진. 마중 나온 아버지가 동호역에 갇혔습니다. 막차를 복구하세요. 수술 가능한 병원은 한강대교 건너편에 한 곳뿐입니다.',
    ],
    complete: [
      'You reach Dongho. Your father and another patient are trapped with medic Yunji in the west shelter.',
      '막차가 동호역에 도착했습니다. 아버지와 다른 부상자 한 명, 구급대원 윤지가 서쪽 대피소에 갇혀 있습니다.',
    ],
  },
  2: {
    title: ['Underground Mall', '지하상가'],
    hour: '00:26',
    mission: [
      'Free your father, another patient and medic Yunji from the west shelter. Guide them to bus 07 at Exit 4.',
      '서쪽 대피소에서 아버지와 다른 환자, 구급대원 윤지를 구하세요. 4번 출구에서 구조 버스 07호가 기다립니다.',
    ],
    complete: [
      'Two patients are safe behind the shutter. The rescue crew sent to open Exit 4 is trapped in the transfer hall.',
      '두 환자가 셔터 안쪽에 대피했습니다. 4번 출구를 열러 온 구조대가 환승홀에 갇혔습니다.',
    ],
  },
  3: {
    title: ['Dongho Transfer Hall', '동호 환승홀'],
    hour: '00:49',
    mission: [
      'The Warden has taken three rescuers hostage. Start the manual release and protect them from three patrol waves. They carry the key to Exit 4.',
      '지휘기가 구조대원 세 명을 인질로 잡았습니다. 수동 해제를 시작하고 세 차례의 공격을 막으세요. 4번 출구 열쇠는 구조대가 갖고 있습니다.',
    ],
    complete: [
      'All three rescuers made it. Bus 07 has the patients. The crew left their jump boots by the roadblock.',
      '세 대원 모두 무사합니다. 환자들이 07호에 탔습니다. 구조대가 차단기 앞에 2단 점프 부츠를 뒀습니다.',
    ],
  },
  4: {
    title: ['Gangnam-daero', '강남대로'],
    hour: '02:14',
    mission: [
      'Protect bus 07. Equip the jump boots, double jump up three platforms and open the road to Hangang Bridge.',
      '07호를 지키세요. 구조용 부츠를 장착하고 2단 점프로 발판 세 곳을 올라 차단기를 여세요. 한강대교까지 버스를 호위하세요.',
    ],
    complete: [
      'The bus is under cover at the bridge. One command drone controls every patrol on the crossing.',
      '버스가 교량 남단에 몸을 숨겼습니다. 순찰망을 통제하는 지휘 드론 한 대가 강을 건너는 길을 막고 있습니다.',
    ],
  },
  5: {
    title: ['Hangang Bridge', '한강대교'],
    hour: '05:42',
    mission: [
      'Your father and another patient need emergency surgery. Hold the last crossing for bus 07. Destroy the Warden and signal from the north end.',
      '아버지와 다른 환자의 수술팀이 강 건너에서 기다립니다. 07호가 건널 마지막 다리를 지키세요. 지휘기를 격추한 뒤 북단에서 신호를 보내세요.',
    ],
    complete: [
      '“Both patients are out of surgery. Your dad just woke up. He wants to know if you took the umbrella.”  — Yunji, 08:12',
      '“두 분 다 수술 잘 끝났어요. 아버님이 방금 눈을 뜨셨는데, 서진 씨 우산 챙겼냐고 물으시네요.”  — 윤지, 08시 12분',
    ],
  },
}
