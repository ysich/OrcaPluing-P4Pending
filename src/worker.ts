import type { OrcaWorkerApi } from 'orca/worker'
import { OrcaP4Service } from './p4'
import type { P4Service } from './types'
import './protocol'

export function activateWith(orca: OrcaWorkerApi, service: P4Service): void {
  orca.events.on('workspace.changed', ({ context }) => {
    const workspaceId = context?.workspaceId
    if (!workspaceId) return
    orca.panels.post('p4.workspace.changed', {
      workspaceId,
      displayName: context?.displayName
    })
  })
  orca.panels.handle('p4.workspace.list', async () => service.listWorkspaces())
  orca.panels.handle('p4.pending.list', async (input) => service.listPending(input))
  orca.panels.handle('p4.pending.diff', async (input) => service.getDiff(input))
  orca.panels.handle('p4.pending.fileDiff', async (input) => service.getFileDiff(input))
  orca.panels.handle('p4.merge.targets', async (input) => service.listMergeTargets(input))
  orca.panels.handle('p4.merge.preview', async (input) => service.previewMerge(input))
  orca.panels.handle('p4.merge.prepare', async (input) => service.prepareMerge(input))
  orca.panels.handle('p4.merge.submit', async (input) => service.submitMerge(input))
  orca.panels.handle('p4.pending.revert', async (input) => service.revertChange(input))
  orca.panels.handle('p4.pending.revertFile', async (input) => service.revertFile(input))
  orca.panels.handle('p4.pending.delete', async (input) => service.deleteChange(input))
  orca.panels.handle('p4.file.open', async (input) => service.openFile(input))
  orca.panels.handle('p4.file.showInExplorer', async (input) => service.showInExplorer(input))
  orca.panels.handle('p4.pending.submit', async (input) => service.submitChange(input))
  orca.panels.handle('p4.pending.resolves', async (input) => service.listPendingResolves(input))
  orca.panels.handle('p4.pending.resolve', async (input) => service.resolvePendingFile(input))
  orca.panels.handle('p4.history.list', async (input) => service.listHistory(input))
  orca.panels.handle('p4.history.diff', async (input) => service.getHistoryDiff(input))
  orca.panels.handle('p4.getLatest', async (input) => service.getLatest(input))
  orca.panels.handle('p4.getLatest.revert', async (input) => service.revertAndSync(input))
}

export default function activate(orca: OrcaWorkerApi): void {
  activateWith(orca, new OrcaP4Service(orca))
}
