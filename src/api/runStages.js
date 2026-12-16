export function findCancelableStage(stages) {
    return stages.find(({ status }) => status === "running")
}
