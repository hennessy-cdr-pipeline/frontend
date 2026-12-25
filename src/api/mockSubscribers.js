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
