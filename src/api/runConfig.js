import { validateDefectConfig } from "./defectConfig.js"
import { validateLoadProfile } from "./loadProfile.js"

export const int32Max = 2147483647
export const daysMin = 30
export const daysMax = 365
export const defaultDays = 365
export const defaultSeed = 42

const configFields = ["voice_count", "sms_count", "start_date", "days", "seed", "clean", "load_profile", "defects"]

export function runConfigFingerprint(config) {
    return JSON.stringify(config, (key, value) => {
        // Normalize the int64 seed without converting it to a potentially rounded Number.
        if (key === "seed" && value !== undefined) return BigInt(value).toString()

        // JSON object keys are unordered. Keep array order, as in the server's JSONB comparison.
        if (value && typeof value === "object" && !Array.isArray(value)) {
            return Object.fromEntries(
                Object.keys(value)
                    .sort()
                    .map((field) => [field, value[field]]),
            )
        }
        return value
    })
}

export function validateRunConfig(config) {
    const date = config?.start_date
    const timestamp = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(date) : null
    if (!timestamp || Number.isNaN(timestamp.getTime()) || timestamp.toISOString().slice(0, 10) !== date) {
        return "Укажите корректную дату начала."
    }

    if (Object.keys(config).some((field) => !configFields.includes(field))) {
        return "В конфигурации запуска есть неизвестные поля."
    }

    for (const [field, label, min, max] of [
        ["voice_count", "Количество звонков", 0, int32Max],
        ["sms_count", "Количество SMS", 0, int32Max],
        ["days", "Количество дней", daysMin, daysMax],
    ]) {
        const value = config[field]
        if (field === "days" && value === undefined) continue
        if (!Number.isInteger(value) || value < min || value > max) {
            return `${label}: укажите целое число от ${min} до ${max}.`
        }
    }

    if (config.clean !== undefined && typeof config.clean !== "boolean") {
        return "Поле clean должно быть логическим значением."
    }

    if (config.load_profile !== undefined) {
        const error = validateLoadProfile(config.load_profile)
        if (error) return error
    }

    if (config.defects !== undefined) {
        const error = validateDefectConfig(config.defects)
        if (error) return error
    }

    const seed = config.seed
    if (seed === undefined) return
    const validSeed =
        typeof seed === "number" ? Number.isSafeInteger(seed) : typeof seed === "string" && /^[+-]?\d+$/.test(seed)
    if (!validSeed) return "Укажите целое число в поле Seed."
    const value = BigInt(seed)
    if (value < -(2n ** 63n) || value >= 2n ** 63n) return "Seed выходит за диапазон int64."
}
