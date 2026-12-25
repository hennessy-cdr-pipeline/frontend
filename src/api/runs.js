import { request, stringifyRun, usesMockApi } from "./client.js"
import { mockRuns } from "./mockRuns.js"

const path = "/api/v1/runs"
const runPath = (id) => `${path}/${encodeURIComponent(id)}`

const httpRuns = {
    list: (signal) => request(path, { signal }),
    get: (id, signal) => request(runPath(id), { signal }),
    create: (body, signal) => request(path, { method: "POST", body, signal }),
    cancel: (id, signal) => request(`${runPath(id)}/cancel`, { method: "POST", signal }),
    retry: (id, stage, signal) => request(`${runPath(id)}/retry`, { method: "POST", body: { stage }, signal }),
    manifest: (id, signal) => request(`${runPath(id)}/manifest`, { signal, raw: true }),
}

export const runsApi = usesMockApi
    ? { ...mockRuns, manifest: async (id) => stringifyRun(await mockRuns.manifest(id), 2) }
    : httpRuns
