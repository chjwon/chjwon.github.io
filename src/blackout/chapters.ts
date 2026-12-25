import type { Chapter } from './mission'

export const order: Chapter[] = [1, 2, 3, 4]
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
      'Three aboard. Bus 07 is carrying the patients to a field hospital across the Han. The patrol drones have its signal.',
      '세 명 모두 07호에 탔습니다. 한강 건너 야전병원으로 향하는 버스의 비상 신호를 드론들이 추적합니다.',
    ],
  },
  3: {
    title: ['Gangnam-daero', '강남대로'],
    hour: '02:14',
    mission: [
      'Your father’s pulse is fading. Escort bus 07 to the last open crossing before the drones cut it off.',
      '아버지의 맥박이 약해지고 있습니다. 드론이 유일한 대피로를 막기 전에 07호를 한강대교까지 호위하세요.',
    ],
    complete: [
      'The bus is under cover at the bridge. One command drone controls every patrol on the crossing.',
      '버스가 교량 남단에 몸을 숨겼습니다. 순찰망을 통제하는 지휘 드론 한 대가 강을 건너는 길을 막고 있습니다.',
    ],
  },
  4: {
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
