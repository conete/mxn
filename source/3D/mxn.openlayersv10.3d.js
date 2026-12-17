/*
 * mxn 3D on OpenLayers: OpenLayers draws in 2D only. Its own 3D add-on, ol-cesium, is published as ES modules for
 * bundlers, so mxn does the same job itself: toggle3D(true), setTerrain, setBuildings and 3D layers open a CesiumJS
 * globe over the map with the same basemap, camera and data layers (mxn.globe3D in mxn.3d.js); toggle3D(false)
 * returns to the 2D map where the globe's camera left off.
 */
(function () {
mxn.register('openlayersv10', { Mapstraction: mxn.util.merge({}, mxn.globe3D.hooks) });
})();
