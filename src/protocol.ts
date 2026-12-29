import type {
  GetLatestResult,
  HistoryDiff,
  MergePrepareResult,
  MergePreviewResult,
  MergeSubmitResult,
  MergeTargetsResult,
  HistorySnapshot,
  DeleteChangeResult,
  DiffSection,
  PendingDiff,
  PendingResolveStrategy,
  PendingResolvesResult,
  PendingSnapshot,
  ResolvePendingFileResult,
  RevertAndSyncResult,
  RevertChangeResult,
  RevertFileResult,
  WorkspaceListResult
} from './types'

export {}

declare module 'orca' {
  interface PluginPanelEvents {
    'p4.workspace.changed': {
      workspaceId: string
      displayName?: string
    }
  }

  interface PluginRequests {
    /** Lists local Orca workspaces available to the P4 viewer. */
    'p4.workspace.list': {
      input?: undefined
      output: WorkspaceListResult
    }
    /** Lists pending P4 changelists for the active or supplied Orca workspace. */
    'p4.pending.list': {
      input?: { workspaceId?: string }
      output: PendingSnapshot
    }
    /** Builds a unified diff for one pending changelist and remembers it for this workspace. */
    'p4.pending.diff': {
      input: { workspaceId: string; changeId: string; fileLimit?: number }
      output: PendingDiff
    }
    /** Loads one pending file diff on demand after the changelist preview is truncated. */
    'p4.pending.fileDiff': {
      input: { workspaceId: string; changeId: string; depotPath: string }
      output: DiffSection
    }
    /** Lists mergeable target streams and local clients for a submitted changelist. */
    'p4.merge.targets': {
      input: { workspaceId: string; changeId: string }
      output: MergeTargetsResult
    }
    /** Previews an exact-range P4 stream merge without changing the target. */
    'p4.merge.preview': {
      input: { workspaceId: string; changeId: string; targetStream: string; targetClient: string }
      output: MergePreviewResult
    }
    /** Prepares a pending target changelist and resolves safe merge actions. */
    'p4.merge.prepare': {
      input: { workspaceId: string; changeId: string; targetStream: string; targetClient: string }
      output: MergePrepareResult
    }
    /** Submits a prepared merge changelist after validation. */
    'p4.merge.submit': {
      input: {
        workspaceId: string
        changeId: string
        targetStream: string
        targetClient: string
        pendingChangeId: string
      }
      output: MergeSubmitResult
    }
    /** Reverts every opened file in one pending changelist. */
    'p4.pending.revert': {
      input: { workspaceId: string; changeId: string }
      output: RevertChangeResult
    }
    /** Reverts one opened file from a pending changelist without touching other files. */
    'p4.pending.revertFile': {
      input: { workspaceId: string; changeId: string; depotPath: string }
      output: RevertFileResult
    }
    /** Deletes an empty numbered pending changelist without touching workspace files. */
    'p4.pending.delete': {
      input: { workspaceId: string; changeId: string }
      output: DeleteChangeResult
    }
    /** Opens one pending file in the current Orca workspace. */
    'p4.file.open': {
      input: { workspaceId: string; depotPath: string }
      output: { opened: true }
    }
    /** Reveals one workspace file in the operating system's file manager. */
    'p4.file.showInExplorer': {
      input: { workspaceId: string; localPath: string }
      output: { shown: true }
    }
    /** Submits a numbered pending changelist with an edited description. */
    'p4.pending.submit': {
      input: { workspaceId: string; changeId: string; description: string }
      output: { changeId: string; submittedChangeId: string; output: string }
    }
    /** Lists unresolved merges for a pending changelist with both sides of each difference. */
    'p4.pending.resolves': {
      input: { workspaceId: string; changeId: string }
      output: PendingResolvesResult
    }
    /** Resolves one pending file by automatic merge, keeping yours, or accepting theirs. */
    'p4.pending.resolve': {
      input: {
        workspaceId: string
        changeId: string
        depotPath: string
        strategy: PendingResolveStrategy
      }
      output: ResolvePendingFileResult
    }
    /** Lists submitted changelists for the current P4 client/user. */
    'p4.history.list': {
      input?: { workspaceId?: string; limit?: number }
      output: HistorySnapshot
    }
    /** Reads the submitted change description, files and unified diff. */
    'p4.history.diff': {
      input: { workspaceId: string; changeId: string }
      output: HistoryDiff
    }
    /** Previews or performs a safe `p4 sync -s` for the workspace. */
    'p4.getLatest': {
      input: { workspaceId: string; dryRun: boolean }
      output: GetLatestResult
    }
    /** Reverts selected opened files and force-syncs them to the depot revision. */
    'p4.getLatest.revert': {
      input: { workspaceId: string; depotPaths: string[] }
      output: RevertAndSyncResult
    }
  }
}
