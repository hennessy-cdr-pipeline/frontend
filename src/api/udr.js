import { ApiError, request, usesMockApi } from "./client.js"
import { listMockMonthlyUdr } from "./mockUdr.js"

export async function getMonthlyUdr(month, signal) {
    if (!/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(month)) {
        throw new ApiError(400, "INVALID_REQUEST", "Укажите отчётный месяц в формате ГГГГ-ММ.")
    }

    const query = new URLSearchParams({ month })
    const text = usesMockApi
        ? JSON.stringify(await listMockMonthlyUdr(month), null, 2)
        : await request(`/api/v1/udr?${query}`, { signal, raw: true })
    const { items } = JSON.parse(text) ?? {}
    if (!Array.isArray(items)) {
        throw new ApiError(200, "INVALID_RESPONSE", "Сервер вернул отчёт в неожиданном формате.")
    }

    // Keep the original text so preview and download preserve every int64 digit.
    return { text, count: items.length }
}
