import { assert, mockHost, mountWorker, test } from 'orca/testing'
import type { OrcaWorkerApi } from 'orca/worker'
import { pendingDiffFixture, pendingSnapshotFixture } from './fixtures'
import { activateWith } from './worker'
import type { P4Service } from './types'

test('registers the list, diff, open-file and submit handlers', async () => {
  let openedPath = ''
  let submittedDescription = ''
  let revertedPaths: string[] = []
  const service: P4Service = {
    listWorkspaces: async () => ({
      currentWorkspaceId: pendingSnapshotFixture.workspace.id,
      workspaces: [pendingSnapshotFixture.workspace]
    }),
    listPending: async () => pendingSnapshotFixture,
    getDiff: async ({ changeId }) => ({ ...pendingDiffFixture, changeId }),
    getFileDiff: async ({ depotPath }) => ({
      key: depotPath,
      depotPath,
      displayPath: depotPath,
      action: 'edit',
      fileType: 'text',
      text: '@@ -1 +1 @@\n-old\n+new',
      binary: false,
      truncated: false
    }),
    openFile: async ({ depotPath }) => {
      openedPath = depotPath
      return { opened: true }
    },
    submitChange: async ({ changeId, description }) => {
      submittedDescription = description
      return { changeId, submittedChangeId: changeId, output: 'Change 3820172 submitted.' }
    },
    listHistory: async () => ({
      workspace: pendingSnapshotFixture.workspace,
      client: pendingSnapshotFixture.client,
      user: pendingSnapshotFixture.user,
      changes: [
        {
          id: '3820351',
          description: 'Submitted history item',
          user: pendingSnapshotFixture.user,
          client: pendingSnapshotFixture.client,
          date: '2026/12/10'
        }
      ],
      limit: 100,
      fetchedAt: pendingSnapshotFixture.fetchedAt,
      truncated: false
    }),
    getHistoryDiff: async ({ changeId }) => ({
      ...pendingDiffFixture,
      changeId,
      description: 'Submitted history item',
      text: `Change ${changeId} submitted.`
    }),
    getLatest: async ({ workspaceId, dryRun }) => ({
      workspaceId,
      dryRun,
      affectedCount: 3,
      blockedCount: 1,
      items: [
        {
          depotPath: '//depot/b.cs',
          localPath: 'D:\\b.cs',
          action: 'blocked',
          reason: "can't update modified file D:\\b.cs",
          blocked: true,
          line: "//depot/b.cs#2 - can't update modified file D:\\b.cs"
        }
      ],
      lines: ['//depot/a.cs#2 - updating', "//depot/b.cs#2 - can't update modified file"],
      truncated: false,
      output: 'preview'
    }),
    revertAndSync: async ({ workspaceId, depotPaths }) => {
      revertedPaths = depotPaths
      return {
        workspaceId,
        revertedCount: depotPaths.length,
        syncedCount: depotPaths.length,
        output: 'reverted and synced'
      }
    }
  }

  const host = mockHost({
    capabilities: ['workspace:read', 'workspace:write', 'storage:own', 'settings:own']
  })
  const module = {
    default: (orca: OrcaWorkerApi) => activateWith(orca, service)
  }
  const worker = await mountWorker(module, { host })

  assert.equal(
    (await worker.request('p4.workspace.list')).currentWorkspaceId,
    'workspace-xgame'
  )
  assert.equal((await worker.request('p4.pending.list')).suggestedChangeId, '3820172')
  assert.equal(
    (await worker.request('p4.pending.diff', { workspaceId: 'workspace-xgame', changeId: '3820172' }))
      .changeId,
    '3820172'
  )
  assert.equal(
    (
      await worker.request('p4.pending.fileDiff', {
        workspaceId: 'workspace-xgame',
        changeId: '3820172',
        depotPath: '//paproj/trunk/Assets/Scripts/App/MainCity/Activity/Activity.SeasonTask.cs'
      })
    ).text,
    '@@ -1 +1 @@\n-old\n+new'
  )
  assert.deepEqual(
    await worker.request('p4.file.open', {
      workspaceId: 'workspace-xgame',
      depotPath: '//paproj/trunk/Assets/Scripts/App/MainCity/Activity/Activity.SeasonTask.cs'
    }),
    { opened: true }
  )
  assert.equal(
    openedPath,
    '//paproj/trunk/Assets/Scripts/App/MainCity/Activity/Activity.SeasonTask.cs'
  )
  assert.deepEqual(
    await worker.request('p4.pending.submit', {
      workspaceId: 'workspace-xgame',
      changeId: '3820172',
      description: 'SeasonTask validation submit'
    }),
    {
      changeId: '3820172',
      submittedChangeId: '3820172',
      output: 'Change 3820172 submitted.'
    }
  )
  assert.equal(submittedDescription, 'SeasonTask validation submit')
  assert.equal((await worker.request('p4.history.list')).changes[0].id, '3820351')
  assert.equal(
    (await worker.request('p4.history.diff', {
      workspaceId: 'workspace-xgame',
      changeId: '3820351'
    })).changeId,
    '3820351'
  )
  assert.equal(
    (await worker.request('p4.getLatest', {
      workspaceId: 'workspace-xgame',
      dryRun: true
    })).affectedCount,
    3
  )
  assert.deepEqual(
    await worker.request('p4.getLatest.revert', {
      workspaceId: 'workspace-xgame',
      depotPaths: ['//depot/b.cs']
    }),
    {
      workspaceId: 'workspace-xgame',
      revertedCount: 1,
      syncedCount: 1,
      output: 'reverted and synced'
    }
  )
  assert.deepEqual(revertedPaths, ['//depot/b.cs'])
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})
