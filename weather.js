/* ===================================================
   weather.js – Weather, Elevation & Waterlogging
   =================================================== */

// --------------- Weather API ---------------

/**
 * Fetch current weather conditions for Bangalore.
 */
async function getBangaloreWeather() {
    const key = CONFIG.WEATHER_API_KEY;
    const url =
        'https://api.openweathermap.org/data/2.5/weather?q=Bangalore&appid=' +
        key + '&units=metric';

    try {
        console.log('  🌦️  Fetching Bangalore weather...');
        const response = await fetch(url);
        const data = await response.json();

        const rainfall = (data.rain && data.rain['1h']) || 0;
        const forecast = (data.weather && data.weather[0] && data.weather[0].main) || 'Clear';
        const humidity = (data.main && data.main.humidity) || 0;
        const temp = (data.main && data.main.temp) || 25;

        const result = { rainfall, forecast, humidity, temp };
        console.log('  ✅ Weather:', result);
        return result;
    } catch (error) {
        console.warn('  ⚠️ Weather API failed:', error.message);
        return { rainfall: 0, forecast: 'Clear', humidity: 50, temp: 25 };
    }
}

// --------------- Elevation API ---------------

/**
 * Fetch elevation data for an array of { lat, lng } points.
 */
async function getElevation(points) {
    const key = CONFIG.MAPS_API_KEY;
    const locations = points.map(function (p) { return p.lat + ',' + p.lng; }).join('|');
    const url =
        'https://maps.googleapis.com/maps/api/elevation/json?locations=' +
        locations + '&key=' + key;

    try {
        console.log('  ⛰️  Fetching elevation for ' + points.length + ' points...');
        const response = await fetch(url);
        const data = await response.json();

        if (data.status === 'OK') {
            console.log('  ✅ Elevation data received');
            return data.results; // [{ elevation, location, resolution }]
        }
        console.warn('  ⚠️ Elevation API status:', data.status);
        return [];
    } catch (error) {
        console.warn('  ⚠️ Elevation API failed:', error.message);
        return [];
    }
}

// --------------- Waterlogging Detection ---------------

// Cache weather so we don't call once per route
let _cachedWeather = null;

/**
 * Detect waterlogging risk for a route using elevation + weather data.
 * Returns { risk, message, color, lowPoints, weather, elevationData }.
 */
async function detectWaterloggingRisk(route) {
    // Sample points
    const points = sampleRoutePoints(route, 3);

    // Elevation
    const elevations = await getElevation(points);

    // Weather (cached after first call)
    if (!_cachedWeather) {
        _cachedWeather = await getBangaloreWeather();
    }
    const weather = _cachedWeather;

    // Bangalore average elevation ≈ 920 m. Low-lying areas < 850 m are flood-prone.
    const lowPoints = elevations.filter(function (e) { return e.elevation < 850; });

    const isRaining = weather.rainfall > 0 || weather.forecast === 'Rain' || weather.forecast === 'Drizzle' || weather.forecast === 'Thunderstorm';
    const highHumidity = weather.humidity > 80;
    const hasLowPoints = lowPoints.length >= 1;

    var risk, message, color;

    if (isRaining && hasLowPoints) {
        risk = 'HIGH';
        message = '⚠️ High waterlogging risk';
        color = '#ef4444';
    } else if ((highHumidity || isRaining) && hasLowPoints) {
        risk = 'MEDIUM';
        message = '🌧️ Moderate waterlogging risk';
        color = '#f59e0b';
    } else {
        risk = 'LOW';
        message = '✅ Low waterlogging risk';
        color = '#10b981';
    }

    console.log('  🌊 Waterlogging risk:', risk);

    return {
        risk: risk,
        message: message,
        color: color,
        lowPoints: lowPoints,
        weather: weather,
        elevationData: elevations,
    };
}

// --------------- Cost Savings Calculator ---------------

/**
 * Estimate cost savings of `routeResult` vs `worstResult`.
 */
function calculateSavings(routeResult, worstResult) {
    var qBest = routeResult.analysis.qualityScore;
    var qWorst = worstResult.analysis.qualityScore;
    var leg = routeResult.route.legs[0];
    var worstLeg = worstResult.route.legs[0];
    var km = leg.distance.value / 1000;

    var delta = Math.max(0, qBest - qWorst);

    // Fuel: ₹0.8 / km per quality-point difference
    var fuelSavingsTrip = delta * 0.8 * km;
    // Maintenance: ₹1.5 / km per quality-point difference
    var maintSavingsTrip = delta * 1.5 * km;
    var totalPerTrip = fuelSavingsTrip + maintSavingsTrip;
    var annualSavings = totalPerTrip * 250; // 250 working days

    var timeDiffMinutes = (leg.duration.value - worstLeg.duration.value) / 60;

    return {
        perTrip: Math.round(totalPerTrip),
        annual: Math.round(annualSavings),
        fuel: Math.round(fuelSavingsTrip),
        maintenance: Math.round(maintSavingsTrip),
        timeDiff: Math.round(timeDiffMinutes),
        breakdown: 'Fuel: ₹' + Math.round(fuelSavingsTrip) + ', Maintenance: ₹' + Math.round(maintSavingsTrip),
    };
}

function getWorstRouteResult(results) {
    return results.reduce(function (worst, cur) {
        return cur.analysis.qualityScore < worst.analysis.qualityScore ? cur : worst;
    });
}

function getBestRouteResult(results) {
    return results.reduce(function (best, cur) {
        return cur.analysis.qualityScore > best.analysis.qualityScore ? cur : best;
    });
}
