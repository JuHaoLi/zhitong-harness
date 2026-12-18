/** Package terminal launch scripts that reuse the installed Electron runtime. */

import { chmodSync, copyFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Copy the platform launcher into the application's public command directory.
 * @param destination - Physical runtime/cli directory prepared for the application.
 * @param platform - Target Desktop operating system.
 */
export function prepareDesktopCli(destination: string, platform: 'darwin' | 'win32'): void {
  // zhitong increment: install as ztsgai / ztsgai.cmd so CLI registration never shadows upstream dsh.
  const sourceName = platform === 'win32' ? 'dsh.cmd' : 'dsh'
  const installedName = platform === 'win32' ? 'ztsgai.cmd' : 'ztsgai'
  const command = join(destination, 'bin', installedName)
  mkdirSync(join(destination, 'bin'), { recursive: true })
  copyFileSync(join(import.meta.dirname, '..', 'cli', sourceName), command)
  if (platform === 'darwin') chmodSync(command, 0o755)
}
