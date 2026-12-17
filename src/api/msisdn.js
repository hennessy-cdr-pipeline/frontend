import { ApiError } from "./client.js"

export const msisdnPattern = "[0-9]{1,15}"
const validMsisdn = new RegExp(`^${msisdnPattern}$`)

export function validateMsisdn(msisdn) {
    if (typeof msisdn !== "string" || !validMsisdn.test(msisdn)) {
        throw new ApiError(400, "INVALID_REQUEST", "Укажите номер абонента из 1–15 цифр без знака +.")
    }
}
