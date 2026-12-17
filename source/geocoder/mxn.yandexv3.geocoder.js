/* mxn geocoder -- Yandex v3: ymaps3.search (needs a key with the Geosuggest / Search API; set it with mxn.keys 'yandex-search' if it differs). */
(function () {

function text(q) { return typeof q === 'string' ? q : [q.street, q.locality, q.region, q.country].filter(Boolean).join(', '); }
function isPoint(q) { return q && typeof q === 'object' && typeof q.lat === 'number' && typeof q.lon === 'number'; }

mxn.services.geocode.yandex = function (q, limit) {
	var sk = mxn.keys.get('yandex-search');
	if (sk && ymaps3.getDefaultConfig) { ymaps3.getDefaultConfig().setApikeys({ search: sk }); }
	var opts = isPoint(q) ? { text: q.lat + ', ' + q.lon, limit: 1 } : { text: text(q), limit: limit || 5 };
	return ymaps3.search(opts).then(function (list) {
		return (list || []).filter(function (f) { return f.geometry; }).map(function (f) {
			var c = f.geometry.coordinates, p = f.properties || {};
			return { point: new mxn.LatLonPoint(c[1], c[0]), label: [p.name, p.description].filter(Boolean).join(', ') };
		});
	});
};

var pick = function () { return 'yandex'; };
mxn.register('yandexv3', {
	Geocoder: mxn.services.geocoderImpl(pick),
	Mapstraction: { geocodeService: function () { return pick(this.api); } }
});

})();
