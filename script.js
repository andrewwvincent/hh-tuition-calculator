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

// Global variable to track if 3D chart has been created
let is3DChartCreated = false;

// Initialize 3D chart with Plotly.js
function init3DChart() {
    const surfaceChartDiv = document.getElementById('surface-chart');
    surfaceChartDiv.innerHTML = '<div class="alert alert-info">Generating 3D surface plot...</div>';
    
    // Show the refresh button once chart is being created
    document.getElementById('refresh-3d-chart').style.display = 'inline-block';
    
    // Get the selected state
    const state = stateSelect.value;
    if (!state) {
        surfaceChartDiv.innerHTML = '<div class="alert alert-warning">Please select a state first</div>';
        return;
    }
    
    // Make sure data is loaded
    if (!dataLoaded || !csvData) {
        surfaceChartDiv.innerHTML = '<div class="alert alert-warning">Data is still loading. Please wait.</div>';
        return;
    }
    
    // Filter data for the selected state
    const stateData = csvData.filter(row => row.State === state);
    if (stateData.length === 0) {
        surfaceChartDiv.innerHTML = '<div class="alert alert-danger">No data available for selected state</div>';
        return;
    }
    
    // Create arrays for the 3D surface plot
    const tuitionValues = [...new Set(stateData.map(row => parseFloat(row['Proposed Tuition'])))].sort((a, b) => a - b);
    const esaValues = [...new Set(stateData.map(row => parseFloat(row['ESA Value'])))].sort((a, b) => a - b);
    
    // Log data for debugging
    console.log('State data sample:', stateData.slice(0, 3));
    console.log('Tuition values:', tuitionValues);
    console.log('ESA values:', esaValues);
    
    // Create z-value arrays for both metrics
    const zProposed = [];
    const zESA = [];
    
    // For each ESA value, create a row of household counts for each tuition value
    esaValues.forEach(esa => {
        const proposedRow = [];
        const esaRow = [];
        
        tuitionValues.forEach(tuition => {
            // Find the matching data row
            const dataRow = stateData.find(row => 
                parseFloat(row['Proposed Tuition']) === tuition && 
                parseFloat(row['ESA Value']) === esa
            );
            
            if (dataRow) {
                // Parse the household count values, handling different data types
                let proposedCount, esaCount;
                
                // Check if the values exist and handle different data types
                const proposedValue = dataRow['Households >= Proposed Income'];
                const esaValue = dataRow['Households >= ESA Income'];
                
                // Log the actual values and types for debugging
                console.log('Proposed value:', proposedValue, 'type:', typeof proposedValue);
                console.log('ESA value:', esaValue, 'type:', typeof esaValue);
                
                // Safe parsing regardless of type
                if (typeof proposedValue === 'string') {
                    proposedCount = parseInt(proposedValue.replace(/,/g, ''));
                } else {
                    proposedCount = parseInt(proposedValue);
                }
                
                if (typeof esaValue === 'string') {
                    esaCount = parseInt(esaValue.replace(/,/g, ''));
                } else {
                    esaCount = parseInt(esaValue);
                }
                
                proposedRow.push(proposedCount);
                esaRow.push(esaCount);
            } else {
                proposedRow.push(null);
                esaRow.push(null);
            }
        });
        
        zProposed.push(proposedRow);
        zESA.push(esaRow);
    });
    
    // Clear the container and prepare for Plotly
    surfaceChartDiv.innerHTML = '';
    surfaceChartDiv.style.height = '100%';
    surfaceChartDiv.style.width = '100%';
    surfaceChartDiv.className = ''; // Remove flex classes that might interfere with Plotly
    
    // Create the 3D surface plots
    const data = [
        {
            type: 'surface',
            x: tuitionValues,
            y: esaValues,
            z: zProposed,
            colorscale: 'Viridis',
            name: 'Households ≥ 10× Tuition',
            showscale: false,
            opacity: 0.9,
            contours: {
                z: {
                    show: true,
                    usecolormap: true,
                    highlightcolor: "#42f5ef",
                    project: {z: true}
                }
            }
        },
        {
            type: 'surface',
            x: tuitionValues,
            y: esaValues,
            z: zESA,
            colorscale: 'Cividis',
            name: 'Households ≥ 10× New Tuition',
            showscale: false,
            opacity: 0.8,
            contours: {
                z: {
                    show: true,
                    usecolormap: true,
                    highlightcolor: "#f542f5",
                    project: {z: true}
                }
            }
        }
    ];
    
    const layout = {
        title: `3D Surface Plot for ${state}`,
        autosize: true,
        margin: {l: 10, r: 10, b: 40, t: 60, pad: 0},
        scene: {
            xaxis: {title: 'Proposed Tuition ($)'},
            yaxis: {title: 'ESA Value ($)'},
            zaxis: {title: 'Number of Households'},
            camera: {
                eye: {x: 1.5, y: 1.5, z: 1}
            }
        },
        legend: {
            x: 0,
            y: 1,
            traceorder: 'normal',
            font: {size: 12},
            bgcolor: 'rgba(255,255,255,0.5)'
        },
        width: null,  // Let Plotly use container width
        height: null  // Let Plotly use container height
    };
    
    const config = {
        responsive: true,
        displayModeBar: true,
        displaylogo: false,
        scrollZoom: true,
        modeBarButtonsToRemove: ['toImage', 'sendDataToCloud'],
        modeBarButtonsToAdd: ['resetCameraLastSave3d']
    };
    
    Plotly.newPlot(surfaceChartDiv, data, layout, config);
    
    // Mark that the 3D chart has been created
    is3DChartCreated = true;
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
    
    // Add event listener for 3D chart refresh button
    document.getElementById('refresh-3d-chart').addEventListener('click', function() {
        if (is3DChartCreated) {
            init3DChart(); // Regenerate the chart with current state selection
        }
    });
});
