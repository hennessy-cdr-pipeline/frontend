export function findCancelableStage(stages) {
    const running = stages.find(({ status }) => status === "running")
    if (running) return running

    const generation = stages.find(({ stage }) => stage === "generation")
    if (generation?.status === "pending") return generation
    if (generation?.status === "succeeded") {
        return stages.find(({ stage, status }) => stage === "mediation" && status === "pending")
    }
}
