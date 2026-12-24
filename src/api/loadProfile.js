export const weekdays = {
    monday: "Понедельник",
    tuesday: "Вторник",
    wednesday: "Среда",
    thursday: "Четверг",
    friday: "Пятница",
    saturday: "Суббота",
    sunday: "Воскресенье",
}

export const peakStartPattern = "([01][0-9]|2[0-3]):[0-5][0-9]"
export const peakEndPattern = `(${peakStartPattern}|24:00)`

const validStart = new RegExp(`^${peakStartPattern}$`)
const validEnd = new RegExp(`^${peakEndPattern}$`)
const intervalFields = ["from", "to", "increase_percent"]

export function validateLoadProfile(profile) {
    if (!profile || typeof profile !== "object" || Array.isArray(profile)) {
        return "Расписание нагрузки должно быть объектом с днями недели."
    }

    for (const [day, intervals] of Object.entries(profile)) {
        if (!Object.hasOwn(weekdays, day)) return `Неизвестный день недели в расписании: ${day}.`

        const label = weekdays[day]
        if (!Array.isArray(intervals)) return `${label}: укажите список интервалов.`

        for (const [index, interval] of intervals.entries()) {
            const name = `${label}, интервал ${index + 1}`
            if (!interval || typeof interval !== "object" || Array.isArray(interval)) {
                return `${name}: укажите параметры интервала.`
            }
            if (Object.keys(interval).some((field) => !intervalFields.includes(field))) {
                return `${name}: неизвестные поля интервала.`
            }

            const { from, to, increase_percent } = interval
            if (typeof from !== "string" || from.length !== 5 || !validStart.test(from)) {
                return `${name}: начало должно быть от 00:00 до 23:59 в формате ЧЧ:ММ.`
            }
            if (typeof to !== "string" || to.length !== 5 || !validEnd.test(to)) {
                return `${name}: конец должен быть от 00:00 до 24:00 в формате ЧЧ:ММ.`
            }
            if (from >= to) return `${name}: конец должен быть позже начала.`
            if (!Number.isFinite(increase_percent) || increase_percent < 0) {
                return `${name}: укажите неотрицательное число процентов.`
            }
        }

        const sorted = [...intervals].sort((a, b) => a.from.localeCompare(b.from))
        if (sorted.some((interval, index) => index > 0 && interval.from < sorted[index - 1].to)) {
            return `${label}: интервалы не должны пересекаться или повторяться.`
        }
    }
}
