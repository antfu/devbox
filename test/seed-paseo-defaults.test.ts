import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { afterEach, describe, expect, it } from 'vitest'

const SCRIPT = join(import.meta.dirname, '..', 'services/paseo/seed-paseo-defaults.mjs')

const tempDirs: string[] = []

afterEach(() => {
  for (const dir of tempDirs.splice(0))
    rmSync(dir, { recursive: true, force: true })
})

function runSeeder(args: string[] = [], initialConfig?: Record<string, unknown>) {
  const home = mkdtempSync(join(tmpdir(), 'devbox-seed-'))
  tempDirs.push(home)
  const paseoHome = join(home, '.paseo')
  mkdirSync(paseoHome, { recursive: true })
  const configFile = join(paseoHome, 'config.json')
  if (initialConfig)
    writeFileSync(configFile, `${JSON.stringify(initialConfig, null, 2)}\n`)

  const run = (runArgs = args) => {
    execFileSync(process.execPath, [SCRIPT, ...runArgs], {
      env: { ...process.env, HOME: home, PASEO_HOME: paseoHome },
      stdio: 'pipe',
    })
    return JSON.parse(readFileSync(configFile, 'utf8'))
  }

  return { home, paseoHome, configFile, run }
}

describe('seed-paseo-defaults', () => {
  it('enables bundled fx-provider and seeds the fx terminal profile on agent servers', () => {
    const { run } = runSeeder(['--providers'])
    const config = run()

    expect(config.agents.providers.fx).toEqual({
      enabled: true,
      defaultModeId: 'full-access',
    })
    expect(config.daemon.terminalProfiles.map((p: { id: string }) => p.id)).toEqual([
      'claude',
      'codex',
      'opencode',
      'pi',
      'fx',
    ])
    expect(config.daemon.terminalProfiles.at(-1)).toEqual({
      id: 'fx',
      name: 'fx',
      command: 'fx',
      args: ['{{{prompt}}}'],
      icon: 'fx',
    })
  })

  it('migrates our legacy extends: acp fx entry to the bundled fx-provider while keeping user overrides', () => {
    const { run } = runSeeder(['--providers'], {
      version: 1,
      agents: {
        providers: {
          fx: {
            extends: 'acp',
            label: 'fx',
            description: 'Vercel Labs\' coding agent, on the AI Gateway',
            command: ['fx', 'acp'],
            defaultModeId: 'auto',
            shownModels: ['anthropic/claude-opus-4.7'],
          },
        },
      },
    })
    const config = run()

    expect(config.agents.providers.fx).toEqual({
      enabled: true,
      defaultModeId: 'auto',
      shownModels: ['anthropic/claude-opus-4.7'],
    })
  })

  it('appends fx to existing terminalProfiles once and respects removal on later starts', () => {
    const { configFile, run } = runSeeder(['--providers'], {
      version: 1,
      daemon: {
        terminalProfiles: [
          {
            id: 'claude',
            name: 'Claude Code',
            command: 'claude',
            args: ['{{{prompt}}}'],
            icon: 'claude',
          },
        ],
      },
    })

    const first = run()
    expect(first.daemon.terminalProfiles.map((p: { id: string }) => p.id)).toEqual(['claude', 'fx'])

    // User removes fx in the UI; a restart must not put it back.
    first.daemon.terminalProfiles = first.daemon.terminalProfiles.filter((p: { id: string }) => p.id !== 'fx')
    writeFileSync(configFile, `${JSON.stringify(first, null, 2)}\n`)

    const second = run()
    expect(second.daemon.terminalProfiles.map((p: { id: string }) => p.id)).toEqual(['claude'])
  })

  it('skips fx provider and terminal profiles on the client-only service', () => {
    const { run } = runSeeder([])
    const config = run()

    expect(config.agents.providers).toBeUndefined()
    expect(config.daemon.terminalProfiles).toBeUndefined()
  })
})
