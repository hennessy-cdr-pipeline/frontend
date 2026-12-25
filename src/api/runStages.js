export function findCancelableStage(stages) {
    return stages.find(({ status }) => status === "running")
}

export function isSuccessfulRun({ stages }) {
    return ["generation", "mediation"].every((name) =>
        stages.some(({ stage, status }) => stage === name && status === "succeeded"),
    )
}

export function isRunInProgress({ stages }) {
    return (
        Boolean(findCancelableStage(stages)) ||
        (stages.some(({ stage, status }) => stage === "generation" && status === "succeeded") &&
            stages.some(({ stage, status }) => stage === "mediation" && status === "pending"))
    )
}
