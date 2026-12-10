declare const process: {
  env: Record<string, string | undefined>
  execPath: string
}

declare const Buffer: {
  from(input: string, encoding: 'utf8' | 'base64'): {
    toString(encoding?: 'utf8' | 'base64'): string
  }
}

declare module 'node:child_process' {
  export type ExecFileOptions = {
    cwd?: string
    env?: Record<string, string | undefined>
    encoding?: 'utf8'
    timeout?: number
    maxBuffer?: number
    windowsHide?: boolean
  }

  export type ExecFileError = Error & {
    code?: string | number
  }

  export function execFile(
    file: string,
    args: readonly string[],
    options: ExecFileOptions,
    callback: (error: ExecFileError | null, stdout: string, stderr: string) => void
  ): void
}

declare module 'node:fs' {
  export function existsSync(path: string): boolean
}

declare module 'node:fs/promises' {
  export function readFile(path: string, encoding: 'utf8'): Promise<string>
  export function writeFile(path: string, data: string, encoding: 'utf8'): Promise<void>
  export function mkdtemp(prefix: string): Promise<string>
  export function rm(path: string, options: { recursive: boolean; force: boolean }): Promise<void>
  export function stat(path: string): Promise<{
    size: number
    isFile(): boolean
  }>
}

declare module 'node:os' {
  export function tmpdir(): string
}

declare module 'node:path' {
  export function basename(path: string, suffix?: string): string
  export function isAbsolute(path: string): boolean
  export function join(...paths: string[]): string
  export function normalize(path: string): string
  export function relative(from: string, to: string): string
  export function resolve(...paths: string[]): string
  export const sep: string
}
