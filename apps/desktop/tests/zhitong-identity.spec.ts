/** Startup identity isolation prevents collisions with upstream DeepSeek Harness. */

import { join, resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import {
  applyZhitongRuntimeIdentity,
  resolveZhitongRuntimeIdentity,
  ZHITONG_DEV_PROTOCOL_SCHEME,
  ZHITONG_PROTOCOL_SCHEME,
} from '../src/zhitong-identity.ts'

describe('zhitong startup identity isolation', () => {
  it('isolates packaged builds from upstream DSH_HOME, DSH_AGENTS_HOME, and userData', () => {
    const identity = resolveZhitongRuntimeIdentity({
      isPackaged: true,
      platform: 'darwin',
      argv: ['/Applications/智通数工AI.app/Contents/MacOS/智通数工AI'],
      env: {
        DSH_HOME: '/Users/alice/.dsh',
        DSH_AGENTS_HOME: '/Users/alice/.agents',
      },
      homeDir: '/Users/alice',
      appDataDir: '/Users/alice/Library/Application Support',
    })

    expect(identity).toEqual({
      mode: 'packaged',
      protocolScheme: ZHITONG_PROTOCOL_SCHEME,
      userDataDir: join('/Users/alice/Library/Application Support', 'ztsgai-desktop'),
      applyUserDataPath: true,
      logsDir: join('/Users/alice', 'Library', 'Logs', 'ztsgai-desktop'),
      dshHome: join('/Users/alice', '.ztsgai'),
      agentsHome: join('/Users/alice', '.ztsgai', 'agents'),
    })
  })

  it('separates development runs from both packaged ZTSGAI_* settings and upstream DeepSeek Harness', () => {
    const identity = resolveZhitongRuntimeIdentity({
      isPackaged: false,
      platform: 'win32',
      argv: ['electron.exe', 'apps/desktop'],
      env: {
        DSH_HOME: 'C:/Users/alice/.dsh',
        DSH_AGENTS_HOME: 'C:/Users/alice/.agents',
        ZTSGAI_HOME: 'C:/Users/alice/packaged-ztsgai',
        ZTSGAI_USER_DATA_DIR: 'C:/Users/alice/packaged-userdata',
      },
      homeDir: 'C:/Users/alice',
      appDataDir: 'C:/Users/alice/AppData/Roaming',
    })

    expect(identity.mode).toBe('development')
    expect(identity.protocolScheme).toBe(ZHITONG_DEV_PROTOCOL_SCHEME)
    expect(identity.userDataDir).toBe(join('C:/Users/alice/AppData/Roaming', 'ztsgai-desktop-dev'))
    expect(identity.logsDir).toBe(join(identity.userDataDir, 'logs'))
    expect(identity.dshHome).toBe(join('C:/Users/alice', '.ztsgai-dev'))
    expect(identity.agentsHome).toBe(join('C:/Users/alice', '.ztsgai-dev', 'agents'))
  })

  it('honors ZTSGAI_DEV_* overrides and keeps non-darwin logs inside explicit --user-data-dir', () => {
    const env: Record<string, string | undefined> = {
      DSH_HOME: '/should/be/ignored',
      ZTSGAI_DEV_HOME: '/tmp/ztsgai-dev-home',
      ZTSGAI_DEV_AGENTS_HOME: '/tmp/ztsgai-dev-agents',
    }
    const setPath = vi.fn()
    const setAppLogsPath = vi.fn()
    const application = {
      isPackaged: false,
      getPath: vi.fn((name: 'appData' | 'userData' | 'logs') => name === 'userData' ? '/tmp/explicit-user-data' : '/home/alice/.config'),
      setPath,
      setAppLogsPath,
    }

    const identity = applyZhitongRuntimeIdentity(
      application,
      env,
      ['electron', '--user-data-dir=/tmp/explicit-user-data', 'apps/desktop'],
      'linux',
      '/home/alice',
    )

    expect(identity.applyUserDataPath).toBe(false)
    expect(setPath).not.toHaveBeenCalled()
    expect(setAppLogsPath).toHaveBeenCalledWith(join('/tmp/explicit-user-data', 'logs'))
    expect(identity.dshHome).toBe(resolve('/tmp/ztsgai-dev-home'))
    expect(identity.agentsHome).toBe(resolve('/tmp/ztsgai-dev-agents'))
    expect(env.DSH_HOME).toBe(identity.dshHome)
    expect(env.ZTSGAI_HOME).toBe(identity.dshHome)
  })

  it('anchors userData, sessionData, logs, and launcher-owned env variables in order', () => {
    const calls: string[] = []
    const env: Record<string, string | undefined> = {
      DSH_HOME: '/Users/alice/.dsh',
      DSH_AGENTS_HOME: '/Users/alice/.agents',
    }
    const application = {
      isPackaged: true,
      getPath: vi.fn(() => '/Users/alice/Library/Application Support'),
      setPath: vi.fn((name: 'userData' | 'sessionData', path: string) => { calls.push(`setPath:${name}:${path}`) }),
      setAppLogsPath: vi.fn((path?: string) => { calls.push(`setAppLogsPath:${path ?? ''}`) }),
    }

    const identity = applyZhitongRuntimeIdentity(
      application,
      env,
      ['/Applications/智通数工AI.app/Contents/MacOS/智通数工AI'],
      'darwin',
      '/Users/alice',
    )

    expect(calls).toEqual([
      `setPath:userData:${identity.userDataDir}`,
      `setPath:sessionData:${identity.userDataDir}`,
      `setAppLogsPath:${identity.logsDir}`,
    ])
    expect(env.DSH_HOME).toBe(join('/Users/alice', '.ztsgai'))
    expect(env.DSH_AGENTS_HOME).toBe(join('/Users/alice', '.ztsgai', 'agents'))
    expect(env.ZTSGAI_HOME).toBe(join('/Users/alice', '.ztsgai'))
    expect(env.ZTSGAI_AGENTS_HOME).toBe(join('/Users/alice', '.ztsgai', 'agents'))
  })
})
