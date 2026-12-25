import { ApiError } from "./client.js"
import { getDemoSubscribers, getMockCatalog } from "./mockSubscribers.js"
import { defaultDays, defaultSeed, runConfigFingerprint, validateRunConfig } from "./runConfig.js"
import { findCancelableStage, isSuccessfulRun } from "./runStages.js"

const storageKey = "cdr-generation-runs"
const stageDuration = { generation: 5000, mediation: 4000 }
const stageError = {
    generation: "Демонстрационная ошибка записи CDR",
    mediation: "Демонстрационная ошибка обработки CDR при медиации",
}
const failedGenerationId = "demo-failed"
const failedMediationId = "demo-mediation-failed"
const stageFailureChance = 0.4

function withDefaults(config) {
    return { seed: defaultSeed, days: defaultDays, clean: false, ...config }
}

function makeRun(runId, { request_id, config }, subscribers, status = "running", now = Date.now()) {
    const timestamp = new Date(now).toISOString()
    return {
        run_id: runId,
        request_id: request_id ?? null,
        submitted_config: structuredClone(config),
        seed: config.seed ?? defaultSeed,
        config: withDefaults(structuredClone(config)),
        subscriber_snapshot: structuredClone(subscribers),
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

function failStage(stage, timestamp) {
    Object.assign(stage, {
        status: "failed",
        last_error: stageError[stage.stage],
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

        const demoRetry = run.request_id === failedGenerationId || run.request_id === failedMediationId
        if (!demoRetry && Math.random() < stageFailureChance) {
            failStage(stage, finishTime)
        } else {
            completeStage(run, stage, finishTime)
        }
        changed = true
    }
    return changed
}

function demoRuns() {
    const config = { voice_count: 600, sms_count: 400, start_date: "2026-04-01", days: 30, clean: false }
    const subscribers = getDemoSubscribers()
    const now = Date.now()
    const finished = makeRun(1, { request_id: "demo-completed", config }, subscribers, "running", now - 120000)
    completeStage(finished, generation(finished), now - 115000)
    const mediation = finished.stages[1]
    startStage(mediation, now - 115000)
    completeStage(finished, mediation, now - 111000)
    const failed = makeRun(2, { request_id: failedGenerationId, config }, subscribers, "running", now - 60000)
    failStage(generation(failed), now - 55000)
    const mediationFailure = makeRun(3, { request_id: failedMediationId, config }, subscribers, "running", now - 30000)
    completeStage(mediationFailure, generation(mediationFailure), now - 25000)
    startStage(mediationFailure.stages[1], now - 25000)
    failStage(mediationFailure.stages[1], now - 21000)
    return [mediationFailure, failed, finished]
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
    const run = runs.find(({ run_id }) => String(run_id) === String(id))
    if (!run) throw new ApiError(404, "NOT_FOUND", "Запуск не найден")
    return run
}

export function getMockReportRun(runId) {
    const runs = readRuns()
    const run =
        runId === undefined
            ? runs
                  .filter(isSuccessfulRun)
                  .reduce((latest, run) => (!latest || BigInt(run.run_id) > BigInt(latest.run_id) ? run : latest), null)
            : findRun(runs, runId)

    if (!run) throw new ApiError(409, "INVALID_STATE", "Нет запусков с двумя успешными этапами.")
    if (!isSuccessfulRun(run)) {
        throw new ApiError(409, "INVALID_STATE", "Выбранный запуск ещё не прошёл оба этапа успешно.")
    }

    return { config: run.config, subscribers: run.subscriber_snapshot }
}

export const mockRuns = {
    async list() {
        return { items: readRuns().map(({ config, submitted_config, subscriber_snapshot, ...summary }) => summary) }
    },
    async get(id) {
        const { submitted_config, subscriber_snapshot, ...details } = findRun(readRuns(), id)
        return details
    },
    async create(request) {
        const validationError = validateRunConfig(request?.config)
        if (validationError) throw new ApiError(400, "INVALID_REQUEST", validationError)
        if (Object.keys(request).some((field) => field !== "request_id" && field !== "config")) {
            throw new ApiError(400, "INVALID_REQUEST", "В запросе на создание запуска есть неизвестные поля.")
        }
        if (request.request_id != null && typeof request.request_id !== "string") {
            throw new ApiError(400, "INVALID_REQUEST", "request_id должен быть строкой.")
        }
        const runs = readRuns()
        const existing =
            request.request_id == null ? null : runs.find(({ request_id }) => request_id === request.request_id)
        if (existing) {
            if (runConfigFingerprint(existing.submitted_config) !== runConfigFingerprint(request.config)) {
                throw new ApiError(409, "CONFLICT", "Этот request_id уже использован с другими параметрами.")
            }
            return { run_id: existing.run_id, status: generation(existing).status }
        }

        const subscribers = getMockCatalog()
        if (subscribers.length === 0) {
            throw new ApiError(409, "INVALID_STATE", "Текущий справочник абонентов пуст.")
        }

        const id = (runs[0]?.run_id ?? 0) + 1
        runs.unshift(makeRun(id, request, subscribers))
        saveRuns(runs)
        return { run_id: id, status: "running" }
    },
    async cancel(id) {
        const runs = readRuns()
        const stage = findCancelableStage(findRun(runs, id).stages)
        if (!stage) throw new ApiError(409, "INVALID_STATE", "У запуска нет выполняющегося этапа.")
        stage.status = "canceled"
        stage.updated_at = new Date().toISOString()
        saveRuns(runs)
        return { run_id: id }
    },
    async retry(id, stageName) {
        const runs = readRuns()
        const run = findRun(runs, id)
        const stage = run.stages.find(({ stage }) => stage === stageName)
        if (!stage) throw new ApiError(400, "INVALID_REQUEST", "Неизвестный этап.")
        if (stage.status !== "failed") throw new ApiError(409, "INVALID_STATE", "Повтор доступен после ошибки этапа.")

        startStage(stage, Date.now())
        saveRuns(runs)
        return { run_id: id, stage: stageName }
    },
    async manifest(id) {
        const run = findRun(readRuns(), id)
        if (generation(run).status !== "succeeded") {
            throw new ApiError(409, "INVALID_STATE", "Манифест ещё не сформирован.")
        }

        const { seed, start_date, days, voice_count, sms_count, clean } = run.config
        const config = {
            start_date,
            days,
            voice_count,
            sms_count,
            clean,
            window: "hour",
            subscribers_sha256: "0".repeat(64),
        }
        return {
            seed,
            config,
            files: manifestFiles(config),
        }
    },
}
