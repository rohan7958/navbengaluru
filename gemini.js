/* ===================================================
   gemini.js – Gemini Vision AI + Street View analysis
   =================================================== */

const GEMINI_URL =
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';

// --------------- Helpers ---------------

/**
 * Race a promise against a timeout.
 */
function withTimeout(promise, ms) {
    return Promise.race([
        promise,
        new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Timeout')), ms)
        ),
    ]);
}

/**
 * Return fallback analysis scores when the API call fails.
 */
function fallbackAnalysis(reason) {
    return {
        width_score: 6,
        surface_score: 6,
        congestion_score: 6,
        suitable_for: 'Both',
        confidence: 0.5,
        reasoning: 'Fallback estimate (' + reason + ')',
    };
}

// --------------- Street View ---------------

/**
 * Fetch a Google Street View image for (lat, lng) and return its base64
 * representation (without the data-URL prefix).
 */
async function getStreetViewBase64(lat, lng) {
    const key = CONFIG.MAPS_API_KEY;
    const url =
        'https://maps.googleapis.com/maps/api/streetview?size=640x640' +
        '&location=' + lat + ',' + lng +
        '&fov=90&heading=0&pitch=0&key=' + key;

    const response = await fetch(url);
    const blob = await response.blob();

    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
            // Strip the "data:image/…;base64," prefix
            const base64 = reader.result.split(',')[1];
            resolve(base64);
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });
}

// --------------- Gemini Vision ---------------

/**
 * Analyse the road at (lat, lng) using a Street View image + Gemini Vision.
 * Returns an object with width_score, surface_score, congestion_score, etc.
 */
async function analyzeRoadFromStreetView(lat, lng) {
    try {
        console.log(`  📸 Fetching Street View for (${lat.toFixed(4)}, ${lng.toFixed(4)})...`);
        const base64Image = await getStreetViewBase64(lat, lng);

        const prompt = `You are analyzing a road in Bangalore, India for navigation quality assessment.

Based on this street view image, score the following aspects (1-10 scale):

1. Road Width: How wide is the road? (1=very narrow lane, 10=wide 4-lane road)
2. Surface Quality: Road condition (1=severe potholes/unpaved, 10=smooth asphalt)
3. Traffic Congestion: Visual indicators (1=heavily congested, 10=clear)
4. Suitable For: "Car", "Bike", or "Both"

Return ONLY a valid JSON object with this EXACT format (no markdown, no extra text):
{
  "width_score": 8,
  "surface_score": 6,
  "congestion_score": 5,
  "suitable_for": "Both",
  "confidence": 0.85,
  "reasoning": "Wide arterial road with some visible potholes on edges, moderate traffic."
}`;

        console.log(`  🤖 Calling Gemini Vision API...`);
        const response = await withTimeout(
            fetch(GEMINI_URL + '?key=' + CONFIG.GEMINI_API_KEY, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{
                        parts: [
                            { text: prompt },
                            {
                                inline_data: {
                                    mime_type: 'image/jpeg',
                                    data: base64Image,
                                },
                            },
                        ],
                    }],
                    generationConfig: {
                        temperature: 0.2,
                        maxOutputTokens: 300,
                        topP: 0.8,
                        topK: 10,
                    },
                }),
            }),
            15000 // 15-second timeout
        );

        const data = await response.json();

        // Extract text from Gemini response
        let text = (data?.candidates?.[0]?.content?.parts?.[0]?.text) || '{}';

        // Strip markdown fences if present
        text = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();

        const analysis = JSON.parse(text);

        // Validate / normalise — Gemini sometimes uses different key names
        if (typeof analysis.width_score !== 'number') analysis.width_score = Number(analysis.road_width) || 6;
        if (typeof analysis.surface_score !== 'number') analysis.surface_score = Number(analysis.road_surface) || 6;
        if (typeof analysis.congestion_score !== 'number') analysis.congestion_score = Number(analysis.traffic_congestion) || 6;

        console.log(`  ✅ Analyzed (${lat.toFixed(4)}, ${lng.toFixed(4)}):`, analysis);
        return analysis;

    } catch (error) {
        console.warn(`  ⚠️ Analysis failed for (${lat.toFixed(4)}, ${lng.toFixed(4)}):`, error.message);
        return fallbackAnalysis(error.message);
    }
}

// --------------- Route-level analysis ---------------

/**
 * Sample `numSamples` evenly-spaced points along a route's polyline.
 */
function sampleRoutePoints(route, numSamples) {
    numSamples = numSamples || 3;
    const path = route.overview_path; // array of LatLng objects
    const totalPoints = path.length;

    if (totalPoints <= numSamples) {
        return path.map((p, i) => ({
            lat: p.lat(),
            lng: p.lng(),
            index: i,
        }));
    }

    const step = Math.floor(totalPoints / (numSamples + 1)); // avoid first/last exact endpoints
    const points = [];
    for (let i = 1; i <= numSamples; i++) {
        const idx = i * step;
        const point = path[Math.min(idx, totalPoints - 1)];
        points.push({
            lat: point.lat(),
            lng: point.lng(),
            index: i - 1,
        });
    }
    return points;
}

/**
 * Analyse a single route by sampling points and calling Gemini for each.
 */
async function analyzeRouteQuality(route, routeIndex) {
    console.log(`\n🛣️  Analyzing Route ${routeIndex + 1}...`);

    const points = sampleRoutePoints(route, 3);
    console.log(`  📍 Sampled ${points.length} points`);

    // Analyse all sample points in parallel
    const analyses = await Promise.all(
        points.map((pt) => analyzeRoadFromStreetView(pt.lat, pt.lng))
    );

    // Average helper
    const avg = (arr) => arr.reduce((s, v) => s + v, 0) / arr.length;

    const widthAvg = avg(analyses.map((a) => (typeof a.width_score === 'number' ? a.width_score : 6)));
    const surfaceAvg = avg(analyses.map((a) => (typeof a.surface_score === 'number' ? a.surface_score : 6)));
    const congestionAvg = avg(analyses.map((a) => (typeof a.congestion_score === 'number' ? a.congestion_score : 6)));

    // Weighted overall: surface 50 %, width 30 %, congestion 20 %
    const qualityScore = surfaceAvg * 0.5 + widthAvg * 0.3 + congestionAvg * 0.2;

    const result = {
        qualityScore: Math.round(qualityScore * 10) / 10,
        widthAvg: Math.round(widthAvg * 10) / 10,
        surfaceAvg: Math.round(surfaceAvg * 10) / 10,
        congestionAvg: Math.round(congestionAvg * 10) / 10,
        details: analyses,
        samplePoints: points,
    };

    console.log(`  🏁 Route ${routeIndex + 1} quality score: ${result.qualityScore}/10`);
    return result;
}

/**
 * Analyse all routes in parallel and return an array of
 * { route, analysis, waterRisk } objects.
 */
async function analyzeAllRoutes(routes) {
    console.log(`\n🚀 Starting analysis for ${routes.length} routes (quality + waterlogging)...`);

    // Reset cached weather for each fresh analysis
    _cachedWeather = null;

    const results = await Promise.all(
        routes.map(async (route, i) => {
            const quality = await analyzeRouteQuality(route, i);
            const waterRisk = await detectWaterloggingRisk(route);
            return {
                route: route,
                analysis: quality,
                waterRisk: waterRisk,
            };
        })
    );

    return results;
}

