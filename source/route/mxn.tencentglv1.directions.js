/* mxn directions -- Tencent: TMap.service.Driving / Walking / Bicycling; the route comes back in GCJ-02 and is converted to WGS-84. */
(function () {

mxn.services.route.tencent = function (wps, o) {
	var T = mxn.tencentgl;
	var S = { walking: TMap.service.Walking, cycling: TMap.service.Bicycling }[o.mode] || TMap.service.Driving;
	var a = wps[0], b = wps[wps.length - 1];
	var q = { from: T.toTX(a.lat, a.lon), to: T.toTX(b.lat, b.lon) };
	if (wps.length > 2 && S === TMap.service.Driving) { q.waypoints = wps.slice(1, -1).map(function (p) { return T.toTX(p.lat, p.lon); }); }
	return new S({}).search(q).then(function (r) {
		var rt = r && r.result && r.result.routes && r.result.routes[0];
		if (!rt) { throw new Error('Tencent routing: no route'); }
		var pts = (rt.polyline || []).map(function (ll) { var w = T.fromTX(ll); return [w.lon, w.lat]; });
		var steps = (rt.steps || []).map(function (s) { return { instruction: s.instruction, distance: s.distance, duration: null }; });
		return mxn.services.routeResult(pts, steps, rt.distance, (rt.duration || 0) * 60);
	});
};

var pick = function () { return 'tencent'; };
mxn.register('tencentglv1', {
	Directions: mxn.services.directionsImpl(pick, function () { return 'tencent'; }),
	Mapstraction: { routeService: function () { return pick(this.api); } }
});

})();
