/* mxn directions -- Yandex v3: ymaps3.route (driving, walking, transit, truck). The Router needs a key with routing enabled. */
(function () {

mxn.services.route.yandex = function (wps, o) {
	var type = { walking: 'walking', cycling: 'walking', transit: 'transit' }[o.mode] || 'driving';
	return ymaps3.route({ points: wps.map(function (p) { return [p.lon, p.lat]; }), type: type }).then(function (res) {
		var r = res && res[0];
		if (!r) { throw new Error('Yandex routing: no route'); }
		var line = r.toRoute();
		var g = line.geometry || {};
		var pts = g.type === 'MultiLineString' ? [].concat.apply([], g.coordinates) : (g.coordinates || []);
		var steps = (r.toSteps ? r.toSteps() : []).map(function (s) { var p = s.properties || {}; return { instruction: p.text || p.action || '', distance: p.length, duration: p.duration }; });
		var props = line.properties || {};
		var dist = props.length || steps.reduce(function (a, s) { return a + (s.distance || 0); }, 0) || mxn.geo.length(pts);
		var dur = props.duration || steps.reduce(function (a, s) { return a + (s.duration || 0); }, 0) || null;
		return mxn.services.routeResult(pts, steps, dist, dur);
	});
};

var pick = function () { return 'yandex'; };
mxn.register('yandexv3', {
	Directions: mxn.services.directionsImpl(pick, function () { return 'yandex'; }),
	Mapstraction: { routeService: function () { return pick(this.api); } }
});

})();
