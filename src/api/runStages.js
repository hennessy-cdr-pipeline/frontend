export function findCancelableStage(stages) {
    return stages.find(({ status }) => status === "running")
}

export function isSuccessfulRun({ stages }) {
    return ["generation", "mediation"].every((name) =>
        stages.some(({ stage, status }) => stage === name && status === "succeeded"),
    )
}
