import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { PendingChange } from './types'
import { assert, test } from 'orca/testing'
import {
  buildP4Environment,
  MAX_INITIAL_DIFF_FILES,
  buildHistoryChangesArgs,
  buildHistoryDiffArgs,
  buildFileExplorerLaunch,
  attachResolvedLocalPaths,
  buildRevertArgs,
  buildReopenToDefaultArgs,
  revertPendingFileWithRunner,
  buildUnifiedDiff,
  buildFileDiff,
  createExecP4Runner,
  chooseSuggestedChange,
  isBinaryFileType,
  replaceSubmitDescription,
  assertNoPendingResolves,
  collectPendingResolves,
  resolvePendingFileWithRunner,
  summarizeSyncOutput,
  normalizeChangeId,
  allocateOpenedRecords,
  parseDescribeDescription,
  parseDescribeDiffSections,
  parseHistorySummaries,
  parseOpenedRecords,
  parseP4ClientNames,
  parseP4SpecBlock,
  parseP4SpecField,
  parseP4Streams,
  parseTaggedMergeChange,
  parsePendingSummaries,
  parsePendingResolveTargets,
  parseResolvePreviewDetails,
  parseSubmittedChangeId,
  parseUnifiedDiffSections,
  type P4Runner
} from './p4'

test('parses pending changelists and their descriptions', () => {
  const output = [
    'Change 3820172 on 2026/12/10 by sichengye@sichengye_sichengye_xgamenew *pending*',
    '',
    '\tSeasonTask business validation for seasonId and duplicate activities',
    '',
    'Change 3747533 on 2026/10/30 by sichengye@sichengye_sichengye_xgamenew *pending*',
    '',
    '\t补充活动子面板重复打开与 InfinityGrid 刷新分级的性能结论'
  ].join('\n')

  const changes = parsePendingSummaries(output)
  assert.equal(changes.length, 2)
  assert.equal(changes[0].id, '3820172')
  assert.equal(changes[0].user, 'sichengye')
  assert.equal(changes[0].client, 'sichengye_sichengye_xgamenew')
  assert.match(changes[0].description, /SeasonTask business validation/)
  assert.match(changes[1].description, /InfinityGrid/)
})

test('parses opened files and normalizes the default changelist', () => {
  const output = [
    '//paproj/trunk/Assets/Scripts/App/MainCity/Activity/Activity.SeasonTask.cs|edit|change 3820172|text',
    '//paproj/trunk/Assets/Scripts/MobaPlugin.meta|add|default change|text+mw'
  ].join('\n')

  const files = parseOpenedRecords(output)
  assert.equal(files.length, 2)
  assert.equal(normalizeChangeId(files[0].change), '3820172')
  assert.equal(normalizeChangeId(files[1].change), 'default')
  assert.equal(isBinaryFileType('binary'), true)
  assert.equal(isBinaryFileType('text+mw'), false)
})

test('splits the opened-file budget fairly across changelists', () => {
  const records = Array.from({ length: 2500 }, (_, index) => ({
    depotPath: '//depot/huge-' + String(index),
    change: 'change 3829173'
  }))
  for (let index = 0; index < 3; index += 1) {
    records.push({ depotPath: '//depot/small-a-' + String(index), change: 'change 3825931' })
  }
  for (let index = 0; index < 4; index += 1) {
    records.push({ depotPath: '//depot/small-b-' + String(index), change: 'change 3820901' })
  }
  records.push({ depotPath: '//depot/small-c', change: 'change 3829121' })
  records.push(
    { depotPath: '//depot/default-a', change: 'default change' },
    { depotPath: '//depot/default-b', change: 'default change' }
  )

  const result = allocateOpenedRecords(records, 2000)
  assert.equal(result.truncated, true)
  assert.equal(result.records.length, 2000)
  const countFor = (change: string) =>
    result.records.filter((record) => normalizeChangeId(record.change) === change).length
  assert.equal(countFor('3829173'), 1990)
  assert.equal(countFor('3825931'), 3)
  assert.equal(countFor('3820901'), 4)
  assert.equal(countFor('3829121'), 1)
  assert.equal(countFor('default'), 2)
})

test('prefers a remembered or non-empty changelist', () => {
  const changes = [
    { id: 'default', files: [] },
    { id: '3820172', files: [{ depotPath: '//depot/a' }] }
  ]

  assert.equal(chooseSuggestedChange(changes, 'default'), 'default')
  assert.equal(chooseSuggestedChange(changes, null), '3820172')
})

test('builds a unified diff for regular text changes', async () => {
  const change: PendingChange = {
    id: '3820172',
    description: 'SeasonTask validation',
    user: 'sichengye',
    client: 'client',
    date: '2026/12/10',
    isDefault: false,
    files: [
      {
        depotPath: '//depot/Activity.SeasonTask.cs',
        localPath: 'D:\\xgame_new\\Activity.SeasonTask.cs',
        displayPath: 'Activity.SeasonTask.cs',
        action: 'edit',
        fileType: 'text',
        isBinary: false
      }
    ]
  }

  const runner: P4Runner = async (args) => {
    assert.deepEqual(args, [
      'diff',
      '-du',
      '-dl',
      '-Od',
      '-m',
      '1',
      'D:\\xgame_new\\Activity.SeasonTask.cs'
    ])
    return {
      code: 0,
      stdout: '--- //depot/Activity.SeasonTask.cs\n+++ D:\\xgame_new\\Activity.SeasonTask.cs\n@@ -1 +1 @@\n-old\n+new\n',
      stderr: ''
    }
  }

  const result = await buildUnifiedDiff(runner, 'D:\\xgame_new', change)
  assert.equal(result.fileCount, 1)
  assert.equal(result.binaryFileCount, 0)
  assert.match(result.text, /\+new/)
})

test('builds file-explorer reveal commands for each platform', () => {
  assert.deepEqual(buildFileExplorerLaunch('win32', 'D:\\xgame_new\\a.cs'), {
    command: 'explorer.exe',
    args: ['/select,', 'D:\\xgame_new\\a.cs']
  })
  assert.deepEqual(buildFileExplorerLaunch('darwin', '/work/a.cs'), {
    command: 'open',
    args: ['-R', '/work/a.cs']
  })
  assert.deepEqual(buildFileExplorerLaunch('linux', '/work/a.cs'), {
    command: 'xdg-open',
    args: ['/work']
  })
})

test('forwards stdin to the p4 runner', async () => {
  const runner = createExecP4Runner(process.execPath)
  const result = await runner(
    ['-e', "process.stdin.setEncoding('utf8'); let value=''; process.stdin.on('data', chunk => value += chunk); process.stdin.on('end', () => process.stdout.write(value))"],
    { cwd: tmpdir(), input: 'merge-description' }
  )
  assert.equal(result.code, 0)
  assert.equal(result.stdout, 'merge-description')
})

test('builds one file diff on demand for lazy loading', async () => {
  const file = {
    depotPath: '//depot/Activity.SeasonTask.cs',
    localPath: 'D:\\xgame_new\\Activity.SeasonTask.cs',
    displayPath: 'Activity.SeasonTask.cs',
    action: 'edit',
    fileType: 'text',
    isBinary: false
  }

  const runner: P4Runner = async (args) => {
    assert.equal(args[0], 'diff')
    assert.equal(args.includes(file.localPath), true)
    return {
      code: 0,
      stdout: '--- //depot/Activity.SeasonTask.cs\n+++ D:\\xgame_new\\Activity.SeasonTask.cs\n@@ -1 +1 @@\n-old\n+new\n',
      stderr: ''
    }
  }

  const section = await buildFileDiff(runner, 'D:\\xgame_new', file)
  assert.equal(section.depotPath, file.depotPath)
  assert.equal(section.displayPath, file.displayPath)
  assert.equal(section.truncated, false)
  assert.match(section.text, /\+new/)
})

test('lazy-loads diff sections after the initial pending batch', async () => {
  const files = Array.from({ length: MAX_INITIAL_DIFF_FILES + 5 }, (_, index) => ({
    depotPath: '//depot/file-' + String(index) + '.cs',
    localPath: 'D:\\xgame_new\\file-' + String(index) + '.cs',
    displayPath: 'file-' + String(index) + '.cs',
    action: 'edit',
    fileType: 'text',
    isBinary: false
  }))
  const change: PendingChange = {
    id: '3820172',
    description: 'Lazy diff validation',
    user: 'sichengye',
    client: 'client',
    date: '2026/12/17',
    isDefault: false,
    files
  }
  let diffCalls = 0
  const runner: P4Runner = async (args) => {
    if (args[0] === 'diff') {
      diffCalls += 1
      return {
        code: 0,
        stdout:
          '--- //depot/file-0.cs\n+++ D:\\xgame_new\\file-0.cs\n@@ -1 +1 @@\n-old\n+new\n',
        stderr: ''
      }
    }
    throw new Error('unexpected p4 args: ' + args.join(' '))
  }

  const result = await buildUnifiedDiff(runner, 'D:\\xgame_new', change)
  assert.equal(diffCalls, 1)
  assert.equal(result.fileCount, files.length)
  assert.equal(result.sections.length, files.length)
  assert.equal(result.truncated, true)
  assert.equal(result.sections[MAX_INITIAL_DIFF_FILES - 1].truncated, false)
  assert.equal(result.sections[MAX_INITIAL_DIFF_FILES].truncated, true)
  assert.equal(result.sections[MAX_INITIAL_DIFF_FILES].text, '')
})

test('ignores line-ending-only noise in submitted history diffs', () => {
  assert.deepEqual(buildHistoryDiffArgs('3839787'), [
    'describe',
    '-du',
    '-dl',
    '-m',
    '200',
    '3839787'
  ])
})

test('parses submitted changelist numbers', () => {
  assert.equal(parseSubmittedChangeId('Change 3820321 submitted.'), '3820321')
  assert.equal(
    parseSubmittedChangeId('Change 3820321 renamed change 3820322 and submitted.'),
    '3820322'
  )
  assert.equal(parseSubmittedChangeId('nothing submitted'), null)
})
test('parses merge targets and tagged submitted changes', () => {
  const change = parseTaggedMergeChange(
    JSON.stringify({
      action0: 'edit',
      change: '3821517',
      client: 'client-a',
      depotFile0: '//paproj/trunk/a.cs',
      desc: 'merge me',
      status: 'submitted',
      user: 'alice'
    })
  )
  assert.equal(change.changeId, '3821517')
  assert.equal(change.status, 'submitted')
  assert.deepEqual(change.files, ['//paproj/trunk/a.cs'])

  const streams = parseP4Streams(
    "Stream //paproj/dev development //paproj/trunk 'dev'\n" +
      "Stream //paproj/release development //paproj/trunk 'release'"
  )
  assert.equal(streams.length, 2)
  assert.equal(streams[1].parent, '//paproj/trunk')

  const clients = parseP4ClientNames(
    "Client release-client 2026/12/11 root D:\\xgame_release 'merge target'"
  )
  assert.deepEqual(clients, ['release-client'])

  const spec = [
    'Client:\trelease-client',
    '',
    'Status:\tpending',
    '',
    'Description:',
    '\tmerge me',
    '\tsecond line',
    ''
  ].join('\n')
  assert.equal(parseP4SpecField(spec, 'Client'), 'release-client')
  assert.equal(parseP4SpecBlock(spec, 'Description'), 'merge me\nsecond line')
})

test('builds reopen args that move open files to the default changelist', () => {
  assert.deepEqual(buildReopenToDefaultArgs(['//depot/a.cs', '//depot/b.cs']), [
    'reopen',
    '-c',
    'default',
    '//depot/a.cs',
    '//depot/b.cs'
  ])
})

test('builds a safe revert command scoped to the selected changelist', () => {
  assert.deepEqual(
    buildRevertArgs('change 3821073', ['//depot/a.cs', '//depot/b.cs']),
    ['revert', '-w', '-c', '3821073', '//depot/a.cs', '//depot/b.cs']
  )
  assert.deepEqual(buildRevertArgs('default', ['//depot/a.cs']), [
    'revert',
    '-w',
    '-c',
    'default',
    '//depot/a.cs'
  ])
})

test('reverts exactly one validated file from a pending changelist', async () => {
  const change: PendingChange = {
    id: '3820172',
    description: 'Single-file revert validation',
    user: 'sichengye',
    client: 'client',
    date: '2026/12/16',
    isDefault: false,
    files: [
      {
        depotPath: '//depot/a.cs',
        localPath: 'D:\\xgame_new\\a.cs',
        displayPath: 'a.cs',
        action: 'edit',
        fileType: 'text',
        isBinary: false
      },
      {
        depotPath: '//depot/b.cs',
        localPath: 'D:\\xgame_new\\b.cs',
        displayPath: 'b.cs',
        action: 'edit',
        fileType: 'text',
        isBinary: false
      }
    ]
  }
  const calls: string[][] = []
  const runner: P4Runner = async (args) => {
    calls.push([...args])
    return { code: 0, stdout: '//depot/a.cs#2 - was edit, reverted\n', stderr: '' }
  }

  const result = await revertPendingFileWithRunner(
    runner,
    'D:\\xgame_new',
    'workspace-xgame',
    change,
    '//depot/a.cs#2'
  )
  assert.deepEqual(calls, [['revert', '-w', '-c', '3820172', '//depot/a.cs']])
  assert.equal(result.workspaceId, 'workspace-xgame')
  assert.equal(result.changeId, '3820172')
  assert.equal(result.depotPath, '//depot/a.cs')
  assert.equal(result.revertedCount, 1)

  let code = ''
  try {
    await revertPendingFileWithRunner(
      runner,
      'D:\\xgame_new',
      'workspace-xgame',
      change,
      '//depot/not-in-cl.cs'
    )
  } catch (error) {
    const value = (error as { code?: unknown } | null)?.code
    code = typeof value === 'string' ? value : ''
  }
  assert.equal(code, 'invalid_params')
  assert.equal(calls.length, 1)
})

test('parses pending resolve targets and P4 merge summary details', () => {
  const targets = parsePendingResolveTargets(
    [
      'D:\\xgame_new\\Assets\\Document\\AllLanguage.csv - merging //paproj/trunk/Assets/Document/AllLanguage.csv#1951',
      'D:\\xgame_new\\Assets\\Other.cs - copy from //paproj/trunk/Assets/Other.cs#7'
    ].join('\n')
  )
  assert.equal(targets.length, 2)
  assert.equal(targets[0].resolveAction, 'merging')
  assert.equal(targets[0].sourcePath, '//paproj/trunk/Assets/Document/AllLanguage.csv')
  assert.equal(targets[0].sourceRevision, 1951)
  assert.equal(targets[1].resolveAction, 'copy from')
  assert.equal(targets[1].sourceRevision, 7)

  const details = parseResolvePreviewDetails(
    [
      'D:\\xgame_new\\Assets\\Document\\AllLanguage.csv - merging //paproj/trunk/Assets/Document/AllLanguage.csv#1951 using base //paproj/trunk/Assets/Document/AllLanguage.csv#1950',
      'Diff chunks: 1 yours + 2 theirs + 0 both + 1 conflicting',
      'Accept(a) Edit(e) Diff(e) Merge(m) Skip(s) Help(?) am: ... - resolve skipped.'
    ].join('\n')
  )
  assert.equal(details.basePath, '//paproj/trunk/Assets/Document/AllLanguage.csv')
  assert.equal(details.baseRevision, 1950)
  assert.equal(details.yoursChunks, 1)
  assert.equal(details.theirsChunks, 2)
  assert.equal(details.conflictingChunks, 1)
  assert.equal(details.hasChunkCounts, true)

  const binaryDetails = parseResolvePreviewDetails(
    [
      'D:\\xgame_new\\Assets\\UI\\Prefabs\\Chat\\ChatWindow.prefab - vs //paproj/trunk/Assets/UI/Prefabs/Chat/ChatWindow.prefab#12',
      'Non-text diff: 0 yours + 0 theirs + 0 both + 1 conflicting',
      'Accept (at/ay) Skip (s) Help (?) : ... - resolve skipped.'
    ].join('\n')
  )
  assert.equal(binaryDetails.baseRevision, null)
  assert.equal(binaryDetails.hasChunkCounts, true)
  assert.equal(binaryDetails.conflictingChunks, 1)
})

test('collects pending resolves with local and incoming diffs', async () => {
  const calls: string[][] = []
  const runner: P4Runner = async (args, options) => {
    calls.push([...args])
    if (args[0] === 'resolve' && args[1] === '-n') {
      return {
        code: 0,
        stdout:
          'D:\\xgame_new\\Assets\\Document\\AllLanguage.csv - merging //paproj/trunk/Assets/Document/AllLanguage.csv#1951\n',
        stderr: ''
      }
    }
    if (args[0] === '-F' && args[2] === 'opened') {
      assert.deepEqual(args, [
        '-F',
        '%depotFile%|%action%|%change%|%type%',
        'opened',
        '-c',
        '3823612'
      ])
      return {
        code: 0,
        stdout:
          '//paproj/trunk/Assets/Document/AllLanguage.csv|edit|Change 3823612|text\n',
        stderr: ''
      }
    }
    if (args[0] === '-F' && args[2] === 'where') {
      return {
        code: 0,
        stdout:
          '//paproj/trunk/Assets/Document/AllLanguage.csv|D:\\xgame_new\\Assets\\Document\\AllLanguage.csv\n',
        stderr: ''
      }
    }
    if (args[0] === 'resolve' && args[1] === '-o') {
      assert.equal(options.input, 's\ns\ns\n')
      return {
        code: 0,
        stdout: [
          'D:\\xgame_new\\Assets\\Document\\AllLanguage.csv - merging //paproj/trunk/Assets/Document/AllLanguage.csv#1951 using base //paproj/trunk/Assets/Document/AllLanguage.csv#1950',
          'Diff chunks: 1 yours + 1 theirs + 0 both + 0 conflicting',
          'Accept(a) Edit(e) Diff(d) Merge(m) Skip(s) Help(?) am: ... - resolve skipped.'
        ].join('\n'),
        stderr: ''
      }
    }
    if (args[0] === 'diff') {
      assert.deepEqual(args, ['diff', '-du', '//paproj/trunk/Assets/Document/AllLanguage.csv#1950'])
      return {
        code: 0,
        stdout: '--- //paproj/trunk/Assets/Document/AllLanguage.csv\n+++ D:\\xgame_new\\Assets\\Document\\AllLanguage.csv\n@@ -1 +1 @@\n-old\n+local\n',
        stderr: ''
      }
    }
    if (args[0] === 'diff2') {
      assert.deepEqual(args, [
        'diff2',
        '-du',
        '//paproj/trunk/Assets/Document/AllLanguage.csv#1950',
        '//paproj/trunk/Assets/Document/AllLanguage.csv#1951'
      ])
      return {
        code: 0,
        stdout: '==== //paproj/trunk/Assets/Document/AllLanguage.csv#1950 (text) - //paproj/trunk/Assets/Document/AllLanguage.csv#1951 (text) ==== content\n@@ -1 +1 @@\n-old\n+remote\n',
        stderr: ''
      }
    }
    throw new Error('unexpected p4 args: ' + args.join(' '))
  }

  const result = await collectPendingResolves(
    runner,
    'D:\\xgame_new',
    'workspace-xgame',
    '3823612'
  )
  assert.equal(result.clean, false)
  assert.equal(result.files.length, 1)
  const file = result.files[0]
  assert.equal(file.depotPath, '//paproj/trunk/Assets/Document/AllLanguage.csv')
  assert.equal(file.displayPath, 'Assets/Document/AllLanguage.csv')
  assert.equal(file.baseRevision, 1950)
  assert.equal(file.sourceRevision, 1951)
  assert.equal(file.conflictingChunks, 0)
  assert.equal(file.hasConflicts, false)
  assert.match(file.yoursDiff, /\+local/)
  assert.match(file.theirsDiff, /\+remote/)
  assert.equal(calls.length, 6)
})

test('blocks submit without silently auto-resolving pending merges', async () => {
  const calls: string[][] = []
  const runner: P4Runner = async (args) => {
    calls.push([...args])
    if (args[0] === 'resolve' && args[1] === '-n') {
      return {
        code: 0,
        stdout:
          'D:\\xgame_new\\Assets\\Document\\AllLanguage.csv - merging //paproj/trunk/Assets/Document/AllLanguage.csv#1951\n',
        stderr: ''
      }
    }
    throw new Error('unexpected p4 args: ' + args.join(' '))
  }

  let code = ''
  let message = ''
  try {
    await assertNoPendingResolves(runner, 'D:\\xgame_new', '3823612')
  } catch (error) {
    const codeValue = (error as { code?: unknown } | null)?.code
    code = typeof codeValue === 'string' ? codeValue : ''
    message = error instanceof Error ? error.message : String(error)
  }
  assert.equal(code, 'unresolved_merges')
  assert.match(message, /unresolved merge file/)
  assert.deepEqual(calls, [['resolve', '-n', '-c', '3823612']])
})

test('resolves a pending file with the selected strategy and reports remaining merges', async () => {
  const calls: string[][] = []
  const conflictRunner: P4Runner = async (args) => {
    calls.push([...args])
    if (args[0] === 'resolve' && args[1] === '-am') {
      return { code: 0, stdout: '... - resolve skipped.', stderr: '' }
    }
    if (args[0] === 'resolve' && args[1] === '-n') {
      return {
        code: 0,
        stdout:
          'D:\\xgame_new\\Assets\\Document\\AllLanguage.csv - merging //paproj/trunk/Assets/Document/AllLanguage.csv#1951\n',
        stderr: ''
      }
    }
    throw new Error('unexpected p4 args: ' + args.join(' '))
  }

  const skipped = await resolvePendingFileWithRunner(
    conflictRunner,
    'D:\\xgame_new',
    'workspace-xgame',
    '3823612',
    '//paproj/trunk/Assets/Document/AllLanguage.csv',
    'auto'
  )
  assert.equal(skipped.resolved, false)
  assert.equal(skipped.remainingCount, 1)
  assert.equal(skipped.clean, false)
  assert.deepEqual(calls[0], [
    'resolve',
    '-am',
    '-c',
    '3823612',
    '//paproj/trunk/Assets/Document/AllLanguage.csv'
  ])
  assert.deepEqual(calls[1], [
    'resolve',
    '-n',
    '-c',
    '3823612',
    '//paproj/trunk/Assets/Document/AllLanguage.csv'
  ])

  const cleanCalls: string[][] = []
  const cleanRunner: P4Runner = async (args) => {
    cleanCalls.push([...args])
    if (args[0] === 'resolve' && (args[1] === '-at' || args[1] === '-ay')) {
      return { code: 0, stdout: 'resolved', stderr: '' }
    }
    return { code: 0, stdout: 'No file(s) to resolve.\n', stderr: '' }
  }
  const accepted = await resolvePendingFileWithRunner(
    cleanRunner,
    'D:\\xgame_new',
    'workspace-xgame',
    '3823612',
    '//paproj/trunk/Assets/Document/AllLanguage.csv',
    'theirs'
  )
  assert.equal(accepted.resolved, true)
  assert.equal(accepted.clean, true)
  assert.equal(accepted.remainingCount, 0)
  assert.equal(cleanCalls[0][1], '-at')
})

test('lists history from all users in the current client view', () => {
  assert.deepEqual(buildHistoryChangesArgs(100), [
    'changes',
    '-s',
    'submitted',
    '-l',
    '-t',
    '-m',
    '101',
    '...'
  ])
})

test('parses submitted history summaries and descriptions', () => {
  const summaries = parseHistorySummaries(
    [
      'Change 3820351 on 2026/12/10 15:07:17 by user@client',
      '',
      '\tSubmitted history item',
      '',
      'Change 3820349 on 2026/12/10 by user@client',
      '',
      '\tAnother submitted item'
    ].join('\n')
  )
  assert.equal(summaries.length, 2)
  assert.equal(summaries[0].id, '3820351')
  assert.equal(summaries[0].date, '2026/12/10 15:07:17')
  assert.equal(summaries[0].description, 'Submitted history item')
  assert.equal(summaries[1].date, '2026/12/10')

  const described = parseDescribeDescription(
    [
      'Change 3820351 by user@client on 2026/12/10 15:07:17',
      '',
      '\tSubmitted history item',
      '',
      'Affected files ...',
      '',
      '... //depot/file.cs#2 edit'
    ].join('\n')
  )
  assert.equal(described, 'Submitted history item')
})
test('attaches absolute local paths to submitted history files', () => {
  const files = [
    {
      depotPath: '//depot/a.cs',
      localPath: '',
      displayPath: '//depot/a.cs',
      action: 'edit',
      fileType: '',
      isBinary: false
    },
    {
      depotPath: '//depot/unmapped.cs',
      localPath: '',
      displayPath: '//depot/unmapped.cs',
      action: 'delete',
      fileType: '',
      isBinary: false
    }
  ]
  const mapped = attachResolvedLocalPaths(
    files,
    new Map([['//depot/a.cs', 'D:\\xgame_new\\a.cs']])
  )
  assert.equal(mapped[0].localPath, 'D:\\xgame_new\\a.cs')
  assert.equal(mapped[1].localPath, '')
})

test('splits unified and describe output into per-file diff sections', () => {
  const unified = parseUnifiedDiffSections(
    [
      '--- //depot/a.cs',
      '+++ D:\\xgame_new\\a.cs',
      '@@ -1 +1 @@',
      '-old',
      '+new',
      '--- //depot/b.cs',
      '+++ D:\\xgame_new\\b.cs',
      '@@ -2 +2 @@',
      '-left',
      '+right'
    ].join('\n')
  )
  assert.equal(unified.length, 2)
  assert.equal(unified[0].headerPath, '//depot/a.cs')
  assert.match(unified[0].text, /\+new/)

  const described = parseDescribeDiffSections(
    [
      'Change 123 by user@client',
      '',
      '\tdescription',
      '',
      'Differences ...',
      '',
      '==== //depot/a.cs#2 (text) ====',
      '@@ -1 +1 @@',
      '-old',
      '+new',
      '==== //depot/logo.png#3 (binary) ====',
      '(... files differ ...)'
    ].join('\n')
  )
  assert.equal(described.length, 2)
  assert.equal(described[0].depotPath, '//depot/a.cs')
  assert.equal(described[1].fileType, 'binary')
})
test('builds a clean P4 environment and rewrites only the submit description', () => {
  const env = buildP4Environment('D:\\xgame_new', {
    P4CHARSET: 'utf8',
    P4DIFF: 'external-diff',
    P4DIFFUNICODE: 'external-diff'
  })
  assert.equal(env.PWD, 'D:\\xgame_new')
  assert.equal(env.P4DIFF, undefined)
  assert.equal(env.P4DIFFUNICODE, undefined)

  const spec = [
    'Change:\t3820480',
    '',
    'Description:',
    '\told description',
    '',
    'Files:',
    '\t//depot/a.cs\t# edit',
    '\t//depot/b.cs\t# add'
  ].join('\n')
  const rewritten = replaceSubmitDescription(spec, 'new line 1\nnew line 2')
  assert.match(rewritten, /\tnew line 1\n\tnew line 2/)
  assert.equal(rewritten.includes('old description'), false)
  assert.match(rewritten, /\t\/\/depot\/a\.cs\t# edit/)
  assert.match(rewritten, /\t\/\/depot\/b\.cs\t# add/)
})
test('detects a workspace p4config and preserves an explicit override', async () => {
  const root = await mkdtemp(join(tmpdir(), 'orca-p4-config-'))
  try {
    await writeFile(join(root, 'p4config.txt'), 'P4CLIENT=test-client\n', 'utf8')
    const nested = join(root, 'Assets')

    assert.equal(buildP4Environment(nested, {}).P4CONFIG, 'p4config.txt')
    assert.equal(
      buildP4Environment(nested, { P4CONFIG: 'custom.cfg' }).P4CONFIG,
      'custom.cfg'
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('summarizes safe sync output', () => {
  const summary = summarizeSyncOutput(
    [
      '//depot/a.cs#2 - updating D:\\a.cs',
      '//depot/b.cs#1 - added as D:\\b.cs',
      "//depot/c.cs#4 - can't update modified file D:\\c.cs",
      'Some non-file status'
    ].join('\n'),
    new Map([
      ['//depot/a.cs', 'default'],
      ['//depot/c.cs', '3821073']
    ])
  )
  assert.equal(summary.affectedCount, 2)
  assert.equal(summary.blockedCount, 1)
  assert.equal(summary.lines.length, 3)
  assert.equal(summary.items[2].depotPath, '//depot/c.cs')
  assert.equal(summary.items[2].localPath, 'D:\\c.cs')
  assert.equal(summary.items[2].blocked, true)
  assert.equal(summary.items[2].changeId, '3821073')
  assert.equal(summary.items[0].changeId, 'default')
  assert.equal(summary.items[1].changeId, null)
})