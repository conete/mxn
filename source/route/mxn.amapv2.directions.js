/* mxn directions -- AMap: AMap.Driving / Walking / Riding plugins; the route comes back in GCJ-02 and is converted to WGS-84. */
(function () {

mxn.services.route.amap = function (wps, o) {
	var A = mxn.amap;
	var plugin = { walking: 'AMap.Walking', cycling: 'AMap.Riding' }[o.mode] || 'AMap.Driving';
	return new Promise(function (resolve, reject) {
		var run = function () {
			var Ctor = plugin.split('.').reduce(function (x, k) { return x && x[k]; }, window);
			var a = wps[0], b = wps[wps.length - 1];
			var opts = wps.length > 2 && plugin === 'AMap.Driving' ? { waypoints: wps.slice(1, -1).map(function (p) { return A.toA(p.lat, p.lon); }) } : undefined;
			new Ctor({}).search(A.toA(a.lat, a.lon), A.toA(b.lat, b.lon), opts || {}, function (status, r) {
				var rt = status === 'complete' && r.routes && r.routes[0];
				if (!rt) { return reject(new Error('AMap routing: ' + (r && r.info || status))); }
				var pts = [], steps = [];
				(rt.steps || rt.rides || []).forEach(function (s) {
					(s.path || []).forEach(function (ll) { var w = A.fromA(ll); pts.push([w.lon, w.lat]); });
					steps.push({ instruction: s.instruction, distance: s.distance, duration: s.time });
				});
				resolve(mxn.services.routeResult(pts, steps, rt.distance, rt.time));
			});
		};
		if (plugin.split('.').reduce(function (x, k) { return x && x[k]; }, window)) { run(); } else { AMap.plugin(plugin, run); }
	});
};

var pick = function () { return 'amap'; };
mxn.register('amapv2', {
	Directions: mxn.services.directionsImpl(pick, function () { return 'amap'; }),
	Mapstraction: { routeService: function () { return pick(this.api); } }
});

})();
