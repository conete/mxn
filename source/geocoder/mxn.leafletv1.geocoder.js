/*
 * mxn geocoder -- Leaflet family: OneMap search on OneMap, the ArcGIS World Geocoder on Esri Leaflet, Nominatim (OpenStreetMap) elsewhere.
 * Usage (2010 API, unchanged): var g = new mxn.Geocoder(apiId, function (places) { ... }); g.geocode('Marina Bay Sands');
 * The services live in mxn.geocoder.js (mxn.services.geocode); map.geocode() / zoomToPlace() use the same choice.
 */
(function () {
var pick = function (api) { return { onemap: 'onemap', esrileaflet: 'esri' }[api] || 'nominatim'; };
mxn.register('leafletv1', {
	Geocoder: mxn.services.geocoderImpl(pick),
	Mapstraction: { geocodeService: function () { return pick(this.api); } }
});
})();
