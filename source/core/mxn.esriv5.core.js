/*
 * mxn esriv5 -- ArcGIS Maps SDK for JavaScript 5.x.
 * Inherits everything from esriv4 (source/<module>/mxn.esriv4.<module>.js: core, commands, data, geocoder, route): the loader
 * loads esriv4 first and then copies its functions to 'esriv5' (mxn.libs.js implementations.esriv5.inherit).
 * Only what differs from esriv4 belongs in this file. 5.x renders the attribution itself and rejects 'attribution' as a view ui component.
 */
mxn.register('esriv5', {
	Mapstraction: {
		esriUiComponents: function () { return []; }
	}
});
