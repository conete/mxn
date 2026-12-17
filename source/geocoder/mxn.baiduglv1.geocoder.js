/*
 * mxn geocoder -- Baidu: BMapGL.Geocoder (address -> point, point -> address) through the Baidu SDK; results in WGS-84.
 * Baidu's terms: show the results on a Baidu map.
 */
(function () {

function text(q) { return typeof q === 'string' ? q : [q.street, q.locality, q.region, q.country].filter(Boolean).join(', '); }
function isPoint(q) { return q && typeof q === 'object' && typeof q.lat === 'number' && typeof q.lon === 'number'; }

mxn.services.geocode.baidu = function (q, limit) {
	return new Promise(function (resolve, reject) {
		var g = new BMapGL.Geocoder();
		var B = mxn.baidugl;
		if (isPoint(q)) {
			g.getLocation(B.toBD(q.lat, q.lon), function (rs) {
				if (!rs) { return resolve([]); }
				var a = rs.addressComponents || {};
				resolve([{ point: B.fromBD(rs.point), label: rs.address || '', street: [a.street, a.streetNumber].filter(Boolean).join(' '), locality: a.city, region: a.province, country: 'China' }]);
			});
			return;
		}
		g.getPoint(text(q), function (pt) {
			resolve(pt ? [{ point: B.fromBD(pt), label: text(q), country: 'China' }] : []);
		}, (q && q.locality) || undefined);
		setTimeout(function () { reject(new Error('Baidu geocoder did not answer')); }, 15000);
	});
};

var pick = function () { return 'baidu'; };
mxn.register('baiduglv1', {
	Geocoder: mxn.services.geocoderImpl(pick),
	Mapstraction: { geocodeService: function () { return pick(this.api); } }
});

})();
