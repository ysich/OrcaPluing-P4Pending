import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'
import type { DiffSection, GetLatestItem, GetLatestResult, HistoryChange, HistoryDiff, HistorySnapshot, P4Service, PendingChange, PendingDiff, PendingFile, PendingSnapshot, PendingSubmitResult, RevertAndSyncResult, WorkspaceListResult } from './types'

export const MAX_PENDING_CHANGES = 100
export const DEFAULT_HISTORY_CHANGES = 100
export const HISTORY_PAGE_SIZE = 100
export const MAX_HISTORY_CHANGES = 500
export const MAX_LISTED_FILES = 2000
export const MAX_DIFF_CHARS = 80000
const MAX_ADDED_FILE_BYTES = 2 * 1024 * 1024
const MAX_P4_BUFFER = 16 * 1024 * 1024
const SELECTIONS_KEY = 'selectedChanges'

export type P4CommandResult = {
  code: number
  stdout: string
  stderr: string
  spawnErrorCode?: string
}

export type P4RunnerOptions = {
  cwd: string
  env?: Record<string, string | undefined>
  timeoutMs?: number
}

export type P4Runner = (
  args: readonly string[],
  options: P4RunnerOptions
) => Promise<P4CommandResult>

type PendingSummary = Omit<PendingChange, 'files' | 'isDefault'>

type OpenedRecord = {
  depotPath: string
  action: string
  change: string
  fileType: string
}

type P4Info = {
  user: string
  client: string
  clientRoot: string
}

type WorkspaceRow = {
  id: string
  name: string
  path: string
  branch: string | null
  hostId: string | null
}

function pluginError(code: string, message: string): Error & { code: string } {
  const error = new Error(message) as Error & { code: string }
  error.code = code
  return error
}

function normalizeNewlines(value: string): string {
  return value.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function parseP4Info(output: string): P4Info {
  const text = normalizeNewlines(output)
  const user = text.match(/^User name:\s*(.+)$/m)?.[1]?.trim() ?? ''
  const client = text.match(/^Client name:\s*(.+)$/m)?.[1]?.trim() ?? ''
  const clientRoot = text.match(/^Client root:\s*(.+)$/m)?.[1]?.trim() ?? ''

  if (!user || !client) {
    throw pluginError('action_failed', 'Unable to read the P4 user or client from `p4 info`.')
  }

  return { user, client, clientRoot }
}

export function parseP4Records(output: string): string[][] {
  return normalizeNewlines(output)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const value = line.startsWith('"') && line.endsWith('"') ? line.slice(1, -1) : line
      return value.split('|')
    })
}

export function parseHistorySummaries(output: string): HistoryChange[] {
  const lines = normalizeNewlines(output).split('\n')
  const changes: HistoryChange[] = []
  let current: HistoryChange | null = null

  const flush = (): void => {
    if (!current) return
    current.description = current.description.trim() || 'Submitted changelist'
    changes.push(current)
    current = null
  }

  for (const line of lines) {
    const match = line.match(
      /^Change (\d+) on (\d{4}\/\d{2}\/\d{2}) by (\S+)(?: '(.*)')?$/
    )

    if (match) {
      flush()
      const userClient = match[3]
      const at = userClient.lastIndexOf('@')
      current = {
        id: match[1],
        date: match[2],
        user: at >= 0 ? userClient.slice(0, at) : userClient,
        client: at >= 0 ? userClient.slice(at + 1) : '',
        description: match[4]?.trim() ?? ''
      }
      continue
    }

    if (current && line.startsWith('\t')) {
      const descriptionLine = line.slice(1).trimEnd()
      if (descriptionLine) {
        current.description += current.description ? `\n${descriptionLine}` : descriptionLine
      }
    }
  }

  flush()
  return changes
}

export function parseDescribeDescription(output: string): string {
  const lines = normalizeNewlines(output).split('\n')
  const parts: string[] = []
  let collecting = false

  for (const line of lines) {
    if (!collecting) {
      if (/^Change \d+ by /i.test(line)) collecting = true
      continue
    }

    if (line.startsWith('Affected files')) break
    if (line.startsWith('\t')) {
      const part = line.slice(1).trimEnd()
      if (part) parts.push(part)
    }
  }

  return parts.join('\n')
}

export function parsePendingSummaries(output: string): PendingSummary[] {
  const lines = normalizeNewlines(output).split('\n')
  const changes: PendingSummary[] = []
  let current: PendingSummary | null = null

  const flush = (): void => {
    if (!current) return
    current.description = current.description.trim() || 'Pending changelist'
    changes.push(current)
    current = null
  }

  for (const line of lines) {
    const match = line.match(
      /^Change (\d+) on (\d{4}\/\d{2}\/\d{2}) by (\S+) \*pending\*(?: '(.*)')?$/
    )

    if (match) {
      flush()
      const userClient = match[3]
      const at = userClient.lastIndexOf('@')
      current = {
        id: match[1],
        date: match[2],
        user: at >= 0 ? userClient.slice(0, at) : userClient,
        client: at >= 0 ? userClient.slice(at + 1) : '',
        description: match[4]?.trim() ?? ''
      }
      continue
    }

    if (current && line.startsWith('\t')) {
      const descriptionLine = line.slice(1).trimEnd()
      if (descriptionLine) {
        current.description += current.description ? `\n${descriptionLine}` : descriptionLine
      }
    }
  }

  flush()
  return changes
}

export function parseOpenedRecords(output: string): OpenedRecord[] {
  return parseP4Records(output)
    .filter((fields) => fields.length >= 4 && fields[0])
    .map(([depotPath, action, change, fileType]) => ({
      depotPath,
      action: action || 'open',
      change: change || 'default change',
      fileType: fileType || 'text'
    }))
}

export function normalizeChangeId(change: string): string {
  const value = change.trim()
  if (value.toLowerCase().includes('default')) return 'default'
  return value.replace(/^change\s+/i, '')
}

export function parseSubmittedChangeId(output: string): string | null {
  const renamed = output.match(/Change\s+\d+\s+renamed change\s+(\d+)\s+and submitted/i)
  if (renamed) return renamed[1]
  const submitted = output.match(/Change\s+(\d+)\s+submitted/i)
  return submitted?.[1] ?? null
}

export function isBinaryFileType(fileType: string): boolean {
  return /(^|\+)(binary|utf16|unicode)(\+|$)/i.test(fileType)
}

export function chooseSuggestedChange(
  changes: readonly { id: string; files: readonly unknown[] }[],
  remembered: string | null
): string | null {
  if (remembered && changes.some((change) => change.id === remembered)) {
    return remembered
  }

  const nonEmpty = changes.find((change) => change.files.length > 0)
  return nonEmpty?.id ?? changes[0]?.id ?? null
}

function findP4ConfigName(cwd: string): string | null {
  let current = resolve(cwd)
  while (true) {
    for (const name of ['p4config.txt', '.p4config']) {
      if (existsSync(join(current, name))) return name
    }
    const parent = resolve(current, '..')
    if (parent === current) return null
    current = parent
  }
}

export function buildP4Environment(
  cwd: string,
  source: Record<string, string | undefined> = process.env
): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = { ...source, PWD: cwd }
  const configName = findP4ConfigName(cwd)
  if (!env.P4CONFIG && configName) env.P4CONFIG = configName
  delete env.P4DIFF
  delete env.P4DIFFUNICODE
  return env
}

export function summarizeSyncOutput(
  output: string
): {
  affectedCount: number
  blockedCount: number
  items: GetLatestItem[]
  lines: string[]
  truncated: boolean
  output: string
} {
  const normalized = normalizeNewlines(output)
  const fileLines = normalized
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('//'))

  const items = fileLines.map((line) => {
    const match = line.match(/^(\/\/.+?)#[0-9]+\s+-\s+(.+)$/)
    const depotPath = match?.[1] ?? ''
    const reason = match?.[2] ?? line
    const localPath = reason.match(/([A-Za-z]:\\[^\r\n]+|\/[^\r\n]+)$/)?.[1] ?? ''
    const blocked =
      /can't (update modified file|overwrite existing file)|must resolve|not opened|would overwrite/i.test(
        reason
      )
    const action = /\badded as\b/i.test(reason)
      ? 'add'
      : /\bupdating\b/i.test(reason)
        ? 'update'
        : blocked
          ? 'blocked'
          : 'other'
    return { depotPath, localPath, action, reason, blocked, line }
  })

  const blockedCount = items.filter((item) => item.blocked).length
  const clipped = truncateText(normalized, 30000)
  return {
    affectedCount: items.length - blockedCount,
    blockedCount,
    items,
    lines: fileLines.slice(0, 200),
    truncated: fileLines.length > 200 || clipped.truncated,
    output: clipped.text
  }
}
export function createExecP4Runner(executable: string): P4Runner {
  return (args, options) =>
    new Promise((resolveResult) => {
      const { cwd } = options
      const env = buildP4Environment(cwd, {
        ...process.env,
        ...(options.env ?? {})
      })

      execFile(
        executable,
        [...args],
        {
          cwd,
          env,
          encoding: 'utf8',
          timeout: options.timeoutMs ?? 60000,
          maxBuffer: MAX_P4_BUFFER,
          windowsHide: true
        },
        (error, stdout, stderr) => {
          const numericCode =
            error && typeof error.code === 'number' ? error.code : error ? 1 : 0
          const spawnErrorCode =
            error && typeof error.code === 'string' ? error.code : undefined

          resolveResult({
            code: numericCode,
            stdout: stdout ?? '',
            stderr: stderr ?? '',
            spawnErrorCode
          })
        }
      )
    })
}

function commandFailure(args: readonly string[], result: P4CommandResult): Error {
  if (result.spawnErrorCode === 'ENOENT') {
    return pluginError(
      'unavailable',
      `P4 executable "${args[0]}" was not found. Set the P4 executable in plugin settings.`
    )
  }

  const detail = (result.stderr || result.stdout).trim() || `exit code ${result.code}`
  return pluginError('action_failed', `P4 command failed: p4 ${args.join(' ')}\n${detail}`)
}

function looksLikeNoOpenFiles(output: string): boolean {
  return /no files opened|file\(s\) not opened|not opened on this client/i.test(output)
}

function workspaceRelative(root: string, localPath: string): string {
  if (!localPath) return ''
  const rel = relative(root, localPath)
  if (rel && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)) {
    return rel.split(sep).join('/')
  }
  return basename(localPath)
}

async function resolveLocalPaths(
  runner: P4Runner,
  cwd: string,
  depotPaths: readonly string[]
): Promise<Map<string, string>> {
  const result = new Map<string, string>()

  for (let offset = 0; offset < depotPaths.length; offset += 50) {
    const chunk = depotPaths.slice(offset, offset + 50)
    const command = await runner(
      ['-F', '%depotFile%|%localPath%', 'where', ...chunk],
      { cwd }
    )
    if (command.code !== 0) continue

    for (const fields of parseP4Records(command.stdout)) {
      if (fields.length >= 2 && fields[0]) {
        result.set(fields[0], fields[1] ?? '')
      }
    }
  }

  return result
}

function truncateText(value: string, limit: number): { text: string; truncated: boolean } {
  if (value.length <= limit) return { text: value, truncated: false }
  return {
    text: `${value.slice(0, limit)}\n... [diff truncated at ${limit} characters] ...`,
    truncated: true
  }
}

function addedFileDiff(displayPath: string, content: string): string {
  const normalized = normalizeNewlines(content)
  const lines = normalized.split('\n')
  if (lines.at(-1) === '') lines.pop()
  const body = lines.map((line) => `+${line}`).join('\n')
  return [
    '--- /dev/null',
    `+++ b/${displayPath}`,
    `@@ -0,0 +1,${lines.length} @@`,
    body
  ].join('\n')
}

function deletedFileDiff(displayPath: string, content: string): string {
  const normalized = normalizeNewlines(content)
  const lines = normalized.split('\n')
  if (lines.at(-1) === '') lines.pop()
  const body = lines.map((line) => `-${line}`).join('\n')
  return [
    `--- a/${displayPath}`,
    '+++ /dev/null',
    `@@ -1,${lines.length} +0,0 @@`,
    body
  ].join('\n')
}

async function previewAddedFile(file: PendingFile): Promise<{ text: string; binary: boolean }> {
  if (file.isBinary) {
    return { text: `Binary file added: ${file.displayPath}`, binary: true }
  }

  try {
    const info = await stat(file.localPath)
    if (!info.isFile()) return { text: `Not a regular file: ${file.displayPath}`, binary: false }
    if (info.size > MAX_ADDED_FILE_BYTES) {
      return {
        text: `Added file is too large to preview in the panel (${info.size} bytes): ${file.displayPath}`,
        binary: false
      }
    }

    const content = await readFile(file.localPath, 'utf8')
    if (content.includes('\0')) return { text: `Binary file added: ${file.displayPath}`, binary: true }
    return { text: addedFileDiff(file.displayPath, content), binary: false }
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    return { text: `Unable to read added file ${file.displayPath}: ${detail}`, binary: false }
  }
}

async function previewDeletedFile(
  runner: P4Runner,
  cwd: string,
  file: PendingFile
): Promise<{ text: string; binary: boolean }> {
  if (file.isBinary) {
    return { text: `Binary file deleted: ${file.displayPath}`, binary: true }
  }

  const result = await runner(['print', '-q', `${file.depotPath}#have`], { cwd })
  if (result.code !== 0) {
    return {
      text: `Deleted file ${file.displayPath}; unable to read the depot contents.\n${result.stderr.trim()}`,
      binary: false
    }
  }

  if (result.stdout.includes('\0')) {
    return { text: `Binary file deleted: ${file.displayPath}`, binary: true }
  }

  return { text: deletedFileDiff(file.displayPath, result.stdout), binary: false }
}

export function parseUnifiedDiffSections(
  output: string
): Array<{ headerPath: string; text: string }> {
  const lines = normalizeNewlines(output).split('\n')
  const sections: Array<{ headerPath: string; text: string }> = []
  let current: string[] = []
  let headerPath = ''

  const flush = (): void => {
    if (current.length === 0) return
    sections.push({ headerPath, text: current.join('\n').trim() })
    current = []
    headerPath = ''
  }

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    if (line.startsWith('--- ') && lines[index + 1]?.startsWith('+++ ')) {
      flush()
      current.push(line)
      headerPath = line.slice(4).split('\t')[0].trim()
      continue
    }
    if (current.length > 0) current.push(line)
  }

  flush()
  return sections
}

export function parseDescribeDiffSections(
  output: string
): Array<{ depotPath: string; fileType: string; text: string }> {
  const lines = normalizeNewlines(output).split('\n')
  const sections: Array<{ depotPath: string; fileType: string; text: string }> = []
  let current: string[] = []
  let depotPath = ''
  let fileType = ''

  const flush = (): void => {
    if (current.length === 0) return
    sections.push({ depotPath, fileType, text: current.join('\n').trim() })
    current = []
    depotPath = ''
    fileType = ''
  }

  for (const line of lines) {
    const match = line.match(/^==== (\/\/.+?)#\d+ \(([^)]+)\) ====$/)
    if (match) {
      flush()
      depotPath = match[1]
      fileType = match[2]
      current.push(line)
      continue
    }
    if (current.length > 0) current.push(line)
  }

  flush()
  return sections
}

function makeDiffSection(
  file: PendingFile,
  text: string,
  binary: boolean
): DiffSection {
  return {
    key: file.depotPath,
    depotPath: file.depotPath,
    displayPath: file.displayPath,
    action: file.action,
    fileType: file.fileType,
    text: text || 'No textual diff is available.',
    binary,
    truncated: false
  }
}

function limitDiffSections(
  sections: readonly DiffSection[],
  limit: number
): { sections: DiffSection[]; text: string; truncated: boolean } {
  let remaining = limit
  let truncated = false
  const limited = sections.map((section) => {
    if (remaining <= 0) {
      truncated = true
      return { ...section, text: '... [diff truncated] ...', truncated: true }
    }
    const clipped = truncateText(section.text, remaining)
    remaining -= clipped.text.length
    truncated = truncated || clipped.truncated
    return { ...section, text: clipped.text, truncated: clipped.truncated }
  })

  return {
    sections: limited,
    text: limited.map((section) => section.text).join('\n\n'),
    truncated
  }
}

async function diffRegularFiles(
  runner: P4Runner,
  cwd: string,
  files: readonly PendingFile[]
): Promise<DiffSection[]> {
  const sections: DiffSection[] = []
  const withPath = files.filter((file) => file.localPath)

  for (let offset = 0; offset < withPath.length; offset += 50) {
    const chunk = withPath.slice(offset, offset + 50)
    const result = await runner(
      ['diff', '-du', '-Od', '-m', String(chunk.length), ...chunk.map((file) => file.localPath)],
      { cwd }
    )
    const output = [result.stdout, result.stderr].filter((part) => part.trim()).join('\n').trim()
    const matched = new Set<string>()

    if (output) {
      const parsedSections = parseUnifiedDiffSections(output)
      for (const parsed of parsedSections) {
        const file =
          chunk.find(
            (item) =>
              !matched.has(item.depotPath) &&
              (parsed.text.includes(item.depotPath) ||
                parsed.text.includes(item.localPath) ||
                parsed.text.includes(item.displayPath) ||
                parsed.headerPath === item.depotPath)
          ) ?? chunk.find((item) => !matched.has(item.depotPath))

        if (!file) continue
        matched.add(file.depotPath)
        sections.push(makeDiffSection(file, parsed.text, file.isBinary))
      }
    }

    for (const file of chunk) {
      if (matched.has(file.depotPath)) continue
      sections.push(
        makeDiffSection(
          file,
          `No textual diff: ${file.displayPath} (${file.action}, ${file.fileType})`,
          file.isBinary
        )
      )
    }
  }

  for (const file of files.filter((item) => !item.localPath)) {
    sections.push(
      makeDiffSection(
        file,
        `No local mapping: ${file.displayPath} (${file.action})`,
        file.isBinary
      )
    )
  }

  return sections
}

export async function buildFileDiff(
  runner: P4Runner,
  cwd: string,
  file: PendingFile
): Promise<DiffSection> {
  const action = file.action.toLowerCase()

  if (action === 'add' || action === 'move/add') {
    const preview = await previewAddedFile(file)
    return makeDiffSection(file, preview.text, preview.binary)
  }

  if (action === 'delete' || action === 'move/delete') {
    const preview = await previewDeletedFile(runner, cwd, file)
    return makeDiffSection(file, preview.text, preview.binary)
  }

  const sections = await diffRegularFiles(runner, cwd, [file])
  return (
    sections[0] ??
    makeDiffSection(
      file,
      `No textual diff: ${file.displayPath} (${file.action}, ${file.fileType})`,
      file.isBinary
    )
  )
}

export async function buildUnifiedDiff(
  runner: P4Runner,
  cwd: string,
  change: PendingChange
): Promise<Omit<PendingDiff, 'changeId' | 'description' | 'files'>> {
  const sections: DiffSection[] = []
  const regularFiles: PendingFile[] = []
  const binaryFiles = new Set<string>()

  for (const file of change.files) {
    if (file.isBinary) binaryFiles.add(file.depotPath)
    const action = file.action.toLowerCase()

    if (action === 'add' || action === 'move/add') {
      const preview = await previewAddedFile(file)
      sections.push(makeDiffSection(file, preview.text, preview.binary))
      if (preview.binary) binaryFiles.add(file.depotPath)
      continue
    }

    if (action === 'delete' || action === 'move/delete') {
      const preview = await previewDeletedFile(runner, cwd, file)
      sections.push(makeDiffSection(file, preview.text, preview.binary))
      if (preview.binary) binaryFiles.add(file.depotPath)
      continue
    }

    regularFiles.push(file)
  }

  sections.push(...(await diffRegularFiles(runner, cwd, regularFiles)))
  const limited = limitDiffSections(sections, MAX_DIFF_CHARS)

  return {
    text: limited.text || 'No diff content is available.',
    truncated: limited.truncated,
    fileCount: change.files.length,
    binaryFileCount: Math.min(binaryFiles.size, change.files.length),
    sections: limited.sections
  }
}

const SUBMIT_EDITOR_SCRIPT = String.raw`const fs = require('node:fs')

const file = process.argv[2]
if (!file) {
  console.error('missing submit spec path')
  process.exit(2)
}

const encoded = process.env.ORCA_P4_SUBMIT_DESCRIPTION_B64 || ''
const description = Buffer.from(encoded, 'base64').toString('utf8')
const original = fs.readFileSync(file, 'utf8')
const newline = original.includes('\r\n') ? '\r\n' : '\n'
const lines = original.replace(/\r\n/g, '\n').split('\n')
const descriptionIndex = lines.findIndex((line) => /^Description:\s*$/.test(line))
if (descriptionIndex < 0) {
  console.error('Description section not found in submit spec')
  process.exit(2)
}

let end = descriptionIndex + 1
while (end < lines.length && lines[end].startsWith('\t')) end += 1
const replacement = description.split('\n').map((line) => '\t' + line)
const output = [
  ...lines.slice(0, descriptionIndex + 1),
  ...replacement,
  ...lines.slice(end)
]
fs.writeFileSync(file, output.join(newline), 'utf8')
`

export function replaceSubmitDescription(spec: string, description: string): string {
  const newline = spec.includes('\r\n') ? '\r\n' : '\n'
  const lines = normalizeNewlines(spec).split('\n')
  const descriptionIndex = lines.findIndex((line) => /^Description:\s*$/.test(line))
  if (descriptionIndex < 0) {
    throw pluginError('action_failed', 'P4 submit spec has no Description section.')
  }

  let end = descriptionIndex + 1
  while (end < lines.length && lines[end].startsWith('\t')) end += 1
  const replacement = normalizeNewlines(description)
    .split('\n')
    .map((line) => `\t${line}`)

  return [
    ...lines.slice(0, descriptionIndex + 1),
    ...replacement,
    ...lines.slice(end)
  ].join(newline)
}

async function createSubmitEditor(description: string): Promise<{
  env: Record<string, string | undefined>
  cleanup: () => Promise<void>
}> {
  const directory = await mkdtemp(join(tmpdir(), 'orca-p4-submit-'))
  const scriptPath = join(directory, 'edit-submit.cjs')
  const commandPath = join(directory, 'edit-submit.cmd')
  await writeFile(scriptPath, SUBMIT_EDITOR_SCRIPT, 'utf8')
  await writeFile(
    commandPath,
    `@echo off\r\n"${process.execPath}" "%~dp0edit-submit.cjs" "%~1"\r\n`,
    'utf8'
  )

  return {
    env: {
      P4EDITOR: commandPath,
      ORCA_P4_SUBMIT_DESCRIPTION_B64: Buffer.from(description, 'utf8').toString('base64')
    },
    cleanup: () => rm(directory, { recursive: true, force: true })
  }
}

export class OrcaP4Service implements P4Service {
  async listWorkspaces(): Promise<WorkspaceListResult> {
    const [listing, context] = await Promise.all([
      this.orca.host.call('workspace.list', undefined),
      this.orca.host.call('workspace.readContext', undefined)
    ])
    const workspaces = listing.workspaces
      .filter(
        (workspace) =>
          workspace.path &&
          workspace.hostId === 'local'
      )
      .map((workspace) => ({
        id: workspace.id,
        name: workspace.name || basename(workspace.path),
        path: workspace.path,
        branch: workspace.branch ?? null,
        hostId: workspace.hostId
      }))

    return {
      currentWorkspaceId: context?.workspaceId ?? null,
      workspaces
    }
  }

  private readonly orca: OrcaWorkerApi

  constructor(orca: OrcaWorkerApi) {
    this.orca = orca
  }

  private async runner(): Promise<P4Runner> {
    const configured = await this.orca.settings.get('p4Executable')
    const executable =
      typeof configured === 'string' && configured.trim() ? configured.trim() : 'p4'
    return createExecP4Runner(executable)
  }

  private async resolveWorkspace(workspaceId?: string): Promise<WorkspaceRow> {
    const context = await this.orca.host.call('workspace.readContext', undefined)
    const selectedId = workspaceId ?? context?.workspaceId
    if (!selectedId) {
      throw pluginError('action_failed', 'Open an Orca workspace before using the P4 panel.')
    }

    const listing = await this.orca.host.call('workspace.list', undefined)
    let workspace = listing.workspaces.find((item) => item.id === selectedId)
    if (!workspace) {
      throw pluginError('action_failed', 'The selected Orca workspace is no longer available.')
    }

    if (workspace.hostId && workspace.hostId !== 'local') {
      throw pluginError(
        'unavailable',
        `P4 Pending Viewer currently supports local workspaces only (${workspace.hostId}).`
      )
    }

    if (!workspace.path) {
      throw pluginError('action_failed', 'The selected Orca workspace has no local path.')
    }

    const runner = await this.runner()
    const infoResult = await runner(['info'], { cwd: workspace.path })
    if (infoResult.code !== 0) throw commandFailure(['info'], infoResult)
    const info = parseP4Info(infoResult.stdout)

    if (info.clientRoot) {
      const relativeRoot = relative(info.clientRoot, workspace.path)
      const outsideRoot =
        relativeRoot === '..' ||
        relativeRoot.startsWith(`..${sep}`) ||
        isAbsolute(relativeRoot)

      if (outsideRoot) {
        const rootWorkspace = listing.workspaces.find((item) => {
          if (item.hostId && item.hostId !== 'local') return false
          if (!item.path) return false
          const samePath = relative(resolve(item.path), resolve(info.clientRoot))
          return samePath === ''
        })

        if (!rootWorkspace) {
          throw pluginError(
            'action_failed',
            `Current Orca workspace ${workspace.path} is outside P4 client root ${info.clientRoot}, and no Orca workspace maps to that root. Open an Orca workspace at ${info.clientRoot}.`
          )
        }

        workspace = rootWorkspace
      }
    }

    return {
      id: workspace.id,
      name: workspace.name || context?.displayName || basename(workspace.path),
      path: workspace.path,
      branch: workspace.branch ?? null,
      hostId: workspace.hostId
    }
  }

  private async readRemembered(workspaceId: string): Promise<string | null> {
    const stored = await this.orca.storage.get(SELECTIONS_KEY)
    if (!isRecord(stored)) return null
    const value = stored[workspaceId]
    return typeof value === 'string' ? value : null
  }

  private async remember(workspaceId: string, changeId: string): Promise<void> {
    const stored = await this.orca.storage.get(SELECTIONS_KEY)
    const selections = isRecord(stored) ? { ...stored } : {}
    selections[workspaceId] = changeId
    await this.orca.storage.set(SELECTIONS_KEY, selections)
  }

  private async scanWorkspace(workspace: WorkspaceRow): Promise<PendingSnapshot> {
    const runner = await this.runner()
    const infoResult = await runner(['info'], { cwd: workspace.path })
    if (infoResult.code !== 0) throw commandFailure(['info'], infoResult)
    const info = parseP4Info(infoResult.stdout)

    if (info.clientRoot) {
      const relativeRoot = relative(info.clientRoot, workspace.path)
      if (
        relativeRoot === '..' ||
        relativeRoot.startsWith(`..${sep}`) ||
        isAbsolute(relativeRoot)
      ) {
        throw pluginError(
          'action_failed',
          `Workspace ${workspace.path} is outside the P4 client root ${info.clientRoot}.`
        )
      }
    }

    const changesResult = await runner(
      [
        'changes',
        '-s',
        'pending',
        '-c',
        info.client,
        '-u',
        info.user,
        '-l',
        '-m',
        String(MAX_PENDING_CHANGES + 1)
      ],
      { cwd: workspace.path }
    )
    if (changesResult.code !== 0) throw commandFailure(['changes'], changesResult)

    const allSummaries = parsePendingSummaries(changesResult.stdout)
    const summaries = allSummaries.slice(0, MAX_PENDING_CHANGES)
    let truncated = allSummaries.length > MAX_PENDING_CHANGES

    const openedResult = await runner(
      ['-F', '%depotFile%|%action%|%change%|%type%', 'opened'],
      { cwd: workspace.path }
    )
    let opened: OpenedRecord[] = []
    if (openedResult.code === 0) {
      opened = parseOpenedRecords(openedResult.stdout)
    } else if (!looksLikeNoOpenFiles(`${openedResult.stderr}\n${openedResult.stdout}`)) {
      throw commandFailure(['opened'], openedResult)
    }

    if (opened.length > MAX_LISTED_FILES) {
      opened = opened.slice(0, MAX_LISTED_FILES)
      truncated = true
    }

    const localPaths = await resolveLocalPaths(
      runner,
      workspace.path,
      opened.map((record) => record.depotPath)
    )

    const filesByChange = new Map<string, PendingFile[]>()
    for (const record of opened) {
      const changeId = normalizeChangeId(record.change)
      const localPath = localPaths.get(record.depotPath) ?? ''
      const list = filesByChange.get(changeId) ?? []
      list.push({
        depotPath: record.depotPath,
        localPath,
        displayPath: workspaceRelative(workspace.path, localPath) || record.depotPath,
        action: record.action,
        fileType: record.fileType,
        isBinary: isBinaryFileType(record.fileType)
      })
      filesByChange.set(changeId, list)
    }

    const byId = new Map(summaries.map((summary) => [summary.id, summary]))
    for (const changeId of filesByChange.keys()) {
      if (changeId !== 'default' && !byId.has(changeId)) {
        byId.set(changeId, {
          id: changeId,
          description: 'Pending changelist',
          user: info.user,
          client: info.client,
          date: ''
        })
      }
    }

    const changes: PendingChange[] = []
    const defaultFiles = filesByChange.get('default') ?? []
    if (defaultFiles.length > 0) {
      changes.push({
        id: 'default',
        description: 'Default changelist',
        user: info.user,
        client: info.client,
        date: '',
        files: defaultFiles.sort((a, b) => a.displayPath.localeCompare(b.displayPath)),
        isDefault: true
      })
    }

    for (const summary of summaries) {
      changes.push({
        ...summary,
        files: (filesByChange.get(summary.id) ?? []).sort((a, b) =>
          a.displayPath.localeCompare(b.displayPath)
        ),
        isDefault: false
      })
    }

    const remembered = await this.readRemembered(workspace.id)
    return {
      workspace,
      client: info.client,
      user: info.user,
      changes,
      suggestedChangeId: chooseSuggestedChange(changes, remembered),
      fetchedAt: Date.now(),
      truncated
    }
  }

  async listPending(input?: { workspaceId?: string }): Promise<PendingSnapshot> {
    const workspace = await this.resolveWorkspace(input?.workspaceId)
    return this.scanWorkspace(workspace)
  }

  async getDiff(input: { workspaceId: string; changeId: string }): Promise<PendingDiff> {
    const workspace = await this.resolveWorkspace(input.workspaceId)
    const snapshot = await this.scanWorkspace(workspace)
    const change = snapshot.changes.find((item) => item.id === input.changeId)
    if (!change) {
      throw pluginError('invalid_params', `Pending changelist ${input.changeId} was not found.`)
    }

    await this.remember(workspace.id, change.id)
    const runner = await this.runner()
    const diff = await buildUnifiedDiff(runner, workspace.path, change)

    return {
      changeId: change.id,
      description: change.description,
      files: change.files,
      ...diff
    }
  }

  async getFileDiff(input: {
    workspaceId: string
    changeId: string
    depotPath: string
  }): Promise<DiffSection> {
    const workspace = await this.resolveWorkspace(input.workspaceId)
    const snapshot = await this.scanWorkspace(workspace)
    const change = snapshot.changes.find((item) => item.id === input.changeId)
    if (!change) {
      throw pluginError('invalid_params', `Pending changelist ${input.changeId} was not found.`)
    }

    const file = change.files.find((item) => item.depotPath === input.depotPath)
    if (!file) {
      throw pluginError(
        'invalid_params',
        `File ${input.depotPath} is no longer in pending changelist ${input.changeId}.`
      )
    }

    const runner = await this.runner()
    const section = await buildFileDiff(runner, workspace.path, file)
    return limitDiffSections([section], MAX_DIFF_CHARS).sections[0]
  }

  async listHistory(input?: {
    workspaceId?: string
    limit?: number
  }): Promise<HistorySnapshot> {
    const requestedLimit = Number.isFinite(input?.limit)
      ? Math.floor(input?.limit ?? DEFAULT_HISTORY_CHANGES)
      : DEFAULT_HISTORY_CHANGES
    const limit = Math.min(
      MAX_HISTORY_CHANGES,
      Math.max(DEFAULT_HISTORY_CHANGES, requestedLimit)
    )

    const workspace = await this.resolveWorkspace(input?.workspaceId)
    const runner = await this.runner()
    const infoResult = await runner(['info'], { cwd: workspace.path })
    if (infoResult.code !== 0) throw commandFailure(['info'], infoResult)
    const info = parseP4Info(infoResult.stdout)

    const changesResult = await runner(
      [
        'changes',
        '-s',
        'submitted',
        '-c',
        info.client,
        '-u',
        info.user,
        '-l',
        '-m',
        String(limit + 1)
      ],
      { cwd: workspace.path }
    )
    if (changesResult.code !== 0) throw commandFailure(['changes', '-s', 'submitted'], changesResult)

    const allChanges = parseHistorySummaries(changesResult.stdout)
    return {
      workspace,
      client: info.client,
      user: info.user,
      changes: allChanges.slice(0, limit),
      limit,
      fetchedAt: Date.now(),
      truncated: allChanges.length > limit
    }
  }

  async getHistoryDiff(input: {
    workspaceId: string
    changeId: string
  }): Promise<HistoryDiff> {
    const workspace = await this.resolveWorkspace(input.workspaceId)
    const runner = await this.runner()
    const describeResult = await runner(
      ['describe', '-du', '-m', '200', input.changeId],
      { cwd: workspace.path }
    )
    if (describeResult.code !== 0) {
      throw commandFailure(['describe', '-du', input.changeId], describeResult)
    }

    const filesResult = await runner(
      ['-F', '%depotFile%|%action%', 'describe', '-s', input.changeId],
      { cwd: workspace.path }
    )
    const files: PendingFile[] =
      filesResult.code === 0
        ? parseP4Records(filesResult.stdout)
            .filter((fields) => fields.length >= 2 && fields[0]?.startsWith('//'))
            .map(([depotPath, action]) => ({
              depotPath,
              localPath: '',
              displayPath: depotPath,
              action: action || 'edit',
              fileType: '',
              isBinary: false
            }))
        : []

    const parsedSections = parseDescribeDiffSections(describeResult.stdout)
    const rawSections: DiffSection[] = files.map((file) => {
      const parsed = parsedSections.find((section) => section.depotPath === file.depotPath)
      const fileType = parsed?.fileType || ''
      const binary = /binary/i.test(fileType) || /\(\.\.\. files differ \.\.\.\)/i.test(parsed?.text ?? '')
      return makeDiffSection(
        { ...file, fileType },
        parsed?.text || 'No textual diff is available.',
        binary
      )
    })
    const limited = limitDiffSections(rawSections, MAX_DIFF_CHARS)

    return {
      changeId: input.changeId,
      description: parseDescribeDescription(describeResult.stdout) || `Change ${input.changeId}`,
      text: limited.text || 'No diff content is available.',
      truncated: limited.truncated,
      fileCount: files.length,
      binaryFileCount: limited.sections.filter((section) => section.binary).length,
      files,
      sections: limited.sections
    }
  }

  async submitChange(input: {
    workspaceId: string
    changeId: string
    description: string
  }): Promise<PendingSubmitResult> {
    if (input.changeId === 'default') {
      throw pluginError('invalid_params', 'Create a numbered changelist before submitting.')
    }

    const description = input.description.trim()
    if (!description) {
      throw pluginError('invalid_params', 'A submit description is required.')
    }

    const workspace = await this.resolveWorkspace(input.workspaceId)
    const snapshot = await this.scanWorkspace(workspace)
    const change = snapshot.changes.find((item) => item.id === input.changeId)
    if (!change || change.isDefault) {
      throw pluginError('invalid_params', `Pending changelist ${input.changeId} was not found.`)
    }
    if (change.files.length === 0) {
      throw pluginError('action_failed', 'The selected changelist has no open files.')
    }

    const runner = await this.runner()
    const editor = await createSubmitEditor(description)
    try {
      const result = await runner(
        ['submit', '-c', input.changeId],
        { cwd: workspace.path, env: editor.env }
      )
      if (result.code !== 0) {
        throw commandFailure(['submit', '-c', input.changeId], result)
      }

      return {
        changeId: input.changeId,
        submittedChangeId: parseSubmittedChangeId(result.stdout) ?? input.changeId,
        output: [result.stdout, result.stderr].filter((part) => part.trim()).join('\n').trim()
      }
    } finally {
      await editor.cleanup().catch(() => undefined)
    }
  }
  async getLatest(input: { workspaceId: string; dryRun: boolean }): Promise<GetLatestResult> {
    const workspace = await this.resolveWorkspace(input.workspaceId)
    const runner = await this.runner()
    const args = ['sync', '-s']
    if (input.dryRun) args.push('-n')

    const result = await runner(args, {
      cwd: workspace.path,
      timeoutMs: 115000
    })
    if (result.code !== 0) throw commandFailure(args, result)

    const summary = summarizeSyncOutput(
      [result.stdout, result.stderr].filter((part) => part.trim()).join('\n')
    )
    return {
      workspaceId: workspace.id,
      dryRun: input.dryRun,
      ...summary
    }
  }

  async revertAndSync(input: {
    workspaceId: string
    depotPaths: string[]
  }): Promise<RevertAndSyncResult> {
    const requested = Array.isArray(input.depotPaths) ? input.depotPaths : []
    const depotPaths = [
      ...new Set(
        requested
          .map((path) => path.trim().replace(/#[0-9]+$/, ''))
          .filter((path) => path.startsWith('//'))
      )
    ]
    if (depotPaths.length === 0) {
      throw pluginError('invalid_params', 'Select at least one blocked file to restore.')
    }

    const workspace = await this.resolveWorkspace(input.workspaceId)
    const runner = await this.runner()
    const root = resolve(workspace.path)
    const localPaths = await resolveLocalPaths(runner, workspace.path, depotPaths)
    const outsideWorkspace = depotPaths.filter((depotPath) => {
      const localPath = localPaths.get(depotPath)
      if (!localPath) return true
      const rel = relative(root, resolve(localPath))
      return rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)
    })
    if (outsideWorkspace.length > 0) {
      throw pluginError(
        'invalid_params',
        `Refusing to restore files outside the current workspace: ${outsideWorkspace.join(', ')}`
      )
    }

    const output: string[] = []
    const openedPaths = new Set<string>()
    for (let offset = 0; offset < depotPaths.length; offset += 50) {
      const chunk = depotPaths.slice(offset, offset + 50)
      const openedResult = await runner(['-F', '%depotFile%', 'opened', ...chunk], {
        cwd: workspace.path,
        timeoutMs: 60000
      })
      if (openedResult.code === 0) {
        for (const line of openedResult.stdout.split('\n')) {
          const openedPath = line.trim()
          if (openedPath.startsWith('//')) openedPaths.add(openedPath)
        }
      } else if (!looksLikeNoOpenFiles([openedResult.stderr, openedResult.stdout].join('\n'))) {
        throw commandFailure(['opened'], openedResult)
      }
    }

    const toRevert = depotPaths.filter((path) => openedPaths.has(path))
    for (let offset = 0; offset < toRevert.length; offset += 50) {
      const chunk = toRevert.slice(offset, offset + 50)
      const result = await runner(['revert', ...chunk], {
        cwd: workspace.path,
        timeoutMs: 60000
      })
      output.push(result.stdout, result.stderr)
      if (result.code !== 0) throw commandFailure(['revert'], result)
    }

    for (let offset = 0; offset < depotPaths.length; offset += 50) {
      const chunk = depotPaths.slice(offset, offset + 50)
      const result = await runner(['sync', '-f', ...chunk], {
        cwd: workspace.path,
        timeoutMs: 115000
      })
      output.push(result.stdout, result.stderr)
      if (result.code !== 0) throw commandFailure(['sync', '-f'], result)
    }

    const summary = summarizeSyncOutput(output.filter(Boolean).join('\n'))
    return {
      workspaceId: workspace.id,
      revertedCount: toRevert.length,
      syncedCount: summary.affectedCount,
      output: summary.output
    }
  }

  async openFile(input: { workspaceId: string; depotPath: string }): Promise<{ opened: true }> {
    const workspace = await this.resolveWorkspace(input.workspaceId)
    const snapshot = await this.scanWorkspace(workspace)
    const file = snapshot.changes
      .flatMap((change) => change.files)
      .find((item) => item.depotPath === input.depotPath)

    if (!file) {
      throw pluginError('invalid_params', 'The selected file is no longer in a pending changelist.')
    }
    if (!file.localPath) {
      throw pluginError('action_failed', 'P4 did not provide a local path for this file.')
    }

    const localPath = resolve(file.localPath)
    const rel = relative(resolve(workspace.path), localPath)
    if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
      throw pluginError('action_failed', 'The selected file is outside the current workspace.')
    }

    try {
      const info = await stat(localPath)
      if (!info.isFile()) throw new Error('not a regular file')
    } catch {
      throw pluginError(
        'action_failed',
        'The local file does not exist. Deleted files can only be inspected in the diff view.'
      )
    }

    const editorPath = rel.split(sep).join('/')
    await this.orca.host.call('workspace.open', { workspaceId: workspace.id })
    await this.orca.host.call('editor.open', { workspaceId: workspace.id, path: editorPath })
    return { opened: true }
  }
}
