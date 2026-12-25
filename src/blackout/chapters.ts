import type { Chapter } from './mission'

export const order: Chapter[] = [1, 2, 3, 4]
export const chapters = {
  1: {
    title: ['Haejin Station', '해진역'],
    hour: '23:58',
    mission: [
      'You’re Han Seojin, the night signal technician. Get the last train running. Three people are trapped at Dongho Station.',
      '당신은 야간 신호 담당자 한서진입니다. 동호역에 갇힌 세 사람을 구하려면 해진역의 막차를 움직여야 합니다.',
    ],
    complete: [
      'The train reached Dongho. A medic is calling from a sealed shelter below Exit 4.',
      '막차가 동호역에 도착했습니다. 4번 출구 아래 잠긴 대피소에서 구급대원의 무전이 들립니다.',
    ],
  },
  2: {
    title: ['Underground Mall', '지하상가'],
    hour: '00:26',
    mission: [
      'Restore the shelter release circuit. Lead medic Yunji and her two patients through the dark to bus 07 at Exit 4.',
      '대피소의 잠금 회로를 복구하세요. 구급대원 윤지와 환자 두 명을 4번 출구의 구조 버스 07호까지 안내해야 합니다.',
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
      'Keep rescue bus 07 moving. The patients from Dongho need the field hospital across the river.',
      '동호역에서 구한 환자들이 강 건너 병원으로 가고 있습니다. 매복을 돌파하고 구조 버스 07호를 지키세요.',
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
      'Open the crossing for bus 07. Overload any shield relay that comes back online and bring down the Warden.',
      '07호가 다리를 건널 수 있게 지휘 드론을 격추하세요. 다시 켜진 보호막 장치는 과부하로 파괴할 수 있습니다.',
    ],
    complete: [
      '“Seojin, both patients are in surgery. The man from the shelter asked me to thank the person who held the light.”  — Yunji, 06:03',
      '“서진 씨, 두 분 다 수술실에 들어갔어요. 아저씨가 꼭 전해 달래요. 그때 끝까지 불을 비춰 줘서 고맙다고.”  — 윤지, 06시 03분',
    ],
  },
}
