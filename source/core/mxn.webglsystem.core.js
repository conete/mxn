mxn.register('webglsystem', {	

	Mapstraction: {
	
	init: function(element, api){
		// must use <meta name="referrer" content="no-referrer" /> in HTML
		var self = this;
		
		/*if (typeof jump === 'undefined') {
			throw new Error(api + ' map script not imported');
		}*/


		this.controls = {
			pan: null,
			zoom: null,
			overview: null,
			scale: null,
			map_type: null
		};
		
		/*
		this.layers = {};
		this.overlays = {};
		*/
		//TODO: add the proper maps
		this.currentMapType = mxn.Mapstraction.ROAD;
		this.defaultBaseMaps = [
			{
				mxnType: mxn.Mapstraction.ROAD,
				providerType: 'mxn.BaseMapProviders.Esri',
				nativeType: false
			},
			{
				mxnType: mxn.Mapstraction.SATELLITE,
				providerType: 'mxn.BaseMapProviders.Esri.WorldImagery',
				nativeType: false
			},
			{
				mxnType: mxn.Mapstraction.HYBRID,
				providerType: 'mxn.BaseMapProviders.Esri.WorldTopoMap',
				nativeType: false
			},
			{
				mxnType: mxn.Mapstraction.PHYSICAL,
				providerType: 'mxn.BaseMapProviders.Esri.WorldPhysical',
				nativeType: false
			}
		];			
		
		//this.initBaseMaps();		

		/*var globe;
		
		if (!Detector.webgl) {
		   Detector.addGetWebGLMessage();
		}
		else {
		   var container = document.getElementById(element.id);
		   var globe = new DAT.Globe(container);

		   var xhr = new XMLHttpRequest();
		   xhr.open('GET', '/globe', true);
		   xhr.onreadystatechange = function(e) {
			  if (xhr.readyState === 4 && xhr.status === 200) {
				 var data = JSON.parse(xhr.responseText);
				 globe.addData(data, { format: 'magnitude' });
				 globe.createPoints();
				 globe.animate();
				 }
			  };
		   xhr.send(null);
		}*/
		
		//init();
		
		/* TODO
	add deathstar texture
	set iss and hubble real orbital data
	add blackhole
	add earth nightMap
	add earth atmosphere
	add click event on objects with the ray thing
	fix shadows
	add loading and building monitor
	add music (dexter ?)
	add imperial music for death star
	add laser beam sounds for death star
	add music for earth
	add barycentre movements
	fix symetric objects bug
*/

	// =========================================   solarsystem.js
		var container = document.getElementById(element.id);
		
		var width = 800, height = 600;
		//var width = container.width, height = container.height;
		//alert(width+"\n"+height)
		var ua = 149597870;//149.597.870 km
		var lightyear = 9460895288762;//9.460.895.288.762 km (31557600 * speedlight)
		var yearMilli = 31557600000;//(1000 * 60 * 60 * 24 * 365.25)
		var near = 1, far = 100 * lightyear;
		var fov = 70, aspect = width / height;
		var speedLight = 299792.458;

		var color_grey = 0x9e9e9e;
		var color_grey_light = 0xcfcfcf;
		var color_grey_dark = 0x616161;
		var color_blue_dark = 0x002d63;
		var color_black_light = 0x1f1f1f;
		var color_solar = 0x0088d1;

		var curZoomSpeed = 0;
		var zoomSpeed = 50;
		var minZoom = 20, maxZoom = far;
		var PI = Math.PI;
		var PI_HALF = Math.PI / 2;
		var PI_DOUBLE = Math.PI * 2;
		var SQRTWO = 1.414;
		var mouse = {x:0, y:0}, mouseOnDown = {x:0, y:0};
		var rotation = {x:0, y:0},
			target = {x:0, y:0},
			targetOnDown = {x:0, y:0};
		var distance = 0, distanceTarget = 0;
		var xAxis = new THREE.Vector3(1, 0, 0);
		var yAxis = new THREE.Vector3(0, 1, 0);
		var zAxis = new THREE.Vector3(0, 0, 1);
		var lookAt;
		var labels = false;
		var orbiteLines = false;
		var trails = false;
		
		container.innerHTML = '<span id="solarloader">Initializing...</span>\
				<canvas id="solarcanvas3D"></canvas>\
				<div id="link" style="position:absolute;">\
					<div id="solaraccordion">\
						<h2><a href="#"><span class="span">Star</span></a></h2>\
						<div id="stars"></div>\
						<h2><a href="#"><span class="span">Planet</span></a></h2>\
						<div id="planets"></div>\
						<h2><a href="#"><span class="span">Dwarf Planets</span></a></h2>\
						<div id="dwarfs"></div>\
					</div>\
				</div>\
				<div id="solarinfobottom">\
					<div id="solarslider">\
						<div id="spanslidertime">Speed Scale</div>\
						<div id="slidertime"></div>\
					</div>\
					<div id="solardate"></div>\
					<div id="distcamera"></div>\
					<div id="solarfullscreen">\
						<div><span onclick="shot(this)" class="span" id="dtshot" style="visibility:hidden;">Shot !</span></div>\
						<div><span onclick="toggleTrails(this)" class="span">Trails X</span></div>\
						<div><span onclick="toggleOrbitLines(this)" class="span">Orbits X</span></div>\
						<div><span onclick="toggleLabels(this)" class="span">Labels X</span></div>\
						<div><span onclick="fullscreen()" class="span">Fullscreen</span></div>\
					</div>\
				</div>\
			</div>\
		';

		container.style.width = width+'px';
		container.style.height = height+"px";
		var canvasel3d = document.getElementById('solarcanvas3D');
		var divstars = document.getElementById('stars');
		var divplanets = document.getElementById('planets');
		var divsats = document.getElementById('sats');
		var divdwarfs = document.getElementById('dwarfs');
		var dateDiv = document.getElementById('solardate');
		var dtspan = document.getElementById('dtshot');
		var distspan = document.getElementById('distcamera');
		var divloader = document.getElementById('solarloader');
		canvasel3d.style.backgroundColor = '#000000';

		var stats = new Stats();
		stats.domElement.style.position = 'absolute';
		stats.domElement.style.top = '0px';
		stats.domElement.style.right = '1px';
		container.appendChild(stats.domElement);

		var renderer = new THREE.WebGLRenderer({canvas:canvasel3d, clearColor:0x0a0a0a});
		renderer.setSize(width, height);
		// renderer.shadowMapEnabled = true;
		// renderer.shadowMapSoft = true;

		var scene = new THREE.Scene();
		var camera = new THREE.PerspectiveCamera(fov, aspect, near, far);
		var clock = new THREE.Clock();

		container.appendChild(renderer.domElement);
		var containerWidth = container.offsetWidth;
		var containerHeight = container.offsetHeight;
		container.addEventListener('mousedown', onMouseDown, false);
		container.addEventListener('mousewheel', onMouseWheel, false);
		document.addEventListener('keydown', onKeyDown, false);
		document.addEventListener('keyup', onKeyUp, false);
		var date = new Date();
		var distanceScale = 1, sizeScale = 1;
		var globalSpeedScale = 1;
		var blackhole = -1, star = 0, planet = 1, satellite = 2, dwarf = 3;

		scene.add(new THREE.AmbientLight(0x202020));//ambient light
		function object(param) {
			this.type = param.type;
			this.name = param.name;
			this.color = param.color || 0x000000;
			this.size = param.size;
			this.size /= sizeScale;//size to scale
			this.sphereRings = param.sphereRings;
			this.sphereSegments = param.sphereSegments;
			this.texture = param.texture;
			this.speed = param.speed || 0;
			this.rotation = param.rotation || 0;
			this.excent = param.excent || 0;
			this.angleAxis = param.angleAxis || 0;
			this.angleAxis = this.angleAxis * (PI / 180);//switch to radians
			this.angleEcli = param.angleEcli || 0;
			this.angleEcli = this.angleEcli * (PI / 180);//switch to radians
			this.parent = param.parent || undefined;
			this.majorAxis = param.majorAxis || 0;
			this.majorAxis /= distanceScale;//distance to scale
			this.minorAxis = param.majorAxis || 0;
			this.sat = [];//satellites list
			this.coord2d = {x:0, y:0};
			this.mesh = param.mesh || undefined;
			this.label;
			this.rings = [];//rings list
			this.trailLines = [];//trailLines list
			this.globalDummy = new THREE.Object3D();
			this.globalWorldDummy = new THREE.Object3D();
			this.localDummy = new THREE.Object3D();
			this.orbitLine;
			this.angle = 0;
			this.scale = param.scale || new THREE.Vector3(1, 1, 1);
			var self = this;
			this.randomAngle = Math.floor(Math.random() * PI_DOUBLE * 100) / 100;//random initial position
			this.meshClouds;
			this.lensFlare;
			this.light;
			this.movingPart = [];
			this.lagrangeObj = [];
			
			this.init = function() {
				var material;
				if(this.texture != undefined) {
					if(this.type == star) {
						material = new THREE.MeshBasicMaterial({
							map:THREE.ImageUtils.loadTexture(this.texture.img)
						});
					}
					else {
						material = new THREE.MeshPhongMaterial({
							map:THREE.ImageUtils.loadTexture(this.texture.img)
						});
					}
					
					if(this.texture.normal != undefined) {
						material.normalMap = THREE.ImageUtils.loadTexture(this.texture.normal);
						material.normalScale = new THREE.Vector2(1.2, 1.2);
					}
					
					if(this.texture.specular != undefined) {
						material.specularMap = THREE.ImageUtils.loadTexture(this.texture.specular);
					}
					// if(this.texture.night != undefined) {
						// material./**/ = this.texture.night;
					// }
				}
				else {
					material = new THREE.MeshPhongMaterial({
						color:this.color
					});
				}
				
				var geometry = new THREE.SphereGeometry(this.size, this.sphereSegments, this.sphereRings);
				if(this.mesh == undefined) {
					this.mesh = new THREE.Mesh(
						geometry,
						material
					);
				}
				
				// this.mesh.castShadow = true;
				// this.mesh.receiveShadow = true;
				
				if(this.type == star) {
					this.addLight(0xffffff);
					this.addLensFlare(0x856a00);
					this.mesh.material.depthWrite = false;
				}
				
				if(this.texture != undefined && this.texture.cloud != undefined) {
					var materialClouds = new THREE.MeshPhongMaterial({
						map:THREE.ImageUtils.loadTexture(this.texture.cloud)
					});
					materialClouds.opacity = 0.9;
					this.meshClouds = new THREE.Mesh(geometry, materialClouds);
					var cloudsScale = 1.01;
					this.meshClouds.scale.set(cloudsScale, cloudsScale, cloudsScale);
					this.mesh.add(this.meshClouds);
				}
				
				this.mesh.scale = this.scale;
				this.mesh.rotation.x = this.angleAxis;
				this.globalDummy.rotation.x = this.angleEcli;
					
				this.localDummy.add(this.mesh);
				this.globalDummy.add(this.localDummy);
				this.globalWorldDummy.add(this.globalDummy);
				
				scene.add(this.globalWorldDummy);
				
				if(this.parent != undefined) {
					this.majorAxis += this.size + this.parent.size;//adding this radius size and parent's radius size
					this.parent.localDummy.add(this.globalWorldDummy);
					
					var arcShape = new THREE.Shape();//orbit line
					var c = this.excent * this.majorAxis;
					this.minorAxis = Math.sqrt((this.majorAxis * this.majorAxis) - (c * c));
					arcShape.moveTo(this.majorAxis - c, 0);
					arcShape.ellipse(-this.majorAxis, 0, this.majorAxis, this.minorAxis, PI_DOUBLE, 0, false);
					var arcPoints = arcShape.createPointsGeometry(800);
					
					var material = new THREE.LineBasicMaterial({color:this.color, lineWidth:1, opacity:0.3});
					this.orbitLine = new THREE.Line(arcPoints, material);
					this.orbitLine.rotation.x = this.angleEcli + PI_HALF;
					this.orbitLine.rotation.x += this.parent.angleAxis;
					this.orbitLine.visible = orbiteLines;
					this.globalWorldDummy.add(this.orbitLine);
					
					if(this.name == 'Earth') {//earth real time position (not great, to redo)
						var delta = date - new Date(date.getFullYear(), 3, 21);//delta between now and 21 mars
						var seconds = new Date(1970, 0, 1, date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds()).getTime();//milliseconds since 01/01/1970 with now's hour
						var offsetpos = PI_DOUBLE / (yearMilli / delta);//earth position
						var offsetrot = PI_DOUBLE / (86400000 / seconds);//earth rotation
						M = offsetpos;
						this.mesh.rotation.y = offsetpos + offsetrot;
					}
					else if(this.name == 'Moon') {//TODO
						// M = 0;
						// this.mesh.rotation.y = 0;
					}
					else if(this.parent.type == star) {
						this.globalWorldDummy.rotation.y = this.randomAngle;
					}
					
					this.globalDummy.rotation.x += this.parent.angleAxis;//adding parent's axis angle
				}	
				
				this.label = document.createElement('div');
				this.label.className = 'labeldiv';
				this.label.style.color = '#' + parseInt(this.color).toString(16);
				this.label.innerHTML = '`' + this.name;
				this.label.addEventListener('click', function() {
					self.lookAt();
				});
				container.appendChild(this.label);
			}
			
			var M = 0;//mean anomaly M
			M = this.randomAngle;//random position
			var E = 0;//eccentric anomaly E
			var f = 0;//true anomaly f
			var r = 0;//distance r
			var prevPos = undefined;
			var moveCnt = 0;
			this.move = function(delta) {//delta -> seconds since last move (60fps = 0.016667 sec)
				moveCnt++;
				var realTimeFactor = 86400 / delta;//86400 = 60 * 60 * 24 -> sec per day
				var speedScale = rotationScale = (1 * globalSpeedScale) / realTimeFactor;
				
				if(this.rotation != 0) {//rotation of the object on itself
					var rotate = PI_DOUBLE / (this.rotation / rotationScale);
					this.mesh.rotation.y += rotate;
					if(this.meshClouds != undefined) {
						this.meshClouds.rotation.y -= rotate * 0.3;
						this.meshClouds.rotation.x -= rotate * delta;
						this.meshClouds.rotation.z -= rotate * delta;
					}
				}
				
				if(this.name == 'Earth') {//update date
					date.setTime(date.getTime() + (delta * 1000 * globalSpeedScale));
					dateDiv.innerHTML = date.getFullYear() + '/' + addZero(date.getMonth() + 1) + '/' 
					+ addZero(date.getDate()) + ' ' + addZero(date.getHours()) + ':' + addZero(date.getMinutes()) + ':' + addZero(date.getSeconds()) + ':' + addZero(date.getMilliseconds(), 100);
				}
				
				if(this.parent != undefined) {//rotation of the object around its parent
					M += PI_DOUBLE / (this.speed / speedScale);//constant increment
					
					if(this.excent == 0) {
						f = M;
						r = this.majorAxis;
					}
					else {
						E = M;//E preliminary calculation (when the excentricity is close to 0, we can assume at first that E is also close to M, so the statement E=M is not entirely wrong)
						for(var x=0;x<10;x++) {
							E = M + (this.excent * Math.sin(E));//iterate x times to improve E accuracy
						}
						
						r = this.majorAxis * (1 - (this.excent * Math.cos(E)));//r calculation
						var t = (((this.majorAxis * (1 - (this.excent * this.excent))) / r) - 1) / this.excent;//cos(t) = f  (-1 < t < 1)
						f = Math.acos(t > 1 ? 1 : t);//f calculation (0 < f < PI)
						
						if(Math.floor(M / PI) % 2 != 0) {
							f = PI_DOUBLE - f;//makes f going from 0 to PI * 2 to 0
						}
					}
					
					this.localDummy.position.x = r;//apply the new distance to the moving object
					
					this.globalDummy.rotation.y = f;//global dummy rotation
					this.localDummy.rotation.y = -f;//local dummy counter-rotation (to maintain the object's direction)
					
					this.updateLagrangeDist(r);
				}
				
				var newPos = this.mesh.matrixWorld.getPosition().clone();//get new position vector
				
				var dist = 0;
				if(lookAt == this) {
					dist = Math.sqrt(Math.pow(camera.position.x - newPos.x, 2)
						+Math.pow(camera.position.y - newPos.y, 2)
						+Math.pow(camera.position.z - newPos.z, 2));//distance between camera and the current object (this)
					dist -= this.size;
					dist = dotnumber(Math.floor(dist * distanceScale));
					distspan.innerHTML = 'Camera : ' + dist + 'km';
				}
				
				if(labels) {//update object's label position and distance
					if(moveCnt % 5 == 0) {// update distance every 10 moves
						if(lookAt != this) {
							dist = Math.sqrt(Math.pow(lookAt.mesh.matrixWorld.getPosition().x - newPos.x, 2)
								+Math.pow(lookAt.mesh.matrixWorld.getPosition().y - newPos.y, 2)
								+Math.pow(lookAt.mesh.matrixWorld.getPosition().z - newPos.z, 2));//distance between the current object (this) and the one the user is looking at
							
							dist -= this.size + lookAt.size;//remove object's sizes
							dist = dotnumber(Math.floor(dist * distanceScale));
						}
						
						this.label.innerHTML = '`' + this.name + '[' + dist + 'km]';
					}
				
					var labelHeight = this.label.offsetHeight;
					var labelWidth = this.label.offsetWidth;
					
					this.coord2d = toScreenXY(newPos, camera, canvasel3d);
					var outOfBound = false;
					if(this.coord2d.x < 0) {
						outOfBound = true;
						this.coord2d.x = 0;
					}
					if(this.coord2d.x > containerWidth - labelWidth) {
						outOfBound = true;
						this.coord2d.x = containerWidth - labelWidth;
					}
					if(this.coord2d.y < 0) {
						outOfBound = true;
						this.coord2d.y = 0;
					}
					if(this.coord2d.y > containerHeight - labelHeight) {
						outOfBound = true;
						this.coord2d.y = containerHeight - labelHeight;
					}
					if(outOfBound) {
						this.label.innerHTML = '';
					}
					
					this.label.style.left = this.coord2d.x + 'px';
					this.label.style.top = this.coord2d.y + 'px';//move the damn label !
				}
				else {
					this.label.innerHTML = '';		
				}
				
				if(this.rings.length > 0) {
					for(var i=0;i<this.rings.length;i++) {//rings rotation
						rotate = PI_DOUBLE / (this.rings[i].speed / rotationScale);
						this.rings[i].ring.rotation.y += rotate;
					}
				}
				
				this.globalDummy.updateMatrixWorld();
				this.mesh.updateMatrixWorld();
				
				var newPos = this.mesh.matrixWorld.getPosition().clone();//get new position vector
				
				if(trails && lookAt != undefined && (this.parent == lookAt || this == lookAt)) {//trails section
					if(prevPos != undefined) {
						var geometryLineTrail = new THREE.Geometry();
						geometryLineTrail.vertices.push(prevPos);
						geometryLineTrail.vertices.push(newPos);
						
						var line = new THREE.Line(geometryLineTrail, new THREE.LineBasicMaterial({
							color:this.color, lineWidth:1, opacity:0.7
						}));
						this.trailLines.push(line);
						
						scene.add(this.trailLines[this.trailLines.length - 1]);//add the new line to the scene
						
						if(this.trailLines.length > 100) {
							scene.remove(this.trailLines[0]);//remove the oldest line from the scene
							this.trailLines.shift();
						}
						
						for(var i=0;i<this.trailLines.length;i++) {//lower opacity of all lines
							this.trailLines[i].material.opacity /= 1.03;
						}
					}
					prevPos = this.mesh.matrixWorld.getPosition().clone();
				}
				else if(this.trailLines.length > 0) {
					for(var i=0, j=this.trailLines.length;i<j;i++) {
						scene.remove(this.trailLines[i]);
					}
					this.trailLines = [];
				}
				
				if(this.movingPart.length > 0) {
					for(var i=0, j=this.movingPart.length;i<j;i++) {
						if(this.movingPart[i].rotation != 0) {
							var rot = PI_DOUBLE / (this.movingPart[i].rotation / rotationScale);
							switch(this.movingPart[i].axis) {
								case 'x':
									this.movingPart[i].obj.rotation.x += rot;
								break;
								case 'y':
									this.movingPart[i].obj.rotation.y += rot;
								break;
								case 'z':
									this.movingPart[i].obj.rotation.z += rot;
								break;						
							}
						}
					}
				}
			}
			
			this.lookAt = function(zoom) {
				if(this.name == 'Death Star') {
					dtspan.style.visibility = 'visible';
				}
				else {
					dtspan.style.visibility = 'hidden';
				}
				
				var zoom = zoom == undefined ? true : zoom;
				if(this.mesh != undefined) {
					lookAt = self;
				}
				
				for(var i=0;i<sun.sat.length;i++) {//disable all label
					sun.sat[i].disableLabel();
					for(var j=0;j<sun.sat[i].sat.length;j++) {
						sun.sat[i].sat[j].disableLabel();
					}
				}
				
				if(zoom) {
					minZoom = this.size * 1.1;
					if(this.name == 'Sun') 
						distanceTarget = this.size * 6;
					else
						distanceTarget = this.size * 6;
				}
				
				for(var i=0;i<this.sat.length;i++) {
					this.sat[i].enableLabel();//enable label for all sats of this
				}
				
				if(this.parent != undefined) {
					for(var i=0;i<this.parent.sat.length;i++) {
						if(this.parent.sat[i].type == this.type) {
							this.parent.sat[i].enableLabel();
						}
					}
				}
				
				this.enableLabel();
				sun.enableLabel();
				if(this.parent != undefined) {
					this.parent.enableLabel();
				}
			}
			
			this.addRing = function(param) {
				var ring = new THREE.Geometry();
				var h = param.height / distanceScale;
				for (var i=0;i<param.count;i++) {
					var radius = Math.random() * param.width / distanceScale + this.size + param.distance / distanceScale;
					var phi = Math.random() * PI_DOUBLE;
					
					var vertex = new THREE.Vector3();
					vertex.x = Math.cos(phi) * radius;
					vertex.y = Math.random() * h - h / 2;
					vertex.z = Math.sin(phi) * radius;

					ring.vertices.push(vertex);
				}
				var system = new THREE.ParticleSystem(ring, param.particle);
				system.renderDepth = (param.renderDepth != undefined ? param.renderDepth : null);
				system.position = this.mesh.position;
				system.rotation.x = this.angleAxis;
				system.updateMatrix();
				
				this.localDummy.add(system);
				
				this.rings.push({ring:system, speed:(param.speedRotation || this.rotation)});
			}

			this.disableLabel = function() {
				this.label.style.visibility = 'hidden';
			}
			
			this.enableLabel = function() {
				if(labels) {
					this.label.style.visibility = 'visible';
				}
			}
			
			this.disableOrbitLine = function() {
				this.orbitLine.visible = false;
			}
			
			this.enableOrbitLine = function() {
				this.orbitLine.visible = true;
			}
			
			this.disableTrails = function() {
				for(var i=0;i<this.trailLines.length;i++) {
					scene.remove(this.trailLines[i]);
				}
				this.trailLines = [];
				prevPos = undefined;
			}
			
			this.enableTrails = function() {
			}
			
			this.addLagrange = function(param) {
				var field = new THREE.Geometry();
				
				var coord = new THREE.Vector3(0, 0, 0);
				for (var i=0;i<param.count;i++) {			
					var radius = Math.random() * param.width;
					var phi = Math.random() * PI_DOUBLE;
					var theta = Math.random() * PI_DOUBLE;
					
					var rand = 0;
					if(param.lagrange == 4 || param.lagrange == 5) {
						rand = Math.random() * (param.width * 2) - param.width;
					}
					
					var vertex = new THREE.Vector3();
					vertex.x = rand + Math.sin(phi) * Math.cos(theta) * radius;
					vertex.y = Math.cos(phi) * param.height;
					vertex.z = Math.sin(phi) * Math.sin(theta) * radius;

					field.vertices.push(vertex);
				}
				
				switch(param.lagrange) {
					case 1:
						coord.copy(this.getLagrangeL1(this.majorAxis));
					break;
					case 2:
						coord.copy(this.getLagrangeL2(this.majorAxis));
					break;
					case 3:
						coord.copy(this.getLagrangeL3(this.majorAxis));
					break;
					case 4:
						coord.copy(this.getLagrangeL4(this.majorAxis));
					break;
					case 5:
						coord.copy(this.getLagrangeL5(this.majorAxis));
					break;
				}
				
				var system = new THREE.ParticleSystem(field, param.particle);
				if(param.lagrange == 4) {
					system.rotation.y -= PI / 5;
				}
				if(param.lagrange == 5) {
					system.rotation.y += PI / 5;
				}
				system.position = coord;
				system.renderDepth = 0;
				this.globalDummy.add(system);
				this.lagrangeObj.push({nbr:param.lagrange, system:system});
			}
			
			this.updateLagrangeDist = function(dist) {
				if(this.lagrangeObj.length > 0) {
					for(var i=0, il=this.lagrangeObj.length;i<il;i++) {
						var coord = new THREE.Vector3(0, 0, 0);
						switch(this.lagrangeObj[i].nbr) {
							case 1:
								coord.copy(this.getLagrangeL1(dist));
							break;
							case 2:
								coord.copy(this.getLagrangeL2(dist));
							break;
							case 3:
								coord.copy(this.getLagrangeL3(dist));
							break;
							case 4:
								coord.copy(this.getLagrangeL4(dist));
							break;
							case 5:
								coord.copy(this.getLagrangeL5(dist));
							break;
						}
						this.lagrangeObj[i].system.position = coord;
					}
				}
			}
			
			this.getLagrangeL1 = function(distance) {
				var dist = distance + this.size + this.parent.size;
				var ratio = this.parent.size / this.size;
				dist -= dist / ratio;
				var pos = new THREE.Vector3(dist, 0, 0);
				return pos;
			}
			
			this.getLagrangeL2 = function(distance) {
				var dist = distance + this.size + this.parent.size;
				var ratio = this.parent.size / this.size;
				dist += dist / ratio;
				var pos = new THREE.Vector3(dist, 0, 0);
				return pos;
			}
			
			this.getLagrangeL3 = function(distance) {
				var dist = distance + this.size + this.parent.size;
				var pos = new THREE.Vector3(dist * Math.cos(PI), 0, dist * Math.sin(PI));
				return pos;
			}
			
			this.getLagrangeL4 = function(distance) {
				var dist = distance + this.size + this.parent.size;
				var pos = new THREE.Vector3(dist * Math.cos(1.047), 0, dist * -Math.sin(1.047));
				return pos;
			}
			
			this.getLagrangeL5 = function(distance) {
				var dist = distance + this.size + this.parent.size;
				var pos = new THREE.Vector3(dist * Math.cos(1.047), 0, dist * Math.sin(1.047));
				return pos;
			}

			this.addLight = function(color, dist) {
				this.light = new THREE.SpotLight(color, 1.2, dist || 0);
				// this.light.castShadow = true;
				// this.light.shadowDarkness = 1.0;
				this.localDummy.add(this.light);
			}
			
			this.addLensFlare = function(color) {
				var flareColor = new THREE.Color(color);
				var size = this.size * sizeScale / 500;
				this.lensFlare = new THREE.LensFlare(lens0, size, 0.0, THREE.AdditiveBlending, flareColor);
				this.lensFlare.add(halo, size / 8, 0.0, THREE.AdditiveBlending);
				this.lensFlare.add(lens1, size / 10, 0.0, THREE.AdditiveBlending);
				this.lensFlare.add(lens2, size / 10, 0.0, THREE.AdditiveBlending);
				this.lensFlare.add(lens3, size, 0.0, THREE.AdditiveBlending);
				this.lensFlare.add(corona, size, 0.0, THREE.AdditiveBlending);
				
				this.lensFlare.size = this.size * 20;

				this.lensFlare.customUpdateCallback = function(object) {
					var f, fl = this.lensFlares.length;
					var flare;
					var vecX = -this.positionScreen.x * 2;
					var vecY = -this.positionScreen.y * 2;
					var size = object.size ? object.size : this.size * 20;

					var camDistance = camera.position.length();

					for( f = 0; f < fl; f ++ ) {
						flare = this.lensFlares[ f ];

						flare.x = this.positionScreen.x + vecX * flare.distance;
						flare.y = this.positionScreen.y + vecY * flare.distance;

						flare.scale = size / camDistance;
						flare.rotation = 0;
					}
				};

				this.localDummy.add(this.lensFlare);
			}

			var updatedHD = false;
			this.updateMeshHD = function() {
				if(this.texture.hd != undefined && !updatedHD) {
					updatedHD = true;
					// var self = this;
					// console.log(this.name + "start update to HD");
					// var hd = THREE.ImageUtils.loadTexture(this.texture.hd, undefined, (function() {
						// self.mesh.material.map = hd;
						// self.mesh.material.needsUpdate = true;
						// console.log(self.name + "updated to HD");
					// }));
				}
			}
		}

		function onMouseDown(event) {
			event.preventDefault();
			
			if(jQuery(event.srcElement).is('canvas')) {
				container.addEventListener('mousemove', onMouseMove, false);
				container.addEventListener('mouseup', onMouseUp, false);
				container.addEventListener('mouseout', onMouseOut, false);

				mouseOnDown.x = - event.clientX;
				mouseOnDown.y = event.clientY;

				targetOnDown.x = target.x;
				targetOnDown.y = target.y;

				container.style.cursor = 'move';	
			}
		}

		function onMouseMove(event) {
			mouse.x = - event.clientX;
			mouse.y = event.clientY;
			
			var zoomDamp = 0.01;
			target.x = targetOnDown.x + (mouse.x - mouseOnDown.x) * 0.8 * zoomDamp;
			target.y = targetOnDown.y + (mouse.y - mouseOnDown.y) * 0.8 * zoomDamp;

			target.y = target.y > PI_HALF ? PI_HALF : target.y;
			target.y = target.y < - PI_HALF ? - PI_HALF : target.y;
		}

		function onMouseUp(event) {
			container.removeEventListener('mousemove', onMouseMove, false);
			container.removeEventListener('mouseup', onMouseUp, false);
			container.removeEventListener('mouseout', onMouseOut, false);
			container.style.cursor = 'auto';
		}

		function onMouseOut(event) {
			var w = container.offsetWidth + container.offsetLeft;
			var h = container.offsetHeight + container.offsetTop;
			var x = event.pageX;
			var y = event.pageY;
			
			var offscreen = false;
			
			if(x < 0){offscreen = true};
			if(x > w){offscreen = true};
			if(y < 0){offscreen = true};
			if(y > h){offscreen = true};

			if(offscreen) {
				container.removeEventListener('mousemove', onMouseMove, false);
				container.removeEventListener('mouseup', onMouseUp, false);
				container.removeEventListener('mouseout', onMouseOut, false);
				container.style.cursor = 'auto';
			}
		}

		function onMouseWheel(event) {
			event.preventDefault();
			zoom(event.wheelDeltaY);
		}

		function zoom(delta) {
			var d=Math.sqrt(Math.pow(camera.position.x-(lookAt.mesh.matrixWorld.getPosition().x),2)
				+Math.pow(camera.position.y-(lookAt.mesh.matrixWorld.getPosition().y),2)
				+Math.pow(camera.position.z-(lookAt.mesh.matrixWorld.getPosition().z),2));
			/*d increase or decrease zoom speed depending on the distance of what we are looking at.*/
			distanceTarget -= delta * (d / 2000);
			distanceTarget = distanceTarget > maxZoom ? maxZoom : distanceTarget;
			distanceTarget = distanceTarget < minZoom ? minZoom : distanceTarget;
			
			// if(distanceTarget < minZoom * 2) {
				// lookAt.updateMeshHD();
			// }
		}

		var hold = false;
		var key = {left:false, right:false, up:false, down:false, q:false, z:false, s:false, d:false}
		function onKeyDown(event) {
			if(started) {
				switch (event.keyCode) {
				  case 32:
					hold = (hold ? false : true);
					event.preventDefault();
					break;
				  case 38:
					// zoom(100);
					key.up = true;
					event.preventDefault();
					break;
				  case 40:
					// zoom(-100);
					key.down = true;
					event.preventDefault();
					break;
				  case 37:
					// target.x-=0.1;
					key.left = true
					event.preventDefault();
					break;
				  case 39:
					// target.x+=0.1;
					key.right = true;
					event.preventDefault();
					break;
				  case 81://q
					// target.x-=0.1;
					key.q = true;
					event.preventDefault();
					break;
				  case 90://z
					// zoom(100);
					key.z = true;
					event.preventDefault();
					break;
				  case 83://s
					// zoom(-100);
					key.s = true;
					event.preventDefault();
					break;
				  case 68://d
					// target.x+=0.1;
					key.d = true;
					event.preventDefault();
					break;
				  case 80://p
					hold = (hold ? false : true);
					event.preventDefault();
					break;
				}
			}
		}

		function onKeyUp(event) {
			if(started) {
				switch (event.keyCode) {
				  case 38:
					key.up = false;
					event.preventDefault();
					break;
				  case 40:
					key.down = false;
					event.preventDefault();
					break;
				  case 37:
					key.left = false
					event.preventDefault();
					break;
				  case 39:
					key.right = false;
					event.preventDefault();
					break;
				  case 81://q
					key.q = false;
					event.preventDefault();
					break;
				  case 90://z
					key.z = false;
					event.preventDefault();
					break;
				  case 83://s
					key.s = false;
					event.preventDefault();
					break;
				  case 68://d
					key.d = false;
					event.preventDefault();
					break;
				}
			}
		}

		var started = false;
		function animate() {
			requestAnimationFrame(animate);
			render();
		}

		var delta = clock.getDelta();
		function render() {	
			if(!hold) {
				sun.move(delta);
				for(var i=0, il=sun.sat.length;i<il;i++) {//sun's sats
					sun.sat[i].move(delta);
					for(var j=0, jl=sun.sat[i].sat.length;j<jl;j++) {//planet's sats
						sun.sat[i].sat[j].move(delta);
					}
				}
				delta = clock.getDelta();
			}
			else {
				delta += clock.getDelta();
			}
			
			if(key.d || key.right) {
				target.x += 0.1;
			}
			else if(key.q || key.left) {
				target.x -= 0.1;
			}
			
			if(key.s || key.down) {
				zoom(-100);
			}
			else if(key.z || key.up) {
				zoom(100);
			}
			
			rotation.x += (target.x - rotation.x) * 0.2;
			rotation.y += (target.y - rotation.y) * 0.2;
			
			distance += (distanceTarget - distance) * 0.5;

			camera.position.x = (lookAt.localDummy.matrixWorld.getPosition().x + distance * Math.sin(rotation.x) * Math.cos(rotation.y));
			camera.position.y = (lookAt.localDummy.matrixWorld.getPosition().y + distance * Math.sin(rotation.y));
			camera.position.z = (lookAt.localDummy.matrixWorld.getPosition().z + distance * Math.cos(rotation.x) * Math.cos(rotation.y));

			camera.lookAt(lookAt.localDummy.matrixWorld.getPosition());
			
			renderer.render(scene, camera);
			
			stats.update();
		}

		function resizeRenderer(event) {
			camera.aspect = container.offsetWidth / container.offsetHeight;
			camera.updateProjectionMatrix();
			w = container.offsetWidth || window.innerWidth;
			h = container.offsetHeight || window.innerHeight;
			renderer.setSize(w, h);
		}

		window.fullscreen = function fullscreen() {	
			if(!document.webkitIsFullScreen && !document.mozFullscreen) {
				enterFullscreen(container);
			}
			else {
				exitFullscreen(container);
			}
		}

		container.onfullscreenchange = function() {
			resize();
		};
		container.onwebkitfullscreenchange = function() {
			resize();		
		};
		container.onmozfullscreenchange = function() {
			resize();		
		};
			
		function resize() {
			if(document.webkitIsFullScreen || document.mozFullscreen) {
				container.style.height = "100%";
				container.style.width = "100%";
				containerWidth = container.offsetWidth;
				containerHeight = container.offsetHeight;
			}
			else {
				container.style.height = height + "px";
				container.style.width = width + "px";
				containerWidth = container.offsetWidth;
				containerHeight = container.offsetHeight;
			}
			resizeRenderer();
		}

		function enterFullscreen(element) {
			if(element.requestFullScreen) {
				//fonction officielle du w3c
				element.requestFullScreen();
			} else if(element.webkitRequestFullScreen) {
				//fonction pour Google Chrome (on lui passe un argument pour autoriser le plein écran lors d'une pression sur le clavier)
				element.webkitRequestFullScreen(Element.ALLOW_KEYBOARD_INPUT);
			} else if(element.mozRequestFullScreen){
				//fonction pour Firefox
				element.mozRequestFullScreen();
			} else {
				alert('Votre navigateur ne supporte pas le mode plein écran, il est temps de passer à un plus récent ;)');
			}
		}

		function exitFullscreen() {
			if(document.cancelFullScreen) {
				//fonction officielle du w3c
				document.cancelFullScreen();
			} else if(document.webkitCancelFullScreen) {
				//fonction pour Google Chrome
				document.webkitCancelFullScreen();
			} else if(document.mozCancelFullScreen){
				//fonction pour Firefox
				document.mozCancelFullScreen();
			}
		}

		window.toggleOrbitLines = function toggleOrbitLines(el) {
			if(orbiteLines) {
				orbiteLines = false;
				for(var i=0;i<sun.sat.length;i++) {
					sun.sat[i].disableOrbitLine();
					for(var j=0;j<sun.sat[i].sat.length;j++) {
						sun.sat[i].sat[j].disableOrbitLine();
					}
				}
				el.innerHTML = 'Orbits X';
			}
			else {
				orbiteLines = true;
				for(var i=0;i<sun.sat.length;i++) {
					sun.sat[i].enableOrbitLine();
					for(var j=0;j<sun.sat[i].sat.length;j++) {
						sun.sat[i].sat[j].enableOrbitLine();
					}
				}
				el.innerHTML = 'Orbits O';
			}
		}

		window.toggleTrails = function toggleTrails(el) {
			if(trails) {
				trails = false;
				for(var i=0;i<sun.sat.length;i++) {
					sun.sat[i].disableTrails();
					for(var j=0;j<sun.sat[i].sat.length;j++) {
						sun.sat[i].sat[j].disableTrails();
					}
				}
				el.innerHTML = 'Trails X';
			}
			else {
				trails = true;
				for(var i=0;i<sun.sat.length;i++) {
					sun.sat[i].enableTrails();
					for(var j=0;j<sun.sat[i].sat.length;j++) {
						sun.sat[i].sat[j].enableTrails();
					}
				}
				el.innerHTML = 'Trails O';
			}
		}

		window.toggleLabels = function toggleLabels(el) {
			if(labels) {
				labels = false;
				sun.disableLabel();
				for(var i=0;i<sun.sat.length;i++) {
					sun.sat[i].disableLabel();
					for(var j=0;j<sun.sat[i].sat.length;j++) {
						sun.sat[i].sat[j].disableLabel();
					}
				}
				el.innerHTML = 'Labels X';
			}
			else {
				labels = true;
				lookAt.lookAt(false);
				// sun.enableLabel();
				// for(var i=0;i<sun.sat.length;i++) {
					// if(sun.sat[i].labelVisible)
					// sun.sat[i].enableLabel();
					// for(var j=0;j<sun.sat[i].sat.length;j++) {
						// if(sun.sat[i].sat[j].labelVisible)
							// sun.sat[i].sat[j].enableLabel();
					// }
				// }
				el.innerHTML = 'Labels O';
			}
		}
		

		function toScreenXY(position, camera, canvas) {
			var pos = position.clone();
			var projScreenMat = new THREE.Matrix4();
			projScreenMat.multiply(camera.projectionMatrix, camera.matrixWorldInverse);
			projScreenMat.multiplyVector3(pos);

			return {x: (pos.x + 1) * canvas.width / 2 + canvas.offsetLeft,
				y: (-pos.y + 1) * canvas.height / 2 + canvas.offsetTop};
		}

		function dotnumber(val) {
			var res = val + '';
			for(var i=3;i<res.length;i+=4) {
				res = res.substr(0, res.length - i) + '.' + res.substr(res.length - i, res.length);
			}
			return res;
		}

		function addZero(val, x) {
			x = x || 10;
			
			for(var i=1;i<=x;i*=10) {
				if(val < 1 * i) {
					val = '0' + val;
				}
			}
			
			return val;
		}

		function getCubeMesh(x, y, z, color) {
			var geometry = new THREE.CubeGeometry(x, y, z);
			var material = new THREE.MeshPhongMaterial({color:color, wireframe:false});
			var mesh = new THREE.Mesh(geometry, material);
			mesh.scale = new THREE.Vector3(1 / sizeScale, 1 / sizeScale, 1 / sizeScale);
			return mesh;
		}

		function getCylinderMesh(radius, height, color, segWidth, segHeight) {
			var geometry = new THREE.CylinderGeometry(radius / sizeScale, radius / sizeScale, height / sizeScale, segWidth || 20, segHeight || 1, false);
			var material = new THREE.MeshPhongMaterial({color:color, wireframe:false});
			var mesh = new THREE.Mesh(geometry, material);
			return mesh;
		}

		function getPlaneMesh(width, height, color, segWidth, segHeight) {
			var geometry = new THREE.PlaneGeometry(width / sizeScale, height / sizeScale, segWidth || 10, segHeight || 10);
			
			var material = new THREE.MeshBasicMaterial({color:color, wireframe:false});
			material.side = THREE.DoubleSide;
			var mesh = new THREE.Mesh(geometry, material);
			
			var material = new THREE.MeshBasicMaterial({color:0x474747, wireframe:true});
			material.side = THREE.DoubleSide;
			
			mesh.add(new THREE.Mesh(geometry, material));
			
			return mesh;
		}

		function buildDeathStar(size, textPath) {
			var material = new THREE.MeshPhongMaterial({map:THREE.ImageUtils.loadTexture(textPath)});
			var geometry = new THREE.SphereGeometry(size, 40, 40);
			var mesh = new THREE.Mesh(geometry);
			var geo_bsp = new ThreeBSP(mesh);
			
			var geometry2 = new THREE.SphereGeometry(size / 2, 40, 40);
			var geoMesh2 = new THREE.Mesh(geometry2);
			geoMesh2.position.x += (size / SQRTWO) + (size / 4);
			geoMesh2.position.y += (size / SQRTWO) + (size / 4);
			var geo_bsp2 = new ThreeBSP(geoMesh2);
			var geo_bsp = geo_bsp.subtract(geo_bsp2);
			
			var geometry3 = new THREE.CubeGeometry(size, size, size);
			var geoMesh3 = new THREE.Mesh(geometry3);
			geoMesh3.scale.x *= 2;
			geoMesh3.scale.y /= 30;
			geoMesh3.scale.z *= 2;
			var geo_bsp3 = new ThreeBSP(geoMesh3);			
			var geo_bsp = geo_bsp.subtract(geo_bsp3);
			
			var geometry4 = new THREE.CylinderGeometry(size * 0.96, size * 0.96, size / 30, 50, 1, false);
			var geoMesh4 = new THREE.Mesh(geometry4);
			var geo_bsp4 = new ThreeBSP(geoMesh4);
			var geo_bsp = geo_bsp.union(geo_bsp4);
			
			var geometry4 = new THREE.CylinderGeometry(size / 60, size / 60, size, 10, 1, false);
			var geoMesh4 = new THREE.Mesh(geometry4);
			geoMesh4.rotation.z -= PI / 4;
			geoMesh4.position.x += size / 3;
			geoMesh4.position.y += size / 3;
			var geo_bsp4 = new ThreeBSP(geoMesh4);
			var geo_bsp = geo_bsp.subtract(geo_bsp4);
			
			mesh = geo_bsp.toMesh(material);
			mesh.geometry.computeVertexNormals();
			return mesh;
		}

		window.shot = function shot(el) {
			shotDeathStar();
		}

		var deathStarShoting = false;
		function shotDeathStar() {//just for the fun, the code is ugly.
			if(deathStarShoting) {
				return;
			}
			deathStarShoting = true;
			
			var dummyShot = new THREE.Object3D();
			var size = deathstar.size;
			var width = size / 2;
			var offset = size / 4;
			
			var laserCnt = 8;
			var laserTab = [];
			var index = 0;
			var materialBeam = new THREE.MeshBasicMaterial({color:0x00ff00, map:beam, transparent:true, opacity:0.6, blending:THREE.AdditiveBlending});
			materialBeam.side = THREE.DoubleSide;
			var moveSpeed = speedLight;
			
			var interval = setInterval(function() {//initializing
				var present = true;
				while(present) {
					index = ~~(Math.random() * laserCnt);
					present = false;
					for(var i=0,il=laserTab.length;i<il;i++) {
						if(laserTab[i].id == index) {
							present = true;
						}
					}
				}
				
				var n = index * (PI_DOUBLE / laserCnt);
				var geoLine = new THREE.Geometry();

				geoLine.vertices.push(new THREE.Vector3(-width, -width, 0));
				geoLine.vertices.push(new THREE.Vector3(0, 0, 0));
				
				var lineLaser = new THREE.Line(geoLine, new THREE.LineBasicMaterial({//secondary lasers
					color:0x00ff00, lineWidth:1, opacity:0.5
				}));
				
				for(var i=0;i<3;i++) {//secondary beams
					var beamDummy = new THREE.Object3D();
					
					var geoBeam = new THREE.PlaneGeometry(width, 20 * sizeScale, 1, 1);
					
					var meshBeam = new THREE.Mesh(geoBeam, materialBeam);
					meshBeam.rotation.x += i * (PI_DOUBLE / 3);
					
					beamDummy.add(meshBeam);
					beamDummy.rotation.z += PI_HALF / 2;
					beamDummy.position.x -= (width / 2) / SQRTWO;
					beamDummy.position.y -= (width / 2) / SQRTWO;
					
					lineLaser.add(beamDummy);
				}
				
				var objTmp = new THREE.Object3D();
				objTmp.position = new THREE.Vector3(0, size + width - offset, 0);
				objTmp.add(lineLaser);
				objTmp.rotation.y += n;
				
				var objTmp2 = new THREE.Object3D();
				objTmp2.rotation.z = -PI_HALF / 2;
				objTmp2.add(objTmp);
				
				deathstar.mesh.add(objTmp2);//add secondary lasers
				
				laserTab.push({id:index, line:lineLaser, dummy:objTmp});
				
				if(laserTab.length >= laserCnt) {//all secondary lasers ready
					clearInterval(interval);
					
					var lightG = new THREE.PointLight(0x00ff00, 0.2, size);//add a light
					objTmp.add(lightG);
					deathstar.mesh.material.needsUpdate = true;
					
					var tabSyst = [];
					var cntCharging = 0;
					var charging = setInterval(function() {//charging
						
						lightG.intensity *= 1.015;//increase light intensity
						if(cntCharging % 2 == 0 && cntCharging < 100) {//adding new particle system
							deathstar.mesh.material.needsUpdate = true;
							
							var chargGeometry = new THREE.Geometry();
							for (var i=0;i<50;i++) {
								var radius = Math.random() * size / 2;
								var z = Math.random() * (2 * radius) - radius;
								var phi = Math.random() * PI_DOUBLE;
								var theta = Math.asin(z / radius);
								
								var vertex = new THREE.Vector3();
								vertex.x = Math.cos(theta) * Math.cos(phi) * radius;
								vertex.y = Math.cos(theta) * Math.sin(phi) * radius;
								vertex.z = z;
								
								chargGeometry.vertices.push(vertex);
							}

							var charg,
							chargMaterials = [
								new THREE.ParticleBasicMaterial({color:0x00ff6f, size:1, sizeAttenuation:false}),
								new THREE.ParticleBasicMaterial({color:0x22ff00, size:1, sizeAttenuation:false}),
								new THREE.ParticleBasicMaterial({color:0x0ac700, size:1, sizeAttenuation:false})
							];

							for (var i=0;i<3;i++) {
								charg = new THREE.ParticleSystem(chargGeometry, chargMaterials[i % 3]);
								charg.rotation.x = Math.random() * 6;
								charg.rotation.y = Math.random() * 6;
								charg.rotation.z = Math.random() * 6;
								charg.renderDepth = 0;
								charg.updateMatrix();

								objTmp.add(charg);
								tabSyst.push(charg);
							}
						}
						
						var sizeMin = size / 50;
						for(var i=0;i<tabSyst.length;i++) {
							for(var j=0;j<tabSyst[i].geometry.vertices.length;j++) {
								if(tabSyst[i].geometry.vertices[j].x > sizeMin
								|| tabSyst[i].geometry.vertices[j].y > sizeMin
								|| tabSyst[i].geometry.vertices[j].z > sizeMin
								|| tabSyst[i].geometry.vertices[j].x < -sizeMin
								|| tabSyst[i].geometry.vertices[j].y < -sizeMin
								|| tabSyst[i].geometry.vertices[j].z < -sizeMin) {
									tabSyst[i].geometry.vertices[j].x *= 0.98;
									tabSyst[i].geometry.vertices[j].y *= 0.98;
									tabSyst[i].geometry.vertices[j].z *= 0.98;
									tabSyst[i].geometry.verticesNeedUpdate = true;
								}
							}
						}
					
						cntCharging++;
						if(cntCharging > 150) {//firing
							clearInterval(charging);
				
							var geoLine = new THREE.Geometry();
							var str = ((size + width - offset) / SQRTWO);
							geoLine.vertices.push(new THREE.Vector3(str, str, 0));
							geoLine.vertices.push(new THREE.Vector3(str, str, 0));

							var shotLine = new THREE.Line(geoLine, new THREE.LineBasicMaterial({//primary laser
								color:0x00ff00, lineWidth:1, opacity:0.8
							}));
							
							var beamTab = [];//primary beam
							for(var i=0;i<3;i++) {
								var beamDummy = new THREE.Object3D();
								
								var geoBeam = new THREE.PlaneGeometry(0, 300 * sizeScale, 1, 1);
								
								var material = materialBeam;
								material.depthTest = false;
								
								var meshBeam = new THREE.Mesh(geoBeam, material);
								meshBeam.rotation.x += i * (PI_DOUBLE / 3);
								meshBeam.position.x += str;
								
								beamDummy.add(meshBeam);
								beamDummy.rotation.z += PI_HALF / 2;
								
								shotLine.add(beamDummy);
								beamTab.push(beamDummy);
							}
							
							deathstar.mesh.add(shotLine);
							
							var firingCnt = 0;
							var firing = setInterval(function() {
								lightG.intensity /= 1.025;//decrease light intensity
								deathstar.mesh.material.needsUpdate = true;
							
								for(var i=0;i<tabSyst.length;i++) {
									for(var j=0;j<tabSyst[i].geometry.vertices.length;j++) {
										tabSyst[i].geometry.vertices[j].x *= 0.99;
										tabSyst[i].geometry.vertices[j].y *= 0.99;
										tabSyst[i].geometry.vertices[j].z *= 0.99;
										tabSyst[i].geometry.verticesNeedUpdate = true;
									}
								}
								shotLine.geometry.vertices[1].x += moveSpeed;
								shotLine.geometry.vertices[1].y += moveSpeed;
								
								firingCnt++;
								if(firingCnt > 100) {//firing over
									objTmp.remove(lightG);
									
									for(var i=0;i<tabSyst.length;i++) {
										objTmp.remove(tabSyst[i]);
									}
									
									if(laserTab.length > 0) {
										deathStarShoting = false;
										
										dummyShot.position = shotLine.matrixWorld.getPosition().clone();
										dummyShot.rotation.x = deathstar.globalDummy.rotation.x;
										dummyShot.rotation.y = deathstar.mesh.rotation.y;
										
										deathstar.mesh.remove(shotLine);//remove main laser from deathstar and add it to the scene
										dummyShot.add(shotLine);
										scene.add(dummyShot);
										
										for(var i=0;i<laserTab.length;i++) {
											laserTab[i].dummy.remove(laserTab[i].line);
										}
										
										laserTab = [];								
									}
									
									shotLine.geometry.vertices[0].x += moveSpeed;
									shotLine.geometry.vertices[0].y += moveSpeed;
									
									for(var i=0, il=beamTab.length;i<il;i++) {
										beamTab[i].position.x += moveSpeed;
										beamTab[i].position.y += moveSpeed;
									}
								}
								else {
									for(var i=0, il=beamTab.length;i<il;i++) {
										beamTab[i].children[0].geometry.vertices[1].x += moveSpeed * SQRTWO;
										beamTab[i].children[0].geometry.vertices[3].x += moveSpeed * SQRTWO;
										
										beamTab[i].children[0].geometry.verticesNeedUpdate = true;
									}
								}
								shotLine.geometry.verticesNeedUpdate = true;
							}, 10);
						}
					}, 20);
				}
			}, 200);
		}

		function buildHubble() {
			var hubble = new THREE.Object3D();
			hubble.rotation.z += PI_HALF;
			
			var cylMain = getCylinderMesh(15, 30, color_grey_light, 40);
			hubble.add(cylMain);
			
			var cylSec = getCylinderMesh(12, 60, color_grey_light, 40);
			cylSec.position.y += 40 / sizeScale;
			var geo_bsp = new ThreeBSP(cylSec);
			
			var cylSecEx = getCylinderMesh(8, 60, color_grey_light, 40);
			cylSecEx.position.y += 40 / sizeScale;
			var geo_bsp = geo_bsp.subtract(new ThreeBSP(cylSecEx));
			
			var mesh = geo_bsp.toMesh(new THREE.MeshPhongMaterial({color:color_grey_light}));
			mesh.geometry.computeVertexNormals();
			
			cylMain.add(mesh);
			
			var cylSec0 = getCylinderMesh(2, 10, color_grey_light, 40);
			cylSec0.position.x += 16 / sizeScale;
			cylSec0.position.y += 25 / sizeScale;
			cylSec0.rotation.z += PI_HALF;
			cylMain.add(cylSec0);
			
			var panel0 = getPlaneMesh(20, 80, color_solar, 3, 20);
			panel0.position.y -= 12 / sizeScale
			panel0.rotation.z += PI_HALF;
			panel0.rotation.y += 0.3;
			cylSec0.add(panel0);
			
			var cylSec1 = getCylinderMesh(2, 10, color_grey_light, 40);
			cylSec1.position.x -= 16 / sizeScale;
			cylSec1.position.y += 25 / sizeScale;
			cylSec1.rotation.z += PI_HALF;
			cylMain.add(cylSec1);
			
			var panel1 = getPlaneMesh(20, 80, color_solar, 3, 20);
			panel1.position.y += 12 / sizeScale
			panel1.rotation.z += PI_HALF;
			panel1.rotation.y += 0.3;
			cylSec1.add(panel1);
			
			return hubble;
		}

		function buildISS() {
			var iss = new THREE.Object3D();
			var movingPart = [];
			
			var p1 = buildISSSeg();
			p1.position.y -= 100 / sizeScale;
			var p2 = buildISSSeg();
			p2.position.y -= 130 / sizeScale;
			
			var p3 = buildISSSeg();
			p3.position.y += 100 / sizeScale;
			p3.rotation.z += PI;
			var p4 = buildISSSeg();
			p4.position.y += 130 / sizeScale;
			p4.rotation.z += PI;
			
			iss.add(p1);
			iss.add(p2);
			iss.add(p3);
			iss.add(p4);
			
			var s0 = getCylinderMesh(7, 50, color_grey, 5);//center
			s0.rotation.z += PI;
			iss.add(s0);
			
			var s1 = buildISSSegMid();
			s1.position.y += 50 / sizeScale;
			iss.add(s1);
			
			var s2 = buildISSSegMid();
			s2.position.y -= 50 / sizeScale;
			iss.add(s2);
			
			var node1 = getCylinderMesh(8, 10, color_grey, 8);
			node1.rotation.x += PI_HALF;
			node1.position.z += 10 / sizeScale;
			s0.add(node1);
			
			var node2 = getCylinderMesh(8, 50, color_grey_dark, 20);
			node2.rotation.z += PI_HALF;
			node2.position.x += 18 / sizeScale;
			node2.position.y += 8 / sizeScale;
			node1.add(node2);
			var pma2 = getCylinderMesh(4, 10, color_black_light, 10);
			pma2.position.y -= 30 / sizeScale;
			pma2.position.x += 2 / sizeScale;
			node2.add(pma2);
			
			var jem = getCylinderMesh(8, 40, color_grey_light, 20);
			jem.rotation.x += PI_HALF;
			jem.position.y -= 17 / sizeScale;
			jem.position.z += 30 / sizeScale;
			node2.add(jem);	
			var jemLink = getCylinderMesh(4, 10, color_grey_light, 10);
			jemLink.rotation.x += PI_HALF;
			jemLink.position.y -= 17 / sizeScale;
			jemLink.position.z += 10 / sizeScale;
			node2.add(jemLink);
			var jemElm = getCylinderMesh(8, 15, color_grey_light, 20);
			jemElm.rotation.z += PI_HALF;
			jemElm.rotation.x -= 0.8;
			jemElm.position.y += 12 / sizeScale;
			jemElm.position.x -= 15 / sizeScale;
			jem.add(jemElm);
			
			var cam = getCylinderMesh(8, 30, color_grey_light, 20);
			cam.rotation.z += PI_HALF;
			cam.position.x -= 25 / sizeScale;
			cam.position.y -= 20 / sizeScale;
			node2.add(cam);	
			var camLink = getCylinderMesh(4, 10, color_grey_light, 10);
			camLink.rotation.z += PI_HALF;
			camLink.position.x -= 10 / sizeScale;
			camLink.position.y -= 20 / sizeScale;
			node2.add(camLink);
			
			var columbusLab = getCylinderMesh(8, 20, color_grey_dark, 20);
			columbusLab.rotation.x += PI_HALF;
			columbusLab.position.y -= 17 / sizeScale;
			columbusLab.position.z -= 20 / sizeScale;
			node2.add(columbusLab);
			var columbusLabLink = getCylinderMesh(4, 10, color_grey_dark, 10);
			columbusLabLink.rotation.x += PI_HALF;
			columbusLabLink.position.y -= 17 / sizeScale;
			columbusLabLink.position.z -= 10 / sizeScale;
			node2.add(columbusLabLink);
			
			var mplm = getCylinderMesh(8, 20, color_grey_dark, 20);
			mplm.rotation.z += PI_HALF;
			mplm.position.x += 20 / sizeScale;
			mplm.position.y -= 20 / sizeScale;
			node2.add(mplm);
			var mplmLink = getCylinderMesh(4, 10, color_grey_dark, 10);
			mplmLink.rotation.z += PI_HALF;
			mplmLink.position.x += 10 / sizeScale;
			mplmLink.position.y -= 20 / sizeScale;
			node2.add(mplmLink);
			
			var z1 = getCubeMesh(5, 30, 20, color_grey);
			z1.position.x -= 10 / sizeScale;
			z1.position.y += 30 / sizeScale;
			z1.rotation.z += PI_HALF;
			node2.add(z1);
			var pma1 = getCylinderMesh(4, 10, color_black_light, 10);
			pma1.position.y += 30 / sizeScale;
			node2.add(pma1);
			var zaryaLink = getCylinderMesh(6, 10, color_grey_light, 10);
			zaryaLink.position.y += 10 / sizeScale;
			pma1.add(zaryaLink);
			var zarya = getCylinderMesh(8, 70, color_grey_light, 20);
			zarya.position.y += 40 / sizeScale;
			zaryaLink.add(zarya);
			var zvezdaLink = getCylinderMesh(6, 20, color_grey_dark, 10);
			zvezdaLink.position.y += 45 / sizeScale;
			zarya.add(zvezdaLink);
			var zvezda = getCylinderMesh(8, 20, color_grey_dark, 20);
			zvezda.position.y += 20 / sizeScale;
			zvezdaLink.add(zvezda);
			var atv = getCylinderMesh(12, 30, color_blue_dark, 20);
			atv.position.y += 25 / sizeScale;
			zvezda.add(atv);
			
			var zvezdaPanelLink1 = getCylinderMesh(3, 10, color_grey, 20);
			zvezdaPanelLink1.position.z += 12 / sizeScale;
			zvezdaPanelLink1.rotation.x += PI_HALF;
			zvezdaPanelLink1.rotation.y += 0.6;	
			zvezda.add(zvezdaPanelLink1);
			var zvezdaPanelLink2 = getCylinderMesh(3, 10, color_grey, 20);
			zvezdaPanelLink2.position.z -= 12 / sizeScale;
			zvezdaPanelLink2.rotation.x += PI_HALF;	
			zvezdaPanelLink2.rotation.y += 0.6;	
			zvezda.add(zvezdaPanelLink2);
			
			for(var j=1;j<=2;j++){
				var radm = new THREE.Object3D();
				for(var i=1;i<=8;i++) {
					var rad = getPlaneMesh(8, 8, color_solar, 1, 1);
					radm.add(rad);
					rad.position.y += (8 * i - 2) / sizeScale;
					rad.position.x += (12 * j - 25) / sizeScale;
				}	
				radm.rotation.y += PI_HALF;
				radm.position.z -= 7 / sizeScale;
				zvezdaPanelLink1.add(radm);
			}
			
			for(var j=1;j<=2;j++){
				var radm = new THREE.Object3D();
				for(var i=1;i<=8;i++) {
					var rad = getPlaneMesh(8, 8, color_solar, 1, 1);
					radm.add(rad);
					rad.position.y += (8 * i - 2) / sizeScale;
					rad.position.x += (12 * j - 25) / sizeScale;
				}	
				radm.rotation.y += PI_HALF;
				radm.rotation.x += PI;
				radm.position.z += 7 / sizeScale;
				zvezdaPanelLink2.add(radm);
			}
			
			var spp0 = getCylinderMesh(6, 40, color_grey, 20);
			spp0.position.x -= 20 / sizeScale;
			spp0.rotation.z += PI_HALF;
			zvezdaLink.add(spp0);
			var spp1 = getCylinderMesh(6, 30, color_grey, 6);
			spp1.position.y += 35 / sizeScale;
			spp0.add(spp1);
			var spp1Panel = getPlaneMesh(15, 60, color_black_light, 1, 10);//////
			spp1Panel.position.z += 36 / sizeScale;
			spp1Panel.rotation.x += PI_HALF;
			spp1Panel.rotation.y += PI_HALF;
			spp1.add(spp1Panel);
			spp1.rotation.y += 0.5;
			movingPart.push({rotation: 0.001, axis: 'y', obj: spp1});
			var spp2 = getCylinderMesh(6, 35, color_grey, 6);
			spp2.position.y += 32 / sizeScale;
			spp1.add(spp2);
			spp2.rotation.y -= 0.5;
			movingPart.push({rotation: -0.001, axis: 'y', obj: spp2});
			var spp2Link = getCylinderMesh(3, 10, color_grey_dark, 15);
			spp2Link.position.y += 20 / sizeScale;
			spp2Link.rotation.x += PI_HALF;
			spp2Link.rotation.y += 0.2;
			spp2.add(spp2Link);
			
			var spp2Panel1 = buildISSUpPan();
			spp2Panel1.position.y += 7 / sizeScale;
			spp2Link.add(spp2Panel1);
			
			var spp2Panel2 = buildISSUpPan();
			spp2Panel2.position.y -= 7 / sizeScale;
			spp2Panel2.rotation.z += PI;
			spp2Link.add(spp2Panel2);
			
			return {mesh:iss, movingParts:movingPart};
		}

		function buildISSSegMid() {
			var p = new THREE.Object3D();
			
			var cylm = getCylinderMesh(7, 50, color_grey, 5);//center
			cylm.rotation.z += PI;
			p.add(cylm);
			
			var cy1 = getCylinderMesh(2, 5, color_grey, 10);
			cy1.rotation.z += PI_HALF
			cy1.position.x += 7.5 / sizeScale;
			p.add(cy1);
			
			var pl = getPlaneMesh(10, 40, color_grey_dark, 3, 40);
			pl.position.y -= 2.5 / sizeScale;
			pl.rotation.x += PI_HALF;
			cy1.add(pl);
			
			for(var j=1;j<=3;j++){
				var radm = new THREE.Object3D();
				for(var i=1;i<=8;i++) {
					var rad = getPlaneMesh(10, 10, color_grey_dark, 1, 1);
					radm.add(rad);
					rad.position.y += (9 * i - 5) / sizeScale;
					rad.position.x += (12 * j - 25) / sizeScale;
					if(i % 2 == 0)  {
						rad.rotation.x += 0.3;
					}
					else {
						rad.rotation.x -= 0.3;
					}
				}
				radm.rotation.x += PI_HALF;
				radm.rotation.y += PI_HALF;
				pl.add(radm);
			}
			
			return p;
		}

		function buildISSSeg() {
			var p = new THREE.Object3D();
			
			var sol1 = getPlaneMesh(10, 80, color_solar, 3, 40);
			p.add(sol1);
			sol1.position.x += 50 / sizeScale;
			sol1.position.y += 6 / sizeScale;
			sol1.rotation.z += PI_HALF;
			
			var sol2 = getPlaneMesh(10, 80, color_solar, 3, 40);
			p.add(sol2);
			sol2.position.x += 50 / sizeScale;
			sol2.position.y -= 6 / sizeScale;
			sol2.rotation.z += PI_HALF;
			
			var cy1 = getCylinderMesh(2, 5, color_grey, 10);
			cy1.rotation.z += PI_HALF
			cy1.position.x += 7.5 / sizeScale;
			p.add(cy1);
			
			var sol3 = getPlaneMesh(10, 80, color_solar, 3, 40);
			p.add(sol3);
			sol3.position.x -= 50 / sizeScale;
			sol3.position.y += 6 / sizeScale;
			sol3.rotation.z += PI_HALF;
			
			var sol4 = getPlaneMesh(10, 80, color_solar, 3, 40);
			p.add(sol4);
			sol4.position.x -= 50 / sizeScale;
			sol4.position.y -= 6 / sizeScale;
			sol4.rotation.z += PI_HALF;
			
			var cy2 = getCylinderMesh(2, 5, color_grey, 10);
			cy2.rotation.z += PI_HALF
			cy2.position.x -= 7.5 / sizeScale;
			p.add(cy2);
			
			var po = getCubeMesh(10, 10, 30, color_grey);
			po.rotation.x += PI_HALF;
			po.position.y += 10 / sizeScale;
			p.add(po);
			
			var radm = new THREE.Object3D();
			for(var i=1;i<=8;i++) {
				var rad = getPlaneMesh(10, 10, color_grey_dark, 1, 1);
				radm.add(rad);
				rad.position.y += (9 * i) / sizeScale;
				if(i % 2 == 0)  {
					rad.rotation.x += 0.3;
				}
				else {
					rad.rotation.x -= 0.3;
				}
			}
			
			radm.rotation.x += PI_HALF;
			radm.rotation.y += PI_HALF;
			p.add(radm);
			
			var cy = getCylinderMesh(7, 5, color_grey, 10);
			cy.rotation.x += PI_HALF
			cy.position.z -= 15 / sizeScale;
			po.add(cy);
			
			var po1 = getCubeMesh(2, 2, 80, color_grey_light);
			po1.position.x += 50 / sizeScale;
			po1.rotation.y += PI_HALF;
			p.add(po1);
			
			var po2 = getCubeMesh(3, 3, 80, color_grey_light);
			po2.position.x -= 50/ sizeScale;
			po2.rotation.y += PI_HALF;
			p.add(po2);
			
			return p;
		}

		function buildISSUpPan() {
			var p = new THREE.Object3D();
			
			var pl = getCubeMesh(5, 50, 5, color_grey);
			pl.rotation.x += PI_HALF;
			pl.rotation.z += PI_HALF;
			p.add(pl);
			
			for(var j=1;j<=4;j++){
				var p2 = getPlaneMesh(8, 80, color_solar, 1, 25);
				p2.position.x -= (10 * j - 25) / sizeScale;
				p2.position.y -= 55 / sizeScale;
				p.add(p2);
			}
			
			return p;
		}
		
		
		var rings = 40, segments = 40;

		//================================== solardata.js
		//sun distance : 27000 lightyear
		//var path = "http://simonslab.net/image/solar/";
		var path = (mxn.config.webglsystemImages || mxn.config.base + "../lib/webglglobe/image/solar/");


		var halo = THREE.ImageUtils.loadTexture(path + "sun/halo.png");
		var corona = THREE.ImageUtils.loadTexture(path + "sun/corona.png");
		var lens0 = THREE.ImageUtils.loadTexture(path + "sun/lens0.png");
		var lens1 = THREE.ImageUtils.loadTexture(path + "sun/lens1.png");
		var lens2 = THREE.ImageUtils.loadTexture(path + "sun/lens2.png");
		var lens3 = THREE.ImageUtils.loadTexture(path + "sun/lens3.png");
		var dust = THREE.ImageUtils.loadTexture(path + "sun/dust.png");

		var particle0 = THREE.ImageUtils.loadTexture(path + "particle0.png");
		var beam = THREE.ImageUtils.loadTexture(path + "beam.png");

		var texturesSun = {img:path + "sun/sun.jpg"};
		var texturesMercury = {img:path + "mercury/mercury.jpg"};
		var texturesVenus = {img:path + "venus/venus.jpg",
			normal:path + "venus/venus_normal.jpg"};
		var texturesEarth = {img:path + "earth/earth.jpg",
			normal:path + "earth/earth_normal.jpg",
			night:path + "earth/earth_night.jpg",
			specular:path + "earth/earth_specular.jpg",
			cloud:path + "earth/earth_clouds.png", cloudSpeedFactor:0.8,
			hd:path + "earth/earth_hd.jpg"};
			var texturesDS = {img:path + "ds/ds.jpg"};
			var texturesMoon = {img:path + "moon/moon.jpg",
				normal:path + "moon/moon_normal.jpg"};
		var texturesMars = {img:path + "mars/mars.jpg",
			specular:path + "mars/mars_specular.jpg",
			normal:path + "mars/mars_normal.jpg"};
			var texturesPhobos = {img:path + "phobos/phobos.jpg"};
			var texturesDeimos = {img:path + "deimos/deimos.jpg"};
		var texturesJupiter = {img:path + "jupiter/jupiter.jpg"};
			var texturesIo = {img:path + "io/io.jpg"};
			var texturesEurope = {img:path + "europe/europe.jpg"};
			var texturesGanymede = {img:path + "ganymede/ganymede.jpg"};
			var texturesCallisto = {img:path + "callisto/callisto.jpg"};
		var texturesSaturn = {img:path + "saturn/saturn.jpg"};
			var texturesMimas = {img:path + "mimas/mimas.jpg"};
			var texturesEncelade = {img:path + "encelade/encelade.jpg"};
			var texturesThetys = {img:path + "thetys/thetys.jpg"};
			var texturesDione = {img:path + "dione/dione.jpg"};		
			var texturesThea = {img:path + "rhea/rhea.jpg"};
			var texturesTitan = {img:path + "titan/titan.jpg"};
			var texturesJapet = {img:path + "japet/japet.jpg"};
		var texturesUranus = {img:path + "uranus/uranus.jpg"};
			var texturesMiranda = {img:path + "miranda/miranda.jpg"};
			var texturesAriel = {img:path + "ariel/ariel.jpg"};
			var texturesUmbriel = {img:path + "umbriel/umbriel.jpg"};
			var texturesTitania = {img:path + "titania/titania.jpg"};
			var texturesOberon = {img:path + "oberon/oberon.jpg"};
		var texturesNeptune = {img:path + "neptune/neptune.jpg"};
			var texturesTriton = {img:path + "triton/triton.jpg"};
		var texturesPluto = {img:path + "pluto/pluto.jpg"};
			var texturesCharon = {img:path + "charon/charon.jpg"};
		var texturesCeres = {img:path + "ceres/ceres.jpg"};
		var texturesOrcus = {img:path + "orcus/orcus.jpg"};
		var textures = {img:path + "haumea/haumea.jpg"};
		var texturesEris = {img:path + "eris/eris.jpg"};
		var texturesMakemake = {img:path + "makemake/makemake.jpg"};
		var texturesVaruna = {img:path + "varuna/varuna.jpg"};
		var texturesQuaoar = {img:path + "quaoar/quaoar.jpg"};
		var texturesSedna = {img:path + "sedna/sedna.jpg"};

		var sun;
		var deathstar;
		function init() {
			try {
				var paramSun = {type:star, name:'Sun', color:0xffdd00, size:696000, sphereRings:rings / 4, sphereSegments:segments / 4,
				texture:texturesSun, speed:82546500000, rotation:27.28};
				sun = new object(paramSun);
				sun.init(); 
				
				{/*start planets && satellites*/
					var paramMercury = {type:planet, name:'Mercury', color:0xc2b800, size:2439.7, sphereRings:rings, sphereSegments:segments,
					texture:texturesMercury, parent:sun, majorAxis:57909176, speed:87.96, rotation:58.64, excent:0.205, angleAxis:0.0352, angleEcli:7.0048};
					var mercury = new object(paramMercury);
					mercury.init();
					sun.sat.push(mercury);

					var paramVenus = {type:planet, name:'Venus', color:0xcf6936, size:6051.8, sphereRings:rings,sphereSegments:segments,
					texture:texturesVenus, parent:sun, majorAxis:108208930, speed:224.701, rotation:-243.023, excent:0.0068, angleAxis:2.64, angleEcli:3.39};
					var venus = new object(paramVenus);
					venus.init();
					sun.sat.push(venus)
					
					var paramEarth = {type:planet, name:'Earth', color:0x6e929e, size:6378.1, sphereRings:rings * 3, sphereSegments:segments * 3,
					texture:texturesEarth, parent:sun, majorAxis:149597887, speed:365.25, rotation:1, excent:0.0167, angleAxis:23.438, angleEcli:0};
					var earth = new object(paramEarth);
					earth.init();
					sun.sat.push(earth);
					{
						// var paramBlackhole = {type:blackhole, name:'Blackhole', color:0x000000, size:1731, sphereRings:rings, sphereSegments:segments,
						// parent:earth, majorAxis:384399, speed:27.32, rotation:27.32, excent:0.0549, angleAxis:6.687, angleEcli:5.145};
						// var blackhole_test = new object(paramBlackhole);
						// blackhole_test.init();
						// earth.sat.push(blackhole_test);

						var result = buildISS();
						var paramISS = {type:satellite, name:'ISS', mesh:result.mesh, color:0xffffff, size:1, sphereRings:rings, sphereSegments:segments,
						parent:earth, majorAxis:400, speed:0.066, rotation:0.066, excent:0, angleAxis:2, angleEcli:0, scale:new THREE.Vector3(0.01, 0.01, 0.01)};
						var iss = new object(paramISS);
						iss.init();
						iss.movingPart = result.movingParts;
						earth.sat.push(iss);

						var paramHubble = {type:satellite, name:'Hubble', mesh:buildHubble(), color:0xffffff, size:1, sphereRings:rings, sphereSegments:segments,
						parent:earth, majorAxis:590, speed:0.1, rotation:0.1, excent:0, angleAxis:2, angleEcli:0, scale:new THREE.Vector3(0.01, 0.01, 0.01)};
						var hubble = new object(paramHubble);
						hubble.init();
						earth.sat.push(hubble);
						
						var paramDS = {type:satellite, name:'Death Star', mesh:buildDeathStar(350 / sizeScale, texturesDS.img), 
						color:0x8c8c8c, size:350, sphereRings:rings, sphereSegments:segments,
						parent:earth, majorAxis:38000, speed:0.1, rotation:0.3, excent:0, angleAxis:0, angleEcli:-23.438};
						deathstar = new object(paramDS);
						deathstar.init();
						earth.sat.push(deathstar);
						
						var paramMoon = {type:satellite, name:'Moon', color:0x7a7a7a, size:1731, sphereRings:rings, sphereSegments:segments,
						texture:texturesMoon, parent:earth, majorAxis:384399, speed:27.32, rotation:27.32, excent:0.0549, angleAxis:6.687, angleEcli:5.145 - 23.438};
						var moon = new object(paramMoon);
						moon.init();
						earth.sat.push(moon);
					}
						
					var paramMars = {type:planet, name:'Mars', color:0xc17d59,size:3396.2, sphereRings:rings, sphereSegments:segments,
					texture:texturesMars, parent:sun, majorAxis:227936637, speed:686.96, rotation:1.02, excent:0.0934, angleAxis:25.19, angleEcli:1.85};
					var mars = new object(paramMars);
					mars.init();
					sun.sat.push(mars);
					{		
						var paramPhobos = {type:satellite, name:'Phobos', color:0x7a7a7a, size:22.4, sphereRings:rings/4, sphereSegments:segments/4,
						texture:texturesPhobos, parent:mars, majorAxis:9377.1, speed:0.319, rotation:0.319, excent:0.0151, angleAxis:0, angleEcli:1.075};
						var phobos=new object(paramPhobos);
						phobos.init();
						mars.sat.push(phobos);
						
						var paramDeimos = {type:satellite, name:'Deimos', color:0x7a7a7a, size:10.4, sphereRings:rings/4, sphereSegments:segments/4,
						texture:texturesDeimos, parent:mars, majorAxis:23460, speed:1.262, rotation:1.262, excent:0.0002, angleAxis:0, angleEcli:0.93};
						var deimos=new object(paramDeimos);
						deimos.init();
						mars.sat.push(deimos);
					}

					var paramJupiter = {type:planet, name:'Jupiter', color:0x9e764a, size:71492, sphereRings:rings, sphereSegments:segments,
					texture:texturesJupiter, parent:sun, majorAxis:778412027, speed:4335.35, rotation:0.413, excent:0.0483, angleAxis:3.12, angleEcli:1.305};
					var jupiter = new object(paramJupiter);
					jupiter.init();
					sun.sat.push(jupiter);
					{
						var paramIo = {type:satellite, name:'Io', color:0xffffff, size:3643.2, sphereRings:rings, sphereSegments:segments,
						texture:texturesIo, parent:jupiter, majorAxis:421800, speed:1.769, rotation:1.769, excent:0.0041, angleAxis:0, angleEcli:0.036};
						var io = new object(paramIo);
						io.init();
						jupiter.sat.push(io);
						
						var paramEurope = {type:satellite, name:'Europe', color:0xffffff, size:1561, sphereRings:rings, sphereSegments:segments,
						texture:texturesEurope, parent:jupiter, majorAxis:671100, speed:3.55, rotation:3.55, excent:0.0094, angleAxis:0, angleEcli:0.469};
						var europe = new object(paramEurope);
						europe.init();
						jupiter.sat.push(europe);
						
						var paramGanymede = {type:satellite, name:'Ganymede', color:0xffffff, size:5262, sphereRings:rings, sphereSegments:segments,
						texture:texturesGanymede, parent:jupiter, majorAxis:1070400, speed:7.155, rotation:7.155, excent:0.001, angleAxis:0, angleEcli:0.117};
						var ganymede = new object(paramGanymede);
						ganymede.init();
						jupiter.sat.push(ganymede);

						var paramCallisto = {type:satellite, name:'Callisto', color:0xffffff, size:4820.3, sphereRings:rings, sphereSegments:segments,
						texture:texturesCallisto, parent:jupiter, majorAxis:1882700, speed:16.689, rotation:16.689, excent:0.0074, angleAxis:0, angleEcli:0.192};
						var callisto = new object(paramCallisto);
						callisto.init();
						jupiter.sat.push(callisto);
					}
						
					var paramSaturne = {type:planet, name:'Saturn', color:0xbfb280, size:60268, sphereRings:rings, sphereSegments:segments,
					texture:texturesSaturn, parent:sun, majorAxis:1421179772, speed:10757.73, rotation:0.444, excent:0.054, angleAxis:26.73, angleEcli:2.484};
					var saturne = new object(paramSaturne);
					saturne.init();
					sun.sat.push(saturne);
					var particlesFactor = 2;
					var saturnRingMaterial = [
						new THREE.ParticleBasicMaterial({color:0xcabd93, size:1, sizeAttenuation:true, opacity:0.3}),
						new THREE.ParticleBasicMaterial({color:0xb9b0ab, size:1, sizeAttenuation:true, opacity:0.4}),
						new THREE.ParticleBasicMaterial({color:0xfbfff1, size:1, sizeAttenuation:true, opacity:0.3}),
						new THREE.ParticleBasicMaterial({color:0xdacb90, size:1, sizeAttenuation:true, opacity:0.4}),
						new THREE.ParticleBasicMaterial({color:0x6e6e6e, size:1, sizeAttenuation:true, opacity:0.3}),
						new THREE.ParticleBasicMaterial({color:0xcecb8b, size:1, sizeAttenuation:true, opacity:0.4})
					];
					saturne.addRing({distance:66900, width:7610, height:0, count:7610 * particlesFactor, speedRotation:0.20, particle:saturnRingMaterial[0]});
					saturne.addRing({distance:74510, width:148, height:0, count:148 * particlesFactor, speedRotation:0.24, particle:saturnRingMaterial[1]});
					saturne.addRing({distance:74658, width:17342, height:0, count:17342 * particlesFactor, speedRotation:0.25, particle:saturnRingMaterial[2]});
					saturne.addRing({distance:92000, width:25580, height:0, count:25580 * particlesFactor, speedRotation:0.33, particle:saturnRingMaterial[3]});
					saturne.addRing({distance:117500, width:4700, height:0, count:4700 * particlesFactor, speedRotation:0.48, particle:saturnRingMaterial[4]});
					saturne.addRing({distance:122170, width:14605, height:0, count:14605 * particlesFactor, speedRotation:0.50, particle:saturnRingMaterial[5]});
					{
						var paramMimas = {type:satellite, name:'Mimas', color:0xffffff, size:392, sphereRings:rings/2, sphereSegments:segments/2,
						texture:texturesMimas, parent:saturne, majorAxis:185600, speed:0.942, rotation:0.942, excent:0.0206, angleAxis:0, angleEcli:1.566};
						var mimas = new object(paramMimas);
						mimas.init();
						saturne.sat.push(mimas);
						
						var paramEncelade = {type:satellite, name:'Encelade', color:0xffffff, size:503, sphereRings:rings/2, sphereSegments:segments/2, 
						texture:texturesEncelade, parent:saturne, majorAxis:238020, speed:1.37, rotation:1.37, excent:0.0045, angleAxis:0, angleEcli:0.019};
						var encelade = new object(paramEncelade);
						encelade.init();
						saturne.sat.push(encelade);
						
						var paramThetys = {type:satellite, name:'Thetys', color:0xffffff, size:1056, sphereRings:rings, sphereSegments:segments, 
						texture:texturesThetys, parent:saturne, majorAxis:294992, speed:1.88, rotation:1.88, excent:0.0001, angleAxis:0, angleEcli:0.168};
						var thetys = new object(paramThetys);
						thetys.init();
						saturne.sat.push(thetys);
						
						var paramDione = {type:satellite, name:'Dione', color:0xffffff, size:1118, sphereRings:rings, sphereSegments:segments, 
						texture:texturesDione, parent:saturne, majorAxis:377400, speed:2.737, rotation:2.737, excent:0.0002, angleAxis:0, angleEcli:0.002};
						var dione = new object(paramDione);
						dione.init();
						saturne.sat.push(dione);

						var paramRhea = {type:satellite, name:'Rhea', color:0xffffff, size:1529, sphereRings:rings, sphereSegments:segments, 
						texture:texturesThea, parent:saturne, majorAxis:527070, speed:4.518, rotation:4.518, excent:0.001, angleAxis:0, angleEcli:0.331};
						var rhea = new object(paramRhea);
						rhea.init();
						saturne.sat.push(rhea);
						
						var paramTitan = {type:satellite, name:'Titan', color:0xffffff, size:5151, sphereRings:rings, sphereSegments:segments, 
						texture:texturesTitan, parent:saturne, majorAxis:1221870, speed:15.95, rotation:15.95, excent:0.0288, angleAxis:0, angleEcli:0.280};
						var titan = new object(paramTitan);
						titan.init();
						saturne.sat.push(titan);
						
						var paramJapet = {type:satellite, name:'Japet', color:0xffffff, size:1450, sphereRings:rings, sphereSegments:segments, 
						texture:texturesJapet, parent:saturne, majorAxis:3560840, speed:79.33, rotation:79.33, excent:0.0283, angleAxis:0, angleEcli:7.489};
						var japet = new object(paramJapet);
						japet.init();
						saturne.sat.push(japet);
					}
					
					var paramUranus = {type:planet, name:'Uranus', color:0x7fe0e3, size:25559, sphereRings:rings, sphereSegments:segments, 
					texture:texturesUranus, parent:sun, majorAxis:2876679082, speed:30799.095, rotation:-0.7183, excent:0.0444, angleAxis:97.77, angleEcli:0.772};
					var uranus = new object(paramUranus);
					uranus.init();
					sun.sat.push(uranus);
					{
						var paramMiranda = {type:satellite, name:'Miranda', color:0xffffff, size:468, sphereRings:rings/2, sphereSegments:segments/2, 
						texture:texturesMiranda, parent:uranus, majorAxis:129900, speed:1.413, rotation:1.413, excent:0.001, angleAxis:0, angleEcli:4.338};
						var miranda = new object(paramMiranda);
						miranda.init();
						uranus.sat.push(miranda);
						
						var paramAriel = {type:satellite, name:'Ariel', color:0xffffff, size:1156, sphereRings:rings, sphereSegments:segments, 
						texture:texturesAriel, parent:uranus, majorAxis:190900, speed:2.52, rotation:2.52, excent:0.0012, angleAxis:0, angleEcli:0.041};
						var ariel = new object(paramAriel);
						ariel.init();
						uranus.sat.push(ariel);
						
						var paramUmbriel = {type:satellite, name:'Umbriel', color:0xffffff, size:1169, sphereRings:rings, sphereSegments:segments, 
						texture:texturesUmbriel, parent:uranus, majorAxis:266000, speed:4.144, rotation:4.144, excent:0.0039, angleAxis:0, angleEcli:0.128};
						var umbriel = new object(paramUmbriel);
						umbriel.init();
						uranus.sat.push(umbriel);
						
						var paramTitania = {type:satellite, name:'Titania', color:0xffffff, size:788.4, sphereRings:rings, sphereSegments:segments, 
						texture:texturesTitania, parent:uranus, majorAxis:435910, speed:8.70, rotation:8.70, excent:0.0011, angleAxis:0, angleEcli:0.340};
						var titania = new object(paramTitania);
						titania.init();
						uranus.sat.push(titania);
						
						var paramOberon = {type:satellite, name:'Oberon', color:0xffffff, size:761.4, sphereRings:rings, sphereSegments:segments, 
						texture:texturesOberon, parent:uranus, majorAxis:583520, speed:13.463, rotation:13.463, excent:0.0013, angleAxis:0, angleEcli:0.058};
						var oberon = new object(paramOberon);
						oberon.init();
						uranus.sat.push(oberon);
					}
						
					var paramNeptune = {type:planet, name:'Neptune', color:0x403ab3, size:24764, sphereRings:rings, sphereSegments:segments, 
					texture:texturesNeptune, parent:sun, majorAxis:4503443661, speed:60225, rotation:0.671, excent:0.0085, angleAxis:29.58, angleEcli:1.769};
					var neptune = new object(paramNeptune);
					neptune.init();
					sun.sat.push(neptune);
					{
						var paramTriton = {type:satellite, name:'Triton', color:0xffffff, size:2706, sphereRings:rings, sphereSegments:segments, 
						texture:texturesTriton, parent:neptune, majorAxis:354759, speed:-5.87, rotation:5.87, excent:0, angleAxis:0, angleEcli:23.135};
						var triton = new object(paramTriton);
						triton.init();
						neptune.sat.push(triton);
					}
					
					var paramPluto = {type:planet, name:'Pluton', color:0xdedede, size:1153, sphereRings:rings, sphereSegments:segments, 
					texture:texturesPluto, parent:sun, majorAxis:5906450638, speed:90613.3, rotation:6.387, excent:0.25, angleAxis:0, angleEcli:17.141};
					var pluton = new object(paramPluto);
					pluton.init();
					sun.sat.push(pluton);
					{
						var paramCharon = {type:satellite, name:'Charon', color:0xffffff, size:603.6, sphereRings:rings/2, sphereSegments:segments/2, 
						texture:texturesCharon, parent:pluton, majorAxis:17181, speed:6.38, rotation:6.38, excent:0, angleAxis:0, angleEcli:-50.4};
						var charon = new object(paramCharon);
						charon.init();
						pluton.sat.push(charon);
					}
				}

				{/*start trans-neptunian object*/
					var paramCeres = {type:dwarf, name:'Ceres', color:0xffffff, size:487.3, sphereRings:rings, sphereSegments:segments,
					texture:texturesCeres, parent:sun, majorAxis:2.765 * ua, speed:1676.81, rotation:0.37, excent:0.0797, angleAxis:3.0, angleEcli:10.586};
					var ceres = new object(paramCeres);
					ceres.init();
					sun.sat.push(ceres);
					
					var paramOrcus = {type:dwarf, name:'Orcus', color:0xffffff, size:473, sphereRings:rings/2, sphereSegments:segments/2, 
					texture:textures, parent:sun, majorAxis:30.32*ua, speed:89606, rotation:0.42, excent:0.226, angleAxis:0, angleEcli:20.593};
					var orcus = new object(paramOrcus);
					orcus.init();
					sun.sat.push(orcus);

					var paramHaumea = {type:dwarf, name:'Haumea', color:0xffffff, size:996, sphereRings:rings/2, sphereSegments:segments/2, 
					texture:texturesOrcus, parent:sun, majorAxis:35.02*ua, speed:104009, rotation:0.163, excent:0.19, angleAxis:0, angleEcli:28.21};
					var haumea = new object(paramHaumea);
					haumea.init();
					sun.sat.push(haumea);

					var paramEris = {type:dwarf, name:'Eris', color:0xffffff, size:1163, sphereRings:rings, sphereSegments:segments, 
					texture:texturesEris, parent:sun, majorAxis:37.77*ua, speed:203450, rotation:0.3, excent:0.44, angleAxis:0, angleEcli:44.18};
					var eris = new object(paramEris);
					eris.init();
					sun.sat.push(eris);

					var paramMakemake = {type:dwarf, name:'Makemake', color:0xffffff, size:950, sphereRings:rings, sphereSegments:segments, 
					texture:texturesMakemake, parent:sun, majorAxis:38.71*ua, speed:112000, rotation:1, excent:0.15, angleAxis:0, angleEcli:29};
					var makemake = new object(paramMakemake);
					makemake.init();
					sun.sat.push(makemake);

					var paramVaruna = {type:dwarf, name:'Varuna', color:0xffffff, size:520, sphereRings:rings/2, sphereSegments:segments/2, 
					texture:texturesVaruna, parent:sun, majorAxis:40.91*ua, speed:103440, rotation:0.26, excent:0.051, angleAxis:0, angleEcli:17.158};
					var varuna = new object(paramVaruna);
					varuna.init();
					sun.sat.push(varuna);
						
					var paramQuaoar = {type:dwarf, name:'Quaoar', color:0xffffff, size:625, sphereRings:rings/2, sphereSegments:segments/2, 
					texture:texturesQuaoar, parent:sun, majorAxis:44.86*ua, speed:104347, rotation:0.73, excent:0.034, angleAxis:0, angleEcli:7.984};
					var quaoar = new object(paramQuaoar);
					quaoar.init();
					sun.sat.push(quaoar);

					var paramSedna = {type:dwarf, name:'Sedna', color:0xffffff, size:750, sphereRings:rings/2, sphereSegments:segments/2, 
					texture:texturesSedna, parent:sun, majorAxis:505.754 * ua, speed:4154395, rotation:0.41, excent:0.85, angleAxis:0, angleEcli:11.932};
					var sedna = new object(paramSedna);
					sedna.init();
					sun.sat.push(sedna);
				}

				{/*asteroid belt*/
					var beltDist = 2.06 * ua, beltWidth = 1.21 * ua, beltHeight = sun.size * sizeScale * 40; //asteroid belt
					var beltDist2 = beltDist + (beltWidth / 4), beltWidth2 = beltWidth / 2;
					var beltMaterial = [
						new THREE.ParticleBasicMaterial({color:0x555555, size:2, opacity:0.5, sizeAttenuation:false, depthWrite:false}),
						new THREE.ParticleBasicMaterial({color:0x555555, size:1, opacity:0.5, sizeAttenuation:false, depthWrite:false}),
						new THREE.ParticleBasicMaterial({color:0x333333, size:2, opacity:0.5, sizeAttenuation:false, depthWrite:false}),
						new THREE.ParticleBasicMaterial({color:0x3a3a3a, size:1, opacity:0.5, sizeAttenuation:false, depthWrite:false}),
						new THREE.ParticleBasicMaterial({color:0x1a1a1a, size:2, opacity:0.5, sizeAttenuation:false, depthWrite:false}),
						new THREE.ParticleBasicMaterial({color:0x1a1a1a, size:1, opacity:0.5, sizeAttenuation:false, depthWrite:false})
					];
					sun.addRing({distance:beltDist2, width:beltWidth2, height:beltHeight, count:400, speedRotation:1826.25 * 1.1, particle:beltMaterial[0]});
					sun.addRing({distance:beltDist, width:beltWidth, height:beltHeight, count:750, speedRotation:1826.25 * 0.9, particle:beltMaterial[1]});
					sun.addRing({distance:beltDist2, width:beltWidth2, height:beltHeight, count:400, speedRotation:1826.25 * 1.1, particle:beltMaterial[2]});
					sun.addRing({distance:beltDist, width:beltWidth, height:beltHeight, count:750, speedRotation:1826.25 * 0.9, particle:beltMaterial[3]});
					sun.addRing({distance:beltDist2, width:beltWidth2, height:beltHeight, count:400, speedRotation:1826.25 * 1.1, particle:beltMaterial[4]});
					sun.addRing({distance:beltDist, width:beltWidth, height:beltHeight, count:750, speedRotation:1826.25 * 0.9, particle:beltMaterial[5]});
				}

				{/*jupiter lagrange's objects*/
					var jupiterLagrange = [
						new THREE.ParticleBasicMaterial({color:0x333333, size:1, opacity:0.4, sizeAttenuation:false}),
						new THREE.ParticleBasicMaterial({color:0x3a3a3a, size:2, opacity:0.4, sizeAttenuation:false})
					];
					jupiter.addLagrange({lagrange:4, width:jupiter.size*1000, height:jupiter.size*50, count:130, particle:jupiterLagrange[0]});
					jupiter.addLagrange({lagrange:4, width:jupiter.size*1000, height:jupiter.size*50, count:40, particle:jupiterLagrange[1]});
					jupiter.addLagrange({lagrange:5, width:jupiter.size*1000, height:jupiter.size*50, count:130, particle:jupiterLagrange[0]});
					jupiter.addLagrange({lagrange:5, width:jupiter.size*1000, height:jupiter.size*50, count:40, particle:jupiterLagrange[1]});
				}

				{/*kuiper belt*/
					var kuiperBeltDist = 30 * ua, kuiperBeltWidth = 25 * ua, kuiperBeltHeight = 5 * ua; //kuiper's belt
					var kuiperBeltDist2 = kuiperBeltDist + (kuiperBeltWidth / 4), kuiperBeltWidth2 = kuiperBeltWidth / 2;
					var kuiperMaterial = [
						new THREE.ParticleBasicMaterial({color:0x555555, size:2, opacity:0.3, sizeAttenuation:false, depthWrite:false}),
						new THREE.ParticleBasicMaterial({color:0x555555, size:1, opacity:0.3, sizeAttenuation:false, depthWrite:false}),
						new THREE.ParticleBasicMaterial({color:0x333333, size:2, opacity:0.3, sizeAttenuation:false, depthWrite:false}),
						new THREE.ParticleBasicMaterial({color:0x3a3a3a, size:1, opacity:0.3, sizeAttenuation:false, depthWrite:false}),
						new THREE.ParticleBasicMaterial({color:0x1a1a1a, size:2, opacity:0.3, sizeAttenuation:false, depthWrite:false}),
						new THREE.ParticleBasicMaterial({color:0x1a1a1a, size:1, opacity:0.3, sizeAttenuation:false, depthWrite:false})
					];
					sun.addRing({distance:kuiperBeltDist2, width:kuiperBeltWidth2, height:kuiperBeltHeight, count:800, speedRotation:90613 * 1.1, particle:kuiperMaterial[0]});
					sun.addRing({distance:kuiperBeltDist, width:kuiperBeltWidth, height:kuiperBeltHeight, count:1500, speedRotation:90613 * 0.9, particle:kuiperMaterial[1]});
					sun.addRing({distance:kuiperBeltDist2, width:kuiperBeltWidth2, height:kuiperBeltHeight, count:800, speedRotation:90613 * 1.1, particle:kuiperMaterial[2]});
					sun.addRing({distance:kuiperBeltDist, width:kuiperBeltWidth, height:kuiperBeltHeight, count:1500, speedRotation:90613 * 0.9, particle:kuiperMaterial[3]});
					sun.addRing({distance:kuiperBeltDist2, width:kuiperBeltWidth2, height:kuiperBeltHeight, count:800, speedRotation:90613 * 1.1, particle:kuiperMaterial[4]});
					sun.addRing({distance:kuiperBeltDist, width:kuiperBeltWidth, height:kuiperBeltHeight, count:1500, speedRotation:90613 * 0.9, particle:kuiperMaterial[5]});
				}

				{/*oort cloud*/
					var oortGeometry = new THREE.Geometry();
					for (var i=0;i<1000;i++) {
						var radius = Math.random() * (100000 * ua / distanceScale) + (50000 * ua / distanceScale);
						var z = Math.random() * (2 * radius) - radius;
						var phi = Math.random() * PI_DOUBLE;
						var theta = Math.asin(z / radius);
						
						var vertex = new THREE.Vector3();
						vertex.x = Math.cos(theta) * Math.cos(phi) * radius;
						vertex.y = Math.cos(theta) * Math.sin(phi) * radius;
						vertex.z = z;
						
						oortGeometry.vertices.push(vertex);
					}

					var oort,
					oortMaterials = [
						new THREE.ParticleBasicMaterial({color:0x555555, size:2, opacity:0.4, sizeAttenuation:false, depthWrite:false}),
						new THREE.ParticleBasicMaterial({color:0x555555, size:1, opacity:0.4, sizeAttenuation:false, depthWrite:false}),
						new THREE.ParticleBasicMaterial({color:0x333333, size:2, opacity:0.4, sizeAttenuation:false, depthWrite:false}),
						new THREE.ParticleBasicMaterial({color:0x3a3a3a, size:1, opacity:0.4, sizeAttenuation:false, depthWrite:false}),
						new THREE.ParticleBasicMaterial({color:0x1a1a1a, size:2, opacity:0.4, sizeAttenuation:false, depthWrite:false}),
						new THREE.ParticleBasicMaterial({color:0x1a1a1a, size:1, opacity:0.4, sizeAttenuation:false, depthWrite:false})
					];

					for (var i=0;i<6;i++) {
						oort = new THREE.ParticleSystem(oortGeometry, oortMaterials[i % 6]);
						oort.rotation.x = Math.random() * 6;
						oort.rotation.y = Math.random() * 6;
						oort.rotation.z = Math.random() * 6;
						oort.renderDepth = 0;
						oort.updateMatrix();

						scene.add(oort);
					}
				}

				{/*outer stars*/
					var starsGeometry = new THREE.Geometry();
					for (var i=0;i<120;i++) {
						var radius = Math.random() * (lightyear * 10 / distanceScale) + (4 * lightyear / distanceScale);
						var z = Math.random() * (2 * radius) - radius;
						var phi = Math.random() * PI_DOUBLE;
						var theta = Math.asin(z / radius);
						
						var vertex = new THREE.Vector3();
						vertex.x = Math.cos(theta) * Math.cos(phi) * radius;
						vertex.y = Math.cos(theta) * Math.sin(phi) * radius;
						vertex.z = z;
						
						starsGeometry.vertices.push(vertex);
					}

					var stars,
					starsMaterials = [
						new THREE.ParticleBasicMaterial({color:0xffffff, size:2, opacity:0.8, sizeAttenuation:false, depthWrite:false}),
						new THREE.ParticleBasicMaterial({color:0xffffff, size:1, opacity:0.8, sizeAttenuation:false, depthWrite:false}),
						new THREE.ParticleBasicMaterial({color:0xcccccc, size:2, opacity:0.8, sizeAttenuation:false, depthWrite:false}),
						new THREE.ParticleBasicMaterial({color:0xcccccc, size:1, opacity:0.8, sizeAttenuation:false, depthWrite:false}),
						new THREE.ParticleBasicMaterial({color:0xaaaaaa, size:2, opacity:0.8, sizeAttenuation:false, depthWrite:false}),
						new THREE.ParticleBasicMaterial({color:0xaaaaaa, size:1, opacity:0.8, sizeAttenuation:false, depthWrite:false}),
						
						new THREE.ParticleBasicMaterial({color:0xffdbdb, size:1, opacity:0.8, sizeAttenuation:false, depthWrite:false}),
						new THREE.ParticleBasicMaterial({color:0xd6d9ff, size:1, opacity:0.8, sizeAttenuation:false, depthWrite:false}),
						new THREE.ParticleBasicMaterial({color:0xd1fdff, size:1, opacity:0.8, sizeAttenuation:false, depthWrite:false}),
						new THREE.ParticleBasicMaterial({color:0xffffd1, size:1, opacity:0.8, sizeAttenuation:false, depthWrite:false}),
						new THREE.ParticleBasicMaterial({color:0xffedd1, size:1, opacity:0.8, sizeAttenuation:false, depthWrite:false}),
						new THREE.ParticleBasicMaterial({color:0xf9e0ff, size:1, opacity:0.8, sizeAttenuation:false, depthWrite:false})
					];

					for (var i=0;i<12;i++) {
						stars = new THREE.ParticleSystem(starsGeometry, starsMaterials[i % 12]);
						stars.rotation.x = Math.random() * 6;
						stars.rotation.y = Math.random() * 6;
						stars.rotation.z = Math.random() * 6;
						stars.renderDepth = 0;
						stars.updateMatrix();
						
						scene.add(stars);
					}
				}
				
				addLink(sun);
				for(var i=0,il=sun.sat.length;i<il;i++) {//sun's sats
					addLink(sun.sat[i]);
					for(var j=0,jl=sun.sat[i].sat.length;j<jl;j++) {//planet's sats
						addLink(sun.sat[i].sat[j]);
					}
				}
				
				buildControls();//build accordion, slider, etc.
				
				earth.lookAt();
				// deathstar.lookAt();
				// sun.lookAt();
				
				animate();
				divloader.innerHTML = '';
				divloader.style.display = 'none';
				started = true;
			}
			catch(ex) {
				divloader.innerHTML = 'Wops, an error has occured.<br/>Refresh or contact the administrator.';
				console.log(ex);
			}
		}//end init

		// function start() {
			// makeLinks();//add objects links to the accordion
		// }

		/* jquery style for accordion
		.ui-accordion { width: 100%; }
		.ui-accordion .ui-accordion-header { cursor: pointer; position: relative; margin-top: 1px; zoom: 1; }
		.ui-accordion .ui-accordion-li-fix { display: inline; }
		.ui-accordion .ui-accordion-header-active { border-bottom: 0 !important; }
		.ui-accordion .ui-accordion-header a { display: block; font-size: 0.8em; padding: .3em .3em .3em .5em; }
		.ui-accordion-icons .ui-accordion-header a { padding-left: 1.8em; }
		.ui-accordion .ui-accordion-header .ui-icon { position: absolute; left: .3em; top: 50%; margin-top: -8px; }
		.ui-accordion .ui-accordion-content { padding: 0.1em 1.8em; border-top: 0; margin-top: -2px; position: relative; top: 1px; margin-bottom: 1px; overflow: auto; display: none; zoom: 1; }
		.ui-accordion .ui-accordion-content-active { display: block; } 
		*/

		/* label style
		#solarsystem .labeldiv {
			position:absolute;
			cursor:pointer;
			font-family:Tahoma, Geneva, sans-serif;
		}
		*/

		function buildControls() {
			$("#solaraccordion").accordion({
				autoHeight: false
			});
			$("#solaraccordion").accordion("activate", 1);
			$("#solaraccordion h2").unbind("keydown");

			$("#planets").accordion({
				autoHeight: false,
				collapsible: true,
				active: false
			});
			$("#planets h3").unbind("keydown");
			var planets = document.getElementById("planets");
			for(var i=0;i<planets.childNodes.length;i++) {
				if(planets.childNodes[i].innerHTML == '') {
					planets.childNodes[i-1].childNodes[0].className = '';
					planets.childNodes[i-1].className += ' toDisable';
				}
			}
			$(".toDisable").unbind("click");
			$(".toDisable").bind("click", function(event) {
				event.preventDefault();
			});
			
			$("#slidertime").slider({
				value: globalSpeedScale,
				step: 1,
				min: 1,
				max: 100,
				slide: function(event, ui) {
					globalSpeedScale = Math.pow(ui.value / 14, ui.value / 14);
					$("#spanslidertime").html("Speed Scale : " + ui.value);
				}
			});
			$("#slidertime .ui-slider-handle").unbind('keydown');
			$("#spanslidertime").html("Speed Scale : "+$("#slidertime").slider("value"));
		}

		function addLink(object) {
			var span = document.createElement('span');
			span.innerHTML = object.name;
			span.id = object.name;
			span.className = "span";
			span.addEventListener('click', function() {
				object.lookAt();
			}, false);
			
			var parentEl;
			switch(object.type) {
				case 0 :
					parentEl = divstars;
				break;
				case 1 :
					parentEl = divplanets;
				break;
				case 2 :
					parentEl = document.getElementById(object.parent.name + 'sats');
				break;
				case 3 :
					parentEl = divdwarfs;
				break;
				default:
					parentEl = document.getElementById(object.parent.name + 'sats');
				break;
			}
			
			if(object.type == planet) {
				var h3 = document.createElement('h3');
				var a = document.createElement('a');
				a.href = '#';
				a.appendChild(span);
				h3.appendChild(a);
				parentEl.appendChild(h3);
				var div = document.createElement('div');
				div.id = object.name + 'sats';
				parentEl.appendChild(div);
			}
			else {
				parentEl.appendChild(span);
				parentEl.appendChild(document.createElement('br'));
			}
		}


		init();
		
		this.maps[api] = globe;
		this.layers = {};		
		this.loaded[api] = true;
		
	},
	
	disableScrollWheelZoom: function () {
		//this.controls.navigation.disableZoomWheel();
	},

	enableDragging: function () {
		//this.controls.navigation.activate();
	},
	
	enableDoubleClickZoom: function () {
		//null function as this is handled by checking the options in the event handler
	},


},

LatLonPoint: {		

},

Marker: {	
},

Polyline: {	

},

TileMap: {
}

});