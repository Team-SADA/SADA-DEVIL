const TILE = 48;
const OFFSET_X = 160;

const RAW_STAGES = [
  {
    name: 'PY 01 · HELLO WORLD',
    hint: '원본 Python 스테이지: 포탈과 도망가는 문.',
    map: [
      '####################', '#..................#', '#..................#', '#..................#',
      '#..................#', '#..................#', '#..................#', '#.S.S..............#',
      '#####..#2..........#', '#......###.........#', '#P......1....S...M.#',
      '####H#####H####..###', '#..................#', '#^^^^^^^^^^^^^^^^^^#', '####################'
    ],
    doorAlt: [1, 7], portals: { '1': [17, 5], '2': [4, 3] }
  },
  {
    name: 'PY 02 · FAKE',
    hint: '보이는 가시와 블록을 모두 믿지 마세요.',
    map: [
      '####################', '#.SF.....#FFFFFF...#', '#.S......#.........#', '#.S...#............#',
      '#.S.#....D.........#', '#.S......#.........#', '#.S...#..#.........#',
      '#.S......#.........#', '#.S.#....#.........#', '#.S......#.........#',
      '#.S...#..#.........#', '#.SP....1#..SSSSXX.#', '#.S#############B###',
      '#XXXXXXXXXXXXXXXXXX#', '####################'
    ],
    doorAlt: [17, 11], portals: { '1': [1, 1] }
  },
  {
    name: 'PY 03 · WIND PARKOUR',
    hint: '점프할 때 발판이 바뀌고 바람이 밀어냅니다.',
    map: [
      '####################', '#......F...F.......#', '#..................#', '#................W.#',
      '#............K.B####', '#..........J.......#', '#........K.........#', '#......J...........#',
      '#P...K.............#', '###H...............#', '#.......R..S.......#',
      '#.IIIIIIIIIIII.....#', '#..................#', '#^^^^^^^^^^^^^^^^^^#', '####################'
    ],
    wind: { force: -2.2 }, retreatDoor: true
  },
  {
    name: 'PY 04 · GRAVITY HOLE',
    hint: '중력 블록과 흡입 구역, 가짜 문이 함께 작동합니다.',
    map: [
      '####################', '#..................#', '#.............####G#', '#..............v...#',
      '#..................#', '#..................#', '#...............U..#', '##########G##......#',
      '#..............#####', '#......#...........#', '#......#......#....#',
      '#P.T...#.........Q.#', '#####G#####HH#######', '#..........^^......#', '####################'
    ],
    realDoor: [15, 7], blackHole: true
  },
  {
    name: 'PY 05 · CRUSHER',
    hint: '발판 위에 있어야 올라가고, 내리면 다시 떨어집니다.',
    map: [
      '####################', '#..................#', '###############....#', '#vvvvvvvvvvvvvv....#',
      '#..................#', '#...............D..#', '#...............####', '#..................#',
      '#..................#', '#..................#', '#..................#', '#P.................#',
      '####################', '#..................#', '####################'
    ],
    elevator: { c0: 2, c1: 13, row: 12, top: 150, spikes: [4, 7, 10, 12] }
  },
  {
    name: 'PY 06 · BOSS',
    hint: '세 패턴을 버티고 높은 곳의 별을 획득하세요.',
    map: [
      '####################', '#..................#', '#..................#', '#..................#',
      '#..................#', '#..................#', '#..................#', '#..................#',
      '#..................#', '#..................#', '#..................#', '#P...............D.#',
      '####################', '#^^^^^^^^^^^^^^^^^^#', '####################'
    ],
    boss: {
      guard: [15, 11], star: [12, 2], collapse: [2, 16],
      drops: [[4, 10, false], [6, 10, true], [7, 8, false], [9, 7, true], [10, 6, false], [11, 4, true], [12, 4, false]]
    }
  }
];

function px(c) { return OFFSET_X + c * TILE; }
function py(r) { return r * TILE; }

function convert(raw, index) {
  const level = {
    part: 3,
    chapterTitle: index === 0 ? 'PYTHON LEVELS · PART 3' : undefined,
    name: raw.name,
    hint: raw.hint,
    width: 1280,
    spawn: [px(1) + TILE / 2, py(11) + TILE],
    platforms: [], fakePlatforms: [], fakeSpikes: [], ceilingSpikes: [],
    spikes: [], saws: [], droppers: [], phasePlatforms: [], gravityPads: [],
    suckZones: [], warps: []
  };
  const portalCells = {};
  let doorCell;
  let doorKind;

  raw.map.forEach((row, r) => [...row].forEach((ch, c) => {
    const x = px(c); const y = py(r);
    if ('#HVIG'.includes(ch)) {
      const type = ch === 'I' ? 'invisible' : ch === 'H' ? 'fall' : ch === 'V' ? 'fall' : undefined;
      level.platforms.push([x, y, TILE, TILE, type, ch === 'V' ? .35 : .12]);
      if (ch === 'G') level.gravityPads.push([x + TILE / 2, y + TILE / 2]);
    } else if (ch === 'B') level.fakePlatforms.push([x, y, TILE, TILE]);
    else if (ch === '^') level.spikes.push([x + 2, y + 10, TILE - 4, TILE - 10, -99999, false, true]);
    else if (ch === 'v') level.ceilingSpikes.push([x + 2, y, TILE - 4, TILE - 10]);
    else if (ch === 'X') level.fakeSpikes.push([x + 2, y + 10, TILE - 4, TILE - 10]);
    else if (ch === 'S') level.spikes.push([x + 4, y + 7, TILE - 8, TILE - 7, x - 65]);
    else if (ch === 'T') level.spikes.push([x + 6, y - 28, TILE - 12, TILE + 28, x - 70]);
    else if (ch === 'F') level.droppers.push([x, y, TILE, TILE, x - 30]);
    else if (ch === 'J' || ch === 'K') level.phasePlatforms.push([x, y, TILE, TILE, ch === 'J' ? 0 : 1]);
    else if (ch === 'W') level.wind = { trigger: x - 50, force: raw.wind?.force ?? -2.2 };
    else if (ch === 'U') level.suckZones.push([x, y, TILE, TILE]);
    else if (ch === 'P') level.spawn = [x + TILE / 2, y + TILE];
    else if ('DMRQ'.includes(ch)) { doorCell = [c, r]; doorKind = ch; }
    else if (/\d/.test(ch)) (portalCells[ch] ??= []).push([c, r]);
  }));

  if (raw.realDoor) doorCell = raw.realDoor;
  if (doorCell) level.door = [px(doorCell[0]) + 8, py(doorCell[1]), 32, TILE];
  else level.door = [1120, 560, 48, 88];
  if (raw.doorAlt && doorCell) {
    level.doorMoves = [[px(doorCell[0]) - 55, px(raw.doorAlt[0]) + 8, py(raw.doorAlt[1])]];
  }
  if (doorKind === 'R' || raw.retreatDoor) {
    level.doorMoves = [[level.door[0] - 170, Math.max(250, level.door[0] - 250)]];
    level.turrets = [[level.door[0] + 16, level.door[1] + 24, level.door[0] - 230, 1100, 430]];
  }
  if (doorKind === 'Q' || raw.blackHole) {
    level.blackHole = [px(17) + TILE / 2, py(11) + TILE / 2, 120];
  }
  Object.entries(raw.portals ?? {}).forEach(([key, dest]) => {
    for (const [c, r] of portalCells[key] ?? []) {
      level.warps.push([px(c) + TILE / 2, py(r) + TILE / 2, px(dest[0]) + TILE / 2, py(dest[1]) + TILE]);
    }
  });
  if (raw.elevator) {
    const e = raw.elevator;
    level.elevator = [px(e.c0), px(e.c1 + 1), py(e.row), e.top, e.spikes.map(c => px(c) + TILE / 2)];
  }
  if (raw.boss) {
    level.boss = {
      guard: [px(raw.boss.guard[0]) + TILE / 2, py(raw.boss.guard[1] + 1)],
      star: [px(raw.boss.star[0]) + TILE / 2, py(raw.boss.star[1]) + TILE / 2],
      drops: raw.boss.drops.map(([c, r, fake]) => [px(c), py(r), TILE, 18, fake]),
      collapse: [px(raw.boss.collapse[0]), px(raw.boss.collapse[1] + 1), py(12)]
    };
    level.deadlyBlocks ??= [];
    level.deadlyBlocks.push([px(16) + 9, py(11) + 18, TILE - 18, TILE - 18, true]);
  }
  return level;
}

export const PORTED_STAGES = RAW_STAGES.map(convert);
