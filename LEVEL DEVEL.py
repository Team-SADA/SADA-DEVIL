# -*- coding: utf-8 -*-
"""
LEVEL TROLL - Level Devil 스타일 트롤 플랫포머 (6 스테이지) + 포탈
실행: pip install pygame  ->  python level_troll_portal.py

조작: ←→ 또는 A/D 이동, SPACE/↑/W 점프, ESC 종료

[스테이지 3]  I 투명바닥 / J,K 점프 모드 블럭 / W 바람 / R 후퇴+총 문
[스테이지 4]  G 중력반전 블럭 / U 천장 흡입 / T 자라는 가시 / Q 블랙홀 페이크 문
[스테이지 5]  긴 이동 발판: 밟으면 위로 상승, 안 밟으면 하강.
              발판 위에 가시가 깔려 있고, 천장 가시에 압사당하기 전에
              오른쪽 문 발코니로 탈출해야 함.
[스테이지 6]  보스전: 문 앞 가시에 다가가면 시작. (뛰어넘으려 하면 가시가
              위로 돌진해서 요격!)
              패턴1: 가시가 좌우로 돌진
              패턴2: 위에서 가시가 랜덤하게 떨어짐
              패턴3: 밟으면 떨어지는 발판 스폰(일부는 페이크) + 땅 꺼짐.
                     발판을 타고 올라가 별에 닿으면 모든 가시가 사라지고
                     보스전 종료, 바닥 복구.
              마지막: 문 바로 앞 칸에 숨겨진 가시 하나 (안 보임!)
"""

import pygame
import sys
import math
import random

pygame.init()

TILE = 40
COLS, ROWS = 20, 15
WIDTH, HEIGHT = COLS * TILE, ROWS * TILE
FPS = 60

GRAVITY = 0.98
JUMP_V = -14.0        # 중력 0.98 기준 점프 최고 높이 약 2.5칸
SPEED = 4
DOOR_FLEE_RANGE = TILE * 1      # 도망가는 문(M): 옆/아래 1칸
DOOR_FLEE_RANGE_UP = TILE * 2   # 도망가는 문(M): 위쪽 2칸

# 스테이지 3 상수
WIND_DEFAULT = {"dir": -1, "force": 2.2}
DOOR_RETREAT_SPEED = 3.5
DOOR_RETREAT_DECAY = 0.99
GUN_RANGE = 140
GUN_COOLDOWN = 1100
BULLET_SPEED = 6

# 스테이지 4 상수
BLACKHOLE_TRIGGER = 65
BLACKHOLE_RADIUS = 120      # 흡입 범위. 화면의 보라색 링과 동일하며 링 밖에서는 안 끌려감
BLACKHOLE_POWER = 190.0     # 최대 흡입력 = 190/60 = 3.17 < 이동속도 4 (탈출 가능)
BLACKHOLE_CORE = 40
GROW_RANGE = 70
GROW_TIME = 130

# 스테이지 5 상수 (이동 발판)
ELEV_RISE = 1.0             # 밟고 있을 때 초당 60px 상승
ELEV_FALL = 1.5             # 안 밟고 있을 때 하강

# 스테이지 6 상수 (보스전)
BOSS_START_RANGE = 150      # 이 거리에 다가가면 보스 시작
BOSS_JUMP_GUARD = 55        # 뛰어넘기 감지 가로 범위 (위에 있으면 요격)
P1_DURATION = 7000          # 패턴1(돌진) 시간
P2_DURATION = 8000          # 패턴2(가시 비) 시간
RAIN_GAP_P2 = 450           # 패턴2 낙하 가시 간격(ms)
RAIN_GAP_P3 = 1100          # 패턴3 낙하 가시 간격(ms)
COLLAPSE_DELAY = 1200       # 패턴3 시작 후 땅 꺼지기까지 유예(ms)
DROP_ARM_TIME = 250         # 발판 밟은 뒤 떨어지기까지(ms)

BG = (244, 240, 232)
INK = (30, 28, 26)
RED = (214, 64, 52)
DOOR_C = (150, 96, 54)
DOOR_D = (92, 56, 28)
WHITE = (250, 250, 250)
GRAYT = (200, 196, 190)
STAR_C = (240, 190, 60)
PORTAL_COLORS = [(142, 84, 220), (32, 168, 160), (226, 140, 40)]
HOLE_C = (142, 84, 220)

# 맵 기호
#  #  일반 블록          ^  고정 가시(위쪽)      v  천장 가시(아래쪽)
#  H  숨겨진 함정 바닥   V  사라지는 발판        S  튀어나오는 가시
#  X  가짜 가시          B  가짜 블럭            F  떨어지는 천장 가시
#  I  투명 바닥          J/K  점프 모드 블럭     W  바람 트리거
#  G  중력 반전 블럭     U  천장 흡입 구역       T  자라는 가시
#  D  문   M  도망가는 문   R  후퇴+총 문   Q  페이크 문(블랙홀)
#  P  시작 위치          1~9  포탈 입구

STAGES = [
    {
        "name": "STAGE 1 HELLO WORLD",
        "map": [
            "####################",
            "#..................#",
            "#..................#",
            "#..................#",
            "#..................#",
            "#..................#",
            "#..................#",
            "#.S.S..............#",
            "#####..#2..........#",
            "#......###.........#",
            "#P......1....S...M.#",
            "####H#####H####..###",
            "#..................#",
            "#^^^^^^^^^^^^^^^^^^#",
            "####################",
        ],
        "door_alt": (1, 7),
        "portal_exits": {"1": (17, 5), "2": (4, 3)},
    },
    {
        "name": "STAGE 2 FAKE",
        "map": [
            "####################",
            "#.SF.....#FFFFFF...#",
            "#.S......#.........#",
            "#.S...#............#",
            "#.S.#....D.........#",
            "#.S......#.........#",
            "#.S...#..#.........#",
            "#.S......#.........#",
            "#.S.#....#.........#",
            "#.S......#.........#",
            "#.S...#..#.........#",
            "#.SP....1#..SSSSXX.#",
            "#.S#############B###",
            "#XXXXXXXXXXXXXXXXXX#",
            "####################",
        ],
        "door_alt": (17, 11),
        "portal_exits": {"1": (1, 1)},
    },
    {
        "name": "STAGE 3 WIND PARKOUR",
        "map": [
            "####################",
            "#......F...F.......#",
            "#..................#",
            "#................W.#",
            "#............K.B####",
            "#..........J.......#",
            "#........K.........#",
            "#......J...........#",
            "#P...K.............#",
            "###H...............#",
            "#.......R..S.......#",
            "#.IIIIIIIIIIII.....#",
            "#..................#",
            "#^^^^^^^^^^^^^^^^^^#",
            "####################",
        ],
        "door_alt": None,
        "wind": {"dir": -1, "force": 2.2},
        "door_clamp": (2, 8),
    },
    {
        "name": "STAGE 4 GRAVITY",
        "map": [
            "####################",
            "#..................#",
            "#.............####G#",
            "#..............v...#",
            "#..................#",
            "#..................#",
            "#...............U..#",
            "##########G##......#",
            "#..............#####",
            "#......#...........#",
            "#......#......#....#",
            "#P.T...#.........Q.#",
            "#####G#####HH#######",
            "#..........^^......#",
            "####################",
        ],
        "door_alt": None,
        "real_door": (15, 7),
    },
    {
        "name": "STAGE 5 CRUSHER",
        "map": [
            "####################",
            "#..................#",
            "###############....#",
            "#vvvvvvvvvvvvvv....#",
            "#..................#",
            "#...............D..#",
            "#...............####",
            "#..................#",
            "#..................#",
            "#..................#",
            "#..................#",
            "#P.................#",
            "####################",
            "#..................#",
            "####################",
        ],
        "door_alt": None,
        # 이동 발판: cols 2~13, row12(바닥 높이)에서 시작.
        # 밟으면 상승 / 안 밟으면 하강. spikes는 발판 위에 붙은 가시(col).
        # top_px까지 올라가기 전에(천장 가시 v에 닿기 전에) 탈출해야 함.
        "elevator": {"c0": 2, "c1": 13, "row": 12,
                     "spikes": [4, 7, 10, 12], "top_px": 150},
    },
    {
        "name": "STAGE 6 BOSS",
        "map": [
            "####################",
            "#..................#",
            "#..................#",
            "#..................#",
            "#..................#",
            "#..................#",
            "#..................#",
            "#..................#",
            "#..................#",
            "#..................#",
            "#..................#",
            "#P...............D.#",
            "####################",
            "#^^^^^^^^^^^^^^^^^^#",
            "####################",
        ],
        "door_alt": None,
        "boss": {
            "guard": (15, 11),          # 문 앞을 지키는 보스 가시
            "hidden_spikes": [(16, 11)],  # 문 바로 앞 숨겨진 가시 (안 보임!)
            "star": (12, 2),            # 패턴3에서 나타나는 별
            # 패턴3 발판 (fake=True는 통과되는 페이크)
            "drops": [
                {"c": 4, "r": 10, "fake": False},
                {"c": 6, "r": 10, "fake": True},
                {"c": 7, "r": 8, "fake": False},
                {"c": 9, "r": 7, "fake": True},
                {"c": 10, "r": 6, "fake": False},
                {"c": 11, "r": 4, "fake": True},
                {"c": 12, "r": 4, "fake": False},
            ],
            # 땅 꺼짐 범위 (row12에서 제거되는 col 범위)
            "collapse": (2, 16),
        },
    },
]


def cell_rect(c, r):
    return pygame.Rect(c * TILE, r * TILE, TILE, TILE)


def portal_rect(c, r):
    return pygame.Rect(c * TILE + 8, r * TILE + 6, TILE - 16, TILE - 12)


class Stage:
    def __init__(self, idx):
        self.idx = idx
        self.reset()

    def reset(self):
        data = STAGES[self.idx]
        self.name = data["name"]
        self.door_alt = data["door_alt"]
        self.door_moved = False
        self.solids = {}
        self.static_spikes = []
        self.ceil_spikes = []
        self.fake_spikes = []
        self.fake_blocks = []
        self.hidden_spikes = []   # 안 보이는 가시 (보스 데이터에서 로드)
        self.pop_spikes = []
        self.grow_spikes = []
        self.fallers = []
        self.timers = []
        self.scheduled = set()
        self.door_cell = None
        self.spawn = (TILE, TILE)
        # 점프 모드 블럭
        self.mode_blocks = {}
        self.jump_parity = 0
        # 바람
        wind = data.get("wind", WIND_DEFAULT)
        self.wind_dir = wind["dir"]
        self.wind_force = wind["force"]
        self.wind_cells = []
        self.wind_active = False
        # 후퇴하는 문 + 총알
        self.door_retreat = False
        self.door_fx = 0.0
        self.retreat_speed = DOOR_RETREAT_SPEED
        self.gun_next = 0
        self.bullets = []
        clamp = data.get("door_clamp")
        self.door_clamp = (clamp[0] * TILE, clamp[1] * TILE) if clamp else None
        # 흡입 구역 / 블랙홀
        self.suck_zones = []
        self.blackhole = None
        self.real_door = data.get("real_door")
        # 이동 발판 (스테이지 5)
        ev = data.get("elevator")
        if ev:
            self.elevator = {
                "x0": ev["c0"] * TILE,
                "x1": (ev["c1"] + 1) * TILE,
                "py": float(ev["row"] * TILE),
                "ground": float(ev["row"] * TILE),
                "top": float(ev["top_px"]),
                "spikes": ev["spikes"],
            }
        else:
            self.elevator = None
        self.riding = False
        # 보스전 (스테이지 6)
        bd = data.get("boss")
        if bd:
            gc, gr = bd["guard"]
            self.boss = {
                "state": "idle", "t": 0,
                "gx": float(gc * TILE + TILE // 2),
                "gy": float((gr + 1) * TILE),   # 가시 밑변 y
                "floor_y": float((gr + 1) * TILE),
                "gvx": 0.0, "gvy": 0.0,
                "rain": [], "next_rain": 0,
                "drops": [], "drops_data": bd["drops"],
                "star": bd["star"], "star_on": False,
                "collapse": bd["collapse"], "collapsed": False,
                "collapse_at": 0, "removed": [],
            }
            self.hidden_spikes = list(bd.get("hidden_spikes", []))
        else:
            self.boss = None

        portal_cells = {}
        for r, row in enumerate(data["map"]):
            for c, ch in enumerate(row):
                if ch == "#":
                    self.solids[(c, r)] = "#"
                elif ch == "H":
                    self.solids[(c, r)] = "H"
                elif ch == "V":
                    self.solids[(c, r)] = "V"
                elif ch == "I":
                    self.solids[(c, r)] = "I"
                elif ch == "G":
                    self.solids[(c, r)] = "G"
                elif ch == "^":
                    self.static_spikes.append((c, r))
                elif ch == "v":
                    self.ceil_spikes.append((c, r))
                elif ch == "X":
                    self.fake_spikes.append((c, r))
                elif ch == "B":
                    self.fake_blocks.append((c, r))
                elif ch == "S":
                    self.pop_spikes.append({"cell": (c, r), "up": False, "t": 0})
                elif ch == "T":
                    self.grow_spikes.append({"cell": (c, r), "grown": False, "t": 0})
                elif ch == "F":
                    self.fallers.append({"c": c, "y": float(r * TILE), "vy": 0.0, "state": "wait"})
                elif ch == "J":
                    self.mode_blocks[(c, r)] = 0
                elif ch == "K":
                    self.mode_blocks[(c, r)] = 1
                elif ch == "W":
                    self.wind_cells.append((c, r))
                elif ch == "U":
                    self.suck_zones.append({"cell": (c, r), "used": False})
                elif ch in "DM":
                    self.door_cell = (c, r)
                elif ch == "R":
                    self.door_cell = (c, r)
                    self.door_retreat = True
                    self.door_fx = float(c * TILE)
                elif ch == "Q":
                    self.door_cell = (c, r)
                    self.blackhole = {"cell": (c, r), "active": False, "t": 0}
                elif ch == "P":
                    self.spawn = (c * TILE + 7, r * TILE + TILE - 34)
                elif ch.isdigit():
                    portal_cells.setdefault(ch, []).append((c, r))
        exits = data.get("portal_exits", {})
        self.portals = []
        for i, key in enumerate(sorted(portal_cells)):
            if key in exits:
                color = PORTAL_COLORS[i % len(PORTAL_COLORS)]
                for cell in portal_cells[key]:
                    self.portals.append({"in": cell, "out": exits[key], "color": color})

    # ---------- 충돌 판정 ----------

    def is_solid(self, c, r):
        if (c, r) in self.solids:
            return True
        m = self.mode_blocks.get((c, r))
        if m is not None and m == self.jump_parity:
            return True
        if self.boss:   # 보스전 발판 (페이크 제외, 떨어지기 전까지만)
            for d in self.boss["drops"]:
                if not d["fake"] and d["state"] in ("idle", "armed") and d["c"] == c and d["r"] == r:
                    return True
        return False

    def door_rect(self):
        c, r = self.door_cell
        if self.door_retreat:
            return pygame.Rect(int(self.door_fx) + 5, r * TILE + 2, TILE - 10, TILE - 2)
        return pygame.Rect(c * TILE + 5, r * TILE + 2, TILE - 10, TILE - 2)

    def door_enabled(self):
        """페이크 문(블랙홀 발동 전)과 보스전 중에는 문이 작동하지 않음"""
        if self.blackhole and not self.blackhole["active"]:
            return False
        if self.boss and self.boss["state"] not in ("idle", "done"):
            return False
        return True

    def solid_cells_around(self, rect):
        c0 = max(rect.left // TILE, 0)
        c1 = min(rect.right // TILE, COLS - 1)
        r0 = max(rect.top // TILE, 0)
        r1 = min(rect.bottom // TILE, ROWS - 1)
        out = []
        for r in range(r0, r1 + 1):
            for c in range(c0, c1 + 1):
                if self.is_solid(c, r) and rect.colliderect(cell_rect(c, r)):
                    out.append((c, r))
        return out

    # ---------- 발동/타이머 ----------

    def step_on(self, cell, now):
        """착지한 타일의 함정 발동. 'flip' 반환 시 중력 반전."""
        if self.boss:   # 보스전 발판: 밟으면 잠시 후 떨어짐
            for d in self.boss["drops"]:
                if (d["c"], d["r"]) == cell and d["state"] == "idle" and not d["fake"]:
                    d["state"] = "armed"
                    d["t"] = now + DROP_ARM_TIME
        kind = self.solids.get(cell)
        if kind == "G":
            return "flip"
        if cell in self.scheduled:
            return None
        if kind == "H":
            self.scheduled.add(cell)
            self.timers.append({"cell": cell, "kind": "H", "phase": 0, "t": now + 120})
        elif kind == "V":
            self.scheduled.add(cell)
            self.timers.append({"cell": cell, "kind": "V", "phase": 0, "t": now + 350})
        return None

    def update_timers(self, now, player_rect):
        for tm in self.timers[:]:
            if now < tm["t"]:
                continue
            if tm["kind"] == "H":
                self.solids.pop(tm["cell"], None)
                self.timers.remove(tm)
            else:
                if tm["phase"] == 0:
                    self.solids.pop(tm["cell"], None)
                    tm["phase"] = 1
                    tm["t"] = now + 1800
                else:
                    c, r = tm["cell"]
                    if not player_rect.colliderect(cell_rect(c, r)):
                        self.solids[tm["cell"]] = "V"
                        self.scheduled.discard(tm["cell"])
                        self.timers.remove(tm)
                    else:
                        tm["t"] = now + 150

    # ---------- 함정 갱신 ----------

    def update_traps(self, now, player):
        pr = player.rect
        # 튀어나오는 가시
        for p in self.pop_spikes:
            if not p["up"]:
                c, r = p["cell"]
                cx = c * TILE + TILE // 2
                floor_y = (r + 1) * TILE
                if abs(pr.centerx - cx) < 65 and abs(pr.bottom - floor_y) < 60:
                    p["up"] = True
                    p["t"] = now
        # 자라는 가시
        for g in self.grow_spikes:
            if not g["grown"]:
                c, r = g["cell"]
                cx = c * TILE + TILE // 2
                base = (r + 1) * TILE
                if abs(pr.centerx - cx) < GROW_RANGE and abs(pr.bottom - base) < 110:
                    g["grown"] = True
                    g["t"] = now
        # 떨어지는 천장 가시
        for f in self.fallers:
            if f["state"] == "wait":
                cx = f["c"] * TILE + TILE // 2
                if abs(pr.centerx - cx) < 26 and pr.top > f["y"]:
                    f["state"] = "fall"
            elif f["state"] == "fall":
                f["vy"] += GRAVITY
                f["y"] += f["vy"]
                tip_r = int((f["y"] + TILE) // TILE)
                if self.is_solid(f["c"], tip_r):
                    f["y"] = tip_r * TILE - TILE
                    f["state"] = "stuck"
                elif f["y"] > HEIGHT:
                    f["state"] = "stuck"
        # 바람 트리거
        if not self.wind_active:
            for (c, r) in self.wind_cells:
                if pr.colliderect(cell_rect(c, r)):
                    self.wind_active = True
                    break
        # 천장 흡입 구역
        for z in self.suck_zones:
            if not z["used"] and pr.colliderect(cell_rect(*z["cell"])):
                z["used"] = True
                player.grav = -1
                player.flip_cd = now + 300
        # 도망가는 문(M)
        if self.door_alt and not self.door_moved:
            dr = self.door_rect()
            horiz = abs(pr.centerx - dr.centerx)
            vert = pr.centery - dr.centery
            if vert < 0:
                fled = horiz < DOOR_FLEE_RANGE and -vert < DOOR_FLEE_RANGE_UP
            else:
                fled = horiz < DOOR_FLEE_RANGE and vert < DOOR_FLEE_RANGE
            if fled:
                self.door_cell = self.door_alt
                self.door_moved = True
        # 후퇴하는 문(R) + 총
        if self.door_retreat:
            dr = self.door_rect()
            horiz = pr.centerx - dr.centerx
            if abs(horiz) < 200 and abs(pr.centery - dr.centery) < 90:
                direction = -1 if horiz > 0 else 1
                self.door_fx += direction * self.retreat_speed
                self.retreat_speed = max(0.3, self.retreat_speed * DOOR_RETREAT_DECAY)
                if self.door_clamp:
                    lo, hi = self.door_clamp
                    self.door_fx = max(lo, min(hi, self.door_fx))
                if abs(horiz) < GUN_RANGE and now >= self.gun_next:
                    bvx = BULLET_SPEED if horiz > 0 else -BULLET_SPEED
                    self.bullets.append({"x": float(dr.centerx), "y": float(dr.centery), "vx": bvx})
                    self.gun_next = now + GUN_COOLDOWN
        for b in self.bullets[:]:
            b["x"] += b["vx"]
            if b["x"] < 0 or b["x"] > WIDTH or self.is_solid(int(b["x"] // TILE), int(b["y"] // TILE)):
                self.bullets.remove(b)
        # 페이크 문 -> 블랙홀
        if self.blackhole and not self.blackhole["active"]:
            hx, hy = cell_rect(*self.blackhole["cell"]).center
            if math.hypot(pr.centerx - hx, pr.centery - hy) < BLACKHOLE_TRIGGER:
                self.blackhole["active"] = True
                self.blackhole["t"] = now
                if self.real_door:
                    self.door_cell = self.real_door
        # 이동 발판 (스테이지 5)
        if self.elevator:
            ev = self.elevator
            if self.riding:
                ev["py"] = max(ev["top"], ev["py"] - ELEV_RISE)
                player.rect.bottom = int(ev["py"])
                player.y = float(player.rect.y)
            else:
                ev["py"] = min(ev["ground"], ev["py"] + ELEV_FALL)
        # 보스전 (스테이지 6)
        if self.boss:
            self.update_boss(now, player)

    # ---------- 보스전 ----------

    def boss_start(self, now):
        b = self.boss
        b["state"] = "p1"
        b["t"] = now
        b["gvx"] = 0.0
        b["gy"] = b["floor_y"]

    def update_boss(self, now, player):
        b = self.boss
        pr = player.rect
        if b["state"] == "idle":
            # 뛰어넘으려 하면 위로 돌진해서 요격!
            if abs(pr.centerx - b["gx"]) < BOSS_JUMP_GUARD and pr.bottom < b["gy"] - 6:
                b["state"] = "intercept"
                b["gvy"] = -16.0
            elif abs(pr.centerx - b["gx"]) < BOSS_START_RANGE and abs(pr.bottom - b["gy"]) < 100:
                self.boss_start(now)
        elif b["state"] == "intercept":
            b["gy"] += b["gvy"]
            b["gvy"] += 0.6
            if b["gvy"] > 0 and b["gy"] >= b["floor_y"]:
                self.boss_start(now)
        elif b["state"] == "p1":   # 좌우 돌진
            if b["gvx"] == 0.0:
                b["gvx"] = 6.5 if pr.centerx > b["gx"] else -6.5
            b["gx"] += b["gvx"]
            if b["gx"] < TILE + 20:
                b["gx"] = TILE + 20
                b["gvx"] = abs(b["gvx"])
            elif b["gx"] > WIDTH - TILE - 20:
                b["gx"] = WIDTH - TILE - 20
                b["gvx"] = -abs(b["gvx"])
            if now - b["t"] > P1_DURATION:
                b["state"] = "p2"
                b["t"] = now
                b["gvx"] = 2.0
                b["next_rain"] = now
        elif b["state"] == "p2":   # 가시 비
            b["gx"] += b["gvx"]
            if b["gx"] < TILE + 20 or b["gx"] > WIDTH - TILE - 20:
                b["gvx"] = -b["gvx"]
            if now >= b["next_rain"]:
                self.spawn_rain()
                b["next_rain"] = now + RAIN_GAP_P2
            if now - b["t"] > P2_DURATION:
                b["state"] = "p3"
                b["t"] = now
                b["collapse_at"] = now + COLLAPSE_DELAY
                b["next_rain"] = now + RAIN_GAP_P3
                # 발판 스폰 (돌진 가시는 퇴장)
                b["drops"] = [
                    {"c": d["c"], "r": d["r"], "fake": d["fake"],
                     "state": "idle", "y": float(d["r"] * TILE), "t": 0, "vy": 0.0}
                    for d in b["drops_data"]
                ]
                b["star_on"] = True
        elif b["state"] == "p3":   # 발판 등반 + 땅 꺼짐
            if not b["collapsed"] and now >= b["collapse_at"]:
                lo, hi = b["collapse"]
                for c in range(lo, hi + 1):
                    if (c, 12) in self.solids:
                        self.solids.pop((c, 12))
                        b["removed"].append((c, 12))
                b["collapsed"] = True
            if now >= b["next_rain"]:
                self.spawn_rain()
                b["next_rain"] = now + RAIN_GAP_P3
            # 별에 닿으면 모든 가시가 사라지고 보스전 종료
            if b["star_on"]:
                sc, sr = b["star"]
                if pr.colliderect(cell_rect(sc, sr).inflate(-6, -6)):
                    b["state"] = "done"
                    b["star_on"] = False
                    b["rain"] = []
                    self.static_spikes = []          # 바닥 가시밭도 소멸
                    for cell in b["removed"]:        # 꺼졌던 땅 복구
                        self.solids[cell] = "#"
                    b["removed"] = []
        # 낙하 가시 이동 (어느 패턴이든 남아있으면 계속 떨어짐)
        for s in b["rain"][:]:
            if "stick" in s:
                if now >= s["stick"]:
                    b["rain"].remove(s)
                continue
            s["vy"] += GRAVITY
            s["y"] += s["vy"]
            tip_r = int((s["y"] + 26) // TILE)
            if self.is_solid(int(s["x"] // TILE), tip_r):
                s["y"] = tip_r * TILE - 26
                s["stick"] = now + 600
            elif s["y"] > HEIGHT:
                b["rain"].remove(s)
        # 밟힌 발판 낙하
        for d in b["drops"]:
            if d["state"] == "armed" and now >= d["t"]:
                d["state"] = "falling"
            elif d["state"] == "falling":
                d["vy"] += GRAVITY
                d["y"] += d["vy"]

    def spawn_rain(self):
        x = random.randint(2, 17) * TILE + TILE // 2
        self.boss["rain"].append({"x": float(x), "y": float(TILE), "vy": 0.0})

    def boss_guard_visible(self):
        return self.boss and self.boss["state"] in ("idle", "intercept", "p1", "p2")

    # ---------- 외력 (바람 + 블랙홀) ----------

    def external_force(self, player):
        fx = fy = 0.0
        if self.wind_active:
            fx += self.wind_dir * self.wind_force
        if self.blackhole and self.blackhole["active"]:
            hx, hy = cell_rect(*self.blackhole["cell"]).center
            dx = hx - player.rect.centerx
            dy = hy - player.rect.centery
            d = math.hypot(dx, dy)
            if 1 < d < BLACKHOLE_RADIUS:
                pull = BLACKHOLE_POWER / max(d, 60.0)
                fx += pull * dx / d
                fy += pull * dy / d
        return fx, fy

    def update_portals(self, player):
        overlapping = False
        for p in self.portals:
            if player.rect.colliderect(portal_rect(*p["in"])):
                overlapping = True
                if not player.port_lock:
                    dest = cell_rect(*p["out"])
                    player.rect.midbottom = dest.midbottom
                    player.y = float(player.rect.y)
                    player.vy = 0.0
                    player.port_lock = True
                    return
        if not overlapping:
            player.port_lock = False

    # ---------- 사망 판정 ----------

    def deadly_rects(self, now):
        rects = []
        for (c, r) in self.static_spikes:
            rects.append(pygame.Rect(c * TILE + 5, r * TILE + 16, TILE - 10, TILE - 16))
        for (c, r) in self.hidden_spikes:   # 숨겨진 가시: 안 보이지만 죽음
            rects.append(pygame.Rect(c * TILE + 5, r * TILE + 16, TILE - 10, TILE - 16))
        for (c, r) in self.ceil_spikes:
            rects.append(pygame.Rect(c * TILE + 5, r * TILE, TILE - 10, TILE - 16))
        for p in self.pop_spikes:
            if p["up"] and now - p["t"] > 90:
                c, r = p["cell"]
                base = (r + 1) * TILE
                h = TILE - 8
                rects.append(pygame.Rect(c * TILE + 9, base - h, TILE - 18, h))
        for g in self.grow_spikes:
            c, r = g["cell"]
            base = (r + 1) * TILE
            h = self.grow_height(g, now)
            rects.append(pygame.Rect(c * TILE + 9, base - h, TILE - 18, h))
        for f in self.fallers:
            if f["state"] != "wait":
                rects.append(pygame.Rect(f["c"] * TILE + 11, int(f["y"]) + 8, TILE - 22, TILE - 12))
        for b in self.bullets:
            rects.append(pygame.Rect(int(b["x"]) - 6, int(b["y"]) - 4, 12, 8))
        if self.blackhole and self.blackhole["active"]:
            hx, hy = cell_rect(*self.blackhole["cell"]).center
            half = BLACKHOLE_CORE // 2
            rects.append(pygame.Rect(hx - half, hy - half, BLACKHOLE_CORE, BLACKHOLE_CORE))
        if self.elevator:   # 발판 위 가시
            ev = self.elevator
            py = int(ev["py"])
            for col in ev["spikes"]:
                rects.append(pygame.Rect(col * TILE + 10, py - 26, TILE - 20, 26))
        if self.boss_guard_visible():   # 보스 가시
            b = self.boss
            rects.append(pygame.Rect(int(b["gx"]) - 15, int(b["gy"]) - 34, 30, 34))
        if self.boss:
            for s in self.boss["rain"]:
                rects.append(pygame.Rect(int(s["x"]) - 8, int(s["y"]) + 4, 16, 20))
        return rects

    @staticmethod
    def grow_height(g, now):
        if not g["grown"]:
            return 10
        prog = min(1.0, (now - g["t"]) / GROW_TIME)
        return int(10 + (int(TILE * 1.8) - 10) * prog)


class Player:
    def __init__(self, x, y):
        self.rect = pygame.Rect(x, y, 26, 34)
        self.y = float(y)
        self.vy = 0.0
        self.on_ground = False
        self.face = 1
        self.port_lock = False
        self.grav = 1
        self.flip_cd = 0


def move_player(player, stage, keys, now):
    dx = 0
    if keys[pygame.K_LEFT] or keys[pygame.K_a]:
        dx -= SPEED
    if keys[pygame.K_RIGHT] or keys[pygame.K_d]:
        dx += SPEED
    if dx:
        player.face = 1 if dx > 0 else -1

    fx, fy = stage.external_force(player)
    dx += fx
    player.vy += fy * 0.25

    r = player.rect
    r.x += int(round(dx))
    for cell in stage.solid_cells_around(r):
        tr = cell_rect(*cell)
        if dx > 0:
            r.right = tr.left
        elif dx < 0:
            r.left = tr.right

    player.vy = max(-15.0, min(15.0, player.vy + GRAVITY * player.grav))
    player.y += player.vy
    r.y = round(player.y)
    player.on_ground = False
    hit = False
    landed = []
    for cell in stage.solid_cells_around(r):
        tr = cell_rect(*cell)
        if player.vy > 0:
            r.bottom = tr.top
            hit = True
            if player.grav == 1:
                player.on_ground = True
                landed.append(cell)
        elif player.vy < 0:
            r.top = tr.bottom
            hit = True
            if player.grav == -1:
                player.on_ground = True
                landed.append(cell)
    if hit:
        player.y = float(r.y)
        player.vy = 0.0
    # 이동 발판 착지 (스테이지 5)
    stage.riding = False
    ev = stage.elevator
    if ev and player.grav == 1 and player.vy >= 0:
        etop = int(ev["py"])
        if ev["x0"] < r.right and r.left < ev["x1"]:
            if r.bottom >= etop - 2 and r.bottom - player.vy - 3 <= etop:
                r.bottom = etop
                player.y = float(r.y)
                player.vy = 0.0
                player.on_ground = True
                stage.riding = True
    # 착지 타일 함정 발동
    for cell in landed:
        res = stage.step_on(cell, now)
        if res == "flip" and now >= player.flip_cd:
            player.grav = -player.grav
            player.flip_cd = now + 300


# ---------- 그리기 ----------

def draw_portals(surf, stage, now):
    if not stage.portals:
        return
    overlay = pygame.Surface((WIDTH, HEIGHT), pygame.SRCALPHA)
    for p in stage.portals:
        col = p["color"]
        c, r = p["in"]
        rect = cell_rect(c, r)
        pulse = int(3 * math.sin(now / 180 + c * 1.7))
        pygame.draw.ellipse(overlay, (*col, 230), rect.inflate(-8 + pulse, -2 + pulse), 4)
        pygame.draw.ellipse(overlay, (*col, 120), rect.inflate(-18, -12), 0)
        pygame.draw.ellipse(overlay, (255, 255, 255, 200), rect.inflate(-30, -26), 0)
    surf.blit(overlay, (0, 0))


def draw_blackhole(surf, stage, now):
    if not (stage.blackhole and stage.blackhole["active"]):
        return
    hx, hy = cell_rect(*stage.blackhole["cell"]).center
    t = now / 150.0
    pygame.draw.circle(surf, (60, 50, 80), (hx, hy), 27)
    pygame.draw.circle(surf, INK, (hx, hy), 19)
    for k in range(3):
        ang = t + k * 2.09
        pygame.draw.arc(surf, HOLE_C, pygame.Rect(hx - 32, hy - 32, 64, 64), ang, ang + 1.2, 3)
    pygame.draw.circle(surf, HOLE_C, (hx, hy), BLACKHOLE_RADIUS, 1)   # 흡입 범위 링 (이 밖은 안전)


def draw_wind(surf, stage, now):
    if not stage.wind_active:
        return
    for i in range(14):
        yy = (i * 61 + 25) % (HEIGHT - 60) + 30
        span = WIDTH + 80
        off = (now * 0.45 + i * 137) % span
        xx = (WIDTH + 40 - off) if stage.wind_dir < 0 else (off - 40)
        pygame.draw.line(surf, GRAYT, (xx, yy), (xx + 30 * stage.wind_dir, yy), 2)


def draw_star(surf, cx, cy, size, now):
    pts = []
    rot = now / 600.0
    for i in range(10):
        ang = rot + math.pi * i / 5 - math.pi / 2
        rad = size if i % 2 == 0 else size * 0.45
        pts.append((cx + rad * math.cos(ang), cy + rad * math.sin(ang)))
    pygame.draw.polygon(surf, STAR_C, pts)
    pygame.draw.polygon(surf, INK, pts, 2)


def draw_elevator(surf, stage):
    ev = stage.elevator
    if not ev:
        return
    py = int(ev["py"])
    pygame.draw.rect(surf, INK, pygame.Rect(int(ev["x0"]), py, int(ev["x1"] - ev["x0"]), 14))
    for col in ev["spikes"]:
        x = col * TILE
        pygame.draw.polygon(surf, INK, [(x + 6, py), (x + TILE - 6, py), (x + TILE // 2, py - 28)])


def draw_boss(surf, stage, now):
    b = stage.boss
    if not b:
        return
    # 보스 가시 (문 앞 파수꾼 / 돌진 / 순찰)
    if stage.boss_guard_visible():
        gx, gy = int(b["gx"]), int(b["gy"])
        pygame.draw.polygon(surf, INK, [(gx - 18, gy), (gx + 18, gy), (gx, gy - 38)])
        pygame.draw.polygon(surf, RED, [(gx - 9, gy), (gx + 9, gy), (gx, gy - 20)])
    # 낙하 가시
    for s in b["rain"]:
        x, y = int(s["x"]), int(s["y"])
        pygame.draw.polygon(surf, INK, [(x - 12, y), (x + 12, y), (x, y + 26)])
    # 보스전 발판 (페이크도 똑같이 그림)
    for d in b["drops"]:
        pygame.draw.rect(surf, INK, pygame.Rect(d["c"] * TILE, int(d["y"]), TILE, TILE))
    # 별
    if b["star_on"]:
        sc, sr = b["star"]
        rect = cell_rect(sc, sr)
        draw_star(surf, rect.centerx, rect.centery, 17, now)


def draw_stage(surf, stage, now):
    surf.fill(BG)
    for (c, r), kind in stage.solids.items():
        if kind == "I":
            continue
        pygame.draw.rect(surf, INK, cell_rect(c, r))
    for (c, r) in stage.fake_blocks:
        pygame.draw.rect(surf, INK, cell_rect(c, r))
    for (c, r), m in stage.mode_blocks.items():
        if m == stage.jump_parity:
            pygame.draw.rect(surf, INK, cell_rect(c, r))
        else:
            pygame.draw.rect(surf, GRAYT, cell_rect(c, r), 2)
    for (c, r) in stage.static_spikes + stage.fake_spikes:
        x, y = c * TILE, r * TILE
        pygame.draw.polygon(surf, INK, [(x + 2, y + TILE), (x + TILE - 2, y + TILE), (x + TILE // 2, y + 12)])
    for (c, r) in stage.ceil_spikes:
        x, y = c * TILE, r * TILE
        pygame.draw.polygon(surf, INK, [(x + 2, y), (x + TILE - 2, y), (x + TILE // 2, y + TILE - 12)])
    for p in stage.pop_spikes:
        if p["up"]:
            c, r = p["cell"]
            prog = min(1.0, (now - p["t"]) / 90.0)
            base = (r + 1) * TILE
            h = int((TILE - 6) * prog)
            x = c * TILE
            pygame.draw.polygon(surf, INK, [(x + 3, base), (x + TILE - 3, base), (x + TILE // 2, base - h)])
    for g in stage.grow_spikes:
        c, r = g["cell"]
        base = (r + 1) * TILE
        h = stage.grow_height(g, now)
        x = c * TILE
        pygame.draw.polygon(surf, INK, [(x + 6, base), (x + TILE - 6, base), (x + TILE // 2, base - h)])
    for f in stage.fallers:
        x = f["c"] * TILE
        y = int(f["y"])
        pygame.draw.polygon(surf, INK, [(x + 4, y), (x + TILE - 4, y), (x + TILE // 2, y + TILE)])
    for b in stage.bullets:
        pygame.draw.rect(surf, INK, pygame.Rect(int(b["x"]) - 6, int(b["y"]) - 3, 12, 6), border_radius=3)
    draw_elevator(surf, stage)
    draw_portals(surf, stage, now)
    if stage.door_cell:
        dr = stage.door_rect()
        pygame.draw.rect(surf, DOOR_C, dr, border_top_left_radius=10, border_top_right_radius=10)
        pygame.draw.rect(surf, DOOR_D, dr, 3, border_top_left_radius=10, border_top_right_radius=10)
        pygame.draw.circle(surf, DOOR_D, (dr.right - 9, dr.centery), 3)
    draw_boss(surf, stage, now)
    draw_blackhole(surf, stage, now)
    draw_wind(surf, stage, now)


def draw_player(surf, player):
    r = player.rect
    pygame.draw.rect(surf, INK, r, border_radius=6)
    ex = r.centerx + player.face * 4
    ey = r.y + 12 if player.grav == 1 else r.bottom - 12
    pygame.draw.circle(surf, WHITE, (ex - 4, ey), 4)
    pygame.draw.circle(surf, WHITE, (ex + 5, ey), 4)
    pygame.draw.circle(surf, INK, (ex - 3 + player.face, ey), 2)
    pygame.draw.circle(surf, INK, (ex + 6 + player.face, ey), 2)


def main():
    screen = pygame.display.set_mode((WIDTH, HEIGHT))
    pygame.display.set_caption("LEVEL TROLL")
    clock = pygame.time.Clock()
    font = pygame.font.Font(None, 28)
    big = pygame.font.Font(None, 72)

    deaths = 0
    stage_idx = 0
    stage = Stage(0)
    player = Player(*stage.spawn)
    state = "play"
    flash_until = 0

    while True:
        now = pygame.time.get_ticks()
        for e in pygame.event.get():
            if e.type == pygame.QUIT:
                pygame.quit()
                sys.exit()
            if e.type == pygame.KEYDOWN:
                if e.key == pygame.K_ESCAPE:
                    pygame.quit()
                    sys.exit()
                if state == "play" and e.key in (pygame.K_SPACE, pygame.K_UP, pygame.K_w):
                    if player.on_ground:
                        player.vy = JUMP_V * player.grav
                        player.on_ground = False
                        stage.jump_parity ^= 1
                if state == "win" and e.key == pygame.K_r:
                    deaths = 0
                    stage_idx = 0
                    stage = Stage(0)
                    player = Player(*stage.spawn)
                    state = "play"

        if state == "play":
            keys = pygame.key.get_pressed()
            move_player(player, stage, keys, now)
            stage.update_portals(player)
            stage.update_timers(now, player.rect)
            stage.update_traps(now, player)

            dead = player.rect.top > HEIGHT or player.rect.bottom < 0
            if not dead:
                for dr_ in stage.deadly_rects(now):
                    if player.rect.colliderect(dr_):
                        dead = True
                        break
            if dead:
                deaths += 1
                state = "dead"
                flash_until = now + 400
            elif stage.door_cell and stage.door_enabled() \
                    and player.rect.colliderect(stage.door_rect()):
                stage_idx += 1
                if stage_idx >= len(STAGES):
                    state = "win"
                else:
                    stage = Stage(stage_idx)
                    player = Player(*stage.spawn)

        elif state == "dead":
            if now >= flash_until:
                stage.reset()
                player = Player(*stage.spawn)
                state = "play"

        # ---------- draw ----------
        draw_stage(screen, stage, now)
        if state != "win":
            draw_player(screen, player)

        hud = font.render(f"{stage.name}    DEATHS: {deaths}", True, WHITE)
        screen.blit(hud, (12, 9))
        tip = font.render("MOVE: ARROWS / AD    JUMP: SPACE", True, GRAYT)
        screen.blit(tip, (12, HEIGHT - 30))

        if state == "dead":
            ov = pygame.Surface((WIDTH, HEIGHT), pygame.SRCALPHA)
            a = int(150 * max(0.0, (flash_until - now) / 400.0))
            ov.fill((214, 64, 52, a))
            screen.blit(ov, (0, 0))

        if state == "win":
            t1 = big.render("YOU WIN!", True, INK)
            t2 = font.render(f"Total deaths: {deaths}   |   Press R to restart", True, INK)
            screen.blit(t1, t1.get_rect(center=(WIDTH // 2, HEIGHT // 2 - 30)))
            screen.blit(t2, t2.get_rect(center=(WIDTH // 2, HEIGHT // 2 + 30)))

        pygame.display.flip()
        clock.tick(FPS)


if __name__ == "__main__":
    main()