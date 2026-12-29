export type PendingFile = {
  depotPath: string
  localPath: string
  displayPath: string
  action: string
  fileType: string
  isBinary: boolean
}

export type PendingChange = {
  id: string
  description: string
  user: string
  client: string
  date: string
  files: PendingFile[]
  isDefault: boolean
}

export type PendingWorkspace = {
  id: string
  name: string
  path: string
  branch: string | null
}

export type WorkspaceListResult = {
  currentWorkspaceId: string | null
  workspaces: PendingWorkspace[]
}

export type PendingSnapshot = {
  workspace: PendingWorkspace
  client: string
  user: string
  changes: PendingChange[]
  suggestedChangeId: string | null
  fetchedAt: number
  truncated: boolean
}

export type DiffSection = {
  key: string
  depotPath: string
  displayPath: string
  action: string
  fileType: string
  text: string
  binary: boolean
  truncated: boolean
}

export type PendingDiff = {
  changeId: string
  description: string
  text: string
  truncated: boolean
  fileCount: number
  binaryFileCount: number
  files: PendingFile[]
  sections: DiffSection[]
}

export type PendingSubmitResult = {
  changeId: string
  submittedChangeId: string
  output: string
}

export type PendingResolveStrategy = 'auto' | 'yours' | 'theirs'

export type PendingResolveFile = {
  depotPath: string
  localPath: string
  displayPath: string
  action: string
  fileType: string
  binary: boolean
  resolveAction: string
  sourcePath: string | null
  sourceRevision: number | null
  basePath: string | null
  baseRevision: number | null
  yoursChunks: number
  theirsChunks: number
  bothChunks: number
  conflictingChunks: number
  hasConflicts: boolean
  hasChunkCounts: boolean
  yoursDiff: string
  theirsDiff: string
  diffTruncated: boolean
  note: string | null
}

export type PendingResolvesResult = {
  workspaceId: string
  changeId: string
  files: PendingResolveFile[]
  clean: boolean
  truncated: boolean
  fetchedAt: number
}

export type ResolvePendingFileResult = {
  workspaceId: string
  changeId: string
  depotPath: string
  strategy: PendingResolveStrategy
  resolved: boolean
  remainingCount: number
  clean: boolean
  output: string
}

export type DeleteChangeResult = {
  workspaceId: string
  changeId: string
  movedCount: number
  output: string
}

export type RevertChangeResult = {
  workspaceId: string
  changeId: string
  revertedCount: number
  output: string
}

export type RevertFileResult = {
  workspaceId: string
  changeId: string
  depotPath: string
  revertedCount: number
  output: string
}

export type GetLatestItem = {
  depotPath: string
  localPath: string
  action: string
  reason: string
  blocked: boolean
  line: string
  changeId: string | null
}

export type GetLatestResult = {
  workspaceId: string
  dryRun: boolean
  affectedCount: number
  blockedCount: number
  items: GetLatestItem[]
  lines: string[]
  truncated: boolean
  output: string
}

export type RevertAndSyncResult = {
  workspaceId: string
  revertedCount: number
  syncedCount: number
  output: string
}

export type HistoryChange = {
  id: string
  description: string
  user: string
  client: string
  date: string
}

export type HistorySnapshot = {
  workspace: PendingWorkspace
  client: string
  user: string
  changes: HistoryChange[]
  limit: number
  fetchedAt: number
  truncated: boolean
}

export type HistoryDiff = Omit<PendingDiff, 'files'> & {
  files: PendingFile[]
}

export type MergeClient = {
  client: string
  root: string
}

export type MergeTarget = {
  stream: string
  name: string
  type: string
  clients: MergeClient[]
}

export type MergeTargetsResult = {
  sourceChangeId: string
  sourceStream: string
  description: string
  sourceFiles: string[]
  clients: MergeClient[]
  targets: MergeTarget[]
}

export type MergePreviewResult = {
  status: 'ready' | 'already_integrated'
  sourceChangeId: string
  sourceStream: string
  targetStream: string
  targetClient: string
  description: string
  sourceFiles: string[]
  targetFiles: string[]
  syncPreview: string
  mergePreview: string
}

export type MergePrepareResult = {
  status: 'prepared' | 'already_integrated'
  sourceChangeId: string
  pendingChangeId: string | null
  targetStream: string
  targetClient: string
  description: string
  files: string[]
  merge: string
  resolve: string
  diff: string
}

export type MergeSubmitResult = {
  status: 'submitted'
  sourceChangeId: string
  submittedChangeId: string
  targetStream: string
  targetClient: string
  description: string
  files: string[]
  submit: string
  verification: string
}

export type P4Service = {
  listWorkspaces(): Promise<WorkspaceListResult>
  listPending(input?: { workspaceId?: string }): Promise<PendingSnapshot>
  getDiff(input: { workspaceId: string; changeId: string; fileLimit?: number }): Promise<PendingDiff>
  getFileDiff(input: { workspaceId: string; changeId: string; depotPath: string }): Promise<DiffSection>
  revertChange(input: { workspaceId: string; changeId: string }): Promise<RevertChangeResult>
  revertFile(input: {
    workspaceId: string
    changeId: string
    depotPath: string
  }): Promise<RevertFileResult>
  deleteChange(input: { workspaceId: string; changeId: string }): Promise<DeleteChangeResult>
  listMergeTargets(input: { workspaceId: string; changeId: string }): Promise<MergeTargetsResult>
  previewMerge(input: {
    workspaceId: string
    changeId: string
    targetStream: string
    targetClient: string
  }): Promise<MergePreviewResult>
  prepareMerge(input: {
    workspaceId: string
    changeId: string
    targetStream: string
    targetClient: string
  }): Promise<MergePrepareResult>
  submitMerge(input: {
    workspaceId: string
    changeId: string
    targetStream: string
    targetClient: string
    pendingChangeId: string
  }): Promise<MergeSubmitResult>
  listHistory(input?: { workspaceId?: string; limit?: number }): Promise<HistorySnapshot>
  getHistoryDiff(input: { workspaceId: string; changeId: string }): Promise<HistoryDiff>
  openFile(input: { workspaceId: string; depotPath: string }): Promise<{ opened: true }>
  showInExplorer(input: { workspaceId: string; localPath: string }): Promise<{ shown: true }>
  submitChange(input: {
    workspaceId: string
    changeId: string
    description: string
  }): Promise<PendingSubmitResult>
  listPendingResolves(input: {
    workspaceId: string
    changeId: string
  }): Promise<PendingResolvesResult>
  resolvePendingFile(input: {
    workspaceId: string
    changeId: string
    depotPath: string
    strategy: PendingResolveStrategy
  }): Promise<ResolvePendingFileResult>
  getLatest(input: { workspaceId: string; dryRun: boolean }): Promise<GetLatestResult>
  revertAndSync(input: { workspaceId: string; depotPaths: string[] }): Promise<RevertAndSyncResult>
}
