export function logPerformance(operation, startedAt) {
    if (process.env.PERFORMANCE_LOGS !== "true")
        return;
    console.info(JSON.stringify({
        event: "app.performance",
        operation,
        durationMs: Math.round(performance.now() - startedAt),
    }));
}
