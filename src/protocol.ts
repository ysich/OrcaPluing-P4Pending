import type {
  GetLatestResult,
  HistoryDiff,
  HistorySnapshot,
  DiffSection,
  PendingDiff,
  PendingSnapshot,
  RevertAndSyncResult,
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
      input: { workspaceId: string; changeId: string }
      output: PendingDiff
    }
    /** Loads one pending file diff on demand after the changelist preview is truncated. */
    'p4.pending.fileDiff': {
      input: { workspaceId: string; changeId: string; depotPath: string }
      output: DiffSection
    }
    /** Opens one pending file in the current Orca workspace. */
    'p4.file.open': {
      input: { workspaceId: string; depotPath: string }
      output: { opened: true }
    }
    /** Submits a numbered pending changelist with an edited description. */
    'p4.pending.submit': {
      input: { workspaceId: string; changeId: string; description: string }
      output: { changeId: string; submittedChangeId: string; output: string }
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
