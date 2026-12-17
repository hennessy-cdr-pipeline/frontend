export const int32Max = 2147483647

export function validateRunConfig(config) {
    const date = config?.start_date
    const timestamp = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(date) : null
    if (!timestamp || Number.isNaN(timestamp.getTime()) || timestamp.toISOString().slice(0, 10) !== date) {
        return "Укажите корректную дату начала."
    }

    for (const [field, label, min] of [
        ["voice_count", "Количество звонков", 0],
        ["sms_count", "Количество SMS", 0],
        ["days", "Количество дней", 1],
    ]) {
        const value = config[field]
        if (field === "days" && value === undefined) continue
        if (!Number.isInteger(value) || value < min || value > int32Max) {
            return `${label}: укажите целое число от ${min} до ${int32Max}.`
        }
    }

    if (config.clean !== undefined && typeof config.clean !== "boolean") {
        return "Поле clean должно быть логическим значением."
    }

    const seed = config.seed
    if (seed === undefined) return
    const validSeed =
        typeof seed === "number" ? Number.isSafeInteger(seed) : typeof seed === "string" && /^[+-]?\d+$/.test(seed)
    if (!validSeed) return "Укажите целое число в поле Seed."
    const value = BigInt(seed)
    if (value < -(2n ** 63n) || value >= 2n ** 63n) return "Seed выходит за диапазон int64."
}
