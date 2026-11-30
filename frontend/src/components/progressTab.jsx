export default function ProgressTab({ summary, selectedDate, loading = false, error = '' }) {
    const calories = summary?.total_calories ?? 0
    const target = summary?.daily_target ?? 2000
    const remaining = summary?.remaining_calories ?? target
    const percentage = target > 0 ? Math.min(100, Math.max(0, (calories / target) * 100)) : 0

    return (
        <section className="panel" aria-labelledby="progress-title">
            <h2 id="progress-title">Your Progress</h2>
            <p className="hint">Calorie progress for {selectedDate}.</p>
            {loading && <p role="status">Loading daily progress…</p>}
            {error && <p className="error" role="alert">{error}</p>}
            {!loading && !error && !summary && <p className="hint">No progress data available.</p>}
            {!loading && !error && summary && (

                <div className="calorie-dashboard">
                    <div className="calorie-ring"
                        role="progressbar"
                        aria-label="Daily calorie progress"
                        aria-valuenow={Math.round(percentage)}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        style={{ background: `conic-gradient(#236d45 ${percentage}%, #e2eee4 ${percentage}%)` }}
                    >

                        <div className="calorie-ring-center">
                            <span className="calorie-percentage">
                                {Math.round(percentage)}%
                            </span>

                            <span className="calorie-ring-label">
                                Daily target

                            </span>
                        </div>
                    </div>
                    <div className="calorie-stats">
                        <div className="calorie-stat">
                            <h3>Calories Consumed</h3>
                            <p className="calorie-number">
                                {calories.toLocaleString()}
                            </p>

                            <span className="hint">of {target.toLocaleString()} cal</span>
                        </div>
                        <div className="calorie-stat">
                            <h3>Calories Remaining</h3>
                            <p className="calorie-number remaining">
                                {remaining.toLocaleString()}
                            </p>
                            <span className="hint">calories</span>
                        </div>
                    </div>
                </div>


            )}
        </section>
    )
}