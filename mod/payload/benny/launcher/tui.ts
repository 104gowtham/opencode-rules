import { Plugin } from "@opencode/plugin/tui"
import { readdirSync, readFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

const COMMAND_DIR = join(homedir(), ".config", "opencode", "benny", "commands")

type BennyCommand = {
  name: string
  description: string
  text: string
  agent?: string
}

function parseCommand(file: string): BennyCommand {
  const raw = readFileSync(file, "utf8")
  const name = file.replace(/\.md$/, "").split(/[\\/]/).pop() ?? file
  let body = raw.trim()
  let description = ""
  let agent: string | undefined

  if (body.startsWith("---")) {
    const end = body.indexOf("\n---", 3)
    if (end !== -1) {
      const frontmatter = body.slice(3, end)
      body = body.slice(end + 4).trim()
      for (const line of frontmatter.split(/\r?\n/)) {
        const match = /^(description|agent):\s*(.*)$/.exec(line.trim())
        if (!match) continue
        const value = match[2].replace(/^["']|["']$/g, "").trim()
        if (match[1] === "description") description = value
        if (match[1] === "agent") agent = value
      }
    }
  }

  return { name, description, text: body, agent }
}

function loadCommands(): BennyCommand[] {
  try {
    return readdirSync(COMMAND_DIR)
      .filter((file) => file.endsWith(".md"))
      .map((file) => parseCommand(join(COMMAND_DIR, file)))
      .sort((left, right) => left.name.localeCompare(right.name))
  } catch {
    return []
  }
}

export default Plugin.define({
  id: "benny.launcher",
  setup(context) {
    context.keymap.layer(() => ({
      mode: "global",
      priority: 20,
      commands: [
        {
          id: "benny.launcher.open",
          title: "Benny commands",
          group: "Benny",
          palette: true,
          slash: { name: "benny" },
          run: async () => {
            const entries = loadCommands()
            if (entries.length === 0) {
              context.ui.toast.show({
                title: "Benny",
                message: "No private commands found in ~/.config/opencode/benny/commands",
                variant: "error",
              })
              return
            }

            const current = context.ui.router.current()
            const sessionID = current?.type === "session" ? current.sessionID : undefined
            if (!sessionID) {
              context.ui.toast.show({
                title: "Benny",
                message: "Open a session first, then run /benny",
                variant: "error",
              })
              return
            }

            const chosen = await context.ui.dialog.select({
              title: "Benny commands",
              options: entries.map((entry) => ({
                title: `/${entry.name}`,
                value: entry.name,
                description: entry.description,
                category: "Benny",
              })),
              search: (query, options) => {
                const needle = query.toLowerCase()
                return options.filter((option) =>
                  `${option.title} ${option.description ?? ""}`.toLowerCase().includes(needle),
                )
              },
            })
            if (!chosen) return

            const entry = entries.find((item) => item.name === chosen)
            if (!entry) return

            if (entry.agent) {
              try {
                await context.client.session.switchAgent({ sessionID, agent: entry.agent })
              } catch {
                context.ui.toast.show({
                  title: "Benny",
                  message: `Agent ${entry.agent} unavailable - continuing with the current one`,
                  variant: "warning",
                })
              }
            }

            await context.client.session.prompt({ sessionID, text: entry.text })
          },
        },
      ],
      bindings: ["benny.launcher.open"],
    }))
  },
})
