/*
 * mxn geocoder -- 2GIS: the 2GIS Catalog API (items/geocode). It uses mxn.keys 'twogis-catalog' when set, else the
 * MapGL key ('twogis') -- the key needs the Catalog API enabled in the 2GIS Platform Manager.
 */
(function () {

function text(q) { return typeof q === 'string' ? q : [q.street, q.locality, q.region, q.country].filter(Boolean).join(', '); }
function isPoint(q) { return q && typeof q === 'object' && typeof q.lat === 'number' && typeof q.lon === 'number'; }

mxn.services.geocode.twogis = function (q, limit) {
	var key = mxn.keys.get('twogis-catalog') || mxn.keys.get('twogis');
	var base = 'https://catalog.api.2gis.com/3.0/items/geocode?fields=items.point,items.full_name&page_size=' + Math.min(10, limit || 5) + '&key=' + encodeURIComponent(key);
	var url = isPoint(q) ? base + '&lat=' + q.lat + '&lon=' + q.lon : base + '&q=' + encodeURIComponent(text(q));
	return fetch(url).then(function (r) { if (!r.ok) { throw new Error('2GIS Catalog API: HTTP ' + r.status); } return r.json(); }).then(function (r) {
		if (r.meta && r.meta.code >= 400) { throw new Error('2GIS Catalog API: ' + ((r.meta.error && r.meta.error.message) || r.meta.code)); }
		return ((r.result && r.result.items) || []).filter(function (x) { return x.point; }).map(function (x) {
			return { point: new mxn.LatLonPoint(x.point.lat, x.point.lon), label: x.full_name || x.address_name || x.name };
		});
	});
};

var pick = function () { return 'twogis'; };
mxn.register('twogisv1', {
	Geocoder: mxn.services.geocoderImpl(pick),
	Mapstraction: { geocodeService: function () { return pick(this.api); } }
});

})();
