/* mxn geocoder -- AMap: the AMap.Geocoder plugin (loaded with the SDK); results converted from GCJ-02 to WGS-84. */
(function () {

function text(q) { return typeof q === 'string' ? q : [q.street, q.locality, q.region, q.country].filter(Boolean).join(', '); }
function isPoint(q) { return q && typeof q === 'object' && typeof q.lat === 'number' && typeof q.lon === 'number'; }

mxn.services.geocode.amap = function (q, limit) {
	var A = mxn.amap;
	return new Promise(function (resolve, reject) {
		var run = function () {
			var g = new AMap.Geocoder({});
			if (isPoint(q)) {
				g.getAddress(A.toA(q.lat, q.lon), function (status, r) {
					if (status !== 'complete' || !r.regeocode) { return status === 'no_data' ? resolve([]) : reject(new Error('AMap geocoder: ' + (r && r.info || status))); }
					var a = r.regeocode.addressComponent || {};
					resolve([{ point: new mxn.LatLonPoint(q.lat, q.lon), label: r.regeocode.formattedAddress, street: [a.street, a.streetNumber].filter(Boolean).join(' '),
						locality: a.city || a.district, region: a.province, country: a.country || 'China' }]);
				});
				return;
			}
			g.getLocation(text(q), function (status, r) {
				if (status !== 'complete') { return status === 'no_data' ? resolve([]) : reject(new Error('AMap geocoder: ' + (r && r.info || status))); }
				resolve((r.geocodes || []).slice(0, limit || 5).map(function (x) {
					return { point: A.fromA(x.location), label: x.formattedAddress, locality: x.city, region: x.province, country: 'China' };
				}));
			});
		};
		if (AMap.Geocoder) { run(); } else { AMap.plugin('AMap.Geocoder', run); }
	});
};

var pick = function () { return 'amap'; };
mxn.register('amapv2', {
	Geocoder: mxn.services.geocoderImpl(pick),
	Mapstraction: { geocodeService: function () { return pick(this.api); } }
});

})();
