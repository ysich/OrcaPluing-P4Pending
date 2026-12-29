# P4 Pending Viewer

![P4 Pending Viewer](assets/cover.jpg)

Orca sidebar plugin for browsing Perforce pending changelists in the current workspace and previewing their unified diffs.

## What it does

- Runs `p4 changes` and `p4 opened` against the path of the focused Orca workspace.
- If the focused workspace is outside the P4 client root (for example an Orca bot folder), it automatically falls back to the local Orca workspace at the `p4 info` client root.
- Shows a local Orca workspace picker and sends the selected `workspaceId` explicitly, so the panel can bind to `xgame_release` even when the sidebar frame keeps an older active context.
- Detects `p4config.txt` or `.p4config` in the workspace tree and sets `P4CONFIG` when the process environment does not already define it.
- Groups opened files by changelist, including the synthetic `default` changelist.
- Provides Pending and History tabs; History initially loads 100 submitted CLs from all users affecting the current client view and supports loading 100 more at a time, up to 500. Each History row shows the submit date and time.
- Keeps the History list in a bounded scroll area and scrolls the selected changelist diff into view after clicking a row.
- Auto-selects the changelist last viewed for this Orca workspace. On first use it prefers a non-empty default changelist, then the newest pending changelist.
- Pending shows the selected CL's changed-file list first; every file starts collapsed, and expanding a file reveals that file's P4 diff. Diffs for files after the first 50 in a large CL load only when expanded. Empty changelists show an explicit no-open-files message instead of a placeholder Diff.
- Shows a file-path filter above multi-file diffs so large changelists can jump directly to a matching file.
- Diffs use a side-by-side old/new layout: unchanged context lines stay neutral, only actual additions/deletions are tinted, and line-ending-only noise is ignored with P4's `-dl` diff flag. Each file diff has an in-file search box with match count and `Enter` / `Shift+Enter` navigation. Diff rows show the matching old and new line numbers; drag the line-number gutter or Shift-click to select row ranges within a side, and code text remains natively selectable for copying names or expressions. Right-click selected rows to copy their content or a file-qualified reference such as `ChatWindow.cs:149-152`; right-clicking a diff file or line also offers `show in explorer`, `copy file path` (the absolute local path in the current workspace; hidden when no local mapping exists) and `copy file name` (basename only).
- Uses a compact CL title and a larger pending description for faster scanning.
- Get Latest previews `p4 sync -s -n`, then runs `p4 sync -s` only after confirmation; local modifications are never force-overwritten.
- Get Latest lists blocked local modifications with checkboxes, all selected by default, and shows the local pending changelist that owns each file (or `Not in pending CL`). The final destructive action opens a secondary confirmation modal that repeats the selected CL distribution. After confirmation, restoring selected files runs `p4 revert` + `p4 sync -f` and then automatically completes the remaining safe `p4 sync -s`; the restore is irreversible.
- Right-click any pending row to open an actions menu: `Submit?`, `Resolve merges…`, `Revert changes...`, `Delete CL...`, or `Copy changelist number`. `Resolve merges…` lists unresolved merges even when you are not submitting yet. Reverting discards open files and deletes newly added files from the workspace. `Delete CL...` moves any open files to the Default changelist, then deletes the numbered changelist record without changing workspace file contents.
- Right-click any submitted History row to preview and merge its exact CL into a direct child stream; the target client must be dedicated to that stream and clean.
- Submit opens an editable, prefilled description and requires explicit confirmation before committing the whole changelist.
- Before submitting, pending merges are checked for the selected CL. If any exist, a conflict-resolution dialog shows each file with its P4 chunk counts and both sides of the change relative to the base revision (local vs. base and incoming vs. base). Text files show bounded unified diffs; binary files show a conflict notice instead of a fake text diff.
- Resolve each file explicitly: `自动合并（保留双方）` runs `p4 resolve -am` (disabled when P4 reports an actual conflict), `保留本地修改` runs `p4 resolve -ay`, and `采用远端版本` runs `p4 resolve -at` after a secondary confirmation because it overwrites the workspace file. You can also open the local file, merge manually, save it, and choose keep-local to mark it resolved. Right-click a file header in this dialog to copy the file name (for example `ChatWindow.prefab`). Submit continues only after every file is resolved; a new merge that appears between resolution and submit reopens the dialog.
- Right-click a pending diff section or diff line to open the file in Orca, copy its path or selected line content, or choose `Revert file...` to discard only that file's local changes and remove it from the CL. Added files are deleted from the workspace; other files in the changelist are unchanged.
- Handles text edits, added files, deleted files and binary-file summaries.

## Install

### From a shared folder

Share or sync the `Tools/OrcaP4Pending` folder without the generated `.orca/` directory, then run from the Orca CLI:

```powershell
orca plugin install D:\xgame_new\Tools\OrcaP4Pending --json
```

The first install returns `approval_required` and a fingerprint because this is a `trusted-worker` plugin. Re-run the same command with `--approve <fingerprint>` after reviewing the requested access.

### From Git

Push the plugin folder to a Git repository and install the repository URL:

```powershell
orca plugin install https://github.com/<owner>/<repo>.git --json
```

When installed from Git, Orca installs the newest `vX.Y.Z` tag if present, otherwise the default branch. Private repositories require the Orca host's Git credentials to be configured.

After installation, open the panel with:

```powershell
orca plugin open local.p4-pending --panel p4-pending --json
```

The installed plugin still requires `p4` on the Orca host (or an absolute executable path configured in the plugin settings), a local Orca workspace, and access to the P4 server.

## Develop

From this directory:

```powershell
orca plugin validate . --json
orca plugin test . --json
orca plugin check . --json
node --check panel/main.js
orca plugin dev watch . --json
```

The first live load is a `trusted-worker` plugin and requires approval. The approval grants the plugin:

- `workspace:read`
- `workspace:write`
- `storage:own`
- `settings:own`
- The normal `trusted-worker` access to run `p4` with the current Windows user.

Load the folder interactively once to approve it:

```powershell
orca plugin dev watch .
```

Then open the panel:

```powershell
orca plugin open local.p4-pending --panel p4-pending
```

## Settings

`Settings > Plugins > P4 Pending Viewer > P4 executable` defaults to `p4`. Set an absolute path or wrapper command if `p4` is not on Orca's `PATH`.

## Limits

- Local workspaces only. SSH and remote runtime workspaces are refused.
- At most 100 pending changelists and 2,000 opened files are listed. The 2,000-file budget is shared fairly across non-empty changelists, so one huge CL (including Default) cannot hide the files of smaller CLs.
- History pages 100 submitted changelists at a time and is capped at 500 per view.
- Merge targets are direct child streams; the target client must be clean, the exact `@CL,CL` range is used, and unresolved merges stop before submit.
- Pending loads at most 2,000 files per CL with `p4 opened -m`, resolves local paths concurrently, and precomputes diffs only for the first 50 files. Initial diff text is capped at 80,000 characters; remaining or truncated files load individually when first expanded, with a separate 80,000-character cap per file.
- Resolve previews show up to 50 files per pass and cap each side of the diff at 24,000 characters. If more files remain, resolve the current batch and click `重新检查`.
- P4 commands are executed without a shell, using explicit argument arrays.
- Submit uses a temporary `P4EDITOR` that replaces only the Description block in P4's own submit spec, preserving the Files section. The description is passed through a base64 environment variable, avoiding command-line charset conversion.
- The default changelist cannot be submitted by this flow because it has no numbered submit spec. Create a numbered changelist first.
- Restore selected files only after explicit confirmation; it discards local changes, including files opened in another pending changelist.
