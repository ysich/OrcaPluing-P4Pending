import type { PendingDiff, PendingSnapshot } from './types'

const seasonTaskFile = {
  depotPath: '//paproj/trunk/Assets/Scripts/App/MainCity/Activity/Activity.SeasonTask.cs',
  localPath: 'D:\\xgame_new\\Assets\\Scripts\\App\\MainCity\\Activity\\Activity.SeasonTask.cs',
  displayPath: 'Assets/Scripts/App/MainCity/Activity/Activity.SeasonTask.cs',
  action: 'edit',
  fileType: 'text',
  isBinary: false
}

const wikiFile = {
  depotPath: '//paproj/trunk/xgame_wiki/systems/season-task/season-task-score-ui.md',
  localPath: 'D:\\xgame_new\\xgame_wiki\\systems\\season-task\\season-task-score-ui.md',
  displayPath: 'xgame_wiki/systems/season-task/season-task-score-ui.md',
  action: 'edit',
  fileType: 'text',
  isBinary: false
}

export const pendingSnapshotFixture: PendingSnapshot = {
  workspace: {
    id: 'workspace-xgame',
    name: 'xgame_new',
    path: 'D:\\xgame_new',
    branch: '//paproj/trunk'
  },
  client: 'sichengye_sichengye_xgamenew',
  user: 'sichengye',
  changes: [
    {
      id: '3820172',
      description: 'SeasonTask business validation for seasonId and duplicate activities',
      user: 'sichengye',
      client: 'sichengye_sichengye_xgamenew',
      date: '2026/12/10',
      files: [seasonTaskFile, wikiFile],
      isDefault: false
    },
    {
      id: '3747533',
      description: '补充活动子面板重复打开与 InfinityGrid 刷新分级的性能结论',
      user: 'sichengye',
      client: 'sichengye_sichengye_xgamenew',
      date: '2026/10/30',
      files: [],
      isDefault: false
    }
  ],
  suggestedChangeId: '3820172',
  fetchedAt: 1765340000000,
  truncated: false
}

export const pendingDiffFixture: PendingDiff = {
  changeId: '3820172',
  description: 'SeasonTask business validation for seasonId and duplicate activities',
  text: [
    '--- //paproj/trunk/Assets/Scripts/App/MainCity/Activity/Activity.SeasonTask.cs',
    '+++ D:\\xgame_new\\Assets\\Scripts\\App\\MainCity\\Activity\\Activity.SeasonTask.cs',
    '@@ -102,3 +102,8 @@',
    ' private readonly List<TaskData> _tasks = new List<TaskData>();',
    '+private bool _seasonMismatchLogged;',
    '+public uint ConfiguredSeasonId => m_CommonCfg?.iSeasonId ?? 0;',
    ' public IReadOnlyList<TaskData> Tasks => _tasks;'
  ].join('\n'),
  truncated: false,
  fileCount: 2,
  binaryFileCount: 0,
  files: [seasonTaskFile, wikiFile],
  sections: [
    {
      key: seasonTaskFile.depotPath,
      depotPath: seasonTaskFile.depotPath,
      displayPath: seasonTaskFile.displayPath,
      action: seasonTaskFile.action,
      fileType: seasonTaskFile.fileType,
      text: [
        '--- //paproj/trunk/Assets/Scripts/App/MainCity/Activity/Activity.SeasonTask.cs',
        '+++ Assets/Scripts/App/MainCity/Activity/Activity.SeasonTask.cs',
        '@@ -102,3 +102,5 @@',
        ' private readonly List<TaskData> _tasks = new List<TaskData>();',
        '+private bool _seasonMismatchLogged;',
        '+public uint ConfiguredSeasonId => m_CommonCfg?.iSeasonId ?? 0;'
      ].join('\n'),
      binary: false,
      truncated: false
    },
    {
      key: wikiFile.depotPath,
      depotPath: wikiFile.depotPath,
      displayPath: wikiFile.displayPath,
      action: wikiFile.action,
      fileType: wikiFile.fileType,
      text: [
        '--- ' + wikiFile.depotPath,
        '+++ ' + wikiFile.displayPath,
        '@@ -18,3 +18,5 @@',
        ' | 评分档位奖励领取 | `Cmd_Role_SeasonPointTake_CS/SC` |',
        '+',
        '+## 活动唯一性校验'
      ].join('\n'),
      binary: false,
      truncated: false
    }
  ]
}

export const emptyPendingSnapshotFixture: PendingSnapshot = {
  workspace: pendingSnapshotFixture.workspace,
  client: pendingSnapshotFixture.client,
  user: pendingSnapshotFixture.user,
  changes: [],
  suggestedChangeId: null,
  fetchedAt: pendingSnapshotFixture.fetchedAt,
  truncated: false
}
