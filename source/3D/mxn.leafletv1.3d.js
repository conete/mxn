/*
 * mxn 3D on Leaflet (and the maps built on it: OneMap, OS Maps, Esri Leaflet, the national tile maps ...): Leaflet
 * has no 3D renderer, so toggle3D(true), setTerrain, setBuildings and 3D layers open a CesiumJS globe over the map
 * with the same basemap, camera and data layers (see mxn.globe3D in mxn.3d.js); toggle3D(false) closes it.
 */
(function () {
mxn.register('leafletv1', { Mapstraction: mxn.util.merge({}, mxn.globe3D.hooks) });
})();
