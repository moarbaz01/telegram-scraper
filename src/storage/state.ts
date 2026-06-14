import { mkdir, readFile, writeFile } from "node:fs/promises"
import { dirname } from "node:path"

const STATE_FILE = "data/poller-state.json"

export type PollerState = {
  version: 1
  groupWatermarks: Record<string, number>
}

const defaultState: PollerState = {
  version: 1,
  groupWatermarks: {},
}

export async function loadPollerState(): Promise<PollerState> {
  try {
    const raw = await readFile(STATE_FILE, "utf8")
    const parsed = JSON.parse(raw) as Partial<PollerState>

    return {
      version: 1,
      groupWatermarks: parsed.groupWatermarks ?? {},
    }
  } catch (err: any) {
    if (err.code !== "ENOENT") {
      console.warn(`Could not read ${STATE_FILE}:`, err.message)
    }

    return { ...defaultState }
  }
}

export async function savePollerState(state: PollerState): Promise<void> {
  await mkdir(dirname(STATE_FILE), { recursive: true })
  await writeFile(STATE_FILE, JSON.stringify(state, null, 2))
}
