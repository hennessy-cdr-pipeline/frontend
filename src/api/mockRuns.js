import { findCancelableStage } from "./runStages.js"

const storageKey = "cdr-generation-runs-v1"
const stageDuration = { generation: 5000, mediation: 4000 }
const stageError = {
    generation: "Демонстрационная ошибка записи CDR",
    mediation: "Демонстрационная ошибка обработки CDR при медиации",
}
const stageFailureChance = 0.4

function makeRun(runId, { request_id, config }, status = "running", now = Date.now()) {
    const timestamp = new Date(now).toISOString()
    return {
        run_id: runId,
        request_id,
        seed: config.seed ?? 42,
        config: { seed: 42, days: 365, ...config },
        created_at: timestamp,
        stages: [
            {
                stage: "generation",
                status,
                attempt: 1,
                records_count: 0,
                files_count: 0,
                last_error: null,
                updated_at: timestamp,
            },
            {
                stage: "mediation",
                status: "pending",
                attempt: 0,
                records_count: 0,
                files_count: 0,
                last_error: null,
                updated_at: timestamp,
            },
        ],
    }
}

function generation(run) {
    return run.stages[0]
}

function manifestFiles({ voice_count, sms_count, start_date }) {
    const date = start_date.replaceAll("-", "")
    return [
        { name: `demo_voice_${date}.csv`, records: voice_count, sha256: "1".repeat(64) },
        { name: `demo_sms_${date}.csv`, records: sms_count, sha256: "2".repeat(64) },
    ].filter((file) => file.records > 0)
}

function startStage(stage, timestamp) {
    Object.assign(stage, {
        status: "running",
        attempt: stage.attempt + 1,
        records_count: 0,
        files_count: 0,
        last_error: null,
        updated_at: new Date(timestamp).toISOString(),
    })
}

function completeStage(run, stage, timestamp) {
    Object.assign(stage, {
        status: "succeeded",
        records_count: run.config.voice_count + run.config.sms_count,
        files_count: manifestFiles(run.config).length,
        updated_at: new Date(timestamp).toISOString(),
    })
}

function advanceRun(run, now) {
    const [generationStage, mediationStage] = run.stages
    let changed = false
    for (const stage of run.stages) {
        if (stage === mediationStage && stage.status === "pending" && generationStage.status === "succeeded") {
            startStage(stage, Date.parse(generationStage.updated_at))
            changed = true
        }

        if (stage.status !== "running") continue
        const finishTime = Date.parse(stage.updated_at) + stageDuration[stage.stage]
        if (now < finishTime) continue

        if (Math.random() < stageFailureChance) {
            stage.status = "failed"
            stage.last_error = stageError[stage.stage]
            stage.updated_at = new Date(finishTime).toISOString()
        } else {
            completeStage(run, stage, finishTime)
        }
        changed = true
    }
    return changed
}

function demoRuns() {
    const config = { voice_count: 600, sms_count: 400, start_date: "2026-04-01", days: 30, clean: false }
    const now = Date.now()
    const finished = makeRun(1, { request_id: "demo-completed", config }, "running", now - 120000)
    completeStage(finished, generation(finished), now - 115000)
    const mediation = finished.stages[1]
    startStage(mediation, now - 115000)
    completeStage(finished, mediation, now - 111000)
    const failed = makeRun(2, { request_id: "demo-failed", config }, "failed", now - 60000)
    generation(failed).last_error = stageError.generation
    return [failed, finished]
}

function saveRuns(runs) {
    localStorage.setItem(storageKey, JSON.stringify(runs))
}

function readRuns() {
    const stored = localStorage.getItem(storageKey)
    const runs = stored ? JSON.parse(stored) : demoRuns()
    const now = Date.now()
    let changed = !stored
    for (const run of runs) {
        if (advanceRun(run, now)) changed = true
    }
    if (changed) saveRuns(runs)
    return runs
}

function findRun(runs, id) {
    const run = runs.find(({ run_id }) => run_id === id)
    if (!run) throw new Error("Запуск не найден")
    return run
}

export const mockRuns = {
    async list() {
        return { items: readRuns().map(({ config, ...summary }) => summary) }
    },
    async get(id) {
        return findRun(readRuns(), id)
    },
    async create(request) {
        const runs = readRuns()
        const existing = runs.find(({ request_id }) => request_id === request.request_id)
        if (existing) return { run_id: existing.run_id, status: generation(existing).status }

        const id = (runs[0]?.run_id ?? 0) + 1
        runs.unshift(makeRun(id, request))
        saveRuns(runs)
        return { run_id: id, status: "running" }
    },
    async cancel(id) {
        const runs = readRuns()
        const stage = findCancelableStage(findRun(runs, id).stages)
        if (!stage) throw new Error("Этот запуск уже завершился")
        stage.status = "canceled"
        stage.updated_at = new Date().toISOString()
        saveRuns(runs)
        return { run_id: id }
    },
    async retry(id, stageName) {
        const runs = readRuns()
        const run = findRun(runs, id)
        const stage = run.stages.find(({ stage }) => stage === stageName)
        if (!stage) throw new Error("Этап не найден")
        if (stage.status !== "failed") throw new Error("Повтор доступен после ошибки этапа")

        startStage(stage, Date.now())
        saveRuns(runs)
        return { run_id: id, stage: stageName }
    },
    async manifest(id) {
        const run = findRun(readRuns(), id)
        if (generation(run).status !== "succeeded") throw new Error("Манифест ещё не сформирован")

        const { seed, ...config } = run.config
        return {
            seed,
            config: { ...config, window: "hour", subscribers_sha256: "0".repeat(64) },
            files: manifestFiles(config),
        }
    },
}
