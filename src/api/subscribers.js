import { ApiError, request, usesMockApi } from "./client.js"
import { getMockCatalog } from "./mockSubscribers.js"
import { validateMsisdn } from "./msisdn.js"

const path = "/api/v1/subscribers"
export const subscriberFields = ["msisdn", "imsi", "mcc", "mnc", "registration_date", "profile"]

function isSubscriber(item) {
    return subscriberFields.every((field) => typeof item?.[field] === "string")
}

export async function listSubscribers(signal) {
    const text = usesMockApi
        ? JSON.stringify({ items: getMockCatalog() }, null, 2)
        : await request(`${path}?scope=catalog`, { signal, raw: true })
    const { items } = JSON.parse(text) ?? {}
    if (!Array.isArray(items) || !items.every(isSubscriber)) {
        throw new ApiError(200, "INVALID_RESPONSE", "Сервер вернул справочник в неожиданном формате.")
    }
    return { text, items }
}

export async function getSubscriber(msisdn, signal) {
    validateMsisdn(msisdn)
    if (usesMockApi) {
        const subscriber = getMockCatalog().find((item) => item.msisdn === msisdn)
        if (!subscriber) throw new ApiError(404, "NOT_FOUND", "Абонент не найден.")
        return { text: JSON.stringify(subscriber, null, 2) }
    }

    const text = await request(`${path}/${encodeURIComponent(msisdn)}?scope=catalog`, { signal, raw: true })
    const subscriber = JSON.parse(text)
    if (!isSubscriber(subscriber) || subscriber.msisdn !== msisdn) {
        throw new ApiError(200, "INVALID_RESPONSE", "Сервер вернул информацию об абоненте в неожиданном формате.")
    }
    return { text }
}
