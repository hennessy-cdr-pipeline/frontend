import { ApiError, request, usesMockApi } from "./client.js"
import { mockSubscribers } from "./mockSubscribers.js"

export const subscriberFields = ["msisdn", "imsi", "mcc", "mnc", "registration_date", "profile"]

export async function listSubscribers(signal) {
    const text = usesMockApi
        ? JSON.stringify({ items: mockSubscribers }, null, 2)
        : await request("/api/v1/subscribers", { signal, raw: true })
    const { items } = JSON.parse(text) ?? {}
    if (
        !Array.isArray(items) ||
        !items.every((item) => subscriberFields.every((field) => typeof item?.[field] === "string"))
    ) {
        throw new ApiError(200, "INVALID_RESPONSE", "Сервер вернул справочник в неожиданном формате.")
    }
    return { text, items }
}
