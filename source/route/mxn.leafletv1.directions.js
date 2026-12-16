/*
 * mxn directions -- Leaflet family: ArcGIS routing on Esri Leaflet, OSRM (OpenStreetMap) elsewhere.
 * Usage (2014 API): var d = new mxn.Directions(apiId, function (r) { map.addPolyline(r.polyline); });
 *   d.getRouteFromWayPoints([new mxn.LatLonPoint(1.28, 103.85), new mxn.LatLonPoint(1.35, 103.99)], { mode: 'driving' });
 *   d.getRouteFromQuery('Marina Bay Sands', 'Changi Airport');
 * The services live in mxn.directions.js (mxn.services.route); map.route() uses the same choice.
 */
(function () {
var pick = function (api) { return { esrileaflet: 'esri' }[api] || 'osrm'; };
var geocoderPick = function (api) { return { onemap: 'onemap', esrileaflet: 'esri' }[api] || 'nominatim'; };
mxn.register('leafletv1', {
	Directions: mxn.services.directionsImpl(pick, geocoderPick),
	Mapstraction: { routeService: function () { return pick(this.api); } }
});
})();
