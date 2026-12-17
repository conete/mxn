/*
 * mxn geocoder -- Kakao: kakao.maps.services (loaded with libraries=services): addresses first, then places by keyword
 * ("Seoul Station"); reverse geocoding with coord2Address.
 */
(function () {

function text(q) { return typeof q === 'string' ? q : [q.street, q.locality, q.region, q.country].filter(Boolean).join(' '); }
function isPoint(q) { return q && typeof q === 'object' && typeof q.lat === 'number' && typeof q.lon === 'number'; }

mxn.services.geocode.kakao = function (q, limit) {
	return new Promise(function (resolve, reject) {
		var S = kakao.maps.services;
		if (!S) { return reject(new Error('Kakao services library not loaded')); }
		var g = new S.Geocoder();
		if (isPoint(q)) {
			g.coord2Address(q.lon, q.lat, function (result, status) {
				if (status !== S.Status.OK || !result.length) { return resolve([]); }
				var r = result[0];
				resolve([{ point: new mxn.LatLonPoint(q.lat, q.lon), label: (r.road_address && r.road_address.address_name) || (r.address && r.address.address_name) || '', country: 'South Korea' }]);
			});
			return;
		}
		var out = function (list) {
			resolve(list.slice(0, limit || 5).map(function (x) { return { point: new mxn.LatLonPoint(Number(x.y), Number(x.x)), label: x.place_name || x.address_name, country: 'South Korea' }; }));
		};
		g.addressSearch(text(q), function (result, status) {
			if (status === S.Status.OK && result.length) { return out(result); }
			new S.Places().keywordSearch(text(q), function (places, st) { out(st === S.Status.OK ? places : []); });
		});
	});
};

var pick = function () { return 'kakao'; };
mxn.register('kakaov2', {
	Geocoder: mxn.services.geocoderImpl(pick),
	Mapstraction: { geocodeService: function () { return pick(this.api); } }
});

})();
