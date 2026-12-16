/*
 * mxn geocoder -- ArcGIS: the ArcGIS World Geocoding Service (or mxn.config.esriGeocoder).
 * Usage (2010 API, unchanged): var g = new mxn.Geocoder(apiId, function (places) { ... }); g.geocode('Marina Bay Sands');
 * The services live in mxn.geocoder.js (mxn.services.geocode); map.geocode() / zoomToPlace() use the same choice.
 */
(function () {
var pick = function (api) { return 'esri'; };
mxn.register('esriv4', {
	Geocoder: mxn.services.geocoderImpl(pick),
	Mapstraction: { geocodeService: function () { return pick(this.api); } }
});
})();
