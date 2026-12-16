/*
 * mxn directions -- GL family: Mapbox Directions on Mapbox, TomTom Routing on TomTom, OSRM elsewhere.
 * Usage (2014 API): var d = new mxn.Directions(apiId, function (r) { map.addPolyline(r.polyline); });
 *   d.getRouteFromWayPoints([new mxn.LatLonPoint(1.28, 103.85), new mxn.LatLonPoint(1.35, 103.99)], { mode: 'driving' });
 *   d.getRouteFromQuery('Marina Bay Sands', 'Changi Airport');
 * The services live in mxn.directions.js (mxn.services.route); map.route() uses the same choice.
 */
(function () {
var pick = function (api) { return { mapbox: 'mapbox', tomtom: 'tomtom' }[api] || 'osrm'; };
var geocoderPick = function (api) { return { mapbox: 'mapbox', maptiler: 'maptiler', tomtom: 'tomtom' }[api] || 'nominatim'; };
mxn.register('maplibrev5', {
	Directions: mxn.services.directionsImpl(pick, geocoderPick),
	Mapstraction: { routeService: function () { return pick(this.api); } }
});
})();
