import type { Chapter } from './mission'

export const order: Chapter[] = [1, 2, 3, 4]
export const chapters = {
  1: {
    title: ['Haejin Station', '해진역'],
    hour: '23:58',
    mission: [
      'Restore power under drone fire and catch the last train.',
      '보안 드론을 뚫고 배전반 두 곳을 복구한 뒤 마지막 열차를 타세요.',
    ],
    complete: [
      'The train stopped short. Find a way through the underground mall to reach the rescue bus.',
      '열차가 도중에 멈췄습니다. 지하상가를 지나 지상의 구조 버스와 합류하세요.',
    ],
  },
  2: {
    title: ['Underground Mall', '지하상가'],
    hour: '00:26',
    mission: [
      'Blind drones with your flashlight. Recover two fuses to open the street exit.',
      '손전등으로 드론의 시야를 막고 퓨즈 두 개를 회수해 지상 출입구를 여세요.',
    ],
    complete: [
      'The street exit is open. A rescue bus is waiting on Gangnam-daero.',
      '지상 출입구가 열렸습니다. 강남대로에서 구조 버스가 기다리고 있습니다.',
    ],
  },
  3: {
    title: ['Gangnam-daero', '강남대로'],
    hour: '02:14',
    mission: [
      'Protect the rescue bus. Clear five ambushes and keep the vehicle running.',
      '다섯 차례의 매복을 돌파하세요. 구조 버스 곁에서 차량을 지키고 수리하세요.',
    ],
    complete: [
      'The convoy made it through. A command drone is guarding the crossing.',
      '호송을 마쳤습니다. 한강대교를 가로막은 지휘 드론을 제거하세요.',
    ],
  },
  4: {
    title: ['Hangang Bridge', '한강대교'],
    hour: '05:42',
    mission: [
      'Disable both shield pylons, destroy the command drone and reach extraction.',
      '방어 장치 두 개를 끄고 지휘 드론을 격추한 뒤 다리 건너 탈출 지점으로 이동하세요.',
    ],
    complete: [
      'The command link is down. The last survivors crossed the river at dawn.',
      '지휘 신호가 끊겼습니다. 동이 틀 무렵 마지막 생존자들이 한강을 건넜습니다.',
    ],
  },
}
