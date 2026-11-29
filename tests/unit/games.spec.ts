import { expect, test } from "@playwright/test"
import { games } from "../../content/games"
import { newFifteen, push, slide, solved as inOrder } from "../../os/games/fifteen"
import { canMove, move, slideLine } from "../../os/games/g2048"
import type { Rand } from "../../os/games/grid"
import { dark, newLights, press as lamp } from "../../os/games/lights"
import { combine, deal, num, solve } from "../../os/games/make24"
import { flip, hide, newMemory, solved as allFound } from "../../os/games/memory"
import { dig, newMines, toggleFlag } from "../../os/games/minesweeper"
import { COURT, newPong, tick, type Pong } from "../../os/games/pong"
import { idle, listen, nextRound, press, roundDone, rounds } from "../../os/games/simon"
import { newSnake, step, turn, type Snake } from "../../os/games/snake"
import { question } from "../../os/games/sprint"
import { complete, conflicts, newSudoku, solve as solveSudoku, SUDOKU_LEVELS, type SudokuLevel } from "../../os/games/sudoku"
import { bestMove, emptyBoard, outcome, type Board, type Mark } from "../../os/games/tictactoe"

/** The same "random" numbers every run. */
function seeded(seed: number): Rand {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

test("every game has a board to load", () => {
  expect(games.map((g) => g.slug)).toEqual([
    "minesweeper", "snake", "tic-tac-toe", "2048", "pong", "memory-match", "simon-says",
    "math-sprint", "sudoku", "fifteen", "lights-out", "make-24",
  ])
})

test("minesweeper: a safe first dig, flags, flood fill, winning and losing", () => {
  for (let seed = 1; seed < 40; seed++) {
    const first = dig(newMines({ cols: 9, rows: 9, mines: 10 }), seed, seeded(seed))
    expect(first.cells.filter((c) => c.mine)).toHaveLength(10)
    expect(first.cells[seed].mine).toBe(false)
    expect(first.cells[seed].near).toBe(0)
  }
  let game = dig(newMines({ cols: 9, rows: 9, mines: 10 }), 40, seeded(7))
  const mine = game.cells.findIndex((c) => c.mine)
  const flagged = toggleFlag(game, mine)
  expect(dig(flagged, mine)).toBe(flagged)
  expect(dig(game, mine).state).toBe("lost")
  game.cells.forEach((c, i) => {
    if (!c.mine) game = dig(game, i)
  })
  expect(game.state).toBe("won")
  expect(game.cells.every((c) => (c.mine ? c.flag : c.open))).toBe(true)
})

test("minesweeper: digging a satisfied number opens its neighbours", () => {
  // One mine in a 3 by 1 strip next to the middle square.
  const strip = { cols: 3, rows: 1, mines: 1, state: "playing" as const, cells: [
    { mine: false, open: false, flag: false, near: 0 },
    { mine: false, open: true, flag: false, near: 1 },
    { mine: true, open: false, flag: false, near: 0 },
  ] }
  expect(dig(strip, 1)).toBe(strip)
  expect(dig(toggleFlag(strip, 2), 1).state).toBe("won")
  expect(dig(toggleFlag(strip, 0), 1).state).toBe("lost")
})

test("snake: moves, grows, follows its tail and dies at the wall", () => {
  const start = newSnake(10, 8, seeded(3))
  const ahead = start.body[0] + 1
  const fed = step({ ...start, food: ahead }, seeded(4))
  expect(fed.body).toHaveLength(4)
  expect(fed.score).toBe(10)
  expect(fed.body).not.toContain(fed.food)
  // Reversing is ignored; two quick turns both happen.
  expect(turn(start, "left")).toBe(start)
  const turned = turn(turn(start, "up"), "left")
  expect(turned.queue).toEqual(["up", "left"])
  // A square of four may chase its own tail.
  const ring: Snake = { ...start, cols: 4, rows: 4, body: [5, 6, 10, 9], dir: "left", queue: ["down"], food: 0 }
  expect(step(ring).state).toBe("playing")
  let run: Snake = { ...start, food: 0 }
  for (let i = 0; i < 20; i++) run = step(run)
  expect(run.state).toBe("over")
})

test("tic-tac-toe: the computer never loses, whoever starts", () => {
  const walk = (board: Board, turnOf: Mark) => {
    const end = outcome(board)
    if (end) {
      expect(end, board.join(",")).not.toBe("X")
      return
    }
    if (turnOf === "O") return walk(board.with(bestMove(board, "O", () => 0), "O"), "X")
    board.forEach((cell, i) => cell || walk(board.with(i, "X"), "O"))
  }
  walk(emptyBoard(), "X")
  walk(emptyBoard(), "O")
})

test("2048: each tile merges once and a stuck board ends", () => {
  expect(slideLine([2, 2, 2, 2])).toEqual({ line: [4, 4, 0, 0], gained: 8 })
  expect(slideLine([4, 0, 4, 8]).line).toEqual([8, 8, 0, 0])
  const game = { tiles: [2, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], score: 0, won: false, over: false }
  expect(move(game, "up")).toBe(game)
  const right = move(game, "right", () => 0)
  expect(right.tiles[3]).toBe(4)
  expect(right.score).toBe(4)
  expect(right.tiles.filter(Boolean)).toHaveLength(2)
  expect(canMove([2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2])).toBe(false)
  expect(canMove([2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 4])).toBe(true)
})

test("pong: paddles stay on the court, fast balls still bounce, seven wins", () => {
  const still = { up: false, down: false, at: null }
  let game = newPong(seeded(2))
  for (let i = 0; i < 200; i++) game = tick(game, { ...still, up: true }, 0.02)
  expect(game.you).toBe(0)
  const fast: Pong = { ...newPong(), you: 40, ball: { x: 14, y: 50, vx: -900, vy: 0 } }
  expect(tick(fast, still, 0.03).ball.vx).toBeGreaterThan(0)
  let match = newPong(seeded(5))
  // Nobody at the near paddle: the computer wins.
  for (let i = 0; i < 40_000 && !match.over; i++) match = tick(match, { ...still, at: 0 }, 0.02, seeded(i + 1))
  expect(match.over).toBe(true)
  expect(Math.max(...match.score)).toBe(COURT.target)
})

test("memory match: pairs stay up, mismatches turn back", () => {
  let game = newMemory(seeded(9))
  expect([...game.cards].sort()).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7])
  const other = game.cards.findIndex((c) => c !== game.cards[0])
  game = flip(flip(game, 0), other)
  expect(flip(game, 5)).toBe(game)
  expect(hide(game).up).toEqual([])
  game = hide(game)
  for (let picture = 0; picture < 8; picture++) {
    game.cards.forEach((c, i) => c === picture && (game = flip(game, i)))
  }
  expect(allFound(game)).toBe(true)
  expect(game.moves).toBe(9)
})

test("simon says: the sequence grows and one wrong pad ends it", () => {
  let game = listen(nextRound(idle, () => 0.5))
  expect(press(game, 2).state).toBe("repeat")
  game = press(game, 2)
  expect(roundDone(game)).toBe(true)
  expect(rounds(game)).toBe(1)
  game = listen(nextRound(game, () => 0))
  expect(game.sequence).toEqual([2, 0])
  expect(press(game, 1).state).toBe("over")
  expect(rounds(press(game, 1))).toBe(1)
})

test("math sprint: every sum is whole, not negative and correct", () => {
  const rand = seeded(11)
  for (let n = 0; n < 600; n++) {
    const q = question(n % 30, rand)
    const [a, op, b] = q.text.split(" ")
    const sum = { "+": +a + +b, "-": +a - +b, "×": +a * +b, "÷": +a / +b }[op]
    expect(q.answer).toBe(sum)
    expect(Number.isInteger(q.answer) && q.answer >= 0).toBe(true)
  }
})

test("sudoku: every level deals a puzzle with exactly one answer, quickly", () => {
  for (const level of Object.keys(SUDOKU_LEVELS) as SudokuLevel[]) {
    const began = Date.now()
    const { puzzle, solution } = newSudoku(level, seeded(21))
    expect(Date.now() - began, level).toBeLessThan(2000)
    expect(complete(solution)).toBe(true)
    expect(solveSudoku(puzzle)).toEqual({ count: 1, found: solution })
    expect(puzzle.filter(Boolean).length).toBeLessThanOrEqual(SUDOKU_LEVELS[level].clues + 6)
  }
  expect([...conflicts([5, 5, ...Array(79).fill(0)])]).toEqual([0, 1])
})

test("fifteen puzzle: deals can be solved and a whole run slides", () => {
  // A deal is solvable when its permutation and gap distance share parity.
  for (let seed = 1; seed < 30; seed++) {
    const { tiles, size } = newFifteen(4, seeded(seed))
    const order = tiles.map((v) => (v || 16) - 1)
    let swaps = 0
    for (let i = 0; i < order.length; i++) for (let j = i + 1; j < order.length; j++) if (order[i] > order[j]) swaps++
    const gap = tiles.indexOf(0)
    expect((swaps + (size - 1 - (gap % size)) + (size - 1 - Math.floor(gap / size))) % 2).toBe(0)
  }
  const home = { size: 3, tiles: [1, 2, 3, 4, 5, 6, 7, 8, 0], moves: 0 }
  expect(slide(home, 6).tiles).toEqual([1, 2, 3, 4, 5, 6, 0, 7, 8])
  expect(slide(home, 0)).toBe(home)
  expect(push(home, "left")).toBe(home)
  expect(inOrder(push(push(home, "right"), "left"))).toBe(true)
})

test("lights out: a deal is lit and pressing twice undoes", () => {
  const lamps = newLights(3, seeded(8))
  expect(dark(lamps)).toBe(false)
  expect(lamp(lamp(lamps, 12), 12)).toEqual(lamps)
  expect(lamp(Array(25).fill(false), 0).flatMap((on, i) => (on ? [i] : []))).toEqual([0, 1, 5])
})

test("make 24: exact fractions, honest answers", () => {
  expect(solve([8, 8, 3, 3].map(num))).toBe("8 ÷ (3 - (8 ÷ 3))")
  expect(solve([1, 1, 1, 1].map(num))).toBeNull()
  expect(combine(num(1), num(0), "÷")).toBeNull()
  expect(combine(num(2), num(-4), "÷")).toMatchObject({ top: -1, bottom: 2 })
  for (let seed = 1; seed < 20; seed++) expect(solve(deal(seeded(seed)).map(num))).toBeTruthy()
})
