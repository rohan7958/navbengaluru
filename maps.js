/* ===================================================
   maps.js – Google Maps integration for NavBengaluru
   =================================================== */

// --------------- Globals ---------------
let map = null;
let directionsService = null;
let startAutocomplete = null;
let endAutocomplete = null;
let startPlace = null;
let endPlace = null;
let currentPolylines = [];

// Bangalore centre & bounds
const BANGALORE_CENTER = { lat: 12.9716, lng: 77.5946 };
const BANGALORE_BOUNDS = {
    north: 13.1738,
    south: 12.7342,
    east: 77.8535,
    west: 77.3461,
};

// Route colors
const ROUTE_COLORS = ['#3b82f6', '#9ca3af', '#9ca3af'];

// --------------- initMap (callback) ---------------
function initMap() {
    map = new google.maps.Map(document.getElementById('map'), {
        center: BANGALORE_CENTER,
        zoom: 12,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: true,
        zoomControl: true,
        styles: [
            {
                featureType: 'poi',
                stylers: [{ visibility: 'simplified' }],
            },
        ],
    });

    directionsService = new google.maps.DirectionsService();
    setupAutocomplete();
}

// --------------- Autocomplete ---------------
function setupAutocomplete() {
    const options = {
        bounds: new google.maps.LatLngBounds(
            { lat: BANGALORE_BOUNDS.south, lng: BANGALORE_BOUNDS.west },
            { lat: BANGALORE_BOUNDS.north, lng: BANGALORE_BOUNDS.east }
        ),
        componentRestrictions: { country: 'in' },
        fields: ['place_id', 'geometry', 'name', 'formatted_address'],
        strictBounds: false,
    };

    startAutocomplete = new google.maps.places.Autocomplete(
        document.getElementById('startInput'),
        options
    );

    endAutocomplete = new google.maps.places.Autocomplete(
        document.getElementById('endInput'),
        options
    );

    startAutocomplete.addListener('place_changed', () => {
        startPlace = startAutocomplete.getPlace();
    });

    endAutocomplete.addListener('place_changed', () => {
        endPlace = endAutocomplete.getPlace();
    });
}

// --------------- Directions ---------------

/**
 * Fetch up to 3 alternative routes between start and end.
 * Returns a Promise that resolves with the routes array.
 */
function fetchRoutes(origin, destination) {
    return new Promise((resolve, reject) => {
        directionsService.route(
            {
                origin: origin,
                destination: destination,
                travelMode: google.maps.TravelMode.DRIVING,
                provideRouteAlternatives: true,
                region: 'in',
            },
            (result, status) => {
                if (status === google.maps.DirectionsStatus.OK) {
                    // Limit to 3 routes max
                    const routes = result.routes.slice(0, 3);
                    resolve(routes);
                } else {
                    reject(new Error('Directions request failed: ' + status));
                }
            }
        );
    });
}

// --------------- Drawing ---------------

/**
 * Draw a single route polyline on the map.
 */
function drawRoute(route, color, index) {
    const path = route.overview_path;
    const polyline = new google.maps.Polyline({
        path: path,
        strokeColor: color,
        strokeOpacity: index === 0 ? 1 : 0.55,
        strokeWeight: index === 0 ? 5 : 4,
        zIndex: index === 0 ? 10 : 1,
        map: map,
    });
    currentPolylines.push(polyline);
    return polyline;
}

/**
 * Fit the map to show all current polylines.
 */
function fitMapToRoutes() {
    if (currentPolylines.length === 0) return;
    const bounds = new google.maps.LatLngBounds();
    currentPolylines.forEach((pl) => {
        pl.getPath().forEach((point) => bounds.extend(point));
    });
    map.fitBounds(bounds, { top: 40, right: 40, bottom: 40, left: 40 });
}

/**
 * Remove all previous polylines from the map.
 */
function clearPreviousResults() {
    currentPolylines.forEach((pl) => pl.setMap(null));
    currentPolylines = [];
}

// --------------- Color-coded Drawing ---------------

/**
 * Map a quality score (1-10) to a colour.
 */
function getColorForScore(score) {
    if (score >= 8) return '#10b981'; // green – good
    if (score >= 5) return '#f59e0b'; // yellow – moderate
    return '#ef4444';                 // red – poor
}

/**
 * Draw a route with segments colour-coded by quality analysis.
 * Falls back to a single colour if there are no segment details.
 */
function drawAnalyzedRoute(route, analysis, routeIndex) {
    const path = route.overview_path;
    const details = analysis.details;
    const segmentCount = details.length;

    if (segmentCount === 0) {
        // Fallback: draw as a single polyline
        drawRoute(route, getColorForScore(analysis.qualityScore), routeIndex);
        return;
    }

    for (let i = 0; i < segmentCount; i++) {
        const startIdx = Math.floor((i / segmentCount) * path.length);
        const endIdx = Math.floor(((i + 1) / segmentCount) * path.length);
        const segmentPath = path.slice(startIdx, Math.min(endIdx + 1, path.length));

        if (segmentPath.length < 2) continue;

        const color = getColorForScore(details[i].surface_score);

        const polyline = new google.maps.Polyline({
            path: segmentPath,
            strokeColor: color,
            strokeOpacity: routeIndex === 0 ? 1 : 0.55,
            strokeWeight: routeIndex === 0 ? 6 : 4,
            zIndex: routeIndex === 0 ? 100 : 50 - routeIndex,
            map: map,
        });
        currentPolylines.push(polyline);
    }
}
