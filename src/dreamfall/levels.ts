// Stage numbers start at 1. Each group opens with one of the ten story scenes.
export const counts = [3, 3, 4, 3, 4, 5, 3, 4, 5, 2] as const
export const total = counts.reduce<number>((sum, count) => sum + count, 0)

export function firstLevel(group: number): number {
  return counts.slice(0, group - 1).reduce<number>((sum, count) => sum + count, 1)
}

// Original story tracks use 0–10 to match the English dialogue filenames.
// The silent reconstructions follow them, in the same order as the groups.
export const restorationStart = counts.length + 1
export const milestones = counts.map((_, i) => firstLevel(i + 2) - 1)

export function groupOf(level: number): number {
  let group = 1
  while (group < counts.length && level > counts[group - 1]) {
    level -= counts[group - 1]
    group++
  }
  return group
}

export function variantOf(level: number): number {
  return level - firstLevel(groupOf(level))
}

export const stageNames: [string, string][] = [
  ['옆으로 난 문', 'The Sideways Door'],
  ['젖은 발자국', 'Wet Footprints'],
  ['수평선 너머', 'Beyond the Horizon'],

  ['돌아선 별관', 'The Turning Annex'],
  ['등대가 보이는 복도', 'Lighthouse Passage'],
  ['회전 우체국', 'The Revolving Post'],

  ['하늘 우편로', 'The Skyway'],
  ['반쪽짜리 다리', 'Half a Bridge'],
  ['두 갈래의 빛', 'Twin Beams'],
  ['마지막 걸쇠', 'The Last Latch'],

  ['창의 뒷면', 'Behind the Window'],
  ['종이 위의 거리', 'Paper Streets'],
  ['그림 속의 길', 'A Painted Path'],

  ['첫 소인', 'First Postmark'],
  ['비가 눕는 곳', 'Horizontal Rain'],
  ['거꾸로 뜨는 달', 'An Upside-Down Moon'],
  ['새벽 분류실', 'The Sorting Room'],

  ['반송함', 'Return to Sender'],
  ['모서리에 남은 편지', 'Corner Letter'],
  ['유리 미로', 'Glass Labyrinth'],
  ['보내는 사람', 'The Sender'],
  ['봉투 뒷면의 고래', 'The Paper Whale'],

  ['움직이는 주소', 'A Moving Address'],
  ['비어 있는 승강기', 'The Empty Lift'],
  ['지붕과 지붕 사이', 'Between Rooftops'],

  ['우표 속의 방', 'Room in a Stamp'],
  ['연필로 그린 다리', 'Pencil Bridge'],
  ['두 겹의 잠', 'A Dream Within'],
  ['셔터 너머', 'Beyond the Shutter'],

  ['접히는 골목', 'The Folding Alley'],
  ['공중 정류장', 'A Stop in the Sky'],
  ['간판 위를 걷다', 'Walking on Signs'],
  ['별이 붙은 창', 'The Star Window'],
  ['마지막 배달', 'The Last Delivery'],

  ['수평동 17번지', '17 Supyeong-dong'],
  ['아홉 살의 나에게', 'To My Nine-Year-Old Self'],
]
