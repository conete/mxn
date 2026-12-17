/* mxn geocoder -- Tencent: TMap.service.Geocoder (the "service" library of the GL API); results converted to WGS-84. */
(function () {

function text(q) { return typeof q === 'string' ? q : [q.street, q.locality, q.region, q.country].filter(Boolean).join(', '); }
function isPoint(q) { return q && typeof q === 'object' && typeof q.lat === 'number' && typeof q.lon === 'number'; }

mxn.services.geocode.tencent = function (q) {
	var T = mxn.tencentgl, g = new TMap.service.Geocoder();
	if (isPoint(q)) {
		return g.getAddress({ location: T.toTX(q.lat, q.lon) }).then(function (r) {
			var x = r && r.result;
			if (!x) { return []; }
			var a = x.address_component || {};
			return [{ point: new mxn.LatLonPoint(q.lat, q.lon), label: (x.formatted_addresses && x.formatted_addresses.recommend) || x.address,
				street: [a.street, a.street_number].filter(Boolean).join(' '), locality: a.city, region: a.province, country: a.nation }];
		});
	}
	return g.getLocation({ address: text(q) }).then(function (r) {
		var x = r && r.result;
		if (!x || !x.location) { return []; }
		var a = x.address_components || {};
		return [{ point: T.fromTX(x.location), label: x.title || text(q), street: a.street, locality: a.city, region: a.province, country: 'China', score: x.reliability }];
	});
};

var pick = function () { return 'tencent'; };
mxn.register('tencentglv1', {
	Geocoder: mxn.services.geocoderImpl(pick),
	Mapstraction: { geocodeService: function () { return pick(this.api); } }
});

})();
