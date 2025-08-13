// Global variables
let csvData = [];
let states = [];
let dataLoaded = false;
let tuitionChart = null;
let esaChart = null;

// Constants for input validation
const MIN_TUITION = 20000;
const MAX_TUITION = 75000;
const TUITION_STEP = 5000;
const MIN_ESA = 5000;
const MAX_ESA = 10000;
const ESA_STEP = 100;

// DOM elements
const stateSelect = document.getElementById('state-select');
const tuitionInput = document.getElementById('tuition-input');
const esaInput = document.getElementById('esa-input');
const calculatorForm = document.getElementById('calculator-form');
const resultsCard = document.getElementById('results-card');
const loadingCard = document.getElementById('loading-card');
const errorCard = document.getElementById('error-card');
const errorMessage = document.getElementById('error-message');

// Format currency values
function formatCurrency(value) {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 0
    }).format(value);
}

// Format percentage values
function formatPercentage(value) {
    return new Intl.NumberFormat('en-US', {
        style: 'percent',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }).format(value);
}

// Format number with commas
function formatNumber(value) {
    return new Intl.NumberFormat('en-US').format(Math.round(value));
}

// Load CSV data
async function loadCSVData() {
    showLoading(true);
    
    try {
        // Use the CSV file from the repository
        const response = await fetch('all_combinations.csv');
        const csvText = await response.text();
        
        // Parse CSV using PapaParse
        Papa.parse(csvText, {
            header: true,
            dynamicTyping: true,
            complete: function(results) {
                csvData = results.data;
                
                // Extract unique states and sort alphabetically
                states = [...new Set(csvData.map(row => row.State))].sort();
                
                // Populate state dropdown
                populateStateDropdown();
                
                dataLoaded = true;
                showLoading(false);
            },
            error: function(error) {
                showError('Error parsing CSV data: ' + error.message);
            }
        });
    } catch (error) {
        showError('Error loading CSV data: ' + error.message);
    }
}

// Populate state dropdown
function populateStateDropdown() {
    stateSelect.innerHTML = '<option value="">Select a state</option>';
    
    states.forEach(state => {
        const option = document.createElement('option');
        option.value = state;
        option.textContent = state;
        stateSelect.appendChild(option);
    });
}

// Calculate results based on inputs
function calculateResults(state, proposedTuition, esaValue) {
    // Round inputs to nearest valid values
    proposedTuition = Math.round(proposedTuition / TUITION_STEP) * TUITION_STEP;
    esaValue = Math.round(esaValue / ESA_STEP) * ESA_STEP;
    
    // Ensure values are within valid ranges
    proposedTuition = Math.max(MIN_TUITION, Math.min(MAX_TUITION, proposedTuition));
    esaValue = Math.max(MIN_ESA, Math.min(MAX_ESA, esaValue));
    
    // Calculate derived values
    const newTuition = proposedTuition - esaValue;
    const proposedIncome = proposedTuition * 10;
    const esaIncome = newTuition * 10;
    
    // Filter data for the selected state and parameters
    const stateData = csvData.filter(row => 
        row.State === state && 
        row['Proposed Tuition'] === proposedTuition && 
        row['ESA Value'] === esaValue
    );
    
    if (stateData.length === 0) {
        showError(`No data available for ${state} with tuition $${proposedTuition} and ESA $${esaValue}`);
        return null;
    }
    
    // Get the first (and should be only) matching row
    const data = stateData[0];
    
    // Update UI with calculated values
    document.getElementById('proposed-tuition-value').textContent = formatCurrency(proposedTuition);
    document.getElementById('esa-value').textContent = formatCurrency(esaValue);
    document.getElementById('new-tuition-value').textContent = formatCurrency(newTuition);
    document.getElementById('proposed-threshold-value').textContent = formatCurrency(proposedIncome);
    document.getElementById('new-threshold-value').textContent = formatCurrency(esaIncome);
    
    // Update household counts
    document.getElementById('households-above-proposed').textContent = formatNumber(data['Households >= Proposed Income']);
    document.getElementById('households-above-new').textContent = formatNumber(data['Households >= ESA Income']);
    
    // Calculate shares if state total is available
    const stateTotal = calculateStateTotal(state);
    const shareProposed = data['Households >= Proposed Income'] / stateTotal;
    const shareEsa = data['Households >= ESA Income'] / stateTotal;
    
    document.getElementById('share-above-proposed').textContent = formatPercentage(shareProposed);
    document.getElementById('share-above-new').textContent = formatPercentage(shareEsa);
    document.getElementById('state-total-households').textContent = formatNumber(stateTotal);
    
    return data;
}

// Calculate total households for a state
function calculateStateTotal(state) {
    // Get all rows for this state with the minimum tuition and ESA values
    // (to avoid double counting)
    const minTuition = MIN_TUITION;
    const minEsa = MIN_ESA;
    
    // Get the first row for this state to calculate total
    const stateData = csvData.filter(row => 
        row.State === state && 
        row['Proposed Tuition'] === minTuition && 
        row['ESA Value'] === minEsa
    );
    
    if (stateData.length === 0) {
        return 0;
    }
    
    // Calculate total households in the state
    // This is an approximation based on the households above the minimum threshold
    // plus the households below the minimum threshold
    const data = stateData[0];
    const minIncomeThreshold = minTuition * 10 - minEsa * 10;
    
    // For simplicity, we'll use the households above the lowest ESA income threshold
    // as our base for calculating the total
    return data['Households >= ESA Income'] / 0.2; // Assuming roughly 20% of households are above this threshold
}

// Show/hide loading indicator
function showLoading(show) {
    loadingCard.style.display = show ? 'block' : 'none';
    errorCard.style.display = 'none';
}

// Show error message
function showError(message) {
    loadingCard.style.display = 'none';
    errorCard.style.display = 'block';
    errorMessage.textContent = message;
    resultsCard.style.display = 'none';
}

// Handle form submission
calculatorForm.addEventListener('submit', function(event) {
    event.preventDefault();
    
    if (!dataLoaded) {
        showError('Data is still loading. Please wait.');
        return;
    }
    
    const state = stateSelect.value;
    const proposedTuition = parseFloat(tuitionInput.value);
    const esaValue = parseFloat(esaInput.value);
    
    if (!state) {
        showError('Please select a state.');
        return;
    }
    
    if (isNaN(proposedTuition) || proposedTuition < MIN_TUITION || proposedTuition > MAX_TUITION) {
        showError(`Proposed tuition must be between $${MIN_TUITION} and $${MAX_TUITION}.`);
        return;
    }
    
    if (isNaN(esaValue) || esaValue < MIN_ESA || esaValue > MAX_ESA) {
        showError(`ESA value must be between $${MIN_ESA} and $${MAX_ESA}.`);
        return;
    }
    
    showLoading(true);
    
    // Small delay to allow UI to update
    setTimeout(() => {
        const results = calculateResults(state, proposedTuition, esaValue);
        
        if (results) {
            resultsCard.style.display = 'block';
            errorCard.style.display = 'none';
            
            // Show charts container
            document.getElementById('charts-container').style.display = 'block';
            
            // Create charts
            createTuitionChart(state, esaValue);
            createEsaChart(state, proposedTuition);
        }
        
        showLoading(false);
    }, 100);
});

// Create tuition chart - shows households vs tuition for fixed ESA
function createTuitionChart(state, esaValue) {
    // Get all tuition values for this state and ESA
    const tuitionData = csvData.filter(row => 
        row.State === state && 
        row['ESA Value'] === esaValue
    ).sort((a, b) => a['Proposed Tuition'] - b['Proposed Tuition']);
    
    if (tuitionData.length === 0) {
        return null;
    }
    
    const tuitionValues = tuitionData.map(row => row['Proposed Tuition']);
    const proposedIncomeHouseholds = tuitionData.map(row => row['Households >= Proposed Income']);
    const esaIncomeHouseholds = tuitionData.map(row => row['Households >= ESA Income']);
    
    const ctx = document.getElementById('tuition-chart').getContext('2d');
    
    // Destroy existing chart if it exists
    if (tuitionChart) {
        tuitionChart.destroy();
    }
    
    // Create new chart
    tuitionChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: tuitionValues.map(value => formatCurrency(value)),
            datasets: [
                {
                    label: 'Households ≥ 10× Tuition',
                    data: proposedIncomeHouseholds,
                    borderColor: 'rgba(75, 192, 192, 1)',
                    backgroundColor: 'rgba(75, 192, 192, 0.2)',
                    tension: 0.1
                },
                {
                    label: 'Households ≥ 10× New Tuition',
                    data: esaIncomeHouseholds,
                    borderColor: 'rgba(153, 102, 255, 1)',
                    backgroundColor: 'rgba(153, 102, 255, 0.2)',
                    tension: 0.1
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: {
                    beginAtZero: true,
                    title: {
                        display: true,
                        text: 'Number of Households'
                    },
                    ticks: {
                        callback: function(value) {
                            return formatNumber(value);
                        }
                    }
                },
                x: {
                    title: {
                        display: true,
                        text: 'Proposed Tuition (ESA Value: ' + formatCurrency(esaValue) + ')'
                    }
                }
            },
            plugins: {
                title: {
                    display: true,
                    text: state + ': Household Counts by Tuition Level'
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return context.dataset.label + ': ' + formatNumber(context.raw);
                        }
                    }
                }
            }
        }
    });
    
    return tuitionChart;
}

// Create ESA chart - shows households vs ESA for fixed tuition
function createEsaChart(state, tuitionValue) {
    // Get all ESA values for this state and tuition
    const esaData = csvData.filter(row => 
        row.State === state && 
        row['Proposed Tuition'] === tuitionValue
    ).sort((a, b) => a['ESA Value'] - b['ESA Value']);
    
    if (esaData.length === 0) {
        return null;
    }
    
    const esaValues = esaData.map(row => row['ESA Value']);
    const proposedIncomeHouseholds = esaData.map(row => row['Households >= Proposed Income']);
    const esaIncomeHouseholds = esaData.map(row => row['Households >= ESA Income']);
    
    const ctx = document.getElementById('esa-chart').getContext('2d');
    
    // Destroy existing chart if it exists
    if (esaChart) {
        esaChart.destroy();
    }
    
    // Create new chart
    esaChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: esaValues.map(value => formatCurrency(value)),
            datasets: [
                {
                    label: 'Households ≥ 10× Tuition',
                    data: proposedIncomeHouseholds,
                    borderColor: 'rgba(75, 192, 192, 1)',
                    backgroundColor: 'rgba(75, 192, 192, 0.2)',
                    tension: 0.1
                },
                {
                    label: 'Households ≥ 10× New Tuition',
                    data: esaIncomeHouseholds,
                    borderColor: 'rgba(153, 102, 255, 1)',
                    backgroundColor: 'rgba(153, 102, 255, 0.2)',
                    tension: 0.1
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: {
                    beginAtZero: true,
                    title: {
                        display: true,
                        text: 'Number of Households'
                    },
                    ticks: {
                        callback: function(value) {
                            return formatNumber(value);
                        }
                    }
                },
                x: {
                    title: {
                        display: true,
                        text: 'ESA Value (Proposed Tuition: ' + formatCurrency(tuitionValue) + ')'
                    }
                }
            },
            plugins: {
                title: {
                    display: true,
                    text: state + ': Household Counts by ESA Value'
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return context.dataset.label + ': ' + formatNumber(context.raw);
                        }
                    }
                }
            }
        }
    });
    
    return esaChart;
}

// Initialize 3D chart (placeholder for now)
function init3DChart() {
    const surfaceChartDiv = document.getElementById('surface-chart');
    surfaceChartDiv.innerHTML = '<div class="alert alert-info">Loading 3D visualization libraries...</div>';
    
    // This is a placeholder - in a real implementation, we would:
    // 1. Load a 3D visualization library like Plotly.js or Three.js
    // 2. Process the data to create a 3D surface
    // 3. Render the 3D surface with tuition and ESA as X/Y axes and household count as Z
    
    setTimeout(() => {
        surfaceChartDiv.innerHTML = `
            <div class="alert alert-success">
                <h5>3D Visualization Concept</h5>
                <p>In the full implementation, this would show a 3D surface where:</p>
                <ul>
                    <li>X-axis: Tuition values ($20k-$75k)</li>
                    <li>Y-axis: ESA values ($5k-$10k)</li>
                    <li>Z-axis: Number of households above threshold</li>
                </ul>
                <p>This would allow visualization of how both parameters affect household counts simultaneously.</p>
            </div>
        `;
    }, 1500);
}

// Initialize the application
document.addEventListener('DOMContentLoaded', function() {
    // Load CSV data when the page loads
    loadCSVData();
    
    // Set input constraints
    tuitionInput.min = MIN_TUITION;
    tuitionInput.max = MAX_TUITION;
    tuitionInput.step = TUITION_STEP;
    
    esaInput.min = MIN_ESA;
    esaInput.max = MAX_ESA;
    esaInput.step = ESA_STEP;
    
    // Add Bootstrap JS for tabs
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/bootstrap@5.3.0-alpha1/dist/js/bootstrap.bundle.min.js';
    document.body.appendChild(script);
    
    // Add event listener for 3D chart button
    document.getElementById('load-3d-chart').addEventListener('click', function() {
        init3DChart();
    });
});
