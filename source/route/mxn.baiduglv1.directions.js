/*
 * mxn directions -- Baidu: BMapGL.DrivingRoute / WalkingRoute / RidingRoute through the Baidu SDK (China only).
 * The route comes back in BD-09 and is converted to WGS-84 like everything else in mxn.
 */
(function () {

mxn.services.route.baidu = function (wps, o) {
	return new Promise(function (resolve, reject) {
		var B = mxn.baidugl;
		var Ctor = { walking: BMapGL.WalkingRoute, cycling: BMapGL.RidingRoute }[o.mode] || BMapGL.DrivingRoute;
		var router = new Ctor(new BMapGL.Point(116.4, 39.9), {
			onSearchComplete: function (results) {
				var plan = results && results.getPlan && results.getPlan(0);
				if (!plan) { return reject(new Error('Baidu routing: no route')); }
				var pts = [], steps = [];
				for (var i = 0; i < plan.getNumRoutes(); i++) {
					var r = plan.getRoute(i);
					(r.getPath() || []).forEach(function (p) { var w = B.fromBD(p); pts.push([w.lon, w.lat]); });
					for (var j = 0; r.getNumSteps && j < r.getNumSteps(); j++) {
						var st = r.getStep(j);
						steps.push({ instruction: String(st.getDescription(false) || '').replace(/<[^>]+>/g, ''), distance: st.getDistance(false), duration: null });
					}
				}
				resolve(mxn.services.routeResult(pts, steps, plan.getDistance(false), plan.getDuration(false)));
			}
		});
		var a = wps[0], b = wps[wps.length - 1];
		var opts = wps.length > 2 ? { waypoints: wps.slice(1, -1).map(function (p) { return B.toBD(p.lat, p.lon); }) } : undefined;
		router.search(B.toBD(a.lat, a.lon), B.toBD(b.lat, b.lon), opts);
		setTimeout(function () { reject(new Error('Baidu routing did not answer')); }, 20000);
	});
};

var pick = function () { return 'baidu'; };
mxn.register('baiduglv1', {
	Directions: mxn.services.directionsImpl(pick, function () { return 'baidu'; }),
	Mapstraction: { routeService: function () { return pick(this.api); } }
});

})();
