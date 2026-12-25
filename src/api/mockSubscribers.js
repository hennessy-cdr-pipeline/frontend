import { ApiError } from "./client.js"
import { subscriberDefaults, validateCreateSubscriber, validateDeleteSubscriber } from "./subscriberConfig.js"

const storageKey = "cdr-subscriber-catalog"

const demoSubscribers = [
    {
        msisdn: "79161234567",
        imsi: "250011234567890",
        mcc: "250",
        mnc: "01",
        registration_date: "2024-03-12",
        profile: "private",
    },
    {
        msisdn: "79001112233",
        imsi: "250010987654321",
        mcc: "250",
        mnc: "01",
        registration_date: "2025-01-20",
        profile: "roamer",
    },
    {
        msisdn: "79001112244",
        imsi: "250010987654322",
        mcc: "250",
        mnc: "01",
        registration_date: "2025-07-10",
        profile: "light_user",
    },
]

export function getDemoSubscribers() {
    return structuredClone(demoSubscribers)
}

export function getMockCatalog() {
    const stored = localStorage.getItem(storageKey)
    if (stored !== null) return JSON.parse(stored)

    const subscribers = getDemoSubscribers()
    saveMockCatalog(subscribers)
    return subscribers
}

export function saveMockCatalog(subscribers) {
    localStorage.setItem(storageKey, JSON.stringify(subscribers))
}

function uniqueNumber(prefix, length, used) {
    const suffixLength = length - prefix.length
    for (let suffix = 0; suffix < 10 ** suffixLength; suffix++) {
        const number = prefix + String(suffix).padStart(suffixLength, "0")
        if (!used.has(number)) return number
    }
    throw new ApiError(500, "INTERNAL_ERROR", "Не удалось подобрать свободный номер абонента.")
}

export function createMockSubscriber(body) {
    validateCreateSubscriber(body)

    const catalog = getMockCatalog()
    const numbers = new Set(catalog.map(({ msisdn }) => msisdn))
    const identities = new Set(catalog.map(({ imsi }) => imsi))
    if (numbers.has(body.msisdn)) {
        throw new ApiError(409, "INVALID_STATE", "Абонент с таким MSISDN уже существует.")
    }
    if (identities.has(body.imsi)) {
        throw new ApiError(409, "INVALID_STATE", "Абонент с таким IMSI уже существует.")
    }

    const mcc = body.mcc ?? subscriberDefaults.mcc
    const mnc = body.mnc ?? subscriberDefaults.mnc
    const moscowOffsetMs = 3 * 60 * 60 * 1000
    const subscriber = {
        msisdn: body.msisdn ?? uniqueNumber("7", 11, numbers),
        imsi: body.imsi ?? uniqueNumber(mcc + mnc, 15, identities),
        mcc,
        mnc,
        registration_date: body.registration_date ?? new Date(Date.now() + moscowOffsetMs).toISOString().slice(0, 10),
        profile: body.profile ?? subscriberDefaults.profile,
    }

    saveMockCatalog([...catalog, subscriber])
    return subscriber
}

export function deleteMockSubscriber(msisdn) {
    validateDeleteSubscriber(msisdn)
    const catalog = getMockCatalog()
    const remaining = catalog.filter((subscriber) => subscriber.msisdn !== msisdn)
    if (remaining.length === catalog.length) {
        throw new ApiError(404, "NOT_FOUND", "Абонент не найден.")
    }
    saveMockCatalog(remaining)
}
