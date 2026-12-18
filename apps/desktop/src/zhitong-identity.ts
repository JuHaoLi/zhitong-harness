/**
 * zhitong increment: isolated OS namespaces for 智通数工AI so packaged builds,
 * source development runs, and upstream DeepSeek Harness coexist without sharing
 * Electron single-instance locks, profiles, sessions, or agent skill roots.
 */

import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

/** OS URL protocol scheme registered by packaged 智通数工AI (distinct from upstream `dsh://`). */
export const ZHITONG_PROTOCOL_SCHEME = 'ztsgai'

/** OS URL protocol scheme registered by unpackaged 智通数工AI development runs. */
export const ZHITONG_DEV_PROTOCOL_SCHEME = 'ztsgai-dev'

/** Packaged Electron userData / Logs directory name under the OS appData root. */
export const ZHITONG_USER_DATA_DIR_NAME = 'ztsgai-desktop'

/** Unpackaged development Electron userData / Logs directory name. */
export const ZHITONG_DEV_USER_DATA_DIR_NAME = 'ztsgai-desktop-dev'

/** Default packaged Harness home directory name under the user's home directory. */
export const ZHITONG_HOME_DIR_NAME = '.ztsgai'

/** Default development Harness home directory name under the user's home directory. */
export const ZHITONG_DEV_HOME_DIR_NAME = '.ztsgai-dev'

/** Subdirectory inside the 智通数工AI home used to isolate shared agent skills/rules. */
export const ZHITONG_AGENTS_SUBDIR = 'agents'

/** Environment variable overriding the packaged 智通数工AI Harness home. */
export const ZHITONG_HOME_ENV = 'ZTSGAI_HOME'

/** Environment variable overriding the development 智通数工AI Harness home. */
export const ZHITONG_DEV_HOME_ENV = 'ZTSGAI_DEV_HOME'

/** Environment variable overriding the packaged 智通数工AI shared agents directory. */
export const ZHITONG_AGENTS_HOME_ENV = 'ZTSGAI_AGENTS_HOME'

/** Environment variable overriding the development 智通数工AI shared agents directory. */
export const ZHITONG_DEV_AGENTS_HOME_ENV = 'ZTSGAI_DEV_AGENTS_HOME'

/** Environment variable overriding the packaged Electron userData directory. */
export const ZHITONG_USER_DATA_DIR_ENV = 'ZTSGAI_USER_DATA_DIR'

/** Environment variable overriding the development Electron userData directory. */
export const ZHITONG_DEV_USER_DATA_DIR_ENV = 'ZTSGAI_DEV_USER_DATA_DIR'

/** Resolved isolated runtime paths for one 智通数工AI Desktop launch. */
export interface ZhitongRuntimeIdentity {
  readonly mode: 'packaged' | 'development'
  readonly protocolScheme: string
  /** Electron userData directory to apply when no CLI `--user-data-dir` flag was passed. */
  readonly userDataDir: string
  /** False when the launcher explicitly passed `--user-data-dir`, preserving caller control. */
  readonly applyUserDataPath: boolean
  /** Platform-conventional logs directory scoped to this product and mode. */
  readonly logsDir: string
  /** Isolated Harness home written into `DSH_HOME` for the Host and all Cordis plugins. */
  readonly dshHome: string
  /** Isolated agent-skills root written into `DSH_AGENTS_HOME`. */
  readonly agentsHome: string
}

/** Inputs for resolving the isolated 智通数工AI runtime identity. */
export interface ZhitongRuntimeIdentityOptions {
  readonly isPackaged: boolean
  readonly platform: NodeJS.Platform
  readonly argv: readonly string[]
  readonly env: Readonly<Record<string, string | undefined>>
  readonly homeDir: string
  readonly appDataDir: string
}

/** Minimal Electron `app` surface required before single-instance lock acquisition. */
export interface ZhitongIdentityApplication {
  readonly isPackaged: boolean
  getPath(name: 'appData' | 'userData' | 'logs'): string
  setPath?(name: 'userData' | 'sessionData', path: string): void
  setAppLogsPath(path?: string): void
}

/**
 * Return the first trimmed non-empty path from the supplied environment variable names.
 * @param env - Environment mapping to inspect.
 * @param keys - Candidate variable names in precedence order.
 * @returns Resolved path when a variable is set to non-whitespace text, otherwise undefined.
 */
export function resolveNonEmptyEnvPath(
  env: Readonly<Record<string, string | undefined>>,
  ...keys: readonly string[]
): string | undefined {
  for (const key of keys) {
    const raw = env[key]?.trim()
    if (raw !== undefined && raw !== '') return resolve(raw)
  }
  return undefined
}

function hasUserDataDirArg(argv: readonly string[]): boolean {
  return argv.some((arg, index) => (
    arg.startsWith('--user-data-dir=')
    || (arg === '--user-data-dir' && argv[index + 1] !== undefined && argv[index + 1] !== '')
  ))
}

/**
 * Resolve isolated OS paths for 智通数工AI without reading upstream `DSH_HOME` or
 * `DSH_AGENTS_HOME` from the outer environment, preventing cross-talk with an upstream
 * DeepSeek Harness installation. Development mode reads only `ZTSGAI_DEV_*` overrides so
 * packaged `ZTSGAI_*` settings never leak into development runs.
 * @param options - Process packaging state, platform, argv, environment, and OS base roots.
 * @returns Fully isolated userData, logs, Harness home, and agents root paths.
 */
export function resolveZhitongRuntimeIdentity(options: ZhitongRuntimeIdentityOptions): ZhitongRuntimeIdentity {
  const mode = options.isPackaged ? 'packaged' : 'development'
  const protocolScheme = options.isPackaged ? ZHITONG_PROTOCOL_SCHEME : ZHITONG_DEV_PROTOCOL_SCHEME
  const dirName = options.isPackaged ? ZHITONG_USER_DATA_DIR_NAME : ZHITONG_DEV_USER_DATA_DIR_NAME
  const explicitUserData = options.isPackaged
    ? resolveNonEmptyEnvPath(options.env, ZHITONG_USER_DATA_DIR_ENV)
    : resolveNonEmptyEnvPath(options.env, ZHITONG_DEV_USER_DATA_DIR_ENV)
  const userDataDir = explicitUserData ?? join(options.appDataDir, dirName)
  const applyUserDataPath = !hasUserDataDirArg(options.argv)
  const logsDir = options.platform === 'darwin'
    ? join(options.homeDir, 'Library', 'Logs', dirName)
    : join(userDataDir, 'logs')

  const defaultHome = join(options.homeDir, options.isPackaged ? ZHITONG_HOME_DIR_NAME : ZHITONG_DEV_HOME_DIR_NAME)
  const dshHome = (options.isPackaged
    ? resolveNonEmptyEnvPath(options.env, ZHITONG_HOME_ENV)
    : resolveNonEmptyEnvPath(options.env, ZHITONG_DEV_HOME_ENV)) ?? defaultHome

  const agentsHome = (options.isPackaged
    ? resolveNonEmptyEnvPath(options.env, ZHITONG_AGENTS_HOME_ENV)
    : resolveNonEmptyEnvPath(options.env, ZHITONG_DEV_AGENTS_HOME_ENV))
    ?? join(dshHome, ZHITONG_AGENTS_SUBDIR)

  return {
    mode,
    protocolScheme,
    userDataDir,
    applyUserDataPath,
    logsDir,
    dshHome,
    agentsHome,
  }
}

/**
 * Anchor 智通数工AI's Electron `userData`, `sessionData`, logs directory, and `DSH_HOME` /
 * `DSH_AGENTS_HOME` / `ZTSGAI_HOME` / `ZTSGAI_AGENTS_HOME` before single-instance locking,
 * login-shell probing, or Host startup.
 * Because `login-shell-environment.ts` treats `DSH_*` and `ZTSGAI_*` as launcher-owned, child
 * processes inherit these isolated roots without modifying upstream `packages/`.
 * @param application - Electron app singleton.
 * @param env - Mutable process environment object (defaults to `process.env`).
 * @param argv - Process argv used to detect explicit `--user-data-dir` overrides.
 * @param platform - Current OS platform.
 * @param homeDir - Current OS user home directory.
 * @returns Resolved identity that was applied.
 */
export function applyZhitongRuntimeIdentity(
  application: ZhitongIdentityApplication,
  env: Record<string, string | undefined> = process.env,
  argv: readonly string[] = process.argv,
  platform: NodeJS.Platform = process.platform,
  homeDir: string = homedir(),
): ZhitongRuntimeIdentity {
  const identity = resolveZhitongRuntimeIdentity({
    isPackaged: application.isPackaged,
    platform,
    argv,
    env,
    homeDir,
    appDataDir: application.getPath('appData'),
  })
  if (identity.applyUserDataPath && typeof application.setPath === 'function') {
    application.setPath('userData', identity.userDataDir)
    application.setPath('sessionData', identity.userDataDir)
  }
  const effectiveLogsDir = !identity.applyUserDataPath && platform !== 'darwin'
    ? join(application.getPath('userData'), 'logs')
    : identity.logsDir
  application.setAppLogsPath(effectiveLogsDir)
  env.DSH_HOME = identity.dshHome
  env.DSH_AGENTS_HOME = identity.agentsHome
  env.ZTSGAI_HOME = identity.dshHome
  env.ZTSGAI_AGENTS_HOME = identity.agentsHome
  return { ...identity, logsDir: effectiveLogsDir }
}
