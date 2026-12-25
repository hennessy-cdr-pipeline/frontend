import { ApiError } from "./client.js"

const catalogMsisdnPattern = "7[0-9]{10}"

export const subscriberNumberFields = [
    {
        name: "msisdn",
        label: "Номер абонента (MSISDN)",
        pattern: catalogMsisdnPattern,
        maxlength: 11,
        hint: "11 цифр, начиная с 7",
    },
    { name: "imsi", label: "IMSI", pattern: "[0-9]{1,15}", maxlength: 15, hint: "От 1 до 15 цифр" },
    { name: "mcc", label: "MCC", pattern: "[0-9]{3}", maxlength: 3, hint: "3 цифры" },
    { name: "mnc", label: "MNC", pattern: "[0-9]{2,3}", maxlength: 3, hint: "2 или 3 цифры" },
]

export const subscriberFields = [...subscriberNumberFields.map(({ name }) => name), "registration_date", "profile"]

export const subscriberProfiles = ["private", "business", "light_user", "roamer", "heavy_user"]

export const subscriberDefaults = { mcc: "250", mnc: "01", profile: "private" }

export function validateCreateSubscriber(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw new ApiError(400, "INVALID_REQUEST", "Настройки абонента должны быть JSON-объектом.")
    }

    for (const [name, value] of Object.entries(body)) {
        if (!subscriberFields.includes(name)) {
            throw new ApiError(400, "INVALID_REQUEST", `Неизвестное поле абонента: ${name}.`)
        }
        if (typeof value !== "string" || value === "") {
            throw new ApiError(400, "INVALID_REQUEST", `Поле ${name} должно быть непустой строкой.`)
        }
    }

    for (const { name, pattern, hint } of subscriberNumberFields) {
        if (body[name] !== undefined && !new RegExp(`^${pattern}$`).test(body[name])) {
            throw new ApiError(400, "INVALID_REQUEST", `Некорректное поле ${name}. ${hint}.`)
        }
    }

    if (body.registration_date !== undefined) {
        const date = body.registration_date
        const timestamp = new Date(`${date}T00:00:00Z`)
        if (
            !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
            date.startsWith("0000-") ||
            Number.isNaN(timestamp.getTime()) ||
            timestamp.toISOString().slice(0, 10) !== date
        ) {
            throw new ApiError(400, "INVALID_REQUEST", "Укажите корректную дату регистрации.")
        }
    }

    if (body.profile !== undefined && !subscriberProfiles.includes(body.profile)) {
        throw new ApiError(400, "INVALID_REQUEST", "Неизвестный профиль абонента.")
    }
}

export function validateDeleteSubscriber(msisdn) {
    if (typeof msisdn !== "string" || !new RegExp(`^${catalogMsisdnPattern}$`).test(msisdn)) {
        throw new ApiError(400, "INVALID_REQUEST", "Укажите номер абонента из 11 цифр, начиная с 7.")
    }
}
