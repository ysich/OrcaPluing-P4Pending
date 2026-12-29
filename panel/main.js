const elements = {
  workspaceMeta: document.getElementById('workspace-meta'),
  workspaceSelect: document.getElementById('workspace-select'),
  refreshButton: document.getElementById('refresh-button'),
  getLatestButton: document.getElementById('get-latest-button'),
  tabPending: document.getElementById('tab-pending'),
  tabHistory: document.getElementById('tab-history'),
  error: document.getElementById('error'),
  summary: document.getElementById('summary'),
  filter: document.getElementById('filter'),
  changes: document.getElementById('changes'),
  historyLoadMore: document.getElementById('history-load-more'),
  empty: document.getElementById('empty'),
  emptyTitle: document.getElementById('empty-title'),
  emptyDescription: document.getElementById('empty-description'),
  detail: document.getElementById('detail'),
  diffBadges: document.getElementById('diff-badges'),
  diffFileFilter: document.getElementById('diff-file-filter'),
  diffFileFilterEmpty: document.getElementById('diff-file-filter-empty'),
  diffDivider: document.getElementById('diff-divider'),
  diffDividerLabel: document.getElementById('diff-divider-label'),
  diff: document.getElementById('diff'),
  contextOpenFile: document.getElementById('context-open-file'),
  contextShowInExplorer: document.getElementById('context-show-in-explorer'),
  contextRevertFile: document.getElementById('context-revert-file'),
  detailHint: document.getElementById('detail-hint'),
  loading: document.getElementById('loading'),
  copyTip: document.getElementById('copy-tip'),
  contextMenu: document.getElementById('context-menu'),
  contextChangeLabel: document.getElementById('context-change-label'),
  contextMerge: document.getElementById('context-merge'),
  contextRevert: document.getElementById('context-revert'),
  contextDelete: document.getElementById('context-delete'),
  contextSubmit: document.getElementById('context-submit'),
  contextResolve: document.getElementById('context-resolve'),
  contextCopy: document.getElementById('context-copy'),
  contextCopyLine: document.getElementById('context-copy-line'),
  contextCopyLineNumber: document.getElementById('context-copy-line-number'),
  contextCopyFilePath: document.getElementById('context-copy-file-path'),
  contextCopyFileName: document.getElementById('context-copy-file-name'),
  submitModal: document.getElementById('submit-modal'),
  submitForm: document.getElementById('submit-form'),
  submitCl: document.getElementById('submit-cl'),
  submitFileCount: document.getElementById('submit-file-count'),
  submitDescription: document.getElementById('submit-description'),
  submitError: document.getElementById('submit-error'),
  submitCancel: document.getElementById('submit-cancel'),
  submitConfirm: document.getElementById('submit-confirm'),
  resolveModal: document.getElementById('resolve-modal'),
  resolveCl: document.getElementById('resolve-cl'),
  resolveCount: document.getElementById('resolve-count'),
  resolveConflictCount: document.getElementById('resolve-conflict-count'),
  resolveLoading: document.getElementById('resolve-loading'),
  resolveEmpty: document.getElementById('resolve-empty'),
  resolveFileList: document.getElementById('resolve-file-list'),
  resolveTruncated: document.getElementById('resolve-truncated'),
  resolveStatus: document.getElementById('resolve-status'),
  resolveError: document.getElementById('resolve-error'),
  resolveClose: document.getElementById('resolve-close'),
  resolveRefresh: document.getElementById('resolve-refresh'),
  resolveContinue: document.getElementById('resolve-continue'),
  resolveDone: document.getElementById('resolve-done'),
  resolveConfirmModal: document.getElementById('resolve-confirm-modal'),
  resolveConfirmPath: document.getElementById('resolve-confirm-path'),
  resolveConfirmCancel: document.getElementById('resolve-confirm-cancel'),
  resolveConfirmSubmit: document.getElementById('resolve-confirm-submit'),
  mergeModal: document.getElementById('merge-modal'),
  mergeSourceCl: document.getElementById('merge-source-cl'),
  mergeSourceStream: document.getElementById('merge-source-stream'),
  mergeDescription: document.getElementById('merge-description'),
  mergeTargetStream: document.getElementById('merge-target-stream'),
  mergeTargetClient: document.getElementById('merge-target-client'),
  mergeClientOptions: document.getElementById('merge-client-options'),
  mergeTargetHint: document.getElementById('merge-target-hint'),
  mergePreviewBlock: document.getElementById('merge-preview-block'),
  mergePreviewSummary: document.getElementById('merge-preview-summary'),
  mergeFileList: document.getElementById('merge-file-list'),
  mergePreviewOutput: document.getElementById('merge-preview-output'),
  mergeError: document.getElementById('merge-error'),
  mergeCancel: document.getElementById('merge-cancel'),
  mergePreviewButton: document.getElementById('merge-preview-button'),
  mergeConfirm: document.getElementById('merge-confirm'),
  revertModal: document.getElementById('revert-modal'),
  revertTitle: document.getElementById('revert-title'),
  revertWarning: document.getElementById('revert-warning'),
  revertCl: document.getElementById('revert-cl'),
  revertFileCount: document.getElementById('revert-file-count'),
  revertDescription: document.getElementById('revert-description'),
  revertFileList: document.getElementById('revert-file-list'),
  revertError: document.getElementById('revert-error'),
  revertCancel: document.getElementById('revert-cancel'),
  revertConfirm: document.getElementById('revert-confirm'),
  deleteModal: document.getElementById('delete-modal'),
  deleteCl: document.getElementById('delete-cl'),
  deleteWarning: document.getElementById('delete-warning'),
  deleteDescription: document.getElementById('delete-description'),
  deleteError: document.getElementById('delete-error'),
  deleteCancel: document.getElementById('delete-cancel'),
  deleteConfirm: document.getElementById('delete-confirm'),
  getLatestModal: document.getElementById('get-latest-modal'),
  getLatestWorkspace: document.getElementById('get-latest-workspace'),
  getLatestSummary: document.getElementById('get-latest-summary'),
  getLatestOutput: document.getElementById('get-latest-output'),
  getLatestBlocked: document.getElementById('get-latest-blocked'),
  getLatestSelectAll: document.getElementById('get-latest-select-all'),
  getLatestFileList: document.getElementById('get-latest-file-list'),
  getLatestSelectionCount: document.getElementById('get-latest-selection-count'),
  getLatestRevert: document.getElementById('get-latest-revert'),
  getLatestFinalConfirm: document.getElementById('get-latest-final-confirm'),
  getLatestFinalConfirmText: document.getElementById('get-latest-final-confirm-text'),
  getLatestFinalCancel: document.getElementById('get-latest-final-cancel'),
  getLatestFinalSubmit: document.getElementById('get-latest-final-submit'),
  getLatestError: document.getElementById('get-latest-error'),
  getLatestCancel: document.getElementById('get-latest-cancel'),
  getLatestConfirm: document.getElementById('get-latest-confirm'),
  toast: document.getElementById('toast')
}

const HISTORY_PAGE_SIZE = 100
const HISTORY_MAX = 500

let activeTab = 'pending'
let selectedWorkspaceId = null
let workspaceOptions = []

let pendingSnapshot = null
let pendingDiff = null
let pendingSelectedId = null
let pendingLoading = false
let pendingDiffLoading = false
let pendingError = null
let pendingFilter = ''
let pendingListRequestId = 0
let pendingDiffRequestId = 0
let pendingFileDiffStates = new Map()
let pendingFileDiffVersion = 0

let historySnapshot = null
let historyDiff = null
let historySelectedId = null
let historyLoading = false
let historyDiffLoading = false
let historyError = null
let historyFilter = ''
let historyLimit = HISTORY_PAGE_SIZE
let historyListRequestId = 0
let historyDiffRequestId = 0

let toastTimer = null
let copyTipTimer = null
let contextTarget = null
let diffFileFilter = ''
let diffFilterOwner = null
let selectedDiffLines = []
let diffSelectionAnchor = null
let submitTarget = null
let submitBusy = false
let resolveContext = null
let resolveData = null
let resolveLoading = false
let resolveBusy = false
let resolveDirty = false
let resolveRequestId = 0
let resolveExpanded = new Set()
let resolveActiveAction = null
let resolveStatusState = null
let resolveErrorState = null
let resolveConfirmFile = null
let mergeTarget = null
let mergeTargets = null
let mergePreviewResult = null
let mergeBusy = false
let revertTarget = null
let revertFileTarget = null
let revertBusy = false
let deleteTarget = null
let deleteBusy = false
let getLatestBusy = false
let getLatestSource = null
let getLatestBlockedItems = []
let getLatestSafeCount = 0
let getLatestPendingRevertPaths = []

function errorText(error) {
  if (!(error instanceof Error)) return String(error)
  return error.code ? `${error.message} (${error.code})` : error.message
}

function errorCode(error) {
  if (error && typeof error === 'object') {
    if (error.code === 'unresolved_merges') return 'unresolved_merges'
    if (error.data?.requestCode === 'unresolved_merges') return 'unresolved_merges'
  }
  return /unresolved_merges/.test(errorText(error)) ? 'unresolved_merges' : ''
}

function firstLine(value) {
  const line = String(value || '').split('\n').find((part) => part.trim())?.trim()
  return line || 'Changelist'
}

function resetPendingLazyDiffs() {
  pendingFileDiffVersion += 1
  pendingFileDiffStates = new Map()
}

function changeLabel(change) {
  return change.isDefault ? 'Default changelist' : `CL ${change.id}`
}

function createBadge(text, tone) {
  const badge = document.createElement('span')
  badge.className = `badge${tone ? ` ${tone}` : ''}`
  badge.textContent = text
  return badge
}

function activeSnapshot() {
  return activeTab === 'pending' ? pendingSnapshot : historySnapshot
}

function activeDiff() {
  return activeTab === 'pending' ? pendingDiff : historyDiff
}

function activeSelectedId() {
  return activeTab === 'pending' ? pendingSelectedId : historySelectedId
}

function activeLoading() {
  return activeTab === 'pending' ? pendingLoading : historyLoading
}

function activeDiffLoading() {
  return activeTab === 'pending' ? pendingDiffLoading : historyDiffLoading
}

function activeError() {
  return activeTab === 'pending' ? pendingError : historyError
}

function activeQuery() {
  return activeTab === 'pending' ? pendingFilter : historyFilter
}

function showToast(message) {
  elements.toast.textContent = message
  elements.toast.classList.add('show')
  if (toastTimer) window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    elements.toast.classList.remove('show')
  }, 1800)
}

function showCopyTip(message, x, y) {
  const tip = elements.copyTip
  tip.textContent = message
  tip.classList.add('show')

  const rect = tip.getBoundingClientRect()
  const left = Math.min(window.innerWidth - rect.width - 8, Math.max(8, x - 12))
  const top = Math.max(8, y - rect.height - 10)
  tip.style.left = `${left}px`
  tip.style.top = `${top}px`

  if (copyTipTimer) window.clearTimeout(copyTipTimer)
  copyTipTimer = window.setTimeout(() => {
    tip.classList.remove('show')
  }, 1500)
}

async function writeClipboard(value) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value)
      return
    }
  } catch {
    // Use the legacy path when the plugin frame blocks the Clipboard API.
  }

  const textarea = document.createElement('textarea')
  textarea.value = value
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.left = '-9999px'
  textarea.style.top = '0'
  document.body.appendChild(textarea)
  textarea.select()
  const copied = document.execCommand('copy')
  textarea.remove()
  if (!copied) throw new Error('Clipboard write was refused')
}

function hideContextMenu() {
  elements.contextMenu.hidden = true
  elements.contextMenu.classList.remove('modal-context-menu')
  contextTarget = null
}

function fileNameFromPath(path) {
  const value = String(path || '')
  return value.split(/[\\/]/).filter(Boolean).pop() || value
}

function positionContextMenu(event) {
  const rect = elements.contextMenu.getBoundingClientRect()
  const left = Math.min(window.innerWidth - rect.width - 8, Math.max(8, event.clientX))
  const top = Math.min(window.innerHeight - rect.height - 8, Math.max(8, event.clientY))
  elements.contextMenu.style.left = `${left}px`
  elements.contextMenu.style.top = `${top}px`
}

function showContextMenu(change, event, row, kind) {
  contextTarget = { change, row, kind }
  const suffix = kind === 'pending'
    ? `${change.files.length} 个文件`
    : 'History · 可 Merge'
  elements.contextChangeLabel.textContent = `${changeLabel(change)} · ${suffix}`
  elements.contextOpenFile.hidden = true
  elements.contextShowInExplorer.hidden = true
  elements.contextRevertFile.hidden = true
  elements.contextCopy.hidden = false
  elements.contextCopyLine.hidden = true
  elements.contextCopyLineNumber.hidden = true
  elements.contextCopyFilePath.hidden = true
  elements.contextCopyFileName.hidden = true
  elements.contextMenu.classList.remove('modal-context-menu')
  elements.contextSubmit.hidden = kind !== 'pending'
  elements.contextSubmit.disabled =
    kind !== 'pending' || change.isDefault || change.files.length === 0
  elements.contextSubmit.title = elements.contextSubmit.disabled
    ? 'Submit 只适用于非空 numbered pending changelist'
    : '编辑描述并提交该 changelist'
  elements.contextResolve.hidden = kind !== 'pending'
  elements.contextResolve.disabled = kind !== 'pending' || change.files.length === 0
  elements.contextResolve.title = elements.contextResolve.disabled
    ? 'Resolve merges 只适用于非空 pending changelist'
    : '查看待解决合并的双方差异并选择解决方式'
  elements.contextMerge.hidden = kind !== 'history'
  elements.contextMerge.disabled = kind !== 'history'
  elements.contextRevert.hidden = kind !== 'pending'
  elements.contextRevert.disabled = kind !== 'pending' || change.files.length === 0
  elements.contextDelete.hidden = kind !== 'pending'
  elements.contextDelete.disabled = kind !== 'pending' || change.isDefault
  elements.contextDelete.title = kind !== 'pending'
    ? ''
    : change.isDefault
      ? 'The default changelist cannot be deleted'
      : change.files.length > 0
        ? 'Move open files to Default and delete this CL'
        : 'Delete only the empty changelist record'
  elements.contextMenu.hidden = false
  positionContextMenu(event)
}

function diffCopyFilePath(section, file) {
  return String(file?.localPath || section?.localPath || '').trim()
}

function diffCopyFileName(section, file) {
  if (!section?.depotPath) return ''
  return fileNameFromPath(file?.displayPath || section.displayPath || section.depotPath || '')
}

function pendingChangeForDiff() {
  if (activeTab !== 'pending') return null
  const changeId = pendingDiff?.changeId || pendingSelectedId
  return pendingSnapshot?.changes.find((item) => item.id === changeId) ?? null
}

function diffRevertFile(section, file) {
  if (file) return file
  if (!section?.depotPath) return null
  return {
    depotPath: section.depotPath,
    displayPath: section.displayPath || section.depotPath,
    localPath: '',
    action: section.action || 'edit',
    fileType: section.fileType || '',
    isBinary: false
  }
}

function showDiffContextMenu(section, event) {
  const file = activeDiff()?.files.find((item) => item.depotPath === section.depotPath)
  const copyFilePath = diffCopyFilePath(section, file)
  const copyFileName = diffCopyFileName(section, file)
  const workspaceId = activeSnapshot()?.workspace?.id || ''
  const canShowInExplorer = Boolean(copyFilePath && workspaceId)
  const change = pendingChangeForDiff()
  const revertFile = activeTab === 'pending' ? diffRevertFile(section, file) : null
  const canOpen =
    activeTab === 'pending' &&
    Boolean(file?.localPath) &&
    !section.action.toLowerCase().includes('delete')
  const canRevertFile = activeTab === 'pending' && Boolean(change && revertFile)
  contextTarget = {
    kind: 'diff',
    section,
    file,
    change,
    revertFile,
    copyFilePath,
    copyFileName,
    workspaceId,
    localPath: canShowInExplorer ? copyFilePath : ''
  }
  elements.contextChangeLabel.textContent = section.displayPath || section.depotPath || 'Diff file'
  elements.contextSubmit.hidden = true
  elements.contextResolve.hidden = true
  elements.contextCopy.hidden = true
  elements.contextMerge.hidden = true
  elements.contextRevert.hidden = true
  elements.contextRevertFile.hidden = activeTab !== 'pending'
  elements.contextRevertFile.disabled = !canRevertFile
  elements.contextRevertFile.title = activeTab === 'pending' ? '仅放弃该文件的本地修改' : ''
  elements.contextCopyLine.hidden = true
  elements.contextDelete.hidden = true
  elements.contextCopyLineNumber.hidden = true
  elements.contextCopyFilePath.hidden = !copyFilePath
  elements.contextCopyFileName.hidden = !copyFileName
  elements.contextCopyFileName.disabled = !copyFileName
  elements.contextShowInExplorer.hidden = !canShowInExplorer
  elements.contextShowInExplorer.disabled = !canShowInExplorer
  elements.contextShowInExplorer.title = canShowInExplorer
    ? '在文件资源管理器中显示此文件'
    : '该文件没有本地路径'
  elements.contextMenu.classList.remove('modal-context-menu')
  elements.contextOpenFile.hidden = false
  elements.contextOpenFile.disabled = !canOpen
  elements.contextOpenFile.title = canOpen
    ? '在 Orca 中打开当前工作区文件'
    : activeTab === 'history'
      ? 'History 只读，不能打开历史版本'
      : '该文件没有可打开的本地路径'
  elements.contextMenu.hidden = false
  positionContextMenu(event)
}

function diffFileLabel(section) {
  const path = section.displayPath || section.depotPath || 'Diff file'
  return path.split(/[\\/]/).pop() || path
}

function compressDiffLineNumbers(numbers) {
  const values = [...new Set(numbers)].filter((value) => Number.isFinite(value)).sort((a, b) => a - b)
  if (values.length === 0) return ''
  const ranges = []
  let start = values[0]
  let end = values[0]
  for (let index = 1; index < values.length; index += 1) {
    const value = values[index]
    if (value === end + 1) {
      end = value
      continue
    }
    ranges.push(start === end ? String(start) : start + '-' + end)
    start = value
    end = value
  }
  ranges.push(start === end ? String(start) : start + '-' + end)
  return ranges.join(',')
}

function diffLineNumbers(rows) {
  return compressDiffLineNumbers(
    rows
      .map((row) => row.dataset.diffLineNumber)
      .filter(Boolean)
      .map((value) => Number(value))
      .filter((value) => Number.isFinite(value))
  )
}

function formatDiffLineReference(section, rows) {
  const numbers = diffLineNumbers(rows)
  return diffFileLabel(section) + (numbers ? ':' + numbers : '')
}

function clearDiffLineSelection() {
  for (const row of selectedDiffLines) row.classList.remove('diff-line-selected')
  selectedDiffLines = []
  diffSelectionAnchor = null
}

function showDiffLineContextMenu(section, file, rows, row, event) {
  const reference = formatDiffLineReference(section, rows)
  const copyFilePath = diffCopyFilePath(section, file)
  const copyFileName = diffCopyFileName(section, file)
  const workspaceId = activeSnapshot()?.workspace?.id || ''
  const canShowInExplorer = Boolean(copyFilePath && workspaceId)
  const change = pendingChangeForDiff()
  const revertFile = activeTab === 'pending' ? diffRevertFile(section, file) : null
  const canRevertFile = activeTab === 'pending' && Boolean(change && revertFile)
  contextTarget = {
    kind: 'diff-line',
    section,
    file,
    change,
    revertFile,
    row,
    rows,
    lineNumber: reference,
    copyFilePath,
    copyFileName,
    workspaceId,
    localPath: canShowInExplorer ? copyFilePath : ''
  }
  elements.contextChangeLabel.textContent = reference
  elements.contextSubmit.hidden = true
  elements.contextResolve.hidden = true
  elements.contextCopy.hidden = true
  elements.contextMerge.hidden = true
  elements.contextRevert.hidden = true
  elements.contextRevertFile.hidden = activeTab !== 'pending'
  elements.contextRevertFile.disabled = !canRevertFile
  elements.contextRevertFile.title = activeTab === 'pending' ? '仅放弃该文件的本地修改' : ''
  elements.contextCopyLine.hidden = false
  elements.contextDelete.hidden = true
  elements.contextCopyLineNumber.hidden = !diffLineNumbers(rows)
  elements.contextCopyFilePath.hidden = !copyFilePath
  elements.contextCopyFileName.hidden = !copyFileName
  elements.contextCopyFileName.disabled = !copyFileName
  elements.contextShowInExplorer.hidden = !canShowInExplorer
  elements.contextShowInExplorer.disabled = !canShowInExplorer
  elements.contextShowInExplorer.title = canShowInExplorer
    ? '在文件资源管理器中显示此文件'
    : '该文件没有本地路径'
  elements.contextMenu.classList.remove('modal-context-menu')
  elements.contextOpenFile.hidden = false
  const canOpen =
    activeTab === 'pending' &&
    Boolean(file?.localPath) &&
    !section.action.toLowerCase().includes('delete')
  elements.contextOpenFile.disabled = !canOpen
  elements.contextOpenFile.title = canOpen
    ? '在 Orca 中打开当前工作区文件'
    : activeTab === 'history'
      ? 'History 只读，不能打开历史版本'
      : '该文件没有可打开的本地路径'
  elements.contextMenu.hidden = false
  positionContextMenu(event)
}

function showResolveFileContextMenu(file, event) {
  const filePath = file.displayPath || file.depotPath || file.localPath || ''
  const fileName = fileNameFromPath(filePath)
  if (!fileName) return
  contextTarget = { kind: 'resolve-file', file, fileName }
  elements.contextChangeLabel.textContent = filePath || fileName
  elements.contextSubmit.hidden = true
  elements.contextResolve.hidden = true
  elements.contextMerge.hidden = true
  elements.contextRevert.hidden = true
  elements.contextDelete.hidden = true
  elements.contextOpenFile.hidden = true
  elements.contextShowInExplorer.hidden = true
  elements.contextRevertFile.hidden = true
  elements.contextCopy.hidden = true
  elements.contextCopyLine.hidden = true
  elements.contextCopyLineNumber.hidden = true
  elements.contextCopyFilePath.hidden = true
  elements.contextCopyFileName.hidden = false
  elements.contextCopyFileName.disabled = false
  elements.contextMenu.classList.add('modal-context-menu')
  elements.contextMenu.hidden = false
  positionContextMenu(event)
}

async function copyFileNameValue(fileName, event) {
  if (!fileName) return
  try {
    await writeClipboard(fileName)
    showCopyTip('✓ 已复制文件名：' + fileName, event.clientX, event.clientY)
  } catch (error) {
    showToast('复制失败：' + errorText(error))
  }
}

async function copyDiffFilePath(target, event) {
  if (!target.copyFilePath) return
  try {
    await writeClipboard(target.copyFilePath)
    showCopyTip('✓ 已复制文件路径', event.clientX, event.clientY)
  } catch (error) {
    showToast('复制失败：' + errorText(error))
  }
}

async function copyDiffLineValue(target, mode, event) {
  const value = mode === 'number'
    ? target.lineNumber
    : target.rows.map((row) => row.dataset.diffLineContent || '').join('\n')
  if (!value) return
  try {
    await writeClipboard(value)
    for (const row of target.rows) row.classList.add('copied')
    window.setTimeout(() => {
      for (const row of target.rows) row.classList.remove('copied')
    }, 1500)
    showCopyTip(
      mode === 'number' ? '✓ 已复制 ' + value : '✓ 已复制行内容',
      event.clientX,
      event.clientY
    )
  } catch (error) {
    showToast('复制失败：' + errorText(error))
  }
}

function showSubmitError(message) {
  elements.submitError.textContent = message
  elements.submitError.hidden = false
}

function openSubmitModal(change) {
  if (change.isDefault || change.files.length === 0) return
  submitTarget = change
  elements.submitCl.textContent = changeLabel(change)
  elements.submitFileCount.textContent = `${change.files.length} 个文件`
  elements.submitDescription.value = change.description
  elements.submitError.textContent = ''
  elements.submitError.hidden = true
  elements.submitConfirm.disabled = false
  elements.submitConfirm.textContent = '确认 Submit'
  elements.submitCancel.disabled = false
  elements.submitModal.hidden = false
  window.setTimeout(() => {
    elements.submitDescription.focus()
    elements.submitDescription.setSelectionRange(
      elements.submitDescription.value.length,
      elements.submitDescription.value.length
    )
  }, 0)
}

function closeSubmitModal() {
  if (submitBusy) return
  elements.submitModal.hidden = true
  submitTarget = null
}

function appendResolveEmptyMessage(container, message) {
  const node = document.createElement('div')
  node.className = 'resolve-diff-empty'
  node.textContent = message
  container.append(node)
}

function createResolveDiffPane(title, revisionLabel, diff, binary, emptyMessage) {
  const pane = document.createElement('div')
  pane.className = 'resolve-diff-pane'

  const heading = document.createElement('div')
  heading.className = 'resolve-diff-title'
  const titleNode = document.createElement('span')
  titleNode.textContent = title
  const revisionNode = document.createElement('span')
  revisionNode.textContent = revisionLabel
  heading.append(titleNode, revisionNode)
  pane.append(heading)

  if (binary) {
    appendResolveEmptyMessage(pane, '二进制文件，无法显示文本 diff。请选择保留本地修改或采用远端版本。')
    return pane
  }
  if (!diff) {
    appendResolveEmptyMessage(pane, emptyMessage)
    return pane
  }

  const content = document.createElement('div')
  content.className = 'diff-content resolve-diff-content'
  appendDiffLines(content, diff, '')
  pane.append(content)
  return pane
}

function resolveFileKey(file) {
  return file?.depotPath || file?.localPath || file?.displayPath || ''
}

function resolveChunkSummary(file) {
  if (!file.hasChunkCounts) {
    return file.binary ? '二进制文件：P4 未提供逐块文本统计。' : 'P4 未返回逐块冲突统计。'
  }
  return [
    '你的改动 ' + file.yoursChunks + ' 处',
    '远端改动 ' + file.theirsChunks + ' 处',
    '双方一致 ' + file.bothChunks + ' 处',
    '冲突 ' + file.conflictingChunks + ' 处'
  ].join(' · ')
}

function isResolvingFile(file, strategy) {
  return Boolean(
    resolveBusy &&
    resolveActiveAction &&
    resolveActiveAction.depotPath === file.depotPath &&
    resolveActiveAction.strategy === strategy
  )
}

function renderResolveFileCard(file) {
  const key = resolveFileKey(file)
  const card = document.createElement('details')
  card.className = 'resolve-file-card'
  card.dataset.depotPath = file.depotPath || ''
  card.open = resolveExpanded.has(key)
  card.addEventListener('toggle', () => {
    if (card.open) resolveExpanded.add(key)
    else resolveExpanded.delete(key)
  })

  const summary = document.createElement('summary')
  summary.className = 'resolve-file-summary'
  summary.addEventListener('contextmenu', (event) => {
    event.preventDefault()
    event.stopPropagation()
    showResolveFileContextMenu(file, event)
  })
  const summaryCopy = document.createElement('div')
  summaryCopy.className = 'resolve-file-summary-copy'
  const pathNode = document.createElement('span')
  pathNode.className = 'resolve-file-path'
  pathNode.textContent = file.displayPath || file.depotPath || file.localPath || 'Pending file'
  const subNode = document.createElement('span')
  subNode.className = 'resolve-file-sub'
  subNode.textContent = [
    file.resolveAction,
    file.action,
    file.fileType
  ].filter(Boolean).join(' · ') || 'pending resolve'
  summaryCopy.append(pathNode, subNode)

  const badges = document.createElement('span')
  badges.className = 'resolve-file-badges'
  if (file.hasConflicts) {
    badges.append(createBadge('冲突 ' + file.conflictingChunks, 'warning'))
  } else if (file.binary) {
    badges.append(createBadge('二进制', 'warning'))
  } else if (file.hasChunkCounts) {
    badges.append(createBadge('可自动合并'))
  } else {
    badges.append(createBadge('需选择', 'warning'))
  }
  if (file.diffTruncated) badges.append(createBadge('Diff 截断', 'warning'))
  summary.append(summaryCopy, badges)

  const body = document.createElement('div')
  body.className = 'resolve-file-body'

  const meta = document.createElement('div')
  meta.className = 'resolve-file-meta'
  const localChip = document.createElement('span')
  localChip.className = 'resolve-revision'
  localChip.textContent = '本地 ' + (file.action || 'edit')
  meta.append(localChip)
  const baseChip = document.createElement('span')
  baseChip.className = 'resolve-revision'
  baseChip.textContent = '基线 ' + (file.baseRevision === null ? '未知' : '#' + file.baseRevision)
  meta.append(baseChip)
  const remoteChip = document.createElement('span')
  remoteChip.className = 'resolve-revision'
  remoteChip.textContent = '远端 ' + (file.sourceRevision === null ? '未知' : '#' + file.sourceRevision)
  meta.append(remoteChip)
  if (file.sourcePath && file.sourcePath !== file.depotPath) {
    const sourceChip = document.createElement('span')
    sourceChip.className = 'resolve-revision'
    sourceChip.textContent = '来源 ' + file.sourcePath
    meta.append(sourceChip)
  }
  body.append(meta)

  const stats = document.createElement('div')
  stats.className = 'resolve-chunk-stats'
  stats.textContent = resolveChunkSummary(file)
  body.append(stats)

  if (file.hasConflicts) {
    const conflictNote = document.createElement('div')
    conflictNote.className = 'resolve-note warning'
    conflictNote.textContent = file.binary
      ? 'P4 报告 ' + file.conflictingChunks +
        ' 处二进制冲突：该文件无法做文本自动合并，请选择保留本地修改或采用远端版本。'
      : 'P4 检测到 ' + file.conflictingChunks +
        ' 处重叠冲突：同一区域本地和远端都做了修改，自动合并会跳过此文件。请对比下面两边内容后选择解决方式。'
    body.append(conflictNote)
  } else if (!file.binary && file.hasChunkCounts) {
    const mergeNote = document.createElement('div')
    mergeNote.className = 'resolve-note'
    mergeNote.textContent = '未检测到重叠冲突；自动合并通常会同时保留双方的修改。'
    body.append(mergeNote)
  }

  if (file.note) {
    const note = document.createElement('div')
    note.className = 'resolve-note warning'
    note.textContent = file.note
    body.append(note)
  }

  if (file.hasConflicts && !file.binary) {
    const manualNote = document.createElement('div')
    manualNote.className = 'resolve-note'
    manualNote.textContent =
      '需要保留双方内容时：先点击“打开本地文件”手动合并并保存，再回来点击“保留本地修改”，即可标记为已解决。'
    body.append(manualNote)
  }

  if (file.binary) {
    const binaryNote = document.createElement('div')
    binaryNote.className = 'resolve-note'
    binaryNote.textContent = '二进制文件没有可读取的文本 diff；请直接选择下方的解决方式。'
    body.append(binaryNote)
  } else {
    const diffs = document.createElement('div')
    diffs.className = 'resolve-diffs'
    const yoursRevision = file.baseRevision === null ? '本地' : '本地 vs #' + file.baseRevision
    const theirsRevision =
      file.sourceRevision === null
        ? '远端'
        : '#' + file.sourceRevision + ' vs ' + (file.baseRevision === null ? '?' : '#' + file.baseRevision)
    const yoursEmpty = file.baseRevision === null
      ? 'P4 未返回可用基线，无法展示这一侧 diff。'
      : '这一侧没有相对基线的文本差异。'
    const theirsEmpty =
      file.sourceRevision === null || file.baseRevision === null
        ? 'P4 未返回完整基线或来源版本，无法展示这一侧 diff。'
        : '这一侧没有相对基线的文本差异。'
    diffs.append(
      createResolveDiffPane('你的修改（本地相对基线）', yoursRevision, file.yoursDiff, false, yoursEmpty),
      createResolveDiffPane('远端修改（来源相对基线）', theirsRevision, file.theirsDiff, false, theirsEmpty)
    )
    body.append(diffs)
  }

  if (file.diffTruncated) {
    const truncated = document.createElement('div')
    truncated.className = 'hint'
    truncated.textContent = '差异较大，两侧 diff 各截断到 24,000 个字符。'
    body.append(truncated)
  }

  const actions = document.createElement('div')
  actions.className = 'resolve-file-actions'

  const openButton = document.createElement('button')
  openButton.type = 'button'
  openButton.className = 'modal-button'
  openButton.textContent = '打开本地文件'
  openButton.disabled = resolveBusy || !file.localPath || String(file.action || '').includes('delete')
  openButton.title = openButton.disabled
    ? '当前文件没有可打开的本地路径'
    : '在 Orca 中打开本地文件进行手动合并'
  openButton.addEventListener('click', () => void openResolveFile(file))
  actions.append(openButton)

  const autoButton = document.createElement('button')
  autoButton.type = 'button'
  autoButton.className = 'modal-button' + (file.hasConflicts ? '' : ' primary')
  autoButton.textContent = isResolvingFile(file, 'auto')
    ? '自动处理中…'
    : file.binary ? 'P4 自动处理' : '自动合并（保留双方）'
  autoButton.disabled = resolveBusy || file.hasConflicts
  autoButton.title = file.hasConflicts
    ? '存在重叠冲突，P4 自动合并会跳过此文件'
    : '由 P4 自动合并；如发现冲突不会覆盖文件'
  autoButton.setAttribute('aria-label', '自动解决 ' + (file.displayPath || file.depotPath))
  autoButton.addEventListener('click', () => void applyResolveStrategy(file, 'auto'))
  actions.append(autoButton)

  const yoursButton = document.createElement('button')
  yoursButton.type = 'button'
  yoursButton.className = 'modal-button'
  yoursButton.textContent = isResolvingFile(file, 'yours') ? '处理中…' : '保留本地修改'
  yoursButton.disabled = resolveBusy
  yoursButton.title = '保留当前工作区文件内容，并忽略此次远端合并'
  yoursButton.setAttribute('aria-label', '保留 ' + (file.displayPath || file.depotPath) + ' 的本地修改')
  yoursButton.addEventListener('click', () => void applyResolveStrategy(file, 'yours'))
  actions.append(yoursButton)

  const theirsButton = document.createElement('button')
  theirsButton.type = 'button'
  theirsButton.className = 'modal-button danger-outline'
  theirsButton.textContent = isResolvingFile(file, 'theirs') ? '处理中…' : '采用远端版本'
  theirsButton.disabled = resolveBusy
  theirsButton.title = '用远端版本覆盖当前工作区文件，本地修改会丢失'
  theirsButton.setAttribute('aria-label', '采用远端版本覆盖 ' + (file.displayPath || file.depotPath))
  theirsButton.addEventListener('click', () => openResolveConfirm(file))
  actions.append(theirsButton)

  body.append(actions)
  card.append(summary, body)
  return card
}

function renderResolveModal() {
  if (!resolveContext) return
  const files = Array.isArray(resolveData?.files) ? resolveData.files : []
  const clean = Boolean(resolveData?.clean)
  const conflictCount = files.filter((file) => file.hasConflicts).length

  elements.resolveCl.textContent = changeLabel(resolveContext.change)
  elements.resolveCount.textContent = resolveLoading
    ? '读取中…'
    : resolveErrorState && !resolveData
      ? '读取失败'
      : files.length + ' 个待解决文件'
  elements.resolveConflictCount.hidden = conflictCount === 0
  elements.resolveConflictCount.textContent = conflictCount + ' 个文件有冲突'

  elements.resolveLoading.hidden = !resolveLoading
  elements.resolveError.hidden = !resolveErrorState
  elements.resolveError.textContent = resolveErrorState || ''

  elements.resolveFileList.replaceChildren()
  if (!resolveLoading) {
    for (const file of files) elements.resolveFileList.append(renderResolveFileCard(file))
  }
  elements.resolveFileList.hidden = resolveLoading || files.length === 0

  const emptyVisible = !resolveLoading && !resolveErrorState && Boolean(resolveData) && files.length === 0
  elements.resolveEmpty.hidden = !emptyVisible
  if (emptyVisible) {
    elements.resolveEmpty.textContent = clean
      ? resolveContext.mode === 'submit'
        ? '所有待解决合并已处理完成，可以继续提交。'
        : '当前没有待解决的合并文件。'
      : '没有可显示的待解决文件。'
  }

  elements.resolveTruncated.hidden = !resolveData?.truncated
  if (resolveData?.truncated) {
    elements.resolveTruncated.textContent =
      '当前只显示前 ' + files.length + ' 个待解决文件；请处理完这一批后点击“重新检查”。'
  }

  let status = resolveErrorState ? null : resolveStatusState
  if (!status && !resolveLoading && !resolveErrorState && clean) {
    status = {
      tone: 'success',
      message: resolveContext.mode === 'submit'
        ? '所有待解决合并已处理完成，可以继续提交。'
        : '当前没有待解决的合并文件。'
    }
  }
  elements.resolveStatus.hidden = !status
  elements.resolveStatus.className = 'resolve-status callout' + (status?.tone ? ' ' + status.tone : '')
  elements.resolveStatus.textContent = status?.message || ''

  elements.resolveClose.disabled = resolveBusy
  elements.resolveRefresh.disabled = resolveLoading || resolveBusy
  elements.resolveRefresh.textContent = resolveLoading ? '检查中…' : '重新检查'
  elements.resolveContinue.hidden = resolveContext.mode !== 'submit'
  elements.resolveDone.hidden = resolveContext.mode !== 'manage'
  const ready = clean && !resolveLoading && !resolveBusy && !resolveErrorState
  elements.resolveContinue.disabled = !ready
  elements.resolveDone.disabled = !ready
}

async function loadResolveData(options = {}) {
  if (!resolveContext) return
  const context = resolveContext
  const requestId = resolveRequestId + 1
  resolveRequestId = requestId
  resolveLoading = true
  resolveErrorState = null
  if (!options.preserveStatus) resolveStatusState = null
  renderResolveModal()

  try {
    const answer = await orca.plugin.request(
      'p4.pending.resolves',
      { workspaceId: context.workspaceId, changeId: context.change.id },
      { timeoutMs: 180000 }
    )
    if (requestId !== resolveRequestId || resolveContext !== context) return
    resolveLoading = false
    resolveData = answer
    const availableKeys = new Set((answer.files || []).map(resolveFileKey))
    resolveExpanded = new Set(Array.from(resolveExpanded).filter((key) => availableKeys.has(key)))
    if ((answer.files || []).length > 0 && resolveExpanded.size === 0) {
      resolveExpanded.add(resolveFileKey(answer.files[0]))
    }
    renderResolveModal()
  } catch (error) {
    if (requestId !== resolveRequestId || resolveContext !== context) return
    resolveLoading = false
    resolveErrorState = errorText(error)
    renderResolveModal()
  }
}

function openResolveModal(change, mode, preloaded = null) {
  if (!pendingSnapshot?.workspace?.id || !change) return
  if (mode === 'submit' && (!submitTarget || submitTarget.id !== change.id)) return

  resolveContext = {
    change,
    mode,
    workspaceId: pendingSnapshot.workspace.id
  }
  resolveRequestId += 1
  resolveDirty = false
  resolveBusy = false
  resolveLoading = false
  resolveActiveAction = null
  resolveStatusState = null
  resolveErrorState = null
  resolveConfirmFile = null
  elements.resolveConfirmModal.hidden = true
  resolveExpanded = new Set()
  resolveData = preloaded && Array.isArray(preloaded.files) ? preloaded : null
  if (resolveData?.files?.length) resolveExpanded.add(resolveFileKey(resolveData.files[0]))

  elements.resolveModal.hidden = false
  if (resolveData) renderResolveModal()
  else void loadResolveData()

  window.setTimeout(() => {
    if (!elements.resolveModal.hidden) elements.resolveClose.focus()
  }, 0)
}

function dismissResolveModal(options = {}) {
  const shouldRefresh = Boolean(options.refresh && resolveDirty)
  hideContextMenu()
  resolveRequestId += 1
  elements.resolveModal.hidden = true
  elements.resolveConfirmModal.hidden = true
  resolveContext = null
  resolveData = null
  resolveLoading = false
  resolveBusy = false
  resolveDirty = false
  resolveExpanded = new Set()
  resolveActiveAction = null
  resolveStatusState = null
  resolveErrorState = null
  resolveConfirmFile = null
  if (shouldRefresh) void refreshPending()
}

function closeResolveModal() {
  if (resolveBusy) return
  if (!elements.resolveConfirmModal.hidden) return
  dismissResolveModal({ refresh: true })
}

function openResolveConfirm(file) {
  if (!resolveContext || resolveBusy) return
  resolveConfirmFile = file
  elements.resolveConfirmPath.textContent = file.localPath || file.displayPath || file.depotPath
  elements.resolveConfirmSubmit.disabled = false
  elements.resolveConfirmCancel.disabled = false
  elements.resolveConfirmModal.hidden = false
}

function hideResolveConfirm() {
  resolveConfirmFile = null
  elements.resolveConfirmModal.hidden = true
  elements.resolveConfirmSubmit.disabled = false
  elements.resolveConfirmCancel.disabled = false
}

async function openResolveFile(file) {
  if (!resolveContext) return
  resolveErrorState = null
  try {
    await orca.plugin.request(
      'p4.file.open',
      { workspaceId: resolveContext.workspaceId, depotPath: file.depotPath },
      { timeoutMs: 120000 }
    )
    showToast('已打开 ' + (file.displayPath || file.depotPath))
  } catch (error) {
    resolveErrorState = errorText(error)
    renderResolveModal()
  }
}

async function executeResolve(file, strategy) {
  if (!resolveContext || resolveBusy) return
  const context = resolveContext
  resolveBusy = true
  resolveActiveAction = { depotPath: file.depotPath, strategy }
  resolveErrorState = null
  resolveStatusState = null
  renderResolveModal()

  try {
    const answer = await orca.plugin.request(
      'p4.pending.resolve',
      {
        workspaceId: context.workspaceId,
        changeId: context.change.id,
        depotPath: file.depotPath,
        strategy
      },
      { timeoutMs: 180000 }
    )
    if (resolveContext !== context) return
    if (answer.resolved) {
      resolveDirty = true
      resolveStatusState = {
        tone: 'success',
        message: strategy === 'theirs'
          ? '已采用远端版本覆盖本地文件，并将该文件标记为已解决。'
          : strategy === 'yours'
            ? '已保留本地文件内容，并将该文件标记为已解决。'
            : '已完成自动合并（保留双方可安全合并的改动）。'
      }
    } else {
      resolveStatusState = {
        tone: 'warning',
        message: strategy === 'auto'
          ? 'P4 自动合并跳过了该文件：存在重叠冲突。请改选“保留本地修改”或“采用远端版本”；如需保留双方，请先打开本地文件手动合并。'
          : 'P4 仍将该文件报告为待解决，请点击“重新检查”确认当前状态。'
      }
    }
    resolveBusy = false
    resolveActiveAction = null
    await loadResolveData({ preserveStatus: true })
  } catch (error) {
    if (resolveContext !== context) return
    resolveBusy = false
    resolveActiveAction = null
    resolveErrorState = errorText(error)
    renderResolveModal()
  }
}

async function applyResolveStrategy(file, strategy) {
  if (!resolveContext || resolveBusy) return
  if (strategy === 'theirs') {
    openResolveConfirm(file)
    return
  }
  await executeResolve(file, strategy)
}

async function confirmResolveTheirs() {
  const file = resolveConfirmFile
  if (!file || resolveBusy) return
  hideResolveConfirm()
  await executeResolve(file, 'theirs')
}

async function continueAfterResolve() {
  if (!resolveContext || resolveContext.mode !== 'submit') return
  if (resolveLoading || resolveBusy || !resolveData?.clean) return
  const context = resolveContext
  dismissResolveModal({ refresh: false })
  if (submitTarget && submitTarget.id === context.change.id) {
    await submitCurrentChange({ skipResolveCheck: true })
  }
}

function completeResolveModal() {
  if (!resolveContext || resolveContext.mode !== 'manage') return
  if (resolveLoading || resolveBusy || !resolveData?.clean) return
  dismissResolveModal({ refresh: true })
  showToast('所有待解决合并已处理完成')
}

function showMergeError(message) {
  elements.mergeError.textContent = message
  elements.mergeError.hidden = false
}

function clearMergePreview() {
  mergePreviewResult = null
  elements.mergePreviewBlock.hidden = true
  elements.mergePreviewSummary.replaceChildren()
  elements.mergeFileList.replaceChildren()
  elements.mergePreviewOutput.textContent = ''
  elements.mergeConfirm.disabled = true
}

function selectedMergeTarget() {
  const stream = elements.mergeTargetStream.value
  const target = mergeTargets?.targets.find((item) => item.stream === stream) ?? null
  return { stream, target, client: elements.mergeTargetClient.value.trim() }
}

function updateMergeClientHint() {
  const selection = selectedMergeTarget()
  const clients = selection.target?.clients ?? []
  elements.mergeTargetHint.textContent = clients.length > 0
    ? 'Suggested clients: ' + clients.map((item) => item.client).join(', ')
    : 'No local client is mapped to this stream. Enter one manually.'
  elements.mergePreviewButton.disabled = mergeBusy || !selection.stream || !selection.client
}

function populateMergeTargets(result) {
  mergeTargets = result
  elements.mergeSourceStream.textContent = result.sourceStream
  elements.mergeDescription.textContent = result.description
  elements.mergeTargetStream.replaceChildren()
  elements.mergeClientOptions.replaceChildren()

  for (const client of result.clients ?? []) {
    const option = document.createElement('option')
    option.value = client.client
    option.label = client.root
    elements.mergeClientOptions.append(option)
  }

  for (const target of result.targets ?? []) {
    const option = document.createElement('option')
    option.value = target.stream
    option.textContent = target.name + ' — ' + target.stream
    elements.mergeTargetStream.append(option)
  }

  const firstTarget =
    result.targets?.find((target) => target.clients?.length > 0) ??
    result.targets?.[0] ??
    null
  elements.mergeTargetStream.value = firstTarget?.stream ?? ''
  elements.mergeTargetClient.value = firstTarget?.clients?.[0]?.client ?? ''
  updateMergeClientHint()
}

async function openMergeModal(change) {
  if (!change || activeTab !== 'history') return
  const source = activeSnapshot()
  if (!source?.workspace?.id) return

  mergeTarget = change
  mergeTargets = null
  mergePreviewResult = null
  mergeBusy = false
  elements.mergeSourceCl.textContent = changeLabel(change)
  elements.mergeSourceStream.textContent = 'Loading…'
  elements.mergeDescription.textContent = change.description || ''
  elements.mergeTargetStream.replaceChildren()
  elements.mergeTargetClient.value = ''
  elements.mergeClientOptions.replaceChildren()
  elements.mergeTargetHint.textContent = ''
  elements.mergeError.textContent = ''
  elements.mergeError.hidden = true
  elements.mergePreviewButton.disabled = true
  elements.mergeConfirm.disabled = true
  elements.mergeCancel.disabled = false
  elements.mergePreviewButton.textContent = 'Preview merge'
  elements.mergeConfirm.textContent = 'Merge & Submit'
  clearMergePreview()
  elements.mergeModal.hidden = false

  try {
    const result = await orca.plugin.request(
      'p4.merge.targets',
      { workspaceId: source.workspace.id, changeId: change.id },
      { timeoutMs: 120000 }
    )
    populateMergeTargets(result)
    if (!result.targets?.length) {
      showMergeError('No child stream targets were found for this changelist.')
    }
  } catch (error) {
    elements.mergeSourceStream.textContent = 'Unavailable'
    showMergeError(errorText(error))
  }
}

function closeMergeModal() {
  if (mergeBusy) return
  elements.mergeModal.hidden = true
  mergeTarget = null
  mergeTargets = null
  mergePreviewResult = null
}

function renderMergePreview(result) {
  mergePreviewResult = result
  elements.mergePreviewBlock.hidden = false
  elements.mergePreviewSummary.replaceChildren(
    createBadge(
      result.status === 'already_integrated' ? 'Already integrated' : 'Ready',
      result.status === 'already_integrated' ? '' : 'accent'
    ),
    createBadge(String(result.targetFiles.length) + ' files')
  )
  elements.mergeFileList.replaceChildren()
  for (const file of result.targetFiles) {
    const row = document.createElement('div')
    row.className = 'merge-file-row'
    row.textContent = file
    elements.mergeFileList.append(row)
  }
  elements.mergePreviewOutput.textContent = [result.syncPreview, result.mergePreview]
    .filter(Boolean)
    .join('\n\n')
  elements.mergeConfirm.disabled = result.status !== 'ready' || mergeBusy
}

async function previewSelectedMerge() {
  if (mergeBusy || !mergeTarget) return
  const source = activeSnapshot()
  const selection = selectedMergeTarget()
  if (!source?.workspace?.id) return
  if (!selection.stream || !selection.client) {
    showMergeError('Select a target branch and client.')
    return
  }

  mergeBusy = true
  mergePreviewResult = null
  elements.mergeError.hidden = true
  elements.mergePreviewButton.disabled = true
  elements.mergeConfirm.disabled = true
  elements.mergeCancel.disabled = true
  elements.mergePreviewButton.textContent = 'Previewing…'
  clearMergePreview()

  try {
    const result = await orca.plugin.request(
      'p4.merge.preview',
      {
        workspaceId: source.workspace.id,
        changeId: mergeTarget.id,
        targetStream: selection.stream,
        targetClient: selection.client
      },
      { timeoutMs: 120000 }
    )
    renderMergePreview(result)
  } catch (error) {
    showMergeError(errorText(error))
  } finally {
    mergeBusy = false
    elements.mergePreviewButton.textContent = 'Preview merge'
    elements.mergeCancel.disabled = false
    elements.mergePreviewButton.disabled = !selection.stream || !selection.client
    if (mergePreviewResult?.status === 'ready') elements.mergeConfirm.disabled = false
  }
}

async function commitSelectedMerge() {
  if (mergeBusy || !mergeTarget || mergePreviewResult?.status !== 'ready') return
  const source = activeSnapshot()
  const selection = selectedMergeTarget()
  if (!source?.workspace?.id || !selection.stream || !selection.client) return

  mergeBusy = true
  elements.mergeError.hidden = true
  elements.mergeCancel.disabled = true
  elements.mergePreviewButton.disabled = true
  elements.mergeConfirm.disabled = true
  elements.mergeConfirm.textContent = 'Preparing…'

  try {
    const prepared = await orca.plugin.request(
      'p4.merge.prepare',
      {
        workspaceId: source.workspace.id,
        changeId: mergeTarget.id,
        targetStream: selection.stream,
        targetClient: selection.client
      },
      { timeoutMs: 180000 }
    )

    if (prepared.status === 'already_integrated') {
      showToast('All revisions are already integrated.')
      elements.mergeModal.hidden = true
      await refreshHistory({ preserveSelection: false })
      return
    }
    if (!prepared.pendingChangeId) {
      throw new Error('Prepared merge did not return a pending changelist.')
    }

    elements.mergeConfirm.textContent = 'Submitting…'
    const submitted = await orca.plugin.request(
      'p4.merge.submit',
      {
        workspaceId: source.workspace.id,
        changeId: mergeTarget.id,
        targetStream: selection.stream,
        targetClient: selection.client,
        pendingChangeId: prepared.pendingChangeId
      },
      { timeoutMs: 180000 }
    )

    showToast('Merged CL ' + mergeTarget.id + ' to ' + selection.stream + ' as CL ' + submitted.submittedChangeId)
    elements.mergeModal.hidden = true
    mergeTarget = null
    mergeTargets = null
    mergePreviewResult = null
    await refreshHistory({ preserveSelection: false })
  } catch (error) {
    showMergeError(errorText(error))
  } finally {
    mergeBusy = false
    if (!elements.mergeModal.hidden) {
      elements.mergeCancel.disabled = false
      elements.mergePreviewButton.disabled = false
      elements.mergeConfirm.textContent = 'Merge & Submit'
      elements.mergeConfirm.disabled = mergePreviewResult?.status !== 'ready'
    }
  }
}

function openRevertModal(change, file = null) {
  if (activeTab !== 'pending' || !change || change.files.length === 0) return
  const fileMode = Boolean(file)
  const files = fileMode ? [file] : change.files
  revertTarget = change
  revertFileTarget = fileMode ? file : null
  revertBusy = false
  elements.revertTitle.textContent = fileMode ? 'Revert file' : 'Revert changelist'
  elements.revertWarning.textContent = fileMode
    ? 'This permanently discards local changes for this file and removes it from the changelist. Added files are deleted from the workspace. This cannot be undone.'
    : 'This permanently discards all local changes in this changelist. Added files are deleted from the workspace. This cannot be undone.'
  elements.revertCl.textContent = changeLabel(change)
  elements.revertFileCount.textContent = fileMode
    ? '1 file'
    : String(change.files.length) + ' files'
  elements.revertDescription.textContent = change.description || ''
  elements.revertFileList.replaceChildren()
  const previewFiles = files.slice(0, 100)
  for (const item of previewFiles) {
    const row = document.createElement('div')
    row.className = 'merge-file-row'
    row.textContent = item.displayPath || item.depotPath
    elements.revertFileList.append(row)
  }
  if (files.length > previewFiles.length) {
    const more = document.createElement('div')
    more.className = 'merge-file-row'
    more.textContent = '... and ' + String(files.length - previewFiles.length) + ' more files'
    elements.revertFileList.append(more)
  }
  elements.revertError.textContent = ''
  elements.revertError.hidden = true
  elements.revertCancel.disabled = false
  elements.revertConfirm.disabled = false
  elements.revertConfirm.textContent = fileMode
    ? 'Confirm Revert File'
    : 'Confirm Revert (' + String(change.files.length) + ')'
  elements.revertModal.hidden = false
}

function closeRevertModal() {
  if (revertBusy) return
  elements.revertModal.hidden = true
  revertTarget = null
  revertFileTarget = null
}

async function confirmRevertChange() {
  if (revertBusy || !revertTarget || !pendingSnapshot?.workspace?.id) return
  const target = revertTarget
  const fileTarget = revertFileTarget
  const workspaceId = pendingSnapshot.workspace.id
  revertBusy = true
  elements.revertError.hidden = true
  elements.revertCancel.disabled = true
  elements.revertConfirm.disabled = true
  elements.revertConfirm.textContent = 'Reverting...'

  try {
    let toastMessage = ''
    if (fileTarget) {
      await orca.plugin.request(
        'p4.pending.revertFile',
        {
          workspaceId,
          changeId: target.id,
          depotPath: fileTarget.depotPath
        },
        { timeoutMs: 60000 }
      )
      toastMessage =
        'Reverted ' +
        (fileNameFromPath(fileTarget.displayPath || fileTarget.depotPath) || fileTarget.depotPath) +
        ' from ' +
        changeLabel(target)
    } else {
      const answer = await orca.plugin.request(
        'p4.pending.revert',
        { workspaceId, changeId: target.id },
        { timeoutMs: 120000 }
      )
      toastMessage = 'Reverted ' + String(answer.revertedCount) + ' files from ' + changeLabel(target)
    }
    elements.revertModal.hidden = true
    revertTarget = null
    revertFileTarget = null
    showToast(toastMessage)
    pendingSnapshot = null
    pendingDiff = null
    pendingSelectedId = null
    resetPendingLazyDiffs()
    historySnapshot = null
    historyDiff = null
    historySelectedId = null
    await refreshActive()
  } catch (error) {
    elements.revertError.textContent = errorText(error)
    elements.revertError.hidden = false
  } finally {
    revertBusy = false
    if (!elements.revertModal.hidden) {
      elements.revertCancel.disabled = false
      elements.revertConfirm.disabled = false
      elements.revertConfirm.textContent = revertFileTarget
        ? 'Confirm Revert File'
        : revertTarget
          ? 'Confirm Revert (' + String(revertTarget.files.length) + ')'
          : 'Confirm Revert'
    }
  }
}

function openDeleteModal(change) {
  if (activeTab !== 'pending' || !change || change.isDefault) return
  deleteTarget = change
  deleteBusy = false
  elements.deleteCl.textContent = changeLabel(change) + ' · ' + change.files.length + ' files'
  elements.deleteWarning.textContent = change.files.length > 0
    ? '将删除该 CL 记录，并把其中的 ' + change.files.length + ' 个打开文件移到 Default changelist。工作区文件内容不会改变。此操作不可撤销。'
    : '仅删除这个空的 CL 记录，工作区文件不会改变。此操作不可撤销。'
  elements.deleteDescription.textContent = change.description || ''
  elements.deleteError.textContent = ''
  elements.deleteError.hidden = true
  elements.deleteCancel.disabled = false
  elements.deleteConfirm.disabled = false
  elements.deleteConfirm.textContent = 'Delete CL'
  elements.deleteModal.hidden = false
}

function closeDeleteModal() {
  if (deleteBusy) return
  elements.deleteModal.hidden = true
  deleteTarget = null
}

async function confirmDeleteChange() {
  if (deleteBusy || !deleteTarget || !pendingSnapshot?.workspace?.id) return
  const target = deleteTarget
  deleteBusy = true
  elements.deleteError.hidden = true
  elements.deleteCancel.disabled = true
  elements.deleteConfirm.disabled = true
  elements.deleteConfirm.textContent = 'Deleting...'

  try {
    const answer = await orca.plugin.request(
      'p4.pending.delete',
      { workspaceId: pendingSnapshot.workspace.id, changeId: target.id },
      { timeoutMs: 60000 }
    )
    elements.deleteModal.hidden = true
    deleteTarget = null
    showToast(
      answer.movedCount > 0
        ? 'Deleted ' + changeLabel(target) + '; moved ' + answer.movedCount + ' files to Default'
        : 'Deleted ' + changeLabel(target)
    )
    pendingSnapshot = null
    pendingDiff = null
    pendingSelectedId = null
    resetPendingLazyDiffs()
    historySnapshot = null
    historyDiff = null
    historySelectedId = null
    await refreshActive()
  } catch (error) {
    elements.deleteError.textContent = errorText(error)
    elements.deleteError.hidden = false
  } finally {
    deleteBusy = false
    if (!elements.deleteModal.hidden) {
      elements.deleteCancel.disabled = false
      elements.deleteConfirm.disabled = false
      elements.deleteConfirm.textContent = 'Delete CL'
    }
  }
}

function activeWorkspaceSource() {
  return activeSnapshot() ?? pendingSnapshot ?? historySnapshot
}

function workspaceOptionLabel(workspace) {
  return workspace.name || workspace.displayName || workspace.path || workspace.id
}

function selectWorkspaceOption(workspaceId) {
  if (!workspaceId) return
  const option = Array.from(elements.workspaceSelect.options).find(
    (item) => item.value === workspaceId
  )
  if (option) elements.workspaceSelect.value = workspaceId
}

function renderWorkspaceOptions(workspaces, preferredWorkspaceId) {
  workspaceOptions = (Array.isArray(workspaces) ? workspaces : []).filter(
    (workspace) =>
      workspace?.id &&
      workspace.path &&
      (!workspace.hostId || workspace.hostId === 'local')
  )
  elements.workspaceSelect.replaceChildren()

  for (const workspace of workspaceOptions) {
    const option = document.createElement('option')
    option.value = workspace.id
    option.textContent = workspaceOptionLabel(workspace)
    option.title = workspace.path
    elements.workspaceSelect.append(option)
  }

  const nextId =
    workspaceOptions.find((workspace) => workspace.id === preferredWorkspaceId)?.id ??
    workspaceOptions[0]?.id ??
    null
  selectedWorkspaceId = nextId
  selectWorkspaceOption(nextId)
  elements.workspaceSelect.hidden = workspaceOptions.length === 0
}

async function refreshWorkspaceOptions(preferredWorkspaceId = selectedWorkspaceId) {
  try {
    const answer = await orca.plugin.request('p4.workspace.list', undefined, {
      timeoutMs: 120000
    })
    renderWorkspaceOptions(
      answer?.workspaces,
      preferredWorkspaceId ?? answer?.currentWorkspaceId ?? null
    )
  } catch (error) {
    if (workspaceOptions.length === 0) elements.workspaceSelect.hidden = true
    console.warn('Unable to load Orca workspaces', error)
  }
}

function clearWorkspaceData() {
  dismissResolveModal()
  pendingListRequestId += 1
  pendingDiffRequestId += 1
  resetPendingLazyDiffs()
  historyListRequestId += 1
  historyDiffRequestId += 1
  pendingSnapshot = null
  pendingDiff = null
  pendingSelectedId = null
  pendingLoading = false
  pendingDiffLoading = false
  pendingError = null
  historySnapshot = null
  historyDiff = null
  historySelectedId = null
  historyLoading = false
  historyDiffLoading = false
  historyError = null
}

async function switchWorkspace(workspaceId) {
  if (!workspaceId) return
  await refreshWorkspaceOptions(workspaceId)
  clearWorkspaceData()
  await refreshActive()
}

function selectedGetLatestPaths() {
  return Array.from(
    elements.getLatestFileList.querySelectorAll('input[data-depot-path]:checked')
  )
    .map((input) => input.dataset.depotPath)
    .filter(Boolean)
}

function hideGetLatestFinalConfirmation() {
  getLatestPendingRevertPaths = []
  elements.getLatestFinalConfirm.hidden = true
  elements.getLatestFinalConfirmText.textContent = ''
  elements.getLatestFinalSubmit.disabled = false
  elements.getLatestFinalSubmit.textContent = '确认放弃并更新'
  elements.getLatestFinalCancel.disabled = false
}

function selectedGetLatestChangeSummary(depotPaths) {
  const selected = new Set(depotPaths)
  const counts = new Map()
  for (const item of getLatestBlockedItems) {
    if (!selected.has(item.depotPath)) continue
    const label = item.changeId
      ? item.changeId === 'default'
        ? 'Default changelist'
        : 'CL ' + item.changeId
      : '未加入 Pending CL'
    counts.set(label, (counts.get(label) || 0) + 1)
  }
  return Array.from(counts.entries())
    .map(([label, count]) => label + ' (' + String(count) + ')')
    .join('、')
}

function beginGetLatestRevert() {
  if (getLatestBusy || !getLatestSource) return
  const depotPaths = selectedGetLatestPaths()
  if (depotPaths.length === 0) {
    showToast('请至少选择一个文件。')
    return
  }

  getLatestPendingRevertPaths = depotPaths
  const changeSummary = selectedGetLatestChangeSummary(depotPaths)
  elements.getLatestFinalConfirmText.textContent =
    '将永久放弃 ' + String(depotPaths.length) + ' 个文件的本地修改，强制更新到远端版本，并自动完成其余文件的 Get Latest。' +
    (changeSummary ? ' 当前 Pending 归属：' + changeSummary + '。' : '') +
    '此操作不可撤销。'
  elements.getLatestFinalConfirm.hidden = false
  elements.getLatestFinalSubmit.disabled = false
  elements.getLatestFinalSubmit.textContent = '确认恢复并完成 Get Latest'
  elements.getLatestFinalCancel.disabled = false
}

function updateGetLatestSelection() {
  const boxes = Array.from(
    elements.getLatestFileList.querySelectorAll('input[data-depot-path]')
  )
  const selected = boxes.filter((input) => input.checked).length
  elements.getLatestSelectionCount.textContent = `${selected} / ${boxes.length} 个文件`
  elements.getLatestSelectAll.checked = boxes.length > 0 && selected === boxes.length
  elements.getLatestSelectAll.indeterminate = selected > 0 && selected < boxes.length
  elements.getLatestRevert.disabled = getLatestBusy || selected === 0
  elements.getLatestRevert.textContent = selected > 0
    ? `恢复选中并完成 Get Latest (${selected})`
    : '恢复选中并完成 Get Latest'
}

function renderGetLatestBlockedItems(items) {
  getLatestBlockedItems = (Array.isArray(items) ? items : []).filter(
    (item) => item?.blocked && item.depotPath
  )
  elements.getLatestFileList.replaceChildren()

  for (const item of getLatestBlockedItems) {
    const label = document.createElement('label')
    label.className = 'restore-file-row'

    const checkbox = document.createElement('input')
    checkbox.type = 'checkbox'
    checkbox.checked = true
    checkbox.dataset.depotPath = item.depotPath
    checkbox.title = item.depotPath
    checkbox.addEventListener('change', () => {
      hideGetLatestFinalConfirmation()
      updateGetLatestSelection()
    })

    const copy = document.createElement('span')
    copy.className = 'restore-file-copy'

    const filePath = document.createElement('span')
    filePath.className = 'restore-file-path'
    filePath.textContent = item.localPath || item.depotPath
    filePath.title = item.depotPath

    const reason = document.createElement('span')
    reason.className = 'restore-file-reason'
    reason.textContent = item.reason || '本地修改阻止更新'

    const changeTag = document.createElement('span')
    changeTag.className = 'restore-file-cl' + (item.changeId ? '' : ' unopened')
    changeTag.textContent = item.changeId
      ? item.changeId === 'default'
        ? 'Default changelist'
        : 'CL ' + item.changeId
      : 'Not in pending CL'
    copy.append(filePath, reason, changeTag)
    label.append(checkbox, copy)
    elements.getLatestFileList.append(label)
  }

  elements.getLatestBlocked.hidden = getLatestBlockedItems.length === 0
  elements.getLatestSelectAll.checked = getLatestBlockedItems.length > 0
  elements.getLatestSelectAll.indeterminate = false
  updateGetLatestSelection()
}

function resetGetLatestPreview() {
  hideGetLatestFinalConfirmation()
  getLatestBlockedItems = []
  getLatestSafeCount = 0
  elements.getLatestBlocked.hidden = true
  elements.getLatestFileList.replaceChildren()
  elements.getLatestSelectAll.checked = true
  elements.getLatestSelectAll.indeterminate = false
  elements.getLatestSelectionCount.textContent = ''
  elements.getLatestRevert.disabled = true
  elements.getLatestRevert.textContent = '恢复选中并完成 Get Latest'
}

function closeGetLatestModal() {
  if (getLatestBusy) return
  elements.getLatestModal.hidden = true
  getLatestSource = null
  resetGetLatestPreview()
}

async function previewGetLatest(workspaceId) {
  getLatestBusy = true
  getLatestSafeCount = 0
  elements.getLatestButton.disabled = true
  elements.getLatestConfirm.disabled = true
  elements.getLatestRevert.disabled = true
  elements.getLatestError.hidden = true

  try {
    const answer = await orca.plugin.request(
      'p4.getLatest',
      { workspaceId, dryRun: true },
      { timeoutMs: 120000 }
    )
    const blockedOnly = answer.affectedCount === 0 && answer.blockedCount > 0
    getLatestSafeCount = answer.affectedCount
    elements.getLatestSummary.className =
      `badge${answer.blockedCount > 0 ? ' warning' : ''}`
    elements.getLatestSummary.textContent = blockedOnly
      ? `无可安全更新 · ${answer.blockedCount} 个本地改动`
      : `可更新 ${answer.affectedCount} · 需注意 ${answer.blockedCount}`
    elements.getLatestOutput.textContent =
      answer.output || answer.lines.slice(0, 80).join('\n') || '没有文件需要更新。'
    renderGetLatestBlockedItems(answer.items)
    elements.getLatestConfirm.disabled = answer.affectedCount === 0
    elements.getLatestConfirm.textContent = answer.affectedCount === 0
      ? answer.blockedCount > 0
        ? '无可安全更新'
        : '已是最新'
      : '确认 Get Latest'
  } catch (error) {
    getLatestSafeCount = 0
    resetGetLatestPreview()
    elements.getLatestSummary.textContent = '预览失败'
    elements.getLatestOutput.textContent = ''
    elements.getLatestError.textContent = errorText(error)
    elements.getLatestError.hidden = false
  } finally {
    getLatestBusy = false
    elements.getLatestButton.disabled = activeLoading()
    updateGetLatestSelection()
  }
}

function openGetLatestModal() {
  const source = activeWorkspaceSource()
  if (!source) {
    showToast('当前没有可用的 Orca workspace。')
    return
  }

  getLatestSource = source.workspace
  resetGetLatestPreview()
  elements.getLatestWorkspace.textContent = source.workspace.name
  elements.getLatestSummary.className = 'badge'
  elements.getLatestSummary.textContent = '正在预览…'
  elements.getLatestOutput.textContent = ''
  elements.getLatestError.hidden = true
  elements.getLatestConfirm.disabled = true
  elements.getLatestConfirm.textContent = '确认 Get Latest'
  elements.getLatestCancel.disabled = false
  elements.getLatestModal.hidden = false
  void previewGetLatest(source.workspace.id)
}

async function runGetLatest() {
  if (getLatestBusy || !getLatestSource) return
  const source = getLatestSource
  getLatestBusy = true
  elements.getLatestButton.disabled = true
  elements.getLatestConfirm.disabled = true
  elements.getLatestRevert.disabled = true
  elements.getLatestCancel.disabled = true
  elements.getLatestConfirm.textContent = '同步中…'
  elements.getLatestError.hidden = true

  try {
    const answer = await orca.plugin.request(
      'p4.getLatest',
      { workspaceId: source.id, dryRun: false },
      { timeoutMs: 120000 }
    )
    elements.getLatestModal.hidden = true
    getLatestSource = null
    resetGetLatestPreview()
    showToast(
      answer.blockedCount > 0
        ? `Get Latest：更新 ${answer.affectedCount} 个，${answer.blockedCount} 个未覆盖`
        : `Get Latest 完成：更新 ${answer.affectedCount} 个文件`
    )
    pendingSnapshot = null
    pendingDiff = null
    pendingSelectedId = null
    resetPendingLazyDiffs()
    historySnapshot = null
    historyDiff = null
    historySelectedId = null
    await refreshActive()
  } catch (error) {
    elements.getLatestError.textContent = errorText(error)
    elements.getLatestError.hidden = false
  } finally {
    getLatestBusy = false
    elements.getLatestButton.disabled = activeLoading()
    if (!elements.getLatestModal.hidden) {
      elements.getLatestCancel.disabled = false
      elements.getLatestConfirm.textContent = '确认 Get Latest'
      elements.getLatestConfirm.disabled = getLatestSafeCount === 0
      updateGetLatestSelection()
    }
  }
}

async function revertSelectedAndSync(depotPaths) {
  if (getLatestBusy || !getLatestSource) return
  if (!Array.isArray(depotPaths) || depotPaths.length === 0) return
  const source = getLatestSource
  hideGetLatestFinalConfirmation()

  getLatestBusy = true
  elements.getLatestButton.disabled = true
  elements.getLatestConfirm.disabled = true
  elements.getLatestRevert.disabled = true
  elements.getLatestCancel.disabled = true
  elements.getLatestFinalSubmit.disabled = true
  elements.getLatestFinalCancel.disabled = true
  elements.getLatestRevert.textContent = '恢复并更新中…'
  elements.getLatestError.hidden = true

  let revertAnswer = null
  try {
    revertAnswer = await orca.plugin.request(
      'p4.getLatest.revert',
      { workspaceId: source.id, depotPaths },
      { timeoutMs: 120000 }
    )
    const latestAnswer = await orca.plugin.request(
      'p4.getLatest',
      { workspaceId: source.id, dryRun: false },
      { timeoutMs: 120000 }
    )

    elements.getLatestModal.hidden = true
    getLatestSource = null
    resetGetLatestPreview()
    const updatedCount = revertAnswer.syncedCount + latestAnswer.affectedCount
    showToast(
      latestAnswer.blockedCount > 0
        ? `Get Latest 完成：恢复 ${revertAnswer.revertedCount} 个，更新 ${updatedCount} 个，${latestAnswer.blockedCount} 个仍受阻`
        : `Get Latest 完成：恢复 ${revertAnswer.revertedCount} 个，更新 ${updatedCount} 个文件`
    )
    pendingSnapshot = null
    pendingDiff = null
    pendingSelectedId = null
    resetPendingLazyDiffs()
    historySnapshot = null
    historyDiff = null
    historySelectedId = null
    await refreshActive()
  } catch (error) {
    elements.getLatestError.textContent = revertAnswer
      ? `已恢复 ${revertAnswer.revertedCount} 个文件，但完成剩余 Get Latest 失败：${errorText(error)}`
      : errorText(error)
    elements.getLatestError.hidden = false
  } finally {
    getLatestBusy = false
    elements.getLatestButton.disabled = activeLoading()
    if (!elements.getLatestModal.hidden) {
      elements.getLatestCancel.disabled = false
      elements.getLatestConfirm.disabled = getLatestSafeCount === 0
      elements.getLatestConfirm.textContent = '确认 Get Latest'
      if (!elements.getLatestFinalConfirm.hidden) {
        elements.getLatestFinalSubmit.disabled = false
        elements.getLatestFinalCancel.disabled = false
      }
      updateGetLatestSelection()
    }
  }
}

async function submitCurrentChange(options = {}) {
  if (submitBusy || !pendingSnapshot || !submitTarget) return
  const target = submitTarget
  const workspaceId = pendingSnapshot.workspace.id
  const description = elements.submitDescription.value.trim()
  if (!description) {
    showSubmitError('提交描述不能为空。')
    elements.submitDescription.focus()
    return
  }
  const skipResolveCheck = Boolean(options.skipResolveCheck)

  submitBusy = true
  elements.submitError.hidden = true
  elements.submitConfirm.disabled = true
  elements.submitCancel.disabled = true
  elements.submitConfirm.textContent = skipResolveCheck ? '提交中…' : '检查合并…'

  try {
    if (!skipResolveCheck) {
      const resolves = await orca.plugin.request(
        'p4.pending.resolves',
        { workspaceId, changeId: target.id },
        { timeoutMs: 180000 }
      )
      if ((resolves.files || []).length > 0) {
        submitBusy = false
        elements.submitConfirm.disabled = false
        elements.submitCancel.disabled = false
        elements.submitConfirm.textContent = '确认 Submit'
        openResolveModal(target, 'submit', resolves)
        return
      }
    }

    elements.submitConfirm.textContent = '提交中…'
    const answer = await orca.plugin.request(
      'p4.pending.submit',
      {
        workspaceId,
        changeId: target.id,
        description
      },
      { timeoutMs: 120000 }
    )
    elements.submitModal.hidden = true
    submitTarget = null
    historySnapshot = null
    historyDiff = null
    historySelectedId = null
    showToast(`✓ 已提交 CL ${answer.submittedChangeId}`)
    await refreshPending()
  } catch (error) {
    if (errorCode(error) === 'unresolved_merges') {
      try {
        const resolves = await orca.plugin.request(
          'p4.pending.resolves',
          { workspaceId, changeId: target.id },
          { timeoutMs: 180000 }
        )
        if ((resolves.files || []).length > 0) {
          openResolveModal(target, 'submit', resolves)
          return
        }
      } catch (previewError) {
        showSubmitError(errorText(previewError))
        return
      }
    }
    showSubmitError(errorText(error))
  } finally {
    submitBusy = false
    if (!elements.submitModal.hidden) {
      elements.submitConfirm.disabled = false
      elements.submitCancel.disabled = false
      elements.submitConfirm.textContent = '确认 Submit'
    }
  }
}

async function copyClId(changeId, event, row) {
  const value = changeId === 'default' ? 'default' : changeId
  try {
    await writeClipboard(value)
    const hint = row?.querySelector('.copy-hint')
    if (hint) {
      hint.textContent = '✓ 已复制'
      row.classList.add('copied')
      window.setTimeout(() => {
        hint.textContent = '右键菜单'
        row.classList.remove('copied')
      }, 1500)
    }
    showCopyTip(`✓ 已复制 CL ${value}`, event.clientX, event.clientY)
  } catch (error) {
    showToast(`复制失败：${errorText(error)}`)
  }
}

function filteredChanges() {
  const changes = activeSnapshot()?.changes ?? []
  const query = activeQuery().trim().toLowerCase()
  if (!query) return changes

  return changes.filter((change) => {
    if (change.id.toLowerCase().includes(query)) return true
    if (change.description.toLowerCase().includes(query)) return true
    if (String(change.user || '').toLowerCase().includes(query)) return true
    if (String(change.client || '').toLowerCase().includes(query)) return true
    if (activeTab === 'pending') {
      return change.files.some(
        (file) =>
          file.displayPath.toLowerCase().includes(query) ||
          file.depotPath.toLowerCase().includes(query)
      )
    }
    return false
  })
}

function renderTabs() {
  const pending = activeTab === 'pending'
  elements.tabPending.classList.toggle('active', pending)
  elements.tabHistory.classList.toggle('active', !pending)
  elements.tabPending.setAttribute('aria-selected', pending ? 'true' : 'false')
  elements.tabHistory.setAttribute('aria-selected', pending ? 'false' : 'true')
  elements.changes.classList.toggle('history-mode', !pending)
  elements.filter.placeholder = pending
    ? '按 CL、描述或文件过滤'
    : '按 CL 或提交描述过滤'
}

function renderSummary() {
  const source = activeSnapshot()
  elements.summary.replaceChildren()

  if (source) {
    elements.summary.append(
      createBadge(
        `${source.changes.length} 个 ${activeTab === 'pending' ? 'pending CL' : 'submitted CL'}`,
        'accent'
      )
    )
    if (activeTab === 'pending') {
      const fileCount = source.changes.reduce((sum, change) => sum + change.files.length, 0)
      elements.summary.append(createBadge(`${fileCount} 个文件`))
    } else if (activeDiff()) {
      elements.summary.append(createBadge(`${activeDiff().fileCount} 个文件`))
    }
    if (source.truncated) {
      const label = activeTab === 'history'
        ? historyLimit >= HISTORY_MAX
          ? '已达到 500 条上限'
          : '还有更多'
        : '列表已截断'
      elements.summary.append(createBadge(label, 'warning'))
    }
  }

  const diff = activeDiff()
  elements.diffBadges.replaceChildren()
  if (diff && activeTab === 'pending') {
    elements.diffBadges.append(createBadge(
      diff.fileCount + ' 个变更文件',
      diff.fileCount > 0 ? 'accent' : 'warning'
    ))
  }
  if (diff?.binaryFileCount > 0) {
    elements.diffBadges.append(createBadge(`${diff.binaryFileCount} 个二进制`, 'warning'))
  }
  if (diff?.truncated && activeTab === 'history') {
    elements.diffBadges.append(createBadge('Diff \u5df2\u622a\u65ad', 'warning'))
  }
}

function renderChanges() {
  const changes = filteredChanges()
  const selected = activeSelectedId()
  const kind = activeTab
  elements.changes.replaceChildren()

  for (const change of changes) {
    const row = document.createElement('div')
    row.className = `change-item${change.id === selected ? ' current' : ''}`
    row.dataset.changeId = change.id
    row.tabIndex = 0
    row.setAttribute('role', 'button')
    row.setAttribute('aria-current', change.id === selected ? 'true' : 'false')
    row.title = '左键查看 diff，右键打开菜单'

    const title = document.createElement('div')
    title.className = 'change-title'
    title.textContent = kind === 'pending'
      ? `${changeLabel(change)} · ${change.files.length} 个文件`
      : `${changeLabel(change)} · History`

    const description = document.createElement('div')
    description.className = 'change-description'
    description.textContent = firstLine(change.description)

    const meta = document.createElement('div')
    meta.className = 'change-meta'
    const dateText = change.date || (kind === 'pending' ? 'Pending' : 'Submitted')
    const date = document.createElement('span')
    date.className = 'change-meta-date'
    date.textContent = dateText
    const hint = document.createElement('span')
    hint.className = 'copy-hint'
    hint.textContent = '右键菜单'
    if (kind === 'history') {
      meta.classList.add('history-meta')
      const author = document.createElement('span')
      author.className = 'change-meta-author'
      author.textContent = change.user || 'Unknown'
      if (change.user) author.title = change.user
      meta.append(author, date, hint)
    } else {
      const metaLead = document.createElement('span')
      metaLead.append(date)
      meta.append(metaLead, hint)
    }

    row.append(title, description, meta)
    row.addEventListener('click', () => void chooseChange(change.id))
    row.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        void chooseChange(change.id)
      }
    })
    row.addEventListener('contextmenu', (event) => {
      event.preventDefault()
      event.stopPropagation()
      showContextMenu(change, event, row, kind)
    })

    elements.changes.append(row)
  }

  const showEmpty = Boolean(activeSnapshot()) && changes.length === 0
  elements.empty.hidden = !showEmpty
  if (showEmpty) {
    const filtered = Boolean(activeQuery().trim())
    if (filtered) {
      elements.emptyTitle.textContent = '没有匹配的 changelist'
      elements.emptyDescription.textContent = '清空过滤条件，或尝试其他 CL 或描述。'
    } else if (kind === 'history') {
      elements.emptyTitle.textContent = '没有提交历史'
      elements.emptyDescription.textContent = '\u5f53\u524d workspace \u6682\u65e0 submitted changelist\u3002'
    } else {
      elements.emptyTitle.textContent = '没有 pending changelist'
      elements.emptyDescription.textContent = '修改工作区文件后点击刷新。'
    }
  }
}

function parseHunkRange(line) {
  const match = line.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/)
  if (!match) return null
  return { oldLine: Number(match[1]), newLine: Number(match[3]) }
}

function diffLineCopyText(line) {
  return line.startsWith('+') || line.startsWith('-') || line.startsWith(' ')
    ? line.slice(1)
    : line
}

function createDiffLine(item, kind, options = {}) {
  const row = document.createElement('span')
  row.className = 'diff-line' + (kind ? ' ' + kind : '')
  const oldNumber = Number.isFinite(item.oldNumber) ? item.oldNumber : null
  const newNumber = Number.isFinite(item.newNumber) ? item.newNumber : null
  const lineNumber = newNumber ?? oldNumber
  const copiedText = diffLineCopyText(item.text || '')
  const displayText = options.stripPrefix ? copiedText : item.text || ' '

  if (oldNumber !== null || newNumber !== null) {
    row.classList.add('diff-line-with-numbers')
    const oldCell = document.createElement('span')
    oldCell.className = 'diff-line-number'
    oldCell.textContent = oldNumber === null ? '' : String(oldNumber)
    const newCell = document.createElement('span')
    newCell.className = 'diff-line-number'
    newCell.textContent = newNumber === null ? '' : String(newNumber)
    const code = document.createElement('span')
    code.className = 'diff-line-code'
    code.textContent = displayText || ' '
    row.append(oldCell, newCell, code)
    row.dataset.diffOldLine = oldNumber === null ? '' : String(oldNumber)
    row.dataset.diffNewLine = newNumber === null ? '' : String(newNumber)
    row.dataset.diffLineNumber = lineNumber === null ? '' : String(lineNumber)
    row.dataset.diffLineContent = copiedText
  } else {
    row.textContent = item.text || ' '
  }
  return row
}

function appendDiffLineBlock(container, items, action) {
  const normalizedAction = String(action || '').toLowerCase()
  const isWholeFileAdd = normalizedAction === 'add' || normalizedAction === 'move/add'
  const isWholeFileDelete = normalizedAction === 'delete' || normalizedAction === 'move/delete'
  const hasRemovedLine = items.some((item) => item.text.startsWith('-'))
  const hasAddedLine = items.some((item) => item.text.startsWith('+'))

  if (!hasRemovedLine || !hasAddedLine || isWholeFileAdd || isWholeFileDelete) {
    for (const item of items) {
      const kind = item.text.startsWith('+')
        ? 'diff-add'
        : item.text.startsWith('-')
          ? 'diff-delete'
          : ''
      container.append(createDiffLine(item, kind))
    }
    return
  }

  const group = document.createElement('span')
  group.className = 'diff-change-group'
  const label = document.createElement('span')
  label.className = 'diff-change-label'
  label.textContent = 'change'
  group.append(label)

  for (const item of items) {
    const kind = item.text.startsWith('+')
      ? 'diff-change diff-change-new'
      : 'diff-change diff-change-old'
    group.append(createDiffLine(item, kind, { stripPrefix: true }))
  }
  container.append(group)
}

function createSplitDiffSide(item, side, kind) {
  const sideNode = document.createElement('span')
  sideNode.className = 'diff-split-side diff-split-side-' + side + (kind ? ' ' + kind : '')

  const row = document.createElement('span')
  row.className = 'diff-line diff-line-with-numbers diff-split-line'
  const lineNumber = side === 'old' ? item.oldNumber : item.newNumber
  const copiedText = diffLineCopyText(item.text || '')
  const numberCell = document.createElement('span')
  numberCell.className = 'diff-line-number'
  numberCell.textContent = Number.isFinite(lineNumber) ? String(lineNumber) : ''
  const code = document.createElement('span')
  code.className = 'diff-line-code'
  code.textContent = copiedText || ' '

  row.append(numberCell, code)
  row.dataset.diffOldLine = side === 'old' && Number.isFinite(lineNumber) ? String(lineNumber) : ''
  row.dataset.diffNewLine = side === 'new' && Number.isFinite(lineNumber) ? String(lineNumber) : ''
  row.dataset.diffLineNumber = Number.isFinite(lineNumber) ? String(lineNumber) : ''
  row.dataset.diffLineContent = copiedText
  row.dataset.diffSide = side
  sideNode.append(row)
  return sideNode
}

function createEmptySplitSide(side) {
  const sideNode = document.createElement('span')
  sideNode.className = 'diff-split-side diff-split-side-' + side + ' diff-split-side-empty'
  sideNode.setAttribute('aria-hidden', 'true')
  return sideNode
}

function appendSplitDiffRow(container, oldItem, newItem, explicitRowKind = '') {
  const rowKind = explicitRowKind || (oldItem && newItem ? 'change' : oldItem ? 'delete' : 'add')
  const oldKind = rowKind === 'context' ? '' : 'diff-delete'
  const newKind = rowKind === 'context' ? '' : 'diff-add'
  const row = document.createElement('span')
  row.className = 'diff-split-row diff-split-row-' + rowKind

  const gutter = document.createElement('span')
  gutter.className = 'diff-split-gutter'
  gutter.setAttribute('aria-hidden', 'true')

  row.append(
    oldItem ? createSplitDiffSide(oldItem, 'old', oldKind) : createEmptySplitSide('old'),
    gutter,
    newItem ? createSplitDiffSide(newItem, 'new', newKind) : createEmptySplitSide('new')
  )
  container.append(row)
}

function appendSplitDiffChange(container, items) {
  const removed = items.filter((item) => item.text.startsWith('-'))
  const added = items.filter((item) => item.text.startsWith('+'))
  const pairCount = Math.max(removed.length, added.length)
  for (let index = 0; index < pairCount; index += 1) {
    appendSplitDiffRow(container, removed[index] || null, added[index] || null)
  }
}

function appendSplitDiffFullLine(container, text, kind = '') {
  const row = document.createElement('span')
  row.className = 'diff-split-full'
  row.append(createDiffLine({ text }, kind))
  container.append(row)
}

function parseUnifiedDiffEntries(text) {
  const lines = String(text || '').replace(/\u0000/g, '').replace(/\r\n/g, '\n').split('\n')
  const entries = []
  let pendingBlock = []
  let inHunk = false
  let oldLine = null
  let newLine = null

  const flushBlock = () => {
    if (pendingBlock.length === 0) return
    entries.push({ type: 'change', items: pendingBlock })
    pendingBlock = []
  }

  for (const line of lines) {
    if (
      !inHunk &&
      (line.startsWith('--- ') || line.startsWith('+++ ') || line.startsWith('==== '))
    ) {
      continue
    }

    if (line.startsWith('@@')) {
      flushBlock()
      inHunk = true
      const range = parseHunkRange(line)
      oldLine = range?.oldLine ?? null
      newLine = range?.newLine ?? null
      entries.push({ type: 'hunk', text: line })
      continue
    }

    if (inHunk && line.startsWith('+')) {
      pendingBlock.push({ text: line, oldNumber: null, newNumber: newLine })
      if (newLine !== null) newLine += 1
      continue
    }

    if (inHunk && line.startsWith('-')) {
      pendingBlock.push({ text: line, oldNumber: oldLine, newNumber: null })
      if (oldLine !== null) oldLine += 1
      continue
    }

    if (inHunk && line.startsWith(' ')) {
      flushBlock()
      entries.push({
        type: 'context',
        item: { text: line, oldNumber: oldLine, newNumber: newLine }
      })
      if (oldLine !== null) oldLine += 1
      if (newLine !== null) newLine += 1
      continue
    }

    flushBlock()
    entries.push({ type: 'meta', text: line })
  }

  flushBlock()
  return entries
}

function appendInlineDiffEntries(container, entries, action) {
  const fragment = document.createDocumentFragment()
  for (const entry of entries) {
    if (entry.type === 'hunk') {
      fragment.append(createDiffLine({ text: entry.text }, 'diff-hunk'))
    } else if (entry.type === 'context') {
      fragment.append(createDiffLine(entry.item, '', { stripPrefix: true }))
    } else if (entry.type === 'change') {
      appendDiffLineBlock(fragment, entry.items, action)
    } else {
      fragment.append(createDiffLine({ text: entry.text }, ''))
    }
  }
  container.append(fragment)
}

function appendSplitDiffEntries(container, entries) {
  const split = document.createElement('span')
  split.className = 'diff-split'
  split.setAttribute('role', 'group')
  split.setAttribute('aria-label', '旧版本与当前版本左右对照')

  const header = document.createElement('span')
  header.className = 'diff-split-head'
  const oldLabel = document.createElement('span')
  oldLabel.textContent = '旧版本'
  const headerGutter = document.createElement('span')
  headerGutter.className = 'diff-split-head-gutter'
  headerGutter.setAttribute('aria-hidden', 'true')
  const newLabel = document.createElement('span')
  newLabel.textContent = '新版本'
  header.append(oldLabel, headerGutter, newLabel)
  split.append(header)

  for (const entry of entries) {
    if (entry.type === 'hunk') {
      appendSplitDiffFullLine(split, entry.text, 'diff-hunk')
    } else if (entry.type === 'context') {
      appendSplitDiffRow(
        split,
        { text: entry.item.text, oldNumber: entry.item.oldNumber, newNumber: null },
        { text: entry.item.text, oldNumber: null, newNumber: entry.item.newNumber },
        'context'
      )
    } else if (entry.type === 'change') {
      appendSplitDiffChange(split, entry.items)
    } else {
      appendSplitDiffFullLine(split, entry.text)
    }
  }
  container.append(split)
}

function appendDiffLines(container, text, action = '', options = {}) {
  const entries = parseUnifiedDiffEntries(text)
  if (options.split && entries.some((entry) => entry.type === 'hunk')) {
    appendSplitDiffEntries(container, entries)
    return
  }
  appendInlineDiffEntries(container, entries, action)
}

function diffSectionKey(section) {
  return section?.depotPath || section?.key || section?.displayPath || ''
}

function diffSectionMetaText(section, state) {
  const effective = state?.status === 'loaded' && state.section ? state.section : section
  let loadState = ''
  if (state?.status === 'loading') {
    loadState = '\u52a0\u8f7d\u4e2d'
  } else if (state?.status === 'error') {
    loadState = '\u52a0\u8f7d\u5931\u8d25'
  } else if (effective.truncated && activeTab === 'history') {
    loadState = 'truncated'
  }

  return [
    effective.action,
    effective.fileType,
    effective.binary ? 'binary' : '',
    loadState
  ].filter(Boolean).join(' \u00b7 ') || 'diff'
}

function updateDiffSectionMeta(meta, section, state) {
  meta.textContent = diffSectionMetaText(section, state)
}

function renderDiffSectionContent(content, section, state) {
  content.replaceChildren()

  if (state?.status === 'loading') {
    const message = document.createElement('span')
    message.className = 'diff-line diff-meta'
    message.textContent = '\u6b63\u5728\u52a0\u8f7d\u8be5\u6587\u4ef6 diff\u2026'
    content.append(message)
    content.dispatchEvent(new Event('diff-rendered'))
    return
  }

  if (state?.status === 'error') {
    const message = document.createElement('span')
    message.className = 'diff-line diff-meta'
    message.textContent = `\u52a0\u8f7d\u5931\u8d25\uff1a${state.error}`
    content.append(message)
    content.dispatchEvent(new Event('diff-rendered'))
    return
  }

  const effective = state?.status === 'loaded' && state.section ? state.section : section
  const fallbackText = effective.truncated
    ? '展开以加载 diff…'
    : 'No textual diff is available.'
  appendDiffLines(
    content,
    effective.text || fallbackText,
    effective.action,
    { split: true }
  )
  content.dispatchEvent(new Event('diff-rendered'))
}

async function loadPendingFileDiff(section, content, meta) {
  const source = pendingSnapshot
  const changeId = pendingSelectedId
  const key = diffSectionKey(section)
  if (!source || !changeId || !key) return

  const existing = pendingFileDiffStates.get(key)
  if (existing?.status === 'loading' || existing?.status === 'loaded') return

  const version = pendingFileDiffVersion
  const loadingState = { status: 'loading' }
  pendingFileDiffStates.set(key, loadingState)
  updateDiffSectionMeta(meta, section, loadingState)
  renderDiffSectionContent(content, section, loadingState)

  try {
    const answer = await orca.plugin.request(
      'p4.pending.fileDiff',
      {
        workspaceId: source.workspace.id,
        changeId,
        depotPath: section.depotPath || key
      },
      { timeoutMs: 120000 }
    )

    if (
      version !== pendingFileDiffVersion ||
      activeTab !== 'pending' ||
      pendingSelectedId !== changeId
    ) {
      return
    }

    const loadedState = { status: 'loaded', section: answer }
    pendingFileDiffStates.set(key, loadedState)
    updateDiffSectionMeta(meta, section, loadedState)
    renderDiffSectionContent(content, section, loadedState)
  } catch (error) {
    if (
      version !== pendingFileDiffVersion ||
      activeTab !== 'pending' ||
      pendingSelectedId !== changeId
    ) {
      return
    }

    const errorState = { status: 'error', error: errorText(error) }
    pendingFileDiffStates.set(key, errorState)
    updateDiffSectionMeta(meta, section, errorState)
    renderDiffSectionContent(content, section, errorState)
  }
}

function applyDiffFileFilter() {
  const query = diffFileFilter.trim().toLowerCase()
  let visibleCount = 0
  for (const section of elements.diff.querySelectorAll('details.diff-section')) {
    const haystack = (section.dataset.diffSearch || '').toLowerCase()
    const visible = !query || haystack.includes(query)
    section.hidden = !visible
    if (visible) visibleCount += 1
  }
  elements.diffFileFilterEmpty.hidden = !(query && visibleCount === 0)
}

function escapeDiffSearchPattern(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function clearDiffSearchHighlights(content) {
  const parents = new Set()
  for (const mark of Array.from(content.querySelectorAll('mark.diff-find-match'))) {
    const parent = mark.parentNode
    if (!parent) continue
    parent.replaceChild(document.createTextNode(mark.textContent || ''), mark)
    parents.add(parent)
  }
  for (const parent of parents) parent.normalize()
}

function applyDiffSearchHighlights(content, query) {
  clearDiffSearchHighlights(content)
  if (!query) return []

  const pattern = new RegExp(escapeDiffSearchPattern(query), 'gi')
  const matches = []
  for (const code of content.querySelectorAll('.diff-line-code')) {
    const row = code.closest('.diff-line-with-numbers')
    const text = row?.dataset.diffLineContent ?? (code.textContent || '')
    if (!text) continue

    const found = Array.from(text.matchAll(pattern))
    if (found.length === 0) continue

    const fragment = document.createDocumentFragment()
    let cursor = 0
    for (const match of found) {
      const start = match.index ?? 0
      const end = start + match[0].length
      if (start > cursor) fragment.append(document.createTextNode(text.slice(cursor, start)))
      const mark = document.createElement('mark')
      mark.className = 'diff-find-match'
      mark.textContent = match[0]
      fragment.append(mark)
      matches.push(mark)
      cursor = end
    }
    if (cursor < text.length) fragment.append(document.createTextNode(text.slice(cursor)))
    code.replaceChildren(fragment)
  }
  return matches
}

function createDiffFinder(section, content) {
  const finder = document.createElement('div')
  finder.className = 'diff-find'
  finder.setAttribute('role', 'search')

  const input = document.createElement('input')
  input.type = 'search'
  input.className = 'diff-find-input'
  input.placeholder = '在 diff 中查找'
  input.autocomplete = 'off'
  input.spellcheck = false
  input.setAttribute('aria-label', `在 ${section.displayPath || 'diff'} 内查找`)

  const count = document.createElement('span')
  count.className = 'diff-find-count'
  count.setAttribute('aria-live', 'polite')

  const previous = document.createElement('button')
  previous.type = 'button'
  previous.className = 'diff-find-button'
  previous.textContent = '↑'
  previous.title = '上一个匹配 (Shift+Enter)'
  previous.setAttribute('aria-label', '上一个匹配')
  previous.disabled = true

  const next = document.createElement('button')
  next.type = 'button'
  next.className = 'diff-find-button'
  next.textContent = '↓'
  next.title = '下一个匹配 (Enter)'
  next.setAttribute('aria-label', '下一个匹配')
  next.disabled = true

  finder.append(input, count, previous, next)

  let matches = []
  let activeIndex = -1

  const setActive = (index, scroll) => {
    for (const mark of matches) mark.classList.remove('is-current')
    if (matches.length === 0) {
      activeIndex = -1
      count.textContent = input.value ? '0/0' : ''
      previous.disabled = true
      next.disabled = true
      return
    }

    activeIndex = ((index % matches.length) + matches.length) % matches.length
    const active = matches[activeIndex]
    active.classList.add('is-current')
    count.textContent = `${activeIndex + 1}/${matches.length}`
    previous.disabled = false
    next.disabled = false
    if (scroll) active.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }

  const refresh = (options = {}) => {
    const previousIndex = activeIndex
    matches = applyDiffSearchHighlights(content, input.value)
    if (matches.length === 0) {
      setActive(-1, false)
      return
    }
    const targetIndex = options.reset
      ? 0
      : Math.min(Math.max(previousIndex, 0), matches.length - 1)
    setActive(targetIndex, options.scroll !== false)
  }

  const step = (delta) => {
    if (matches.length === 0) return
    setActive(activeIndex + delta, true)
  }

  input.addEventListener('input', () => refresh({ reset: true, scroll: true }))
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      step(event.shiftKey ? -1 : 1)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      if (input.value) {
        input.value = ''
        refresh({ reset: true, scroll: false })
      } else {
        input.blur()
      }
    }
  })
  previous.addEventListener('click', () => {
    step(-1)
    input.focus()
  })
  next.addEventListener('click', () => {
    step(1)
    input.focus()
  })
  content.addEventListener('diff-rendered', () => {
    refresh({ reset: false, scroll: false })
  })

  refresh({ reset: true, scroll: false })
  return finder
}

function appendDiff(diff) {
  elements.diff.replaceChildren()
  clearDiffLineSelection()
  elements.diffFileFilter.hidden = true
  elements.diffFileFilterEmpty.hidden = true
  if (!diff) {
    const empty = document.createElement('span')
    empty.className = 'diff-line diff-meta'
    empty.textContent = activeDiffLoading()
      ? '\u6b63\u5728\u52a0\u8f7d diff\u2026'
      : '\u6ca1\u6709\u53ef\u663e\u793a\u7684 diff\u3002'
    elements.diff.append(empty)
    return
  }

  const sections = Array.isArray(diff.sections) && diff.sections.length > 0
    ? diff.sections
    : activeTab === 'pending' && Array.isArray(diff.files) && diff.files.length > 0
      ? diff.files.map((file) => ({
          key: file.depotPath,
          depotPath: file.depotPath,
          displayPath: file.displayPath || file.depotPath,
          action: file.action,
          fileType: file.fileType,
          binary: file.isBinary,
          text: '',
          truncated: false
        }))
      : activeTab === 'history' && diff.text
        ? [{
            key: `${diff.changeId}-all`,
            depotPath: '',
            displayPath: 'Diff',
            action: '',
            fileType: '',
            binary: false,
            text: diff.text,
            truncated: diff.truncated
          }]
        : []

  if (sections.length === 0) {
    const empty = document.createElement('span')
    empty.className = 'diff-line diff-meta'
    if (activeTab === 'pending') {
      const selectedChange = pendingSnapshot?.changes.find((item) => item.id === pendingSelectedId)
      empty.textContent = (selectedChange?.files.length ?? diff.fileCount) === 0
        ? '该 changelist 没有打开文件。'
        : '没有可显示的变更文件。'
    } else {
      empty.textContent = '没有可显示的 diff。'
    }
    elements.diff.append(empty)
    return
  }

  const filterOwner = String(activeTab) + ':' + String(diff.changeId)
  if (filterOwner !== diffFilterOwner) {
    diffFilterOwner = filterOwner
    diffFileFilter = ''
  }
  const showFileFilter = sections.length > 1
  elements.diffFileFilter.hidden = !showFileFilter
  elements.diffFileFilter.value = showFileFilter ? diffFileFilter : ''
  if (!showFileFilter) diffFileFilter = ''

  sections.forEach((section) => {
    const details = document.createElement('details')
    details.className = 'diff-section'
    details.dataset.diffSearch = [
      section.displayPath,
      section.depotPath,
      section.action,
      section.fileType
    ].filter(Boolean).join(' ')
    const key = diffSectionKey(section)
    const state = activeTab === 'pending' && key ? pendingFileDiffStates.get(key) ?? null : null

    const summary = document.createElement('summary')
    const copy = document.createElement('div')
    copy.className = 'diff-file-copy'
    const title = document.createElement('div')
    title.className = 'diff-file-title'
    title.textContent = section.displayPath || section.depotPath || 'Diff'
    const meta = document.createElement('div')
    meta.className = 'diff-file-meta'
    updateDiffSectionMeta(meta, section, state)
    copy.append(title, meta)
    summary.append(copy)

    const content = document.createElement('pre')
    content.className = 'diff-content'
    renderDiffSectionContent(content, section, state)
    const file = activeDiff()?.files.find((item) => item.depotPath === section.depotPath) ?? null
    const allRows = () => Array.from(content.querySelectorAll('.diff-line-with-numbers'))
    const rowsForAnchor = (anchor) => {
      const rows = allRows()
      const side = anchor?.dataset.diffSide
      return side ? rows.filter((row) => row.dataset.diffSide === side) : rows
    }
    const setSelection = (rows) => {
      for (const selected of selectedDiffLines) selected.classList.remove('diff-line-selected')
      selectedDiffLines = [...new Set(rows)]
      for (const selected of selectedDiffLines) selected.classList.add('diff-line-selected')
    }
    const selectSingle = (row) => {
      setSelection([row])
      diffSelectionAnchor = row
    }
    const selectRange = (row) => {
      const rows = rowsForAnchor(diffSelectionAnchor)
      const anchorIndex = rows.indexOf(diffSelectionAnchor)
      const rowIndex = rows.indexOf(row)
      if (anchorIndex < 0 || rowIndex < 0) {
        selectSingle(row)
        return
      }
      const start = Math.min(anchorIndex, rowIndex)
      const end = Math.max(anchorIndex, rowIndex)
      setSelection(rows.slice(start, end + 1))
    }
    const toggleLine = (row) => {
      setSelection(
        selectedDiffLines.includes(row)
          ? selectedDiffLines.filter((selected) => selected !== row)
          : [...selectedDiffLines, row]
      )
      diffSelectionAnchor = row
    }
    let dragAnchor = null
    let dragSelecting = false
    let suppressClick = false
    content.addEventListener('mousedown', (event) => {
      if (event.button !== 0 || event.shiftKey || event.ctrlKey || event.metaKey) return
      if (!event.target.closest?.('.diff-line-number')) return
      const row = event.target.closest?.('.diff-line-with-numbers')
      if (!row) return
      dragAnchor = row
      dragSelecting = false
    })
    content.addEventListener('mouseover', (event) => {
      if (!dragAnchor || !(event.buttons & 1)) return
      const row = event.target.closest?.('.diff-line-with-numbers')
      if (!row) return
      const rows = rowsForAnchor(dragAnchor)
      const start = rows.indexOf(dragAnchor)
      const end = rows.indexOf(row)
      if (start < 0 || end < 0) return
      setSelection(rows.slice(Math.min(start, end), Math.max(start, end) + 1))
      dragSelecting = true
      event.preventDefault()
    })
    content.addEventListener('mouseup', () => {
      if (dragSelecting) {
        suppressClick = true
        window.setTimeout(() => { suppressClick = false }, 0)
      }
      dragAnchor = null
    })
    content.addEventListener('click', (event) => {
      if (suppressClick) return
      const row = event.target.closest?.('.diff-line-with-numbers')
      if (!row) return
      if (window.getSelection()?.toString()) return
      if (!event.target.closest?.('.diff-line-code')) event.preventDefault()
      if (event.shiftKey) selectRange(row)
      else if (event.ctrlKey || event.metaKey) toggleLine(row)
      else selectSingle(row)
    })
    content.addEventListener('contextmenu', (event) => {
      const row = event.target.closest?.('.diff-line-with-numbers')
      if (!row) return
      if (window.getSelection()?.toString() && event.target.closest?.('.diff-line-code')) return
      event.preventDefault()
      event.stopPropagation()
      if (!selectedDiffLines.includes(row)) selectSingle(row)
      const rows = allRows().filter((item) => selectedDiffLines.includes(item))
      showDiffLineContextMenu(section, file, rows, row, event)
    })

    if (activeTab === 'pending' && section.truncated && section.depotPath) {
      details.addEventListener('toggle', () => {
        if (!details.open) return
        const current = pendingFileDiffStates.get(key)
        if (current?.status === 'loading' || current?.status === 'loaded') return
        void loadPendingFileDiff(section, content, meta)
      })
    }

    details.addEventListener('contextmenu', (event) => {
      if (event.target.closest?.('.diff-find')) return
      if (window.getSelection()?.toString()) return
      event.preventDefault()
      event.stopPropagation()
      showDiffContextMenu(section, event)
    })
    const finder = createDiffFinder(section, content)
    details.append(summary, finder, content)
    elements.diff.append(details)
  })
  applyDiffFileFilter()
}

function renderDetail() {
  const source = activeSnapshot()
  const diff = activeDiff()
  const selected = source?.changes.find((change) => change.id === activeSelectedId())
  elements.detail.hidden = !selected
  elements.diffDivider.hidden = !selected
  if (!selected) return

  elements.diffDividerLabel.textContent = activeTab === 'pending'
    ? `变更文件 · ${changeLabel(selected)}`
    : 'DIFF · HISTORY'
  elements.detailHint.textContent = activeTab === 'pending'
    ? '点击文件标题展开左右对照 diff；可用文件内查找框定位代码；拖动行号列或 Shift+点击选范围；代码区可拖选文本并右键复制或 Revert。'
    : 'History 只读；右键历史行可复制 CL 号或 Merge 到其他分支。'

  appendDiff(diff)
}

function renderState() {
  const source = activeSnapshot() ?? pendingSnapshot ?? historySnapshot
  elements.workspaceMeta.textContent = source
    ? `${source.workspace.name} · ${source.client} · ${source.user}`
    : '当前 Orca workspace'

  const error = activeError()
  elements.error.hidden = !error
  elements.error.textContent = error || ''
  elements.refreshButton.disabled = activeLoading()
  elements.getLatestButton.disabled = activeLoading() || getLatestBusy
  elements.loading.hidden = !(activeLoading() && !activeSnapshot())
  elements.filter.value = activeQuery()

  renderTabs()
  renderSummary()
  renderChanges()
  renderLoadMore()
  renderDetail()
}

function renderLoadMore() {
  const source = historySnapshot
  const show =
    activeTab === 'history' &&
    Boolean(source) &&
    source.truncated &&
    historyLimit < HISTORY_MAX
  elements.historyLoadMore.hidden = !show
  elements.historyLoadMore.disabled = historyLoading
  elements.historyLoadMore.textContent = historyLoading
    ? '加载更多…'
    : '查看更多 submitted CL'
}

function switchTab(tab) {
  if (activeTab === tab) return
  activeTab = tab
  hideContextMenu()
  renderState()
  if (tab === 'history' && !historySnapshot && !historyLoading) {
    void refreshHistory({ reset: true, preserveSelection: false })
  }
}

async function chooseChange(changeId) {
  const source = activeSnapshot()
  if (!source) return
  if (activeTab === 'pending') {
    if (changeId === pendingSelectedId && pendingDiff) return
    await loadPendingDiff(source.workspace.id, changeId)
  } else {
    if (changeId !== historySelectedId || !historyDiff) {
      await loadHistoryDiff(source.workspace.id, changeId)
    }
    if (activeTab === 'history' && historyDiff?.changeId === changeId) {
      window.requestAnimationFrame(() => {
        elements.diffDivider.scrollIntoView({ block: 'start', behavior: 'smooth' })
      })
    }
  }
}

async function loadPendingDiff(workspaceId, changeId) {
  const requestId = ++pendingDiffRequestId
  resetPendingLazyDiffs()
  pendingSelectedId = changeId
  pendingDiff = null
  pendingDiffLoading = true
  pendingError = null
  renderState()

  try {
    const selectedChange = pendingSnapshot?.changes.find((item) => item.id === changeId)
    const input = { workspaceId, changeId }
    if (selectedChange?.files.length) input.fileLimit = selectedChange.files.length
    const answer = await orca.plugin.request(
      'p4.pending.diff',
      input,
      { timeoutMs: 120000 }
    )
    if (requestId !== pendingDiffRequestId) return
    pendingDiff = answer
  } catch (error) {
    if (requestId !== pendingDiffRequestId) return
    pendingError = errorText(error)
  } finally {
    if (requestId === pendingDiffRequestId) {
      pendingDiffLoading = false
      renderState()
    }
  }
}

async function loadHistoryDiff(workspaceId, changeId) {
  const requestId = ++historyDiffRequestId
  historySelectedId = changeId
  historyDiff = null
  historyDiffLoading = true
  historyError = null
  renderState()

  try {
    const answer = await orca.plugin.request(
      'p4.history.diff',
      { workspaceId, changeId },
      { timeoutMs: 120000 }
    )
    if (requestId !== historyDiffRequestId) return
    historyDiff = answer
  } catch (error) {
    if (requestId !== historyDiffRequestId) return
    historyError = errorText(error)
  } finally {
    if (requestId === historyDiffRequestId) {
      historyDiffLoading = false
      renderState()
    }
  }
}

async function refreshPending() {
  const requestId = ++pendingListRequestId
  pendingDiffRequestId += 1
  resetPendingLazyDiffs()
  pendingLoading = true
  pendingDiffLoading = false
  pendingError = null
  pendingDiff = null
  if (activeTab === 'pending') renderState()

  try {
    const input = selectedWorkspaceId ? { workspaceId: selectedWorkspaceId } : undefined
    const answer = await orca.plugin.request('p4.pending.list', input, { timeoutMs: 120000 })
    if (requestId !== pendingListRequestId) return

    selectedWorkspaceId = answer.workspace.id
    selectWorkspaceOption(selectedWorkspaceId)
    pendingSnapshot = answer
    pendingSelectedId = answer.suggestedChangeId
    pendingLoading = false
    if (activeTab === 'pending') renderState()

    if (pendingSelectedId) await loadPendingDiff(answer.workspace.id, pendingSelectedId)
  } catch (error) {
    if (requestId !== pendingListRequestId) return
    pendingError = errorText(error)
  } finally {
    if (requestId === pendingListRequestId) {
      pendingLoading = false
      if (activeTab === 'pending') renderState()
    }
  }
}

async function refreshHistory(options = {}) {
  const reset = options.reset === true
  const preserveSelection = options.preserveSelection !== false
  if (reset) {
    historyLimit = HISTORY_PAGE_SIZE
    historySelectedId = null
    historyDiff = null
  }

  const requestId = ++historyListRequestId
  historyDiffRequestId += 1
  const previousSelectedId = historySelectedId
  const previousDiff = historyDiff
  historyLoading = true
  historyDiffLoading = false
  historyError = null
  if (activeTab === 'history') renderState()

  try {
    const input = selectedWorkspaceId
      ? { workspaceId: selectedWorkspaceId, limit: historyLimit }
      : { limit: historyLimit }
    const answer = await orca.plugin.request(
      'p4.history.list',
      input,
      { timeoutMs: 120000 }
    )
    if (requestId !== historyListRequestId) return

    selectedWorkspaceId = answer.workspace.id
    selectWorkspaceOption(selectedWorkspaceId)
    historySnapshot = answer
    historyLimit = answer.limit ?? historyLimit
    const keepSelection =
      preserveSelection &&
      previousSelectedId &&
      answer.changes.some((change) => change.id === previousSelectedId)
    const nextSelectedId = keepSelection
      ? previousSelectedId
      : answer.changes[0]?.id ?? null
    const shouldLoadDiff =
      Boolean(nextSelectedId) && (!keepSelection || !previousDiff)

    historySelectedId = nextSelectedId
    if (!keepSelection) historyDiff = null
    historyLoading = false
    if (activeTab === 'history') renderState()

    if (shouldLoadDiff && nextSelectedId) {
      await loadHistoryDiff(answer.workspace.id, nextSelectedId)
    }
  } catch (error) {
    if (requestId !== historyListRequestId) return
    historyError = errorText(error)
  } finally {
    if (requestId === historyListRequestId) {
      historyLoading = false
      if (activeTab === 'history') renderState()
    }
  }
}

async function loadMoreHistory() {
  if (activeTab !== 'history' || historyLoading || historyLimit >= HISTORY_MAX) return
  historyLimit = Math.min(HISTORY_MAX, historyLimit + HISTORY_PAGE_SIZE)
  await refreshHistory({ preserveSelection: true })
}

function refreshActive() {
  return activeTab === 'pending'
    ? refreshPending()
    : refreshHistory({ preserveSelection: true })
}

async function showFileInExplorer(workspaceId, localPath) {
  if (!workspaceId || !localPath) return
  try {
    await orca.plugin.request(
      'p4.file.showInExplorer',
      { workspaceId, localPath },
      { timeoutMs: 30000 }
    )
    showToast(`已在文件资源管理器中显示 ${fileNameFromPath(localPath)}`)
  } catch (error) {
    showToast(`无法在文件资源管理器中显示：${errorText(error)}`)
  }
}

async function openFile(depotPath) {
  if (!pendingSnapshot) return
  pendingError = null
  try {
    await orca.plugin.request(
      'p4.file.open',
      { workspaceId: pendingSnapshot.workspace.id, depotPath },
      { timeoutMs: 120000 }
    )
    const file = pendingDiff?.files.find((item) => item.depotPath === depotPath)
    showToast(`已打开 ${file?.displayPath ?? depotPath}`)
  } catch (error) {
    pendingError = errorText(error)
    renderState()
  }
}

elements.refreshButton.addEventListener('click', () => void refreshActive())
elements.getLatestButton.addEventListener('click', openGetLatestModal)
elements.tabPending.addEventListener('click', () => switchTab('pending'))
elements.tabHistory.addEventListener('click', () => switchTab('history'))
elements.historyLoadMore.addEventListener('click', () => void loadMoreHistory())
elements.workspaceSelect.addEventListener('change', () => {
  const workspaceId = elements.workspaceSelect.value
  if (!workspaceId || workspaceId === selectedWorkspaceId) return
  selectedWorkspaceId = workspaceId
  clearWorkspaceData()
  void refreshActive()
})
elements.filter.addEventListener('input', () => {
  if (activeTab === 'pending') pendingFilter = elements.filter.value
  else historyFilter = elements.filter.value
  renderChanges()
})
elements.diffFileFilter.addEventListener('input', () => {
  diffFileFilter = elements.diffFileFilter.value
  applyDiffFileFilter()
})

elements.contextSubmit.addEventListener('click', () => {
  const target = contextTarget
  hideContextMenu()
  if (target?.kind === 'pending' && !elements.contextSubmit.disabled) {
    openSubmitModal(target.change)
  }
})
elements.contextResolve.addEventListener('click', () => {
  const target = contextTarget
  hideContextMenu()
  if (target?.kind === 'pending' && !elements.contextResolve.disabled) {
    void openResolveModal(target.change, 'manage')
  }
})
elements.contextMerge.addEventListener('click', () => {
  const target = contextTarget
  hideContextMenu()
  if (target?.kind === 'history') void openMergeModal(target.change)
})
elements.contextRevert.addEventListener('click', () => {
  const target = contextTarget
  hideContextMenu()
  if (target?.kind === 'pending' && !elements.contextRevert.disabled) {
    openRevertModal(target.change)
  }
})
elements.contextDelete.addEventListener('click', () => {
  const target = contextTarget
  hideContextMenu()
  if (target?.kind === 'pending' && !elements.contextDelete.disabled) {
    openDeleteModal(target.change)
  }
})
elements.contextOpenFile.addEventListener('click', () => {
  const target = contextTarget
  hideContextMenu()
  if ((target?.kind === 'diff' || target?.kind === 'diff-line') && target.file && !elements.contextOpenFile.disabled) {
    void openFile(target.file.depotPath)
  }
})
elements.contextShowInExplorer.addEventListener('click', () => {
  const target = contextTarget
  hideContextMenu()
  if (
    (target?.kind === 'diff' || target?.kind === 'diff-line') &&
    target.workspaceId &&
    target.localPath
  ) {
    void showFileInExplorer(target.workspaceId, target.localPath)
  }
})
elements.contextRevertFile.addEventListener('click', () => {
  const target = contextTarget
  hideContextMenu()
  if (
    (target?.kind === 'diff' || target?.kind === 'diff-line') &&
    !elements.contextRevertFile.disabled &&
    target.change &&
    target.revertFile
  ) {
    openRevertModal(target.change, target.revertFile)
  }
})
elements.contextCopy.addEventListener('click', (event) => {
  const target = contextTarget
  hideContextMenu()
  if (target) void copyClId(target.change.id, event, target.row)
})
elements.contextCopyLine.addEventListener('click', (event) => {
  const target = contextTarget
  hideContextMenu()
  if (target?.kind === 'diff-line') void copyDiffLineValue(target, 'content', event)
})
elements.contextCopyLineNumber.addEventListener('click', (event) => {
  const target = contextTarget
  hideContextMenu()
  if (target?.kind === 'diff-line') void copyDiffLineValue(target, 'number', event)
})
elements.contextCopyFilePath.addEventListener('click', (event) => {
  const target = contextTarget
  hideContextMenu()
  if (target?.kind === 'diff' || target?.kind === 'diff-line') {
    void copyDiffFilePath(target, event)
  }
})
elements.contextCopyFileName.addEventListener('click', (event) => {
  const target = contextTarget
  hideContextMenu()
  const fileName =
    target?.kind === 'resolve-file'
      ? target.fileName
      : target?.kind === 'diff' || target?.kind === 'diff-line'
        ? target.copyFileName
        : ''
  if (fileName) void copyFileNameValue(fileName, event)
})

elements.submitForm.addEventListener('submit', (event) => {
  event.preventDefault()
  void submitCurrentChange()
})
elements.getLatestCancel.addEventListener('click', closeGetLatestModal)
elements.getLatestSelectAll.addEventListener('change', () => {
  hideGetLatestFinalConfirmation()
  const checked = elements.getLatestSelectAll.checked
  for (const input of elements.getLatestFileList.querySelectorAll('input[data-depot-path]')) {
    input.checked = checked
  }
  updateGetLatestSelection()
})
elements.getLatestRevert.addEventListener('click', beginGetLatestRevert)
elements.getLatestFinalCancel.addEventListener('click', hideGetLatestFinalConfirmation)
elements.getLatestFinalSubmit.addEventListener('click', () => {
  void revertSelectedAndSync(getLatestPendingRevertPaths)
})
elements.getLatestConfirm.addEventListener('click', () => void runGetLatest())
elements.getLatestModal.addEventListener('click', (event) => {
  if (event.target === elements.getLatestModal) closeGetLatestModal()
})
elements.getLatestFinalConfirm.addEventListener('click', (event) => {
  if (event.target === elements.getLatestFinalConfirm) hideGetLatestFinalConfirmation()
})
elements.submitCancel.addEventListener('click', closeSubmitModal)
elements.resolveClose.addEventListener('click', closeResolveModal)
elements.resolveRefresh.addEventListener('click', () => void loadResolveData())
elements.resolveContinue.addEventListener('click', () => void continueAfterResolve())
elements.resolveDone.addEventListener('click', completeResolveModal)
elements.resolveModal.addEventListener('click', (event) => {
  if (event.target === elements.resolveModal) closeResolveModal()
})
elements.resolveConfirmCancel.addEventListener('click', hideResolveConfirm)
elements.resolveConfirmSubmit.addEventListener('click', () => void confirmResolveTheirs())
elements.resolveConfirmModal.addEventListener('click', (event) => {
  if (event.target === elements.resolveConfirmModal) hideResolveConfirm()
})
elements.mergeTargetStream.addEventListener('change', () => {
  const target = mergeTargets?.targets.find((item) => item.stream === elements.mergeTargetStream.value)
  elements.mergeTargetClient.value = target?.clients?.[0]?.client ?? ''
  clearMergePreview()
  updateMergeClientHint()
})
elements.mergeTargetClient.addEventListener('input', () => {
  clearMergePreview()
  updateMergeClientHint()
})
elements.mergeCancel.addEventListener('click', closeMergeModal)
elements.mergePreviewButton.addEventListener('click', () => void previewSelectedMerge())
elements.mergeConfirm.addEventListener('click', () => void commitSelectedMerge())
elements.mergeModal.addEventListener('click', (event) => {
  if (event.target === elements.mergeModal) closeMergeModal()
})
elements.revertCancel.addEventListener('click', closeRevertModal)
elements.revertConfirm.addEventListener('click', () => void confirmRevertChange())
elements.revertModal.addEventListener('click', (event) => {
  if (event.target === elements.revertModal) closeRevertModal()
})
elements.deleteCancel.addEventListener('click', closeDeleteModal)
elements.deleteConfirm.addEventListener('click', () => void confirmDeleteChange())
elements.deleteModal.addEventListener('click', (event) => {
  if (event.target === elements.deleteModal) closeDeleteModal()
})
elements.submitModal.addEventListener('click', (event) => {
  if (event.target === elements.submitModal) closeSubmitModal()
})

document.addEventListener('click', (event) => {
  if (!elements.contextMenu.hidden && !elements.contextMenu.contains(event.target)) {
    hideContextMenu()
  }
})
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return
  if (!elements.contextMenu.hidden) {
    hideContextMenu()
    return
  }
  if (!elements.resolveConfirmModal.hidden) {
    hideResolveConfirm()
    return
  }
  if (!elements.resolveModal.hidden) {
    closeResolveModal()
    return
  }
  if (!elements.submitModal.hidden) closeSubmitModal()
  if (!elements.getLatestFinalConfirm.hidden) {
    hideGetLatestFinalConfirmation()
    return
  }
  if (!elements.deleteModal.hidden) closeDeleteModal()
  if (!elements.revertModal.hidden) closeRevertModal()
  if (!elements.mergeModal.hidden) closeMergeModal()
  if (!elements.getLatestModal.hidden) closeGetLatestModal()
})
document.addEventListener('scroll', hideContextMenu, true)
window.addEventListener('blur', hideContextMenu)

function handleWorkspaceChanged(workspaceId) {
  if (!workspaceId || workspaceId === selectedWorkspaceId) return
  void switchWorkspace(workspaceId)
}

orca.on('workspace.changed', ({ context }) => {
  handleWorkspaceChanged(context?.workspaceId)
})
orca.plugin.on('p4.workspace.changed', ({ workspaceId }) => {
  handleWorkspaceChanged(workspaceId)
})

async function bootstrap() {
  await refreshWorkspaceOptions()
  await refreshPending()
}

void bootstrap()
