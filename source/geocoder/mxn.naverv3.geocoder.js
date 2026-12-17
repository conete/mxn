/* mxn geocoder -- NAVER: naver.maps.Service (the "geocoder" submodule loaded with the SDK); Korean addresses. */
(function () {

function text(q) { return typeof q === 'string' ? q : [q.street, q.locality, q.region, q.country].filter(Boolean).join(' '); }
function isPoint(q) { return q && typeof q === 'object' && typeof q.lat === 'number' && typeof q.lon === 'number'; }

mxn.services.geocode.naver = function (q, limit) {
	return new Promise(function (resolve, reject) {
		var S = naver.maps.Service;
		if (!S) { return reject(new Error('NAVER geocoder submodule not loaded')); }
		if (isPoint(q)) {
			S.reverseGeocode({ coords: mxn.naver.LL(q.lat, q.lon), orders: [S.OrderType.ROAD_ADDR, S.OrderType.ADDR].join(',') }, function (status, response) {
				if (status !== S.Status.OK) { return reject(new Error('NAVER reverse geocoding failed')); }
				var a = (response.v2 && response.v2.address) || {};
				resolve([{ point: new mxn.LatLonPoint(q.lat, q.lon), label: a.roadAddress || a.jibunAddress || '', country: 'South Korea' }]);
			});
			return;
		}
		S.geocode({ query: text(q) }, function (status, response) {
			if (status !== S.Status.OK) { return reject(new Error('NAVER geocoding failed')); }
			resolve(((response.v2 && response.v2.addresses) || []).slice(0, limit || 5).map(function (x) {
				return { point: new mxn.LatLonPoint(Number(x.y), Number(x.x)), label: x.roadAddress || x.jibunAddress, country: 'South Korea' };
			}));
		});
	});
};

var pick = function () { return 'naver'; };
mxn.register('naverv3', {
	Geocoder: mxn.services.geocoderImpl(pick),
	Mapstraction: { geocodeService: function () { return pick(this.api); } }
});

})();
