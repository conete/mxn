/*
 * mxn leafletv2 -- Leaflet 2.x (beta).
 * Inherits everything from leafletv1 (source/<module>/mxn.leafletv1.<module>.js: core, commands, data, geocoder, route): the loader
 * loads leafletv1 first and then copies its functions to 'leafletv2' (mxn.libs.js implementations.leafletv2.inherit).
 * Only what differs from leafletv1 belongs in this file. Leaflet 2 flattened the namespaces (L.ZoomControl, L.DefaultIcon ...); mxn.leafletCompat in leafletv1 already handles both, so nothing is overridden yet.
 */
mxn.register('leafletv2', {
});
