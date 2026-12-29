import { execFile, spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'
import type {
  DeleteChangeResult,
  DiffSection,
  GetLatestItem,
  GetLatestResult,
  HistoryChange,
  HistoryDiff,
  HistorySnapshot,
  MergeClient,
  MergePrepareResult,
  MergePreviewResult,
  MergeSubmitResult,
  MergeTarget,
  MergeTargetsResult,
  P4Service,
  PendingChange,
  PendingDiff,
  PendingFile,
  PendingResolveFile,
  PendingResolveStrategy,
  PendingResolvesResult,
  PendingSnapshot,
  PendingSubmitResult,
  ResolvePendingFileResult,
  RevertAndSyncResult,
  RevertChangeResult,
  RevertFileResult,
  WorkspaceListResult
} from './types'

export const MAX_PENDING_CHANGES = 100
export const DEFAULT_HISTORY_CHANGES = 100
export const HISTORY_PAGE_SIZE = 100
export const MAX_HISTORY_CHANGES = 500
export const MAX_LISTED_FILES = 2000
export const MAX_DIFF_CHARS = 80000
export const MAX_INITIAL_DIFF_FILES = 50
export const MAX_PENDING_RESOLVE_FILES = 50
export const MAX_RESOLVE_DIFF_CHARS = 24000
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
  input?: string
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

export type MergeStreamInfo = {
  stream: string
  type: string
  parent: string
  name: string
}

export type TaggedMergeChange = {
  changeId: string
  status: string
  user: string
  client: string
  description: string
  files: string[]
}

function parseTaggedRecords(output: string): Record<string, unknown>[] {
  return normalizeNewlines(output)
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('{') && line.endsWith('}'))
    .map((line) => {
      try {
        return JSON.parse(line) as Record<string, unknown>
      } catch {
        return null
      }
    })
    .filter((record): record is Record<string, unknown> => record !== null)
}

export function parseTaggedMergeChange(output: string): TaggedMergeChange {
  const records = parseTaggedRecords(output)
  const record = records.find(
    (item) => typeof item.status === 'string' && typeof item.change === 'string'
  )
  if (!record) throw pluginError('action_failed', 'Unable to parse the submitted changelist.')
  const files = Object.entries(record)
    .filter(([key, value]) => /^depotFile\d+$/.test(key) && typeof value === 'string')
    .sort(([left], [right]) => Number(left.slice(9)) - Number(right.slice(9)))
    .map(([, value]) => String(value))
  return {
    changeId: String(record.change ?? ''),
    status: String(record.status ?? ''),
    user: String(record.user ?? ''),
    client: String(record.client ?? ''),
    description: String(record.desc ?? '').trimEnd(),
    files
  }
}

export function parseP4Streams(output: string): MergeStreamInfo[] {
  const streams: MergeStreamInfo[] = []
  for (const line of normalizeNewlines(output).split('\n')) {
    const match = line.match(/^Stream\s+(\/\/\S+)\s+(\S+)\s+(\/\/\S+|none)\s+'(.*)'$/)
    if (!match) continue
    streams.push({ stream: match[1], type: match[2], parent: match[3], name: match[4] })
  }
  return streams
}

export function parseP4ClientNames(output: string): string[] {
  return normalizeNewlines(output)
    .split('\n')
    .map((line) => line.match(/^Client\s+(\S+)\s+/)?.[1] ?? '')
    .filter(Boolean)
}

export function parseP4SpecField(spec: string, field: string): string {
  const match = normalizeNewlines(spec).match(new RegExp(`^${field}:\s*(.*)$`, 'm'))
  return match?.[1]?.trim() ?? ''
}

export function parseP4SpecBlock(spec: string, field: string): string {
  const lines = normalizeNewlines(spec).split('\n')
  const start = lines.findIndex((line) => line === `${field}:`)
  if (start < 0) return ''
  const values: string[] = []
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index]
    if (!line.startsWith('\t')) break
    values.push(line.slice(1))
  }
  return values.join('\n').trimEnd()
}

function parseOpenedDepotPaths(output: string): string[] {
  return normalizeNewlines(output)
    .split('\n')
    .map((line) => line.match(/^(\/\/.+?)#\d+\s+-/)?.[1] ?? '')
    .filter(Boolean)
}

function resolvePreviewText(result: P4CommandResult): string {
  return [result.stdout, result.stderr].filter((part) => part.trim()).join('\n').trim()
}

function isNoResolveMessage(text: string): boolean {
  return /^No file\(s\) to resolve\.?$/im.test(text.trim())
}

export type PendingResolveTarget = {
  localPath: string
  resolveAction: string
  sourcePath: string | null
  sourceRevision: number | null
}

export type ResolvePreviewDetails = {
  basePath: string | null
  baseRevision: number | null
  yoursChunks: number
  theirsChunks: number
  bothChunks: number
  conflictingChunks: number
  hasChunkCounts: boolean
}

type OpenedFileMapping = {
  depotPath: string
  localPath: string
  action: string
  fileType: string
}

const RESOLVE_STRATEGY_FLAGS: Record<PendingResolveStrategy, string> = {
  auto: '-am',
  yours: '-ay',
  theirs: '-at'
}

export function parsePendingResolveTargets(output: string): PendingResolveTarget[] {
  const targets: PendingResolveTarget[] = []
  for (const rawLine of normalizeNewlines(output).split('\n')) {
    const line = rawLine.trim()
    if (!line || isNoResolveMessage(line)) continue
    const lineMatch = line.match(/^(.+?)\s+-\s+(.+)$/)
    if (!lineMatch) continue
    const localPath = lineMatch[1].trim()
    const detail = lineMatch[2].trim()
    if (!localPath || /^No file\(s\)/i.test(localPath)) continue

    const refMatch = detail.match(/^(.*?)\s*(\/\/.+)#(\d+)\s*$/)
    if (refMatch) {
      targets.push({
        localPath,
        resolveAction: refMatch[1].trim() || 'resolve',
        sourcePath: refMatch[2].trim(),
        sourceRevision: Number(refMatch[3])
      })
      continue
    }
    targets.push({
      localPath,
      resolveAction: detail,
      sourcePath: null,
      sourceRevision: null
    })
  }
  return targets
}

export function parseResolvePreviewDetails(output: string): ResolvePreviewDetails {
  const text = normalizeNewlines(output)
  const baseMatch = text.match(/using base\s+(.+)#(\d+)\s*$/m)
  const chunkMatch = text.match(
    /(?:Diff chunks?|Non-text diff):\s*(\d+)\s+yours\s*\+\s*(\d+)\s+theirs\s*\+\s*(\d+)\s+both\s*\+\s*(\d+)\s+conflicting/i
  )
  return {
    basePath: baseMatch?.[1]?.trim() ?? null,
    baseRevision: baseMatch ? Number(baseMatch[2]) : null,
    yoursChunks: chunkMatch ? Number(chunkMatch[1]) : 0,
    theirsChunks: chunkMatch ? Number(chunkMatch[2]) : 0,
    bothChunks: chunkMatch ? Number(chunkMatch[3]) : 0,
    conflictingChunks: chunkMatch ? Number(chunkMatch[4]) : 0,
    hasChunkCounts: Boolean(chunkMatch)
  }
}

function buildOpenedFileMappings(
  output: string,
  localPaths: ReadonlyMap<string, string>
): OpenedFileMapping[] {
  return parseOpenedRecords(output)
    .filter((record) => record.depotPath.startsWith('//'))
    .map((record) => ({
      depotPath: record.depotPath,
      localPath: localPaths.get(record.depotPath) ?? '',
      action: record.action,
      fileType: record.fileType
    }))
}

function localPathKey(value: string): string {
  const normalized = resolve(value).replace(/\\/g, '/')
  return /^[A-Za-z]:\//.test(normalized) ? normalized.toLowerCase() : normalized
}

function firstOutputLine(result: P4CommandResult): string {
  return (result.stderr || result.stdout)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean) ?? `exit code ${result.code}`
}

function stripNulForDisplay(value: string): string {
  return normalizeNewlines(value.replace(/\u0000/g, '')).trim()
}

function appendPreviewNote(current: string | null, addition: string): string {
  return current ? `${current} ${addition}` : addition
}

async function listPendingResolveTargets(
  runner: P4Runner,
  cwd: string,
  changeId: string
): Promise<{ targets: PendingResolveTarget[]; text: string }> {
  const args = ['resolve', '-n', '-c', changeId]
  const result = await runner(args, { cwd, timeoutMs: 120000 })
  const text = resolvePreviewText(result)
  if (result.code !== 0 && !isNoResolveMessage(text)) {
    throw commandFailure(args, result)
  }
  if (!text || isNoResolveMessage(text)) return { targets: [], text }
  return { targets: parsePendingResolveTargets(text), text }
}

export async function assertNoPendingResolves(
  runner: P4Runner,
  cwd: string,
  changeId: string
): Promise<void> {
  const unresolved = await listPendingResolveTargets(runner, cwd, changeId)
  const unresolvedCount =
    unresolved.targets.length ||
    (unresolved.text && !isNoResolveMessage(unresolved.text) ? 1 : 0)
  if (unresolvedCount > 0) {
    throw pluginError(
      'unresolved_merges',
      `Changelist ${changeId} has ${unresolvedCount} unresolved merge file(s). Open Resolve merges... before submitting.`
    )
  }
}

async function buildPendingResolveFile(
  runner: P4Runner,
  cwd: string,
  changeId: string,
  target: PendingResolveTarget,
  mapping: OpenedFileMapping | undefined
): Promise<PendingResolveFile> {
  const depotPath = mapping?.depotPath ?? target.sourcePath ?? ''
  const localPath = mapping?.localPath || target.localPath
  const action = mapping?.action || 'edit'
  const fileType = mapping?.fileType || ''
  const binary = isBinaryFileType(fileType)
  const displayPath = workspaceRelative(cwd, localPath) || depotPath || localPath

  const previewArgs = ['resolve', '-o', '-c', changeId, depotPath || localPath]
  const preview = await runner(previewArgs, {
    cwd,
    input: 's\ns\ns\n',
    timeoutMs: 120000
  })
  const previewText = resolvePreviewText(preview)
  const details = parseResolvePreviewDetails(previewText)
  let note: string | null = null

  if (
    preview.code !== 0 &&
    !isNoResolveMessage(previewText) &&
    !/resolve skipped/i.test(previewText)
  ) {
    note = appendPreviewNote(
      note,
      `Unable to read P4 conflict summary: ${firstOutputLine(preview)}`
    )
  }

  const sourcePath = target.sourcePath
  const sourceRevision = target.sourceRevision
  const basePath = details.basePath
  const baseRevision = details.baseRevision
  let yoursDiff = ''
  let theirsDiff = ''
  let diffTruncated = false

  if (!binary && (!basePath || baseRevision === null)) {
    note = appendPreviewNote(note, 'P4 did not report a common base revision for this merge.')
  } else if (!binary) {
    const yoursArgs = ['diff', '-du', `${basePath}#${baseRevision}`]
    const yours = await runner(yoursArgs, { cwd, timeoutMs: 120000 })
    const yoursRaw = stripNulForDisplay(yours.stdout)
    if (yours.code !== 0 && !yoursRaw) {
      note = appendPreviewNote(
        note,
        `Unable to load local diff against base: ${firstOutputLine(yours)}`
      )
    } else {
      const clipped = truncateText(yoursRaw, MAX_RESOLVE_DIFF_CHARS)
      yoursDiff = clipped.text
      diffTruncated = diffTruncated || clipped.truncated
    }

    if (sourcePath && sourceRevision !== null) {
      const theirsArgs = [
        'diff2',
        '-du',
        `${basePath}#${baseRevision}`,
        `${sourcePath}#${sourceRevision}`
      ]
      const theirs = await runner(theirsArgs, { cwd, timeoutMs: 120000 })
      const theirsRaw = stripNulForDisplay(theirs.stdout)
      if (theirs.code !== 0 && !theirsRaw) {
        note = appendPreviewNote(
          note,
          `Unable to load incoming diff against base: ${firstOutputLine(theirs)}`
        )
      } else {
        const clipped = truncateText(theirsRaw, MAX_RESOLVE_DIFF_CHARS)
        theirsDiff = clipped.text
        diffTruncated = diffTruncated || clipped.truncated
      }
    } else {
      note = appendPreviewNote(note, 'P4 did not report the incoming source revision.')
    }
  }

  return {
    depotPath,
    localPath,
    displayPath,
    action,
    fileType,
    binary,
    resolveAction: target.resolveAction,
    sourcePath,
    sourceRevision,
    basePath,
    baseRevision,
    yoursChunks: details.yoursChunks,
    theirsChunks: details.theirsChunks,
    bothChunks: details.bothChunks,
    conflictingChunks: details.conflictingChunks,
    hasConflicts: details.conflictingChunks > 0,
    hasChunkCounts: details.hasChunkCounts,
    yoursDiff,
    theirsDiff,
    diffTruncated,
    note
  }
}

export async function collectPendingResolves(
  runner: P4Runner,
  cwd: string,
  workspaceId: string,
  changeId: string
): Promise<PendingResolvesResult> {
  const listed = await listPendingResolveTargets(runner, cwd, changeId)
  if (listed.targets.length === 0) {
    if (listed.text && !isNoResolveMessage(listed.text)) {
      throw pluginError(
        'action_failed',
        `Unable to parse unresolved files for changelist ${changeId}:\n${listed.text.slice(0, 2000)}`
      )
    }
    return {
      workspaceId,
      changeId,
      files: [],
      clean: true,
      truncated: false,
      fetchedAt: Date.now()
    }
  }

  const openedArgs = [
    '-F',
    '%depotFile%|%action%|%change%|%type%',
    'opened',
    '-c',
    changeId
  ]
  const opened = await runner(openedArgs, { cwd, timeoutMs: 120000 })
  let mappings: OpenedFileMapping[] = []
  if (opened.code === 0) {
    const openedRecords = parseOpenedRecords(opened.stdout)
    const localPaths = await resolveLocalPaths(
      runner,
      cwd,
      openedRecords.map((record) => record.depotPath)
    )
    mappings = buildOpenedFileMappings(opened.stdout, localPaths)
  } else if (!looksLikeNoOpenFiles(`${opened.stderr}\n${opened.stdout}`)) {
    throw commandFailure(openedArgs, opened)
  }
  const mappingByLocal = new Map(mappings.map((item) => [localPathKey(item.localPath), item]))

  const seen = new Set<string>()
  const uniqueTargets = listed.targets.filter((target) => {
    const mapping = mappingByLocal.get(localPathKey(target.localPath))
    const key = (mapping?.depotPath ?? target.sourcePath ?? target.localPath).toLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  const limitedTargets = uniqueTargets.slice(0, MAX_PENDING_RESOLVE_FILES)
  const files: PendingResolveFile[] = []
  for (const target of limitedTargets) {
    const mapping = mappingByLocal.get(localPathKey(target.localPath))
    files.push(
      await buildPendingResolveFile(runner, cwd, changeId, target, mapping)
    )
  }

  return {
    workspaceId,
    changeId,
    files,
    clean: false,
    truncated: uniqueTargets.length > limitedTargets.length,
    fetchedAt: Date.now()
  }
}

export async function resolvePendingFileWithRunner(
  runner: P4Runner,
  cwd: string,
  workspaceId: string,
  changeId: string,
  depotPath: string,
  strategy: PendingResolveStrategy
): Promise<ResolvePendingFileResult> {
  const normalizedPath = depotPath.trim().replace(/#[0-9]+$/, '')
  if (!normalizedPath.startsWith('//')) {
    throw pluginError('invalid_params', 'A depot file path is required to resolve a pending file.')
  }
  const flag = RESOLVE_STRATEGY_FLAGS[strategy]
  if (!flag) {
    throw pluginError('invalid_params', `Unsupported resolve strategy: ${String(strategy)}`)
  }

  const args = ['resolve', flag, '-c', changeId, normalizedPath]
  const result = await runner(args, { cwd, timeoutMs: 120000 })
  const output = resolvePreviewText(result)
  if (result.code !== 0 && !isNoResolveMessage(output)) {
    throw commandFailure(args, result)
  }

  const checkArgs = ['resolve', '-n', '-c', changeId, normalizedPath]
  const check = await runner(checkArgs, { cwd, timeoutMs: 120000 })
  const checkText = resolvePreviewText(check)
  if (check.code !== 0 && !isNoResolveMessage(checkText)) {
    throw commandFailure(checkArgs, check)
  }
  const resolved = !checkText || isNoResolveMessage(checkText)
  const remaining = await listPendingResolveTargets(runner, cwd, changeId)
  const remainingUnresolved =
    remaining.targets.length > 0 ||
    (Boolean(remaining.text) && !isNoResolveMessage(remaining.text))
  const remainingCount = remainingUnresolved
    ? Math.max(1, remaining.targets.length)
    : 0

  return {
    workspaceId,
    changeId,
    depotPath: normalizedPath,
    strategy,
    resolved,
    remainingCount,
    clean: !remainingUnresolved,
    output
  }
}

export function buildReopenToDefaultArgs(depotPaths: readonly string[]): string[] {
  return ['reopen', '-c', 'default', ...depotPaths]
}

export function buildRevertArgs(changeId: string, depotPaths: readonly string[]): string[] {
  const normalized = changeId.trim().toLowerCase() === 'default'
    ? 'default'
    : changeId.trim().replace(/^change\s+/i, '')
  return ['revert', '-w', '-c', normalized, ...depotPaths]
}

export async function revertPendingFileWithRunner(
  runner: P4Runner,
  cwd: string,
  workspaceId: string,
  change: PendingChange,
  depotPath: string
): Promise<RevertFileResult> {
  const normalizedPath = depotPath.trim().replace(/#[0-9]+$/, '')
  if (!normalizedPath.startsWith('//')) {
    throw pluginError('invalid_params', 'A depot file path is required to revert a pending file.')
  }
  const file = change.files.find((item) => item.depotPath === normalizedPath)
  if (!file) {
    throw pluginError(
      'invalid_params',
      `File ${normalizedPath} is not open in pending changelist ${change.id}.`
    )
  }

  const args = buildRevertArgs(change.id, [file.depotPath])
  const result = await runner(args, { cwd, timeoutMs: 60000 })
  const output = [result.stdout, result.stderr].filter((part) => part.trim()).join('\n').trim()
  if (result.code !== 0) throw commandFailure(args, result)
  const revertedCount = normalizeNewlines(result.stdout)
    .split('\n')
    .filter((line) => /^\/\/.+#\d+\s+-\s+/.test(line.trim())).length

  return {
    workspaceId,
    changeId: change.id,
    depotPath: file.depotPath,
    revertedCount,
    output
  }
}

export function buildHistoryChangesArgs(limit: number): string[] {
  return ['changes', '-s', 'submitted', '-l', '-t', '-m', String(limit + 1), '...']
}

export function buildHistoryDiffArgs(changeId: string, fileLimit = 200): string[] {
  return ['describe', '-du', '-dl', '-m', String(fileLimit), changeId]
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
      /^Change (\d+) on (\d{4}\/\d{2}\/\d{2}(?: \d{2}:\d{2}:\d{2})?) by (\S+)(?: '(.*)')?$/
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

export function allocateOpenedRecords<T extends { change: string }>(
  records: readonly T[],
  limit: number
): { records: T[]; truncated: boolean } {
  const boundedLimit = Math.max(0, Math.floor(limit))
  if (records.length <= boundedLimit) return { records: [...records], truncated: false }

  const groups = new Map<string, T[]>()
  for (const record of records) {
    const key = normalizeChangeId(record.change)
    const group = groups.get(key)
    if (group) group.push(record)
    else groups.set(key, [record])
  }

  const allocations = new Map<string, number>()
  for (const key of groups.keys()) allocations.set(key, 0)
  let remaining = boundedLimit
  let active = Array.from(groups.keys())
  while (remaining > 0 && active.length > 0) {
    const share = Math.max(1, Math.floor(remaining / active.length))
    let progressed = false
    for (const key of active) {
      if (remaining <= 0) break
      const group = groups.get(key)
      if (!group) continue
      const current = allocations.get(key) ?? 0
      const need = group.length - current
      if (need <= 0) continue
      const give = Math.min(need, share, remaining)
      allocations.set(key, current + give)
      remaining -= give
      progressed = true
    }
    active = active.filter((key) => {
      const group = groups.get(key)
      return Boolean(group && (allocations.get(key) ?? 0) < group.length)
    })
    if (!progressed) break
  }

  const quotas = new Map(allocations)
  const selected: T[] = []
  for (const record of records) {
    const key = normalizeChangeId(record.change)
    const quota = quotas.get(key) ?? 0
    if (quota <= 0) continue
    selected.push(record)
    quotas.set(key, quota - 1)
  }
  return { records: selected, truncated: selected.length < records.length }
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
  output: string,
  openedByPath: ReadonlyMap<string, string> = new Map()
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
    return {
      depotPath,
      localPath,
      action,
      reason,
      blocked,
      line,
      changeId: openedByPath.get(depotPath) ?? null
    }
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

      const child = (execFile(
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
      ) as unknown as { stdin?: { end(input: string): void } })
      if (options.input !== undefined) child.stdin?.end(options.input)
    })
}

export function buildFileExplorerLaunch(
  platform: string,
  localPath: string
): { command: string; args: string[] } {
  if (platform === 'win32') {
    return { command: 'explorer.exe', args: ['/select,', localPath] }
  }
  if (platform === 'darwin') {
    return { command: 'open', args: ['-R', localPath] }
  }
  return { command: 'xdg-open', args: [dirname(localPath)] }
}

function launchFileExplorer(localPath: string): Promise<void> {
  const { command, args } = buildFileExplorerLaunch(process.platform, localPath)
  return new Promise((resolveLaunch, rejectLaunch) => {
    const child = spawn(command, args, {
      detached: true,
      stdio: 'ignore',
      windowsHide: false
    })
    let settled = false
    child.once('error', (error) => {
      if (settled) return
      settled = true
      rejectLaunch(error)
    })
    child.once('spawn', () => {
      if (settled) return
      settled = true
      child.unref()
      resolveLaunch()
    })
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

export function attachResolvedLocalPaths(
  files: readonly PendingFile[],
  localPaths: ReadonlyMap<string, string>
): PendingFile[] {
  return files.map((file) => ({
    ...file,
    localPath: localPaths.get(file.depotPath) || file.localPath
  }))
}

async function resolveLocalPaths(
  runner: P4Runner,
  cwd: string,
  depotPaths: readonly string[]
): Promise<Map<string, string>> {
  const result = new Map<string, string>()
  const chunks: string[][] = []
  for (let offset = 0; offset < depotPaths.length; offset += 50) {
    chunks.push(depotPaths.slice(offset, offset + 50))
  }
  let nextChunk = 0
  const workerCount = Math.min(6, chunks.length)
  const workers = Array.from({ length: workerCount }, async () => {
    while (true) {
      const index = nextChunk
      nextChunk += 1
      if (index >= chunks.length) return
      const command = await runner(
        ['-F', '%depotFile%|%localPath%', 'where', ...chunks[index]],
        { cwd }
      )
      // `p4 where` exits 1 when any path is unmapped, but still prints mappings for the rest.
      if (!command.stdout.trim()) continue
      for (const fields of parseP4Records(command.stdout)) {
        if (fields.length >= 2 && fields[0]) {
          result.set(fields[0], fields[1] ?? '')
        }
      }
    }
  })
  await Promise.all(workers)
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

function makeLazyDiffSection(file: PendingFile): DiffSection {
  return {
    key: file.depotPath,
    depotPath: file.depotPath,
    displayPath: file.displayPath,
    action: file.action,
    fileType: file.fileType,
    text: '',
    binary: file.isBinary,
    truncated: true
  }
}

function limitDiffSections(
  sections: readonly DiffSection[],
  limit: number
): { sections: DiffSection[]; text: string; truncated: boolean } {
  let remaining = limit
  let truncated = false
  const limited = sections.map((section) => {
    const wasTruncated = section.truncated
    if (remaining <= 0) {
      truncated = true
      return { ...section, text: '... [diff truncated] ...', truncated: true }
    }
    const clipped = truncateText(section.text, remaining)
    remaining -= clipped.text.length
    truncated = truncated || wasTruncated || clipped.truncated
    return { ...section, text: clipped.text, truncated: wasTruncated || clipped.truncated }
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
      ['diff', '-du', '-dl', '-Od', '-m', String(chunk.length), ...chunk.map((file) => file.localPath)],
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
  const eagerFiles = change.files.slice(0, MAX_INITIAL_DIFF_FILES)
  const regularFiles: PendingFile[] = []
  const binaryFiles = new Set<string>()
  const eagerSections: DiffSection[] = []

  for (const file of change.files) {
    if (file.isBinary) binaryFiles.add(file.depotPath)
  }

  for (const file of eagerFiles) {
    const action = file.action.toLowerCase()

    if (action === 'add' || action === 'move/add') {
      const preview = await previewAddedFile(file)
      eagerSections.push(makeDiffSection(file, preview.text, preview.binary))
      if (preview.binary) binaryFiles.add(file.depotPath)
      continue
    }

    if (action === 'delete' || action === 'move/delete') {
      const preview = await previewDeletedFile(runner, cwd, file)
      eagerSections.push(makeDiffSection(file, preview.text, preview.binary))
      if (preview.binary) binaryFiles.add(file.depotPath)
      continue
    }

    regularFiles.push(file)
  }

  eagerSections.push(...(await diffRegularFiles(runner, cwd, regularFiles)))
  const eagerByPath = new Map(eagerSections.map((section) => [section.depotPath, section]))
  const sections = change.files.map((file, index) => {
    if (index >= MAX_INITIAL_DIFF_FILES) return makeLazyDiffSection(file)
    return (
      eagerByPath.get(file.depotPath) ??
      makeDiffSection(
        file,
        `No textual diff: ${file.displayPath} (${file.action}, ${file.fileType})`,
        file.isBinary
      )
    )
  })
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

type MergeInspection = {
  source: TaggedMergeChange
  sourceStream: string
  targetStream: string
  targetClient: string
  targetRoot: string
  targetFiles: string[]
  revisionSpecs: string[]
}

function mergeBaseArgs(targetClient: string): string[] {
  return ['-C', 'utf8', '-c', targetClient]
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

async function readTaggedChange(
  runner: P4Runner,
  cwd: string,
  changeId: string
): Promise<TaggedMergeChange> {
  const result = await runner(['-C', 'utf8', '-ztag', '-Mj', 'describe', '-s', changeId], {
    cwd,
    timeoutMs: 120000
  })
  if (result.code !== 0) throw commandFailure(['describe', '-s', changeId], result)
  return parseTaggedMergeChange(result.stdout)
}

async function readClientSpec(
  runner: P4Runner,
  cwd: string,
  client: string
): Promise<{ stream: string; root: string }> {
  const result = await runner(['-C', 'utf8', 'client', '-o', client], {
    cwd,
    timeoutMs: 120000
  })
  if (result.code !== 0) throw commandFailure(['client', '-o', client], result)
  return {
    stream: parseP4SpecField(result.stdout, 'Stream').replace(/\/+$/, ''),
    root: parseP4SpecField(result.stdout, 'Root')
  }
}

async function readStreamParent(
  runner: P4Runner,
  cwd: string,
  stream: string
): Promise<string> {
  const result = await runner(['-C', 'utf8', 'stream', '-o', stream], {
    cwd,
    timeoutMs: 120000
  })
  if (result.code !== 0) throw commandFailure(['stream', '-o', stream], result)
  return parseP4SpecField(result.stdout, 'Parent').replace(/\/+$/, '')
}

async function readP4Identity(runner: P4Runner, cwd: string): Promise<P4Info> {
  const result = await runner(['-C', 'utf8', 'info'], { cwd, timeoutMs: 120000 })
  if (result.code !== 0) throw commandFailure(['info'], result)
  return parseP4Info(result.stdout)
}

async function buildMergeInspection(
  runner: P4Runner,
  cwd: string,
  changeId: string,
  targetStream: string,
  targetClient: string
): Promise<MergeInspection> {
  const normalizedTarget = targetStream.replace(/\/+$/, '')
  const sourceStream = await readStreamParent(runner, cwd, normalizedTarget)
  if (!sourceStream || sourceStream === 'none') {
    throw pluginError('invalid_params', `Target stream ${normalizedTarget} has no parent stream.`)
  }

  const clientSpec = await readClientSpec(runner, cwd, targetClient)
  if (clientSpec.stream !== normalizedTarget) {
    throw pluginError(
      'invalid_params',
      `Client ${targetClient} is bound to ${clientSpec.stream || 'no stream'}, not ${normalizedTarget}.`
    )
  }
  if (!clientSpec.root || !existsSync(clientSpec.root)) {
    throw pluginError('invalid_params', `Target client root does not exist: ${clientSpec.root}`)
  }

  const source = await readTaggedChange(runner, cwd, changeId)
  if (source.status !== 'submitted') {
    throw pluginError('invalid_params', `Source changelist ${changeId} is ${source.status}, not submitted.`)
  }
  if (source.files.length === 0) {
    throw pluginError('invalid_params', `Source changelist ${changeId} has no affected files.`)
  }

  const prefix = `${sourceStream}/`
  const targetFiles = source.files.map((sourceFile) => {
    if (!sourceFile.startsWith(prefix)) {
      throw pluginError(
        'invalid_params',
        `Source file ${sourceFile} is outside target parent stream ${sourceStream}.`
      )
    }
    return `${normalizedTarget}${sourceFile.slice(sourceStream.length)}`
  })

  return {
    source,
    sourceStream,
    targetStream: normalizedTarget,
    targetClient,
    targetRoot: clientSpec.root,
    targetFiles,
    revisionSpecs: targetFiles.map((file) => `${file}@${changeId},${changeId}`)
  }
}

function sameFileSet(expected: readonly string[], actual: readonly string[]): boolean {
  const left = [...new Set(expected)].sort()
  const right = [...new Set(actual)].sort()
  return left.length === right.length && left.every((value, index) => value === right[index])
}

async function assertTargetClean(
  runner: P4Runner,
  inspection: MergeInspection
): Promise<void> {
  const opened = await runner([...mergeBaseArgs(inspection.targetClient), 'opened'], {
    cwd: inspection.targetRoot,
    timeoutMs: 120000
  })
  const openedPaths = parseOpenedDepotPaths(opened.stdout)
  if (opened.code !== 0 && !/not opened on this client/i.test(opened.stderr + opened.stdout)) {
    throw commandFailure(['opened'], opened)
  }
  if (openedPaths.length > 0) {
    throw pluginError('action_failed', `Target client ${inspection.targetClient} already has opened files.`)
  }

  const reconcile = await runner(
    [...mergeBaseArgs(inspection.targetClient), 'reconcile', '-n', ...inspection.targetFiles],
    { cwd: inspection.targetRoot, timeoutMs: 120000 }
  )
  const reconcileText = (reconcile.stdout + reconcile.stderr).trim()
  if (reconcile.code !== 0 && !/no file\(s\) to reconcile/i.test(reconcileText)) {
    throw commandFailure(['reconcile', '-n'], reconcile)
  }
  if (reconcileText && !/no file\(s\) to reconcile/i.test(reconcileText)) {
    throw pluginError('action_failed', `Affected target files have local changes:\n${reconcileText}`)
  }
}

async function previewMergeActions(
  runner: P4Runner,
  inspection: MergeInspection
): Promise<{ status: 'ready' | 'already_integrated'; syncPreview: string; mergePreview: string }> {
  const sync = await runner(
    [...mergeBaseArgs(inspection.targetClient), 'sync', '-n', ...inspection.targetFiles],
    { cwd: inspection.targetRoot, timeoutMs: 120000 }
  )
  if (sync.code !== 0) throw commandFailure(['sync', '-n'], sync)

  const merge = await runner(
    [
      ...mergeBaseArgs(inspection.targetClient),
      'merge',
      '-n',
      '-Af',
      '-S',
      inspection.targetStream,
      '-r',
      ...inspection.revisionSpecs
    ],
    { cwd: inspection.targetRoot, timeoutMs: 120000 }
  )
  const mergeText = (merge.stdout + merge.stderr).trim()
  if (merge.code !== 0 && !/All revision\(s\) already integrated\./i.test(mergeText)) {
    throw commandFailure(['merge', '-n'], merge)
  }
  return {
    status: /All revision\(s\) already integrated\./i.test(mergeText)
      ? 'already_integrated'
      : 'ready',
    syncPreview: (sync.stdout + sync.stderr).trim(),
    mergePreview: mergeText
  }
}

async function readChangeSpec(
  runner: P4Runner,
  cwd: string,
  targetClient: string,
  changeId: string
): Promise<string> {
  const result = await runner([...mergeBaseArgs(targetClient), 'change', '-o', changeId], {
    cwd,
    timeoutMs: 120000
  })
  if (result.code !== 0) throw commandFailure(['change', '-o', changeId], result)
  return result.stdout
}

async function createPendingChange(
  runner: P4Runner,
  cwd: string,
  targetClient: string,
  user: string,
  description: string
): Promise<string> {
  const descriptionLines = normalizeNewlines(description).split('\n')
  const spec = [
    'Change:\tnew',
    '',
    `Client:\t${targetClient}`,
    '',
    `User:\t${user}`,
    '',
    'Status:\tnew',
    '',
    'Description:',
    ...descriptionLines.map((line) => `\t${line}`),
    ''
  ].join('\n')
  const result = await runner([...mergeBaseArgs(targetClient), 'change', '-i'], {
    cwd,
    input: spec,
    timeoutMs: 120000
  })
  const match = (result.stdout + result.stderr).match(/Change\s+(\d+)\s+created/i)
  if (result.code !== 0 || !match) throw commandFailure(['change', '-i'], result)
  return match[1]
}

async function assertNoUnresolved(
  runner: P4Runner,
  inspection: MergeInspection,
  changeId: string
): Promise<void> {
  const result = await runner(
    [...mergeBaseArgs(inspection.targetClient), 'resolve', '-n', '-c', changeId],
    { cwd: inspection.targetRoot, timeoutMs: 120000 }
  )
  const text = (result.stdout + result.stderr).trim()
  if (result.code !== 0 && !/No file\(s\) to resolve\./i.test(text)) {
    throw commandFailure(['resolve', '-n', '-c', changeId], result)
  }
  if (text && !/^No file\(s\) to resolve\.?$/im.test(text)) {
    throw pluginError('action_failed', `Pending changelist ${changeId} still has unresolved files:\n${text}`)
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

  private async scanPendingChange(
    workspace: WorkspaceRow,
    changeId: string,
    requestedFileLimit = MAX_LISTED_FILES,
    depotPath?: string
  ): Promise<PendingChange> {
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

    const fileLimit = Number.isFinite(requestedFileLimit)
      ? Math.min(MAX_LISTED_FILES, Math.max(1, Math.floor(requestedFileLimit)))
      : MAX_LISTED_FILES

    let summary: PendingSummary | null = null
    if (changeId !== 'default') {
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
      const summaries = parsePendingSummaries(changesResult.stdout).slice(0, MAX_PENDING_CHANGES)
      summary = summaries.find((item) => item.id === changeId) ?? null
      if (!summary) {
        throw pluginError('invalid_params', `Pending changelist ${changeId} was not found.`)
      }
    }

    const openedArgs = [
      '-F',
      '%depotFile%|%action%|%change%|%type%',
      'opened',
      '-c',
      changeId,
      '-m',
      String(fileLimit)
    ]
    if (depotPath) openedArgs.push(depotPath)
    const openedResult = await runner(openedArgs, { cwd: workspace.path })
    let opened: OpenedRecord[] = []
    if (openedResult.code === 0) {
      opened = parseOpenedRecords(openedResult.stdout)
    } else if (!looksLikeNoOpenFiles(`${openedResult.stderr}\n${openedResult.stdout}`)) {
      throw commandFailure(openedArgs, openedResult)
    }
    if (opened.length > fileLimit) opened = opened.slice(0, fileLimit)

    const localPaths = await resolveLocalPaths(
      runner,
      workspace.path,
      opened.map((record) => record.depotPath)
    )
    const files: PendingFile[] = opened
      .map((record) => {
        const localPath = localPaths.get(record.depotPath) ?? ''
        return {
          depotPath: record.depotPath,
          localPath,
          displayPath: workspaceRelative(workspace.path, localPath) || record.depotPath,
          action: record.action,
          fileType: record.fileType,
          isBinary: isBinaryFileType(record.fileType)
        }
      })
      .sort((left, right) => left.displayPath.localeCompare(right.displayPath))

    if (changeId === 'default') {
      return {
        id: 'default',
        description: 'Default changelist',
        user: info.user,
        client: info.client,
        date: '',
        files,
        isDefault: true
      }
    }

    return {
      ...summary!,
      files,
      isDefault: false
    }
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
      const allocated = allocateOpenedRecords(opened, MAX_LISTED_FILES)
      opened = allocated.records
      truncated = truncated || allocated.truncated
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

  async getDiff(input: {
    workspaceId: string
    changeId: string
    fileLimit?: number
  }): Promise<PendingDiff> {
    const workspace = await this.resolveWorkspace(input.workspaceId)
    const change = await this.scanPendingChange(workspace, input.changeId, input.fileLimit)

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
    const change = await this.scanPendingChange(workspace, input.changeId, 1, input.depotPath)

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

  async deleteChange(input: {
    workspaceId: string
    changeId: string
  }): Promise<DeleteChangeResult> {
    const workspace = await this.resolveWorkspace(input.workspaceId)
    const snapshot = await this.scanWorkspace(workspace)
    const change = snapshot.changes.find((item) => item.id === input.changeId)
    if (!change) {
      throw pluginError('invalid_params', `Pending changelist ${input.changeId} was not found.`)
    }
    if (change.isDefault || change.id === 'default') {
      throw pluginError('invalid_params', 'The default changelist cannot be deleted.')
    }

    const runner = await this.runner()
    const output: string[] = []
    const openedArgs = ['-F', '%depotFile%', 'opened', '-c', change.id]
    const openedResult = await runner(openedArgs, {
      cwd: workspace.path,
      timeoutMs: 60000
    })
    const openedText = [openedResult.stdout, openedResult.stderr].filter(Boolean).join('\n')
    const openedFiles = normalizeNewlines(openedResult.stdout)
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.startsWith('//'))
    if (
      openedResult.code !== 0 &&
      openedFiles.length === 0 &&
      !looksLikeNoOpenFiles(openedText)
    ) {
      throw commandFailure(['opened', '-c', change.id], openedResult)
    }

    let movedCount = 0
    try {
      for (let offset = 0; offset < openedFiles.length; offset += 50) {
        const chunk = openedFiles.slice(offset, offset + 50)
        const reopenArgs = buildReopenToDefaultArgs(chunk)
        const reopen = await runner(reopenArgs, {
          cwd: workspace.path,
          timeoutMs: 60000
        })
        output.push(reopen.stdout, reopen.stderr)
        if (reopen.code !== 0) throw commandFailure(['reopen', '-c', 'default'], reopen)
        movedCount += chunk.length
      }
    } catch (error) {
      if (movedCount > 0) {
        throw pluginError(
          'action_failed',
          `Moved ${movedCount} files to the Default changelist before failure. CL ${change.id} was not deleted. ${error instanceof Error ? error.message : String(error)}`
        )
      }
      throw error
    }

    const deleteArgs = ['change', '-d', change.id]
    const deleted = await runner(deleteArgs, {
      cwd: workspace.path,
      timeoutMs: 60000
    })
    output.push(deleted.stdout, deleted.stderr)
    if (deleted.code !== 0) {
      if (movedCount > 0) {
        throw pluginError(
          'action_failed',
          `Moved ${movedCount} files to the Default changelist, but deleting CL ${change.id} failed. ${(deleted.stderr || deleted.stdout).trim()}`
        )
      }
      throw commandFailure(deleteArgs, deleted)
    }

    return {
      workspaceId: workspace.id,
      changeId: change.id,
      movedCount,
      output: output.filter((part) => part.trim()).join('\n').trim()
    }
  }

  async revertChange(input: {
    workspaceId: string
    changeId: string
  }): Promise<RevertChangeResult> {
    const workspace = await this.resolveWorkspace(input.workspaceId)
    const snapshot = await this.scanWorkspace(workspace)
    const change = snapshot.changes.find((item) => item.id === input.changeId)
    if (!change) {
      throw pluginError('invalid_params', `Pending changelist ${input.changeId} was not found.`)
    }
    const depotPaths = [...new Set(change.files.map((file) => file.depotPath))]
    if (depotPaths.length === 0) {
      throw pluginError('action_failed', `Pending changelist ${input.changeId} has no open files.`)
    }

    const runner = await this.runner()
    const output: string[] = []
    let revertedCount = 0
    try {
      for (let offset = 0; offset < depotPaths.length; offset += 50) {
        const chunk = depotPaths.slice(offset, offset + 50)
        const args = buildRevertArgs(change.id, chunk)
        const result = await runner(args, {
          cwd: workspace.path,
          timeoutMs: 60000
        })
        output.push(result.stdout, result.stderr)
        if (result.code !== 0) throw commandFailure(args.slice(0, 4), result)
        revertedCount += normalizeNewlines(result.stdout)
          .split('\n')
          .filter((line) => /^\/\/.+#\d+\s+-\s+/.test(line.trim())).length
      }
    } catch (error) {
      if (revertedCount > 0) {
        throw pluginError(
          'action_failed',
          `Reverted ${revertedCount} files before failure: ${error instanceof Error ? error.message : String(error)}`
        )
      }
      throw error
    }

    return {
      workspaceId: workspace.id,
      changeId: change.id,
      revertedCount,
      output: output.filter((part) => part.trim()).join('\n').trim()
    }
  }

  async revertFile(input: {
    workspaceId: string
    changeId: string
    depotPath: string
  }): Promise<RevertFileResult> {
    const workspace = await this.resolveWorkspace(input.workspaceId)
    const snapshot = await this.scanWorkspace(workspace)
    const change = snapshot.changes.find((item) => item.id === input.changeId)
    if (!change) {
      throw pluginError('invalid_params', `Pending changelist ${input.changeId} was not found.`)
    }
    if (change.files.length === 0) {
      throw pluginError('action_failed', `Pending changelist ${input.changeId} has no open files.`)
    }
    const runner = await this.runner()
    return revertPendingFileWithRunner(
      runner,
      workspace.path,
      workspace.id,
      change,
      input.depotPath
    )
  }

  async listMergeTargets(input: {
    workspaceId: string
    changeId: string
  }): Promise<MergeTargetsResult> {
    const workspace = await this.resolveWorkspace(input.workspaceId)
    const runner = await this.runner()
    const source = await readTaggedChange(runner, workspace.path, input.changeId)
    if (source.status !== 'submitted') {
      throw pluginError(
        'invalid_params',
        `Source changelist ${input.changeId} is ${source.status}, not submitted.`
      )
    }
    if (source.files.length === 0) {
      throw pluginError('invalid_params', `Source changelist ${input.changeId} has no affected files.`)
    }

    const depotRoot = `//${source.files[0].split('/')[2]}/...`
    const streamsResult = await runner(['-C', 'utf8', 'streams', depotRoot], {
      cwd: workspace.path,
      timeoutMs: 120000
    })
    if (streamsResult.code !== 0) throw commandFailure(['streams'], streamsResult)
    const streams = parseP4Streams(streamsResult.stdout)
    const sourceStream =
      streams
        .filter((stream) => source.files.every((file) => file.startsWith(`${stream.stream}/`)))
        .sort((left, right) => right.stream.length - left.stream.length)[0]?.stream ?? ''
    if (!sourceStream) {
      throw pluginError('action_failed', 'Unable to determine the source stream for this changelist.')
    }

    const identity = await readP4Identity(runner, workspace.path)
    const clientsResult = await runner(['-C', 'utf8', 'clients', '-u', identity.user], {
      cwd: workspace.path,
      timeoutMs: 120000
    })
    if (clientsResult.code !== 0) throw commandFailure(['clients', '-u', identity.user], clientsResult)

    const clients: MergeClient[] = []
    const clientStreams = new Map<string, string>()
    for (const client of parseP4ClientNames(clientsResult.stdout)) {
      try {
        const spec = await readClientSpec(runner, workspace.path, client)
        if (spec.stream) {
          clients.push({ client, root: spec.root })
          clientStreams.set(client, spec.stream)
        }
      } catch {
        // Skip clients that cannot be read from this machine.
      }
    }

    const targets: MergeTarget[] = streams
      .filter((stream) => stream.parent === sourceStream && stream.stream !== sourceStream)
      .map((stream) => ({
        stream: stream.stream,
        name: stream.name,
        type: stream.type,
        clients: clients.filter((client) => clientStreams.get(client.client) === stream.stream)
      }))

    return {
      sourceChangeId: input.changeId,
      sourceStream,
      description: source.description,
      sourceFiles: source.files,
      clients,
      targets
    }
  }

  async previewMerge(input: {
    workspaceId: string
    changeId: string
    targetStream: string
    targetClient: string
  }): Promise<MergePreviewResult> {
    const workspace = await this.resolveWorkspace(input.workspaceId)
    const runner = await this.runner()
    const inspection = await buildMergeInspection(
      runner,
      workspace.path,
      input.changeId,
      input.targetStream,
      input.targetClient
    )
    await assertTargetClean(runner, inspection)
    const preview = await previewMergeActions(runner, inspection)
    return {
      status: preview.status,
      sourceChangeId: input.changeId,
      sourceStream: inspection.sourceStream,
      targetStream: inspection.targetStream,
      targetClient: inspection.targetClient,
      description: inspection.source.description,
      sourceFiles: inspection.source.files,
      targetFiles: inspection.targetFiles,
      syncPreview: preview.syncPreview,
      mergePreview: preview.mergePreview
    }
  }

  async prepareMerge(input: {
    workspaceId: string
    changeId: string
    targetStream: string
    targetClient: string
  }): Promise<MergePrepareResult> {
    const workspace = await this.resolveWorkspace(input.workspaceId)
    const runner = await this.runner()
    const inspection = await buildMergeInspection(
      runner,
      workspace.path,
      input.changeId,
      input.targetStream,
      input.targetClient
    )
    await assertTargetClean(runner, inspection)
    const preview = await previewMergeActions(runner, inspection)
    if (preview.status === 'already_integrated') {
      return {
        status: 'already_integrated',
        sourceChangeId: input.changeId,
        pendingChangeId: null,
        targetStream: inspection.targetStream,
        targetClient: inspection.targetClient,
        description: inspection.source.description,
        files: inspection.targetFiles,
        merge: preview.mergePreview,
        resolve: '',
        diff: ''
      }
    }

    const identity = await readP4Identity(runner, inspection.targetRoot)
    const sync = await runner(
      [...mergeBaseArgs(inspection.targetClient), 'sync', ...inspection.targetFiles],
      { cwd: inspection.targetRoot, timeoutMs: 120000 }
    )
    if (sync.code !== 0) throw commandFailure(['sync'], sync)

    const pendingChangeId = await createPendingChange(
      runner,
      inspection.targetRoot,
      inspection.targetClient,
      identity.user,
      inspection.source.description
    )

    try {
      const merge = await runner(
        [
          ...mergeBaseArgs(inspection.targetClient),
          'merge',
          '-Af',
          '-S',
          inspection.targetStream,
          '-r',
          '-c',
          pendingChangeId,
          ...inspection.revisionSpecs
        ],
        { cwd: inspection.targetRoot, timeoutMs: 120000 }
      )
      if (merge.code !== 0) throw commandFailure(['merge'], merge)

      const resolve = await runner(
        [...mergeBaseArgs(inspection.targetClient), 'resolve', '-am', '-c', pendingChangeId],
        { cwd: inspection.targetRoot, timeoutMs: 120000 }
      )
      const resolveText = (resolve.stdout + resolve.stderr).trim()
      if (resolve.code !== 0 && !/No file\(s\) to resolve\./i.test(resolveText)) {
        throw commandFailure(['resolve', '-am'], resolve)
      }

      await assertNoUnresolved(runner, inspection, pendingChangeId)

      const opened = await runner(
        [...mergeBaseArgs(inspection.targetClient), 'opened', '-c', pendingChangeId],
        { cwd: inspection.targetRoot, timeoutMs: 120000 }
      )
      if (opened.code !== 0) throw commandFailure(['opened', '-c', pendingChangeId], opened)
      const openedFiles = parseOpenedDepotPaths(opened.stdout)
      if (!sameFileSet(inspection.targetFiles, openedFiles)) {
        throw pluginError(
          'action_failed',
          `Prepared changelist ${pendingChangeId} does not match the expected target files.`
        )
      }

      const pendingSpec = await readChangeSpec(
        runner,
        inspection.targetRoot,
        inspection.targetClient,
        pendingChangeId
      )
      const pendingStatus = parseP4SpecField(pendingSpec, 'Status')
      const pendingClient = parseP4SpecField(pendingSpec, 'Client')
      const pendingDescription = parseP4SpecBlock(pendingSpec, 'Description')
      if (
        pendingStatus !== 'pending' ||
        pendingClient !== inspection.targetClient ||
        pendingDescription !== inspection.source.description
      ) {
        throw pluginError(
          'action_failed',
          `Prepared changelist ${pendingChangeId} failed client, status, or description validation.`
        )
      }

      const diff = await runner(
        [...mergeBaseArgs(inspection.targetClient), 'diff', '-du', ...inspection.targetFiles],
        { cwd: inspection.targetRoot, timeoutMs: 120000 }
      )
      if (diff.code !== 0) throw commandFailure(['diff', '-du'], diff)

      return {
        status: 'prepared',
        sourceChangeId: input.changeId,
        pendingChangeId,
        targetStream: inspection.targetStream,
        targetClient: inspection.targetClient,
        description: pendingDescription,
        files: openedFiles,
        merge: (merge.stdout + merge.stderr).trim(),
        resolve: resolveText,
        diff: (diff.stdout + diff.stderr).trim()
      }
    } catch (error) {
      throw pluginError(
        'action_failed',
        `Preparation stopped. Pending changelist ${pendingChangeId} was left for inspection. ${errorText(error)}`
      )
    }
  }

  async submitMerge(input: {
    workspaceId: string
    changeId: string
    targetStream: string
    targetClient: string
    pendingChangeId: string
  }): Promise<MergeSubmitResult> {
    if (!/^\d+$/.test(input.pendingChangeId)) {
      throw pluginError('invalid_params', `Invalid pending changelist: ${input.pendingChangeId}`)
    }
    const workspace = await this.resolveWorkspace(input.workspaceId)
    const runner = await this.runner()
    const inspection = await buildMergeInspection(
      runner,
      workspace.path,
      input.changeId,
      input.targetStream,
      input.targetClient
    )

    const pendingSpec = await readChangeSpec(
      runner,
      inspection.targetRoot,
      inspection.targetClient,
      input.pendingChangeId
    )
    const pendingStatus = parseP4SpecField(pendingSpec, 'Status')
    const pendingClient = parseP4SpecField(pendingSpec, 'Client')
    const pendingDescription = parseP4SpecBlock(pendingSpec, 'Description')
    if (
      pendingStatus !== 'pending' ||
      pendingClient !== inspection.targetClient ||
      pendingDescription !== inspection.source.description
    ) {
      throw pluginError(
        'action_failed',
        `Pending changelist ${input.pendingChangeId} failed client, status, or description validation.`
      )
    }

    await assertNoUnresolved(runner, inspection, input.pendingChangeId)
    const opened = await runner(
      [...mergeBaseArgs(inspection.targetClient), 'opened', '-c', input.pendingChangeId],
      { cwd: inspection.targetRoot, timeoutMs: 120000 }
    )
    if (opened.code !== 0) throw commandFailure(['opened', '-c', input.pendingChangeId], opened)
    const openedFiles = parseOpenedDepotPaths(opened.stdout)
    if (!sameFileSet(inspection.targetFiles, openedFiles)) {
      throw pluginError(
        'action_failed',
        `Pending changelist ${input.pendingChangeId} does not match the expected target files.`
      )
    }

    const submit = await runner(
      [...mergeBaseArgs(inspection.targetClient), 'submit', '-c', input.pendingChangeId],
      { cwd: inspection.targetRoot, timeoutMs: 120000 }
    )
    if (submit.code !== 0) throw commandFailure(['submit', '-c', input.pendingChangeId], submit)
    const submittedChangeId = parseSubmittedChangeId(submit.stdout) ?? input.pendingChangeId
    const final = await readTaggedChange(runner, inspection.targetRoot, submittedChangeId)
    if (final.status !== 'submitted' || final.description !== inspection.source.description) {
      throw pluginError('action_failed', 'Submitted merge failed final description/status validation.')
    }
    if (!sameFileSet(inspection.targetFiles, final.files)) {
      throw pluginError('action_failed', 'Submitted merge file set does not match the preview.')
    }

    const verification = await previewMergeActions(runner, inspection)
    return {
      status: 'submitted',
      sourceChangeId: input.changeId,
      submittedChangeId,
      targetStream: inspection.targetStream,
      targetClient: inspection.targetClient,
      description: final.description,
      files: final.files,
      submit: (submit.stdout + submit.stderr).trim(),
      verification: verification.mergePreview
    }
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
      buildHistoryChangesArgs(limit),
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
    const describeArgs = buildHistoryDiffArgs(input.changeId)
    const describeResult = await runner(describeArgs, { cwd: workspace.path })
    if (describeResult.code !== 0) {
      throw commandFailure(['describe', '-du', input.changeId], describeResult)
    }

    const filesResult = await runner(
      ['-F', '%depotFile%|%action%', 'describe', '-s', input.changeId],
      { cwd: workspace.path }
    )
    const depotFiles: PendingFile[] =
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
    const localPaths = await resolveLocalPaths(
      runner,
      workspace.path,
      depotFiles.map((file) => file.depotPath)
    )
    const files = attachResolvedLocalPaths(depotFiles, localPaths)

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

  async listPendingResolves(input: {
    workspaceId: string
    changeId: string
  }): Promise<PendingResolvesResult> {
    const workspace = await this.resolveWorkspace(input.workspaceId)
    const runner = await this.runner()
    return collectPendingResolves(runner, workspace.path, workspace.id, input.changeId)
  }

  async resolvePendingFile(input: {
    workspaceId: string
    changeId: string
    depotPath: string
    strategy: PendingResolveStrategy
  }): Promise<ResolvePendingFileResult> {
    const workspace = await this.resolveWorkspace(input.workspaceId)
    const runner = await this.runner()
    return resolvePendingFileWithRunner(
      runner,
      workspace.path,
      workspace.id,
      input.changeId,
      input.depotPath,
      input.strategy
    )
  }

  async showInExplorer(input: {
    workspaceId: string
    localPath: string
  }): Promise<{ shown: true }> {
    const workspace = await this.resolveWorkspace(input.workspaceId)
    const requested = String(input.localPath || '').trim()
    if (!requested) {
      throw pluginError('invalid_params', 'No local path is available for this file.')
    }
    if (!isAbsolute(requested)) {
      throw pluginError('invalid_params', 'The file path must be absolute.')
    }

    const localPath = resolve(requested)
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
        'The local file does not exist. Unsynced or deleted files cannot be shown in Explorer.'
      )
    }

    try {
      await launchFileExplorer(localPath)
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error)
      throw pluginError('unavailable', `Unable to open File Explorer: ${detail}`)
    }
    return { shown: true }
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
    await assertNoPendingResolves(runner, workspace.path, input.changeId)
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

    const openedResult = await runner(
      ['-F', '%depotFile%|%change%', 'opened'],
      { cwd: workspace.path, timeoutMs: 60000 }
    )
    const openedByPath = new Map<string, string>()
    if (openedResult.code === 0) {
      for (const fields of parseP4Records(openedResult.stdout)) {
        if (fields.length >= 2 && fields[0]?.startsWith('//')) {
          openedByPath.set(fields[0], normalizeChangeId(fields[1]))
        }
      }
    }
    const summary = summarizeSyncOutput(
      [result.stdout, result.stderr].filter((part) => part.trim()).join('\n'),
      openedByPath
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
