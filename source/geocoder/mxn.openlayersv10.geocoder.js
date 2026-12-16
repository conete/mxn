/*
 * mxn geocoder -- OpenLayers: Nominatim (OpenStreetMap).
 * Usage (2010 API, unchanged): var g = new mxn.Geocoder(apiId, function (places) { ... }); g.geocode('Marina Bay Sands');
 * The services live in mxn.geocoder.js (mxn.services.geocode); map.geocode() / zoomToPlace() use the same choice.
 */
(function () {
var pick = function (api) { return 'nominatim'; };
mxn.register('openlayersv10', {
	Geocoder: mxn.services.geocoderImpl(pick),
	Mapstraction: { geocodeService: function () { return pick(this.api); } }
});
})();
