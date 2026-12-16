/*
 * mxn geocoder -- GL family: Mapbox, MapTiler and TomTom use their own geocoders (their terms), MapLibre/Protomaps use Nominatim.
 * Usage (2010 API, unchanged): var g = new mxn.Geocoder(apiId, function (places) { ... }); g.geocode('Marina Bay Sands');
 * The services live in mxn.geocoder.js (mxn.services.geocode); map.geocode() / zoomToPlace() use the same choice.
 */
(function () {
var pick = function (api) { return { mapbox: 'mapbox', maptiler: 'maptiler', tomtom: 'tomtom' }[api] || 'nominatim'; };
mxn.register('maplibrev5', {
	Geocoder: mxn.services.geocoderImpl(pick),
	Mapstraction: { geocodeService: function () { return pick(this.api); } }
});
})();
