// Seeds our defaults into paseo's config.json and the agents' homes, before the daemon starts:
//
// - Host settings that upstream ships off: Archive merged PR workspaces, Resume agents after restart, Enable
//   Paseo tools and Browser tools.
// - Orchestration skills: the daemon's bundled skills, copied into ~/.agents/skills and ~/.claude/skills as
//   the settings switch would. The daemon keeps them in step with its version from then on.
// - With --providers, enables Paseo's bundled fx (fx.sh) provider (`fx-provider`, which runs `fx acp` and
//   handles fx's model/provider config options, file tool diffs and icon) in Full access mode, migrates our
//   earlier `extends: "acp"` fx entry onto it, and seeds an fx terminal profile alongside Paseo's default
//   terminal profiles. `fx` is dev-base's wrapper, which relays fx's AI Gateway traffic through the broker.
//
// Defaults, not locks: a setting, provider or terminal profile is only written when unset (or once per home
// via a marker), so changes made in the web UI or by hand win. Any problem is logged and skipped.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import process from 'node:process'

const home = process.env.HOME || '/home/paseo'
const paseoHome = process.env.PASEO_HOME || join(home, '.paseo')
const file = join(paseoHome, 'config.json')

/** Paths into config.json, with the value each gets when it is unset. */
const SETTINGS = {
  'daemon.autoArchiveAfterMerge': true,
  'agents.resumeOnStartup': true,
  'daemon.mcp.injectIntoAgents': true,
  'daemon.browserTools.enabled': true,
}

const PROVIDERS = {
  fx: {
    enabled: true,
    defaultModeId: 'full-access',
  },
}

const LEGACY_FX_DESCRIPTION = 'Vercel Labs\' coding agent, on the AI Gateway'

// Matches Paseo's DEFAULT_TERMINAL_PROFILES (packages/protocol/src/terminal-profiles.ts).
const DEFAULT_TERMINAL_PROFILES = [
  {
    id: 'claude',
    name: 'Claude Code',
    command: 'claude',
    args: ['{{{prompt}}}'],
    icon: 'claude',
  },
  {
    id: 'codex',
    name: 'Codex',
    command: 'codex',
    args: ['{{{prompt}}}'],
    icon: 'codex',
  },
  {
    id: 'opencode',
    name: 'OpenCode',
    command: 'opencode',
    args: ['--prompt={{{prompt}}}'],
    icon: 'opencode',
  },
  {
    id: 'pi',
    name: 'Pi',
    command: 'pi',
    args: ['{{{prompt}}}'],
    icon: 'pi',
  },
]

const FX_TERMINAL_PROFILE = {
  id: 'fx',
  name: 'fx',
  command: 'fx',
  args: ['{{{prompt}}}'],
  icon: 'fx',
}

const SKILLS_TARGETS = [
  join(home, '.agents', 'skills'),
  join(home, '.claude', 'skills'),
  join(home, '.codex', 'skills'),
]
// Set once the skills or fx terminal profile were seeded, so turning them off in the web UI sticks across restarts.
const SKILLS_MARKER = join(paseoHome, '.devbox-skills-seeded')
const FX_TERMINAL_PROFILE_MARKER = join(paseoHome, '.devbox-fx-terminal-profile-seeded')

/** The entrypoint's log lines go to the container logs. */
function log(message) {
  process.stdout.write(`seed-paseo-defaults: ${message}\n`)
}

function logSkipped(what, error) {
  process.stderr.write(`seed-paseo-defaults: skipped ${what}, ${error instanceof Error
    ? error.message
    : error}\n`)
}

function isFxCommand(command) {
  if (typeof command !== 'string')
    return false
  const base = command.slice(Math.max(command.lastIndexOf('/'), command.lastIndexOf('\\')) + 1).toLowerCase()
  return base === 'fx' || base === 'fx.exe'
}

/**
 * Earlier devbox versions seeded `agents.providers.fx` with `extends: "acp"`, which bypasses Paseo's
 * bundled `fx-provider` plugin (breaking model selection, because fx puts both `provider` and `model`
 * under the ACP `"model"` category). Strip the legacy generic-ACP fields while keeping user overrides.
 */
function migrateLegacyFxProvider(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry) || entry.extends !== 'acp')
    return null
  const { extends: _extends, label, description, command, ...rest } = entry
  const usesDefaultCommand = Array.isArray(command)
    && command.length === 2
    && command[0] === 'fx'
    && command[1] === 'acp'
  return {
    enabled: true,
    defaultModeId: 'full-access',
    ...rest,
    ...(label !== undefined && label !== 'fx'
      ? { label }
      : {}),
    ...(description !== undefined && description !== LEGACY_FX_DESCRIPTION
      ? { description }
      : {}),
    ...(command !== undefined && !usesDefaultCommand
      ? { command }
      : {}),
  }
}

function seedProvidersAndProfiles(config, added) {
  config.agents ??= {}
  config.agents.providers ??= {}
  for (const id of Object.keys(PROVIDERS)) {
    if (!(id in config.agents.providers)) {
      config.agents.providers[id] = PROVIDERS[id]
      added.push(`agents.providers.${id}`)
    }
    else if (id === 'fx') {
      const migrated = migrateLegacyFxProvider(config.agents.providers.fx)
      if (migrated) {
        config.agents.providers.fx = migrated
        added.push('agents.providers.fx (migrated to bundled fx-provider)')
      }
    }
  }

  if (existsSync(FX_TERMINAL_PROFILE_MARKER))
    return false

  config.daemon ??= {}
  if (config.daemon.terminalProfiles === undefined) {
    config.daemon.terminalProfiles = [...DEFAULT_TERMINAL_PROFILES, FX_TERMINAL_PROFILE]
    added.push('daemon.terminalProfiles')
  }
  else if (
    Array.isArray(config.daemon.terminalProfiles)
    && !config.daemon.terminalProfiles.some(p => p && (p.id === 'fx' || isFxCommand(p.command)))
  ) {
    config.daemon.terminalProfiles = [...config.daemon.terminalProfiles, FX_TERMINAL_PROFILE]
    added.push('daemon.terminalProfiles.fx')
  }
  return true
}

function seedConfig() {
  const config = existsSync(file)
    ? JSON.parse(readFileSync(file, 'utf8'))
    : { version: 1 }
  const added = []
  for (const [path, value] of Object.entries(SETTINGS)) {
    const keys = path.split('.')
    const key = keys.pop()
    let parent = config
    for (const part of keys)
      parent = parent[part] ??= {}
    if (parent[key] === undefined) {
      parent[key] = value
      added.push(path)
    }
  }
  const shouldMarkTerminalProfile = process.argv.includes('--providers')
    ? seedProvidersAndProfiles(config, added)
    : false
  if (added.length === 0) {
    if (shouldMarkTerminalProfile) {
      mkdirSync(paseoHome, { recursive: true })
      writeFileSync(FX_TERMINAL_PROFILE_MARKER, '')
    }
    log('config already set')
    return
  }
  mkdirSync(dirname(file), { recursive: true })
  const next = `${file}.seed`
  writeFileSync(next, `${JSON.stringify(config, null, 2)}\n`)
  renameSync(next, file)
  if (shouldMarkTerminalProfile)
    writeFileSync(FX_TERMINAL_PROFILE_MARKER, '')
  log(`set ${added.join(', ')}`)
}

function seedSkills() {
  if (existsSync(SKILLS_MARKER)) {
    log('orchestration skills already seeded')
    return
  }
  // Upstream's image records the server's entry script there; the skills ship in the same dist folder.
  const source = join(dirname(dirname(readFileSync('/etc/paseo-server-entry', 'utf8').trim())), 'server', 'skills')
  const names = readdirSync(source, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
  // Any one of them on disk reads as installed to the daemon, which then adds the rest itself.
  const installed = names.some(name => SKILLS_TARGETS.some(dir => existsSync(join(dir, name))))
  if (!installed) {
    for (const dir of SKILLS_TARGETS.slice(0, 2)) {
      for (const name of names)
        cpSync(join(source, name), join(dir, name), { recursive: true })
    }
    log(`installed orchestration skills ${names.join(', ')}`)
  }
  mkdirSync(paseoHome, { recursive: true })
  writeFileSync(SKILLS_MARKER, '')
}

try {
  seedConfig()
}
catch (error) {
  logSkipped('config', error)
}

try {
  seedSkills()
}
catch (error) {
  logSkipped('orchestration skills', error)
}
