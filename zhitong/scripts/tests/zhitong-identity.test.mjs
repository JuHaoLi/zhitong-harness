/**
 * Zero-dependency node:test verification for 智通数工AI startup isolation
 * (executable directly under Node 22+ without installing workspace node_modules).
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import {
  applyZhitongRuntimeIdentity,
  resolveZhitongRuntimeIdentity,
  ZHITONG_DEV_PROTOCOL_SCHEME,
  ZHITONG_PROTOCOL_SCHEME,
} from '../../../apps/desktop/src/zhitong-identity.ts'
import { developmentLauncher } from '../../../apps/desktop/scripts/development-app.ts'

test('packaged build ignores upstream DSH_HOME/DSH_AGENTS_HOME and isolates all roots', () => {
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

  assert.equal(identity.mode, 'packaged')
  assert.equal(identity.protocolScheme, ZHITONG_PROTOCOL_SCHEME)
  assert.equal(identity.applyUserDataPath, true)
  assert.equal(identity.userDataDir, join('/Users/alice/Library/Application Support', 'ztsgai-desktop'))
  assert.equal(identity.logsDir, join('/Users/alice', 'Library', 'Logs', 'ztsgai-desktop'))
  assert.equal(identity.dshHome, join('/Users/alice', '.ztsgai'))
  assert.equal(identity.agentsHome, join('/Users/alice', '.ztsgai', 'agents'))
})

test('development mode ignores both upstream DSH_* and packaged ZTSGAI_* env vars', () => {
  const packaged = resolveZhitongRuntimeIdentity({
    isPackaged: true,
    platform: 'darwin',
    argv: ['智通数工AI'],
    env: {},
    homeDir: '/Users/alice',
    appDataDir: '/Users/alice/Library/Application Support',
  })
  const dev = resolveZhitongRuntimeIdentity({
    isPackaged: false,
    platform: 'darwin',
    argv: ['Electron', 'apps/desktop'],
    env: {
      DSH_HOME: '/Users/alice/.dsh',
      DSH_AGENTS_HOME: '/Users/alice/.agents',
      ZTSGAI_HOME: '/Users/alice/custom-packaged-home',
      ZTSGAI_USER_DATA_DIR: '/Users/alice/custom-packaged-userdata',
    },
    homeDir: '/Users/alice',
    appDataDir: '/Users/alice/Library/Application Support',
  })

  assert.equal(dev.protocolScheme, ZHITONG_DEV_PROTOCOL_SCHEME)
  assert.notEqual(dev.protocolScheme, packaged.protocolScheme)
  assert.notEqual(dev.userDataDir, packaged.userDataDir)
  assert.notEqual(dev.logsDir, packaged.logsDir)
  assert.notEqual(dev.dshHome, packaged.dshHome)
  assert.notEqual(dev.agentsHome, packaged.agentsHome)
  assert.equal(dev.dshHome, join('/Users/alice', '.ztsgai-dev'))
  assert.equal(dev.agentsHome, join('/Users/alice', '.ztsgai-dev', 'agents'))
})

test('applyZhitongRuntimeIdentity sets userData and sessionData before logs and pins DSH_* and ZTSGAI_*', () => {
  const order = []
  const env = { DSH_HOME: '/Users/alice/.dsh', DSH_AGENTS_HOME: '/Users/alice/.agents' }
  const app = {
    isPackaged: true,
    getPath: () => '/Users/alice/Library/Application Support',
    setPath: (name, path) => { order.push(`${name}:${path}`) },
    setAppLogsPath: (path) => { order.push(`logs:${path}`) },
  }

  const identity = applyZhitongRuntimeIdentity(app, env, ['智通数工AI'], 'darwin', '/Users/alice')
  assert.deepEqual(order, [
    `userData:${identity.userDataDir}`,
    `sessionData:${identity.userDataDir}`,
    `logs:${identity.logsDir}`,
  ])
  assert.equal(env.DSH_HOME, join('/Users/alice', '.ztsgai'))
  assert.equal(env.DSH_AGENTS_HOME, join('/Users/alice', '.ztsgai', 'agents'))
  assert.equal(env.ZTSGAI_HOME, join('/Users/alice', '.ztsgai'))
  assert.equal(env.ZTSGAI_AGENTS_HOME, join('/Users/alice', '.ztsgai', 'agents'))
})

test('explicit --user-data-dir keeps non-darwin logs under that userData directory', () => {
  const logsCalls = []
  const env = {
    DSH_HOME: '/ignored/.dsh',
    ZTSGAI_DEV_HOME: '/tmp/custom-home',
    ZTSGAI_DEV_AGENTS_HOME: '/tmp/custom-agents',
  }
  const app = {
    isPackaged: false,
    getPath: (name) => name === 'userData' ? '/tmp/custom-ud' : '/home/alice/.config',
    setPath: () => { throw new Error('setPath must not be called when --user-data-dir is explicit') },
    setAppLogsPath: (path) => { logsCalls.push(path) },
  }

  const identity = applyZhitongRuntimeIdentity(
    app,
    env,
    ['electron', '--user-data-dir', '/tmp/custom-ud', 'apps/desktop'],
    'linux',
    '/home/alice',
  )

  assert.equal(identity.applyUserDataPath, false)
  assert.deepEqual(logsCalls, [join('/tmp/custom-ud', 'logs')])
  assert.equal(identity.dshHome, resolve('/tmp/custom-home'))
  assert.equal(identity.agentsHome, resolve('/tmp/custom-agents'))
})

test('developmentLauncher exports isolated ZTSGAI_DEV_* and DSH_* variables without shell eval', { skip: process.platform === 'win32' }, () => {
  const root = mkdtempSync(join(tmpdir(), 'ztsgai-dev-launcher-'))
  try {
    const bundle = join(root, "Ztsgai ' $(false).app")
    const binary = join(bundle, 'Contents', 'MacOS', 'Electron')
    mkdirSync(join(bundle, 'Contents', 'MacOS'), { recursive: true })
    writeFileSync(
      binary,
      '#!/bin/sh\nprintf "%s\\n" "$ZTSGAI_DEV_HOME" "$ZTSGAI_DEV_AGENTS_HOME" "$DSH_HOME" "$DSH_AGENTS_HOME" "$@"\n',
      { mode: 0o755 },
    )
    const home = join(root, "home ' $(false)")
    const agentsHome = join(home, 'agents')
    const launcher = join(root, 'launcher')
    writeFileSync(launcher, developmentLauncher({
      electron: binary,
      appRoot: root,
      directory: root,
      home,
      agentsHome,
      userData: join(root, 'browser data'),
      mainPort: 9229,
      rendererPort: 9222,
      hostPort: 9230,
      openDevtools: '0',
    }, bundle))
    const out = execFileSync('/bin/sh', [launcher, '--arg'], { encoding: 'utf8' })
    assert.deepEqual(out.trimEnd().split('\n'), [
      home,
      agentsHome,
      home,
      agentsHome,
      '--inspect=127.0.0.1:9229',
      '--remote-debugging-port=9222',
      `--user-data-dir=${join(root, 'browser data')}`,
      root,
      '--arg',
    ])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('CLI wrappers and installer target ztsgai with safe Windows quoting and no BOM', () => {
  const sh = readFileSync(resolve(import.meta.dirname, '../../../apps/desktop/cli/dsh'), 'utf8')
  const cmd = readFileSync(resolve(import.meta.dirname, '../../../apps/desktop/cli/dsh.cmd'), 'utf8')
  const entry = readFileSync(resolve(import.meta.dirname, '../../../apps/desktop/src/command-manager-entry.ts'), 'utf8')
  const install = readFileSync(resolve(import.meta.dirname, '../../../apps/desktop/src/command-installation.ts'), 'utf8')
  const ps1 = readFileSync(resolve(import.meta.dirname, '../../../apps/desktop/scripts/command-path.ps1'))

  assert.match(sh, /ZTSGAI_RESOLVED_HOME="\$HOME\/\.ztsgai"/)
  assert.match(sh, /DSH_HOME="\$ZTSGAI_RESOLVED_HOME" DSH_AGENTS_HOME="\$ZTSGAI_RESOLVED_AGENTS_HOME"/)
  assert.match(cmd, /if defined ZTSGAI_HOME set "DSH_HOME=%ZTSGAI_HOME%"/)
  assert.doesNotMatch(cmd, /\(\r?\n/)
  assert.match(entry, /destination:\s*'\/usr\/local\/bin\/ztsgai'/)
  assert.match(install, /\.ztsgai-desktop-command\.json/)
  assert.notEqual(ps1[0], 0xef, 'command-path.ps1 must not carry a UTF-8 BOM')
})

test('Python zt_launch prefers authoritative DSH_HOME, falls back to ZTSGAI_HOME, and defaults to ~/.ztsgai', () => {
  const repoRoot = resolve(import.meta.dirname, '../../..')
  const python = process.platform === 'win32' ? 'python' : 'python3'
  const out = execFileSync(python, [
    '-c',
    [
      'import json, sys',
      'from pathlib import Path',
      `sys.path.insert(0, ${JSON.stringify(join(repoRoot, 'zhitong/skills/_shared'))})`,
      'import zt_launch',
      'print(json.dumps({',
      '  "default": str(zt_launch.dsh_home({})),',
      '  "dsh_wins": str(zt_launch.dsh_home({"DSH_HOME": "/tmp/dsh-auth", "ZTSGAI_HOME": "/tmp/zt-ambient"})),',
      '  "ztsgai_fallback": str(zt_launch.dsh_home({"DSH_HOME": "   ", "ZTSGAI_HOME": "/tmp/zt-only"})),',
      '  "expected_default": str(Path.home() / ".ztsgai"),',
      '}))',
    ].join('\n'),
  ], { encoding: 'utf8' })
  const data = JSON.parse(out)
  assert.equal(data.default, data.expected_default)
  assert.equal(data.dsh_wins, resolve('/tmp/dsh-auth'))
  assert.equal(data.ztsgai_fallback, resolve('/tmp/zt-only'))
})
