export const defectFields = [
    {
        name: "failed_attempts_percent",
        label: "Неуспешные попытки вызова",
        defaultPercent: 5,
        description: "Доля всех исходных событий. Неуспешными могут стать только звонки.",
    },
    {
        name: "partial_records_percent",
        label: "Разбиение звонков на части",
        defaultPercent: 1.5,
        description: "Доля успешных звонков длительностью от 300 секунд.",
    },
    {
        name: "duplicates_percent",
        label: "Дубликаты",
        defaultPercent: 0.75,
        description: "Доля уникальных CDR после разбиения.",
    },
    {
        name: "late_records_percent",
        label: "Запоздалые записи",
        defaultPercent: 1.5,
        description: "Доля уникальных CDR после разбиения.",
    },
]

export function validateDefectConfig(defects) {
    if (!defects || typeof defects !== "object" || Array.isArray(defects)) {
        return "Настройки дефектов должны быть объектом с долями в процентах."
    }

    for (const [name, value] of Object.entries(defects)) {
        const field = defectFields.find((field) => field.name === name)
        if (!field) return `Неизвестное поле настройки дефектов: ${name}.`
        if (!Number.isFinite(value) || value < 0 || value > 100) {
            return `${field.label}: укажите число от 0 до 100%.`
        }
    }
}
