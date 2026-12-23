
import Chart from 'chart.js/auto';

// Keep chart instances inside this module
let pieChart = null;
let solveChart = null;

// ------------------------------------------
// EVENT PIE CHART
// ------------------------------------------

export function updatePieChart(allSolves, pieCanvas) {
    const eventTotals = new Map();

    allSolves.forEach(solve => {
        const eventName =
            solve.events?.name ||
            solve.events?.code ||
            'Unknown';

        eventTotals.set(
            eventName,
            (eventTotals.get(eventName) || 0) + 1
        );
    });

    const labels = [...eventTotals.keys()];
    const values = [...eventTotals.values()];

    if (pieChart) {
        pieChart.destroy();
    }

    pieChart = new Chart(pieCanvas, {
        type: 'pie',
        data: {
            labels,
            datasets: [{
                data: values,
                backgroundColor: [
                    '#8b7cff',
                    '#42c6a5',
                    '#ffb454',
                    '#f16f91',
                    '#55a7e8'
                ],
                borderColor: '#171927',
                borderWidth: 3
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: {
                        color: '#ffffff',
                        padding: 20
                    }
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            const total = context.dataset.data.reduce(
                                (sum, value) => sum + value, 0
                            );

                            const percentage = (
                                context.raw / total * 100
                            ).toFixed(1);

                            return `${context.label}: ${context.raw.toLocaleString()} solves (${percentage}%)`;
                        }
                    }
                }
            }
        }
    });
}

// ------------------------------------------
// INDIVIDUAL EVENT PROGRESSION CHART
// ------------------------------------------

export function updateSolveChart(solves, solveCanvas, adjustedTime) {
    const chartData = solves.filter(
        solve => solve.penalty !== 'DNF'
    );

    const labels = chartData.map((solve, index) => index + 1);

    const times = chartData.map(solve =>
        adjustedTime(solve) / 1000
    );

    if (solveChart) {
        solveChart.destroy();
    }

    solveChart = new Chart(solveCanvas, {
        type: 'line',
        data: {
            labels,
            datasets: [{
                label: 'Solve time',
                data: times,
                borderColor: '#8b7cff',
                backgroundColor: 'rgba(139, 124, 255, 0.12)',
                borderWidth: 2,
                pointRadius: 0,
                pointHoverRadius: 5,
                fill: true,
                tension: 0.2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                intersect: false,
                mode: 'index'
            },
            plugins: {
                legend: {
                    labels: {
                        color: '#ffffff'
                    }
                }
            },
            scales: {
                x: {
                    title: {
                        display: true,
                        text: 'Solve number',
                        color: '#969bb1'
                    },
                    ticks: {
                        color: '#969bb1',
                        maxTicksLimit: 10
                    },
                    grid: {
                        color: '#303448'
                    }
                },
                y: {
                    title: {
                        display: true,
                        text: 'Time (seconds)',
                        color: '#969bb1'
                    },
                    ticks: {
                        color: '#969bb1'
                    },
                    grid: {
                        color: '#303448'
                    }
                }
            }
        }
    });
}
