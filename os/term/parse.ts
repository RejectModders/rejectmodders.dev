// Turns a command line into pipelines. Words keep how each part was quoted,
// so variables are expanded only when the command runs. Nothing is evaluated.

export interface Part {
  text: string
  quote: "'" | '"' | ""
}
export type Word = Part[]

export interface Command {
  words: Word[]
  /** > or >> target. */
  out?: { file: Word; append: boolean }
  /** < source. */
  in?: Word
}

export interface Step {
  /** How this pipeline follows the one before it. */
  join: ";" | "&&" | "||"
  pipeline: Command[]
}

type Token = { op: string } | { word: Word }

const OPERATORS = ["&&", "||", ">>", "|", ">", "<", ";", "&"]

export function tokenize(line: string): Token[] {
  const tokens: Token[] = []
  let word: Word | null = null
  const add = (text: string, quote: Part["quote"]) => {
    word ??= []
    const last = word.at(-1)
    if (last && last.quote === quote && quote === "") last.text += text
    else word.push({ text, quote })
  }
  const end = () => {
    if (word) tokens.push({ word })
    word = null
  }
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (c === " " || c === "\t") end()
    else if (c === "#" && !word) break
    else if (c === "'" || c === '"') {
      let text = ""
      let j = i + 1
      for (; j < line.length && line[j] !== c; j++) {
        if (c === '"' && line[j] === "\\" && '"\\$'.includes(line[j + 1] ?? "")) {
          // An escaped dollar must survive expansion, so it becomes literal text.
          add(text, '"')
          add(line[++j], "'")
          text = ""
        } else text += line[j]
      }
      if (j >= line.length) throw new Error(`unexpected EOF while looking for matching \`${c}'`)
      add(text, c)
      i = j
    } else if (c === "\\") add(line[++i] ?? "", "'")
    else {
      const op = OPERATORS.find((o) => line.startsWith(o, i))
      if (op) {
        end()
        tokens.push({ op })
        i += op.length - 1
      } else add(c, "")
    }
  }
  end()
  return tokens
}

export function parse(line: string): Step[] {
  const steps: Step[] = []
  let step: Step = { join: ";", pipeline: [] }
  let command: Command = { words: [] }
  const unexpected = (t: string) => new Error(`syntax error near unexpected token \`${t}'`)
  const tokens = tokenize(line)
  const empty = () => !command.words.length && !command.out && !command.in
  const closeCommand = (at: string) => {
    if (empty()) throw unexpected(at)
    step.pipeline.push(command)
    command = { words: [] }
  }
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]
    if ("word" in t) {
      command.words.push(t.word)
    } else if (t.op === ">" || t.op === ">>" || t.op === "<") {
      const next = tokens[++i]
      if (!next || !("word" in next)) throw unexpected(next ? next.op : "newline")
      if (t.op === "<") command.in = next.word
      else command.out = { file: next.word, append: t.op === ">>" }
    } else if (t.op === "|") {
      closeCommand("|")
    } else if (t.op === "&") {
      throw new Error("background jobs are not supported")
    } else {
      closeCommand(t.op)
      steps.push(step)
      step = { join: t.op as Step["join"], pipeline: [] }
    }
  }
  if (!empty()) step.pipeline.push(command)
  else if (step.pipeline.length) throw unexpected("newline")
  if (step.pipeline.length) steps.push(step)
  else if (step.join !== ";") throw unexpected("newline")
  return steps
}

/** One word to one string: variables outside single quotes, ~ at the start. */
export function expand(word: Word, env: Record<string, string>) {
  let value = ""
  let wild = false
  word.forEach((part, i) => {
    let text = part.text
    if (part.quote === "" && i === 0 && /^~($|\/)/.test(text)) text = (env.HOME ?? "~") + text.slice(1)
    if (part.quote === "" && /[*?]/.test(text.replace(/\$\?/g, ""))) wild = true
    if (part.quote !== "'") {
      text = text.replace(/\$(\{(\w+)\}|(\w+)|\?)/g, (_, whole: string, braced?: string, plain?: string) => {
        const name = braced ?? plain ?? whole
        return Object.hasOwn(env, name) ? env[name] : ""
      })
    }
    value += text
  })
  return { value, wild }
}
