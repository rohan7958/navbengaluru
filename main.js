/* ===================================================
   main.js – Core application logic for NavBengaluru
   =================================================== */

// --------------- DOM References ---------------
const analyzeBtn = document.getElementById('analyzeBtn');
const inputSection = document.getElementById('inputSection');
const loadingState = document.getElementById('loadingState');
const loadingText = document.getElementById('loadingText');
const resultsSection = document.getElementById('resultsSection');
const routeCardsContainer = document.getElementById('routeCards');
const filterSection = document.getElementById('filterSection');

// Store analysis results globally for filtering
let allRouteResults = [];
let latestResults = [];

// --------------- Error Toast ---------------

function showError(message) {
    const toast = document.createElement('div');
    toast.className = 'error-toast';
    toast.innerHTML = '<span class="error-icon">⚠️</span><span>' + message + '</span>';
    document.body.appendChild(toast);

    setTimeout(function () {
        toast.classList.add('fade-out');
        setTimeout(function () { toast.remove(); }, 300);
    }, 5000);
}

// --------------- Progressive Loading ---------------

let _loadingTimers = [];

function showLoading() {
    analyzeBtn.disabled = true;
    analyzeBtn.textContent = 'Analyzing...';
    inputSection.style.display = 'none';
    filterSection.style.display = 'none';
    loadingState.style.display = 'block';
    resultsSection.style.display = 'none';

    if (loadingText) loadingText.textContent = 'Fetching routes from Google Maps...';

    _loadingTimers.push(setTimeout(function () {
        if (loadingText) loadingText.textContent = 'Analyzing road quality with Gemini AI...';
    }, 3000));

    _loadingTimers.push(setTimeout(function () {
        if (loadingText) loadingText.textContent = 'Checking waterlogging risk...';
    }, 12000));

    _loadingTimers.push(setTimeout(function () {
        if (loadingText) loadingText.textContent = 'Almost done — calculating savings...';
    }, 20000));
}

function hideLoading() {
    _loadingTimers.forEach(clearTimeout);
    _loadingTimers = [];
    loadingState.style.display = 'none';
    analyzeBtn.disabled = false;
    analyzeBtn.textContent = 'Analyze Routes';
}

// --------------- analyzeRoutes ---------------

async function analyzeRoutes() {
    // Validate
    if (!startPlace || !startPlace.geometry) {
        showError('Please select a valid start location from the suggestions.');
        return;
    }
    if (!endPlace || !endPlace.geometry) {
        showError('Please select a valid destination from the suggestions.');
        return;
    }

    showLoading();
    clearPreviousResults();
    routeCardsContainer.innerHTML = '';

    try {
        const origin = startPlace.geometry.location;
        const destination = endPlace.geometry.location;

        // Step 1: Directions API
        console.log('📡 Fetching routes from Google Directions API...');
        const routes = await fetchRoutes(origin, destination);
        console.log('✅ Found ' + routes.length + ' route(s)');

        if (!routes || routes.length === 0) {
            throw new Error('No routes found between these locations');
        }

        // Step 2: Gemini + Waterlogging analysis
        const analyzedResults = await analyzeAllRoutes(routes);

        // Sort by quality
        analyzedResults.sort(function (a, b) {
            return b.analysis.qualityScore - a.analysis.qualityScore;
        });

        allRouteResults = analyzedResults;
        latestResults = analyzedResults;

        // Step 3: Display
        displayResults(analyzedResults);

        // Show filters
        filterSection.style.display = 'block';

        console.log('\n🎉 Analysis complete!');
    } catch (err) {
        console.error(err);
        showError('Could not analyse routes: ' + err.message);
        hideLoading();
        inputSection.style.display = 'block';
    }
}

// --------------- Display Results ---------------

function displayResults(results) {
    hideLoading();
    clearPreviousResults();
    routeCardsContainer.innerHTML = '';

    // Draw colour-coded routes (lowest ranked first so best is on top)
    for (var i = results.length - 1; i >= 0; i--) {
        drawAnalyzedRoute(results[i].route, results[i].analysis, i);
    }
    fitMapToRoutes();

    // Render cards
    renderRouteCards(results);
    latestResults = results;

    // Show results
    resultsSection.style.display = 'block';

    // Show legend
    var legend = document.getElementById('mapLegend');
    if (legend) legend.style.display = 'block';
}

// --------------- renderRouteCards ---------------

function renderRouteCards(results) {
    routeCardsContainer.innerHTML = '';

    var worstRoute = getWorstRouteResult(results);
    var bestRoute = getBestRouteResult(results);

    results.forEach(function (item, index) {
        var route = item.route;
        var analysis = item.analysis;
        var waterRisk = item.waterRisk || { risk: 'LOW', message: '✅ Low waterlogging risk', color: '#10b981' };

        var leg = route.legs[0];
        var distance = leg.distance.text;
        var duration = leg.duration.text;
        var summary = route.summary || 'Main route';
        var isBest = analysis.qualityScore === bestRoute.analysis.qualityScore;

        // Badge colour
        var badgeColor =
            analysis.qualityScore >= 8 ? '#10b981' :
                analysis.qualityScore >= 5 ? '#f59e0b' : '#ef4444';

        // Label
        var label = '';
        if (isBest) label = ' 🏆 Smoothest';
        else if (analysis.qualityScore < 5) label = ' ⚠️ Rough';

        // Cost savings
        var savings = calculateSavings(item, worstRoute);

        var card = document.createElement('div');
        card.className = 'route-card' + (isBest ? ' active' : '');

        // Build savings HTML
        var savingsHtml = '';
        if (savings.perTrip > 0) {
            savingsHtml = '' +
                '<div class="savings-section">' +
                '  <h4>💰 Savings vs Worst Route</h4>' +
                '  <div class="savings-grid">' +
                '    <div class="savings-item">' +
                '      <span class="savings-label">This trip</span>' +
                '      <span class="savings-value">₹' + savings.perTrip + '</span>' +
                '    </div>' +
                '    <div class="savings-item">' +
                '      <span class="savings-label">Annual (250 days)</span>' +
                '      <span class="savings-value savings-highlight">₹' + savings.annual.toLocaleString() + '</span>' +
                '    </div>' +
                '  </div>' +
                '  <p class="savings-breakdown">' + savings.breakdown + '</p>' +
                (savings.timeDiff > 0 ? '<p class="time-tradeoff">⏱️ +' + savings.timeDiff + ' min travel time</p>' : '') +
                '</div>';
        }

        card.innerHTML = '' +
            '<div class="route-card-header">' +
            '  <span class="route-card-title">Route ' + (index + 1) + label + '</span>' +
            '  <span class="quality-badge" style="background:' + badgeColor + ';">' +
            analysis.qualityScore.toFixed(1) + '/10' +
            '  </span>' +
            '</div>' +

            '<div class="route-card-stats">' +
            '  <div class="route-card-stat">' +
            '    <span class="stat-label">Distance</span>' +
            '    <span class="stat-value">' + distance + '</span>' +
            '  </div>' +
            '  <div class="route-card-stat">' +
            '    <span class="stat-label">Duration</span>' +
            '    <span class="stat-value">' + duration + '</span>' +
            '  </div>' +
            '</div>' +

            '<div class="waterlogging-badge" style="background:' + waterRisk.color + '18;border:1px solid ' + waterRisk.color + ';color:' + waterRisk.color + ';">' +
            waterRisk.message +
            '</div>' +

            savingsHtml +

            '<div class="quality-breakdown">' +
            '  <h4>Quality Analysis</h4>' +
            '  <div class="quality-metrics">' +
            '    <div class="metric">' +
            '      <div class="metric-row"><span class="metric-label">🛣️ Surface</span><span class="metric-value">' + analysis.surfaceAvg.toFixed(1) + '/10</span></div>' +
            '      <div class="metric-bar"><div class="metric-fill" style="width:' + (analysis.surfaceAvg * 10) + '%;background:' + badgeColor + ';"></div></div>' +
            '    </div>' +
            '    <div class="metric">' +
            '      <div class="metric-row"><span class="metric-label">↔️ Width</span><span class="metric-value">' + analysis.widthAvg.toFixed(1) + '/10</span></div>' +
            '      <div class="metric-bar"><div class="metric-fill" style="width:' + (analysis.widthAvg * 10) + '%;background:' + badgeColor + ';"></div></div>' +
            '    </div>' +
            '    <div class="metric">' +
            '      <div class="metric-row"><span class="metric-label">🚗 Congestion</span><span class="metric-value">' + analysis.congestionAvg.toFixed(1) + '/10</span></div>' +
            '      <div class="metric-bar"><div class="metric-fill" style="width:' + (analysis.congestionAvg * 10) + '%;background:' + badgeColor + ';"></div></div>' +
            '    </div>' +
            '  </div>' +
            '</div>' +

            '<p class="route-summary">via ' + summary + '</p>';

        card.addEventListener('click', (function (idx) {
            return function () { highlightRoute(idx); };
        })(index));

        routeCardsContainer.appendChild(card);
    });
}

// --------------- highlightRoute ---------------

function highlightRoute(activeIndex) {
    // Dim all existing polylines
    currentPolylines.forEach(function (pl) {
        pl.setOptions({ strokeOpacity: 0.2, strokeWeight: 3 });
    });

    // Re-draw selected route on top
    if (latestResults[activeIndex]) {
        var item = latestResults[activeIndex];
        var path = item.route.overview_path;
        var details = item.analysis.details;

        for (var i = 0; i < details.length; i++) {
            var startIdx = Math.floor((i / details.length) * path.length);
            var endIdx = Math.floor(((i + 1) / details.length) * path.length);
            var segmentPath = path.slice(startIdx, Math.min(endIdx + 1, path.length));
            if (segmentPath.length < 2) continue;

            var color = getColorForScore(details[i].surface_score);
            var polyline = new google.maps.Polyline({
                path: segmentPath,
                strokeColor: color,
                strokeOpacity: 1,
                strokeWeight: 6,
                zIndex: 200,
                map: map,
            });
            currentPolylines.push(polyline);
        }
    }

    // Update card styles
    document.querySelectorAll('.route-card').forEach(function (card, i) {
        card.classList.toggle('active', i === activeIndex);
    });
}

// --------------- Filters ---------------

function applyFilters() {
    var filters = {
        avoidNarrow: document.getElementById('avoidNarrow').checked,
        monsoonSafe: document.getElementById('monsoonSafe').checked,
        twoWheeler: document.getElementById('twoWheeler').checked,
    };

    console.log('🔍 Applying filters:', filters);

    var filtered = allRouteResults.filter(function (item) {
        // Avoid narrow lanes
        if (filters.avoidNarrow && item.analysis.widthAvg < 5) {
            console.log('  Filtered: narrow (width ' + item.analysis.widthAvg + ')');
            return false;
        }
        // Monsoon-safe
        if (filters.monsoonSafe && item.waterRisk && item.waterRisk.risk !== 'LOW') {
            console.log('  Filtered: waterlogging risk ' + item.waterRisk.risk);
            return false;
        }
        // Two-wheeler friendly (avoid highways)
        if (filters.twoWheeler) {
            var steps = item.route.legs[0].steps || [];
            var hasHighway = steps.some(function (step) {
                var txt = (step.instructions || '').toLowerCase();
                return txt.includes('highway') || txt.includes('expressway') || txt.includes('flyover');
            });
            if (hasHighway) {
                console.log('  Filtered: highway/expressway');
                return false;
            }
        }
        return true;
    });

    if (filtered.length === 0) {
        showError('No routes match your filter criteria. Try relaxing some filters.');
        return;
    }

    console.log('✅ ' + filtered.length + ' of ' + allRouteResults.length + ' routes match');

    // Update filter count text
    var countEl = document.getElementById('filterCount');
    if (countEl) countEl.textContent = 'Showing ' + filtered.length + ' of ' + allRouteResults.length + ' routes';

    displayResults(filtered);
}

function resetFilters() {
    document.getElementById('avoidNarrow').checked = false;
    document.getElementById('monsoonSafe').checked = false;
    document.getElementById('twoWheeler').checked = false;
    var countEl = document.getElementById('filterCount');
    if (countEl) countEl.textContent = '';
    displayResults(allRouteResults);
}
