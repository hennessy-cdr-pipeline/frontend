import { ApiError } from "./client.js"
import { mockRuns } from "./mockRuns.js"

function report(msisdn, period, calls, messages) {
    return {
        msisdn,
        period,
        home_plmn: { mcc: "250", mnc: "01" },
        voice: {
            incoming: { events: calls, duration_sec: calls * 120 },
            outgoing: { events: 0, duration_sec: 0 },
            failed_attempts: 0,
        },
        sms: { incoming: 0, outgoing: messages },
        roaming: { events: 0, duration_sec: 0, partner_plmns: [] },
        source_record_count: calls + messages,
        duplicates_skipped: 0,
        partial_records_merged: 0,
        partials_incomplete: false,
        late_records_included: 0,
    }
}

export async function listMockMonthlyUdr(month) {
    const { items: runs } = await mockRuns.list()
    const successful = runs.filter(({ stages }) =>
        ["generation", "mediation"].every((name) =>
            stages.some(({ stage, status }) => stage === name && status === "succeeded"),
        ),
    )
    if (!successful.length) throw new ApiError(409, "INVALID_STATE", "Нет запусков с двумя успешными этапами.")

    const latest = successful.reduce((left, right) => (left.run_id > right.run_id ? left : right))
    const { config } = await mockRuns.get(latest.run_id)
    // The sample events are placed on the first day of the selected run.
    if (!config.start_date.startsWith(month + "-")) return { items: [] }

    const start = new Date(`${month}-01T00:00:00Z`)
    const end = new Date(start)
    end.setUTCMonth(end.getUTCMonth() + 1)
    const period = {
        from: start.toISOString(),
        to: end.toISOString(),
    }
    const items = [
        report("79161234567", period, Math.min(config.voice_count, 3), 0),
        report("79001112233", period, 0, Math.min(config.sms_count, 2)),
    ]
    return { items: items.filter(({ source_record_count }) => source_record_count > 0) }
}
