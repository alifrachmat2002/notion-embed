export default function LogPlaceholderPage() {
    return (
        <div className="space-y-4">
            <header>
                <h1 className="text-2xl font-semibold tracking-tight text-strong">
                    Log Workout
                </h1>
                <p className="mt-1 text-sm text-muted">
                    Quick-Log for strength sets and cardio runs.
                </p>
            </header>
            <section className="rounded-xl border border-border bg-card p-6 text-sm text-muted">
                Quick-Log entry will be enabled once passphrase auth and logging
                are wired up.
            </section>
        </div>
    );
}
