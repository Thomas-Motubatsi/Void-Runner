(function(){
  'use strict';

  // ---------------------------------------------------------------
  // Setup
  // ---------------------------------------------------------------
  const holder = document.getElementById('canvas-holder');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05060a);
  scene.fog = new THREE.FogExp2(0x05060a, 0.018);

  const camera = new THREE.PerspectiveCamera(75, window.innerWidth/window.innerHeight, 0.1, 500);
  camera.position.set(0,0,8);

  const renderer = new THREE.WebGLRenderer({ antialias:true, alpha:false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  holder.appendChild(renderer.domElement);

  window.addEventListener('resize', ()=>{
    camera.aspect = window.innerWidth/window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // ---------------------------------------------------------------
  // Lighting
  // ---------------------------------------------------------------
  scene.add(new THREE.AmbientLight(0x2a3550, 1.2));
  const key = new THREE.PointLight(0x4ff3ff, 2.2, 60);
  key.position.set(0, 5, 10);
  scene.add(key);
  const rim = new THREE.PointLight(0xff3fa4, 1.4, 80);
  rim.position.set(-10, -6, -20);
  scene.add(rim);

  // ---------------------------------------------------------------
  // Starfield background
  // ---------------------------------------------------------------
  function makeStars(count, spread, size, color){
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(count*3);
    for(let i=0;i<count;i++){
      pos[i*3] = (Math.random()-0.5)*spread;
      pos[i*3+1] = (Math.random()-0.5)*spread;
      pos[i*3+2] = (Math.random()-0.5)*spread;
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos,3));
    const m = new THREE.PointsMaterial({ color:color, size:size, transparent:true, opacity:0.85, sizeAttenuation:true });
    return new THREE.Points(g,m);
  }
  const starsFar = makeStars(1400, 400, 1.1, 0x88e6ff);
  const starsNear = makeStars(500, 250, 1.8, 0xffffff);
  scene.add(starsFar, starsNear);

  // ---------------------------------------------------------------
  // Tunnel guide rings (signature visual element)
  // ---------------------------------------------------------------
  const ringGroup = new THREE.Group();
  scene.add(ringGroup);
  const RING_COUNT = 14;
  const RING_SPACING = 22;
  const rings = [];
  for(let i=0;i<RING_COUNT;i++){
    const geo = new THREE.TorusGeometry(9, 0.04, 8, 40);
    const mat = new THREE.MeshBasicMaterial({ color:0x2a8a95, transparent:true, opacity:0.35 });
    const ring = new THREE.Mesh(geo, mat);
    ring.position.z = -i*RING_SPACING;
    ringGroup.add(ring);
    rings.push(ring);
  }

  // ---------------------------------------------------------------
  // Player ship
  // ---------------------------------------------------------------
  const shipGroup = new THREE.Group();
  const shipBody = new THREE.Mesh(
    new THREE.ConeGeometry(0.45, 1.4, 6),
    new THREE.MeshStandardMaterial({ color:0x0e1622, emissive:0x1c6b73, emissiveIntensity:0.8, metalness:0.6, roughness:0.35 })
  );
  shipBody.rotation.x = Math.PI/2;
  shipGroup.add(shipBody);

  const shipGlow = new THREE.PointLight(0x4ff3ff, 1.6, 6);
  shipGlow.position.set(0,0,0.6);
  shipGroup.add(shipGlow);

  // small wings
  const wingMat = new THREE.MeshStandardMaterial({ color:0xff3fa4, emissive:0xff3fa4, emissiveIntensity:0.5, metalness:0.4, roughness:0.5 });
  const wingGeo = new THREE.BoxGeometry(0.9, 0.05, 0.35);
  const wingL = new THREE.Mesh(wingGeo, wingMat); wingL.position.set(-0.45,0,0.15); shipGroup.add(wingL);
  const wingR = new THREE.Mesh(wingGeo, wingMat); wingR.position.set(0.45,0,0.15); shipGroup.add(wingR);

  shipGroup.position.set(0,0,4);
  scene.add(shipGroup);

  // engine trail particles
  const TRAIL_LEN = 60;
  const trailGeo = new THREE.BufferGeometry();
  const trailPos = new Float32Array(TRAIL_LEN*3);
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos,3));
  const trailMat = new THREE.PointsMaterial({ color:0x4ff3ff, size:0.12, transparent:true, opacity:0.8 });
  const trail = new THREE.Points(trailGeo, trailMat);
  scene.add(trail);
  const trailHistory = [];

  // ---------------------------------------------------------------
  // Field bounds
  // ---------------------------------------------------------------
  const BOUND_X = 7.5;
  const BOUND_Y = 5.5;

  // ---------------------------------------------------------------
  // Obstacles & pickups
  // ---------------------------------------------------------------
  const asteroidGeoPool = [
    new THREE.IcosahedronGeometry(0.9, 0),
    new THREE.IcosahedronGeometry(0.55, 0),
    new THREE.IcosahedronGeometry(1.3, 1),
  ];
  const asteroidMat = new THREE.MeshStandardMaterial({ color:0x33301f, roughness:0.95, metalness:0.05, emissive:0x1a1005, emissiveIntensity:0.3 });

  function makeOrb(){
    const geo = new THREE.OctahedronGeometry(0.35, 0);
    const mat = new THREE.MeshStandardMaterial({ color:0x4ff3ff, emissive:0x4ff3ff, emissiveIntensity:1.2, metalness:0.3, roughness:0.2 });
    const mesh = new THREE.Mesh(geo, mat);
    const glow = new THREE.PointLight(0x4ff3ff, 0.8, 4);
    mesh.add(glow);
    return mesh;
  }

  const activeObjects = []; // {mesh, type:'rock'|'orb', radius, spin}
  const SPAWN_Z = -260;

  function randRange(a,b){ return a + Math.random()*(b-a); }

  function spawnRock(){
    const geo = asteroidGeoPool[Math.floor(Math.random()*asteroidGeoPool.length)];
    const mesh = new THREE.Mesh(geo, asteroidMat);
    mesh.position.set(randRange(-BOUND_X,BOUND_X), randRange(-BOUND_Y,BOUND_Y), SPAWN_Z);
    mesh.rotation.set(Math.random()*6, Math.random()*6, Math.random()*6);
    const scale = randRange(0.6,1.3);
    mesh.scale.setScalar(scale);
    scene.add(mesh);
    activeObjects.push({
      mesh, type:'rock',
      radius: 0.75*scale,
      spin: new THREE.Vector3(randRange(-0.01,0.01), randRange(-0.01,0.01), randRange(-0.01,0.01))
    });
  }

  function spawnOrb(){
    const mesh = makeOrb();
    mesh.position.set(randRange(-BOUND_X,BOUND_X), randRange(-BOUND_Y,BOUND_Y), SPAWN_Z);
    scene.add(mesh);
    activeObjects.push({
      mesh, type:'orb',
      radius: 0.5,
      spin: new THREE.Vector3(0,0.03,0)
    });
  }

  // ---------------------------------------------------------------
  // Game state
  // ---------------------------------------------------------------
  const state = {
    running:false,
    score:0,
    best:0,
    lives:3,
    invuln:0,
    baseSpeed:0.55,
    speed:0.55,
    maxSpeed:2.4,
    spawnTimer:0,
    spawnInterval:0.55,
    elapsed:0,
    targetX:0,
    targetY:0,
    shake:0,
    combo:0,
    comboTimer:0,
  };

  // ---------------------------------------------------------------
  // Input
  // ---------------------------------------------------------------
  const pointer = { x:0, y:0, active:false };
  const keys = {};

  function setTargetFromClient(clientX, clientY){
    const nx = (clientX / window.innerWidth) * 2 - 1;
    const ny = (clientY / window.innerHeight) * 2 - 1;
    state.targetX = THREE.MathUtils.clamp(nx * BOUND_X, -BOUND_X, BOUND_X);
    state.targetY = THREE.MathUtils.clamp(-ny * BOUND_Y, -BOUND_Y, BOUND_Y);
  }

  window.addEventListener('mousemove', (e)=>{
    pointer.active = true;
    setTargetFromClient(e.clientX, e.clientY);
  });
  window.addEventListener('touchmove', (e)=>{
    if(e.touches.length){
      pointer.active = true;
      setTargetFromClient(e.touches[0].clientX, e.touches[0].clientY);
      e.preventDefault();
    }
  }, { passive:false });
  window.addEventListener('touchstart', (e)=>{
    if(e.touches.length){
      pointer.active = true;
      setTargetFromClient(e.touches[0].clientX, e.touches[0].clientY);
    }
  }, { passive:false });

  window.addEventListener('keydown', (e)=>{ keys[e.key] = true; });
  window.addEventListener('keyup', (e)=>{ keys[e.key] = false; });

  function updateKeyboardTarget(dt){
    const step = 6.5 * dt;
    if(keys['ArrowLeft']  || keys['a'] || keys['A']) { state.targetX -= step; pointer.active = true; }
    if(keys['ArrowRight'] || keys['d'] || keys['D']) { state.targetX += step; pointer.active = true; }
    if(keys['ArrowUp']    || keys['w'] || keys['W']) { state.targetY += step; pointer.active = true; }
    if(keys['ArrowDown']  || keys['s'] || keys['S']) { state.targetY -= step; pointer.active = true; }
    state.targetX = THREE.MathUtils.clamp(state.targetX, -BOUND_X, BOUND_X);
    state.targetY = THREE.MathUtils.clamp(state.targetY, -BOUND_Y, BOUND_Y);
  }

  // ---------------------------------------------------------------
  // HUD elements
  // ---------------------------------------------------------------
  const scoreVal = document.getElementById('scoreVal');
  const speedbar = document.getElementById('speedbar');
  const livesWrap = document.getElementById('lives');
  const comboLabel = document.getElementById('comboLabel');
  const startOverlay = document.getElementById('startOverlay');
  const overOverlay = document.getElementById('overOverlay');
  const finalScoreEl = document.getElementById('finalScore');
  const finalBestEl = document.getElementById('finalBest');
  const flashEl = document.getElementById('flash');

  function renderLives(){
    livesWrap.innerHTML = '';
    for(let i=0;i<3;i++){
      const pip = document.createElement('div');
      pip.className = 'life-pip' + (i >= state.lives ? ' lost' : '');
      livesWrap.appendChild(pip);
    }
  }

  function flashHit(){
    flashEl.style.transition = 'none';
    flashEl.style.opacity = '1';
    requestAnimationFrame(()=>{
      flashEl.style.transition = 'opacity .35s ease';
      flashEl.style.opacity = '0';
    });
  }

  // ---------------------------------------------------------------
  // Reset / start
  // ---------------------------------------------------------------
  function resetGame(){
    for(const o of activeObjects){ scene.remove(o.mesh); }
    activeObjects.length = 0;
    state.score = 0;
    state.lives = 3;
    state.invuln = 1.5;
    state.speed = state.baseSpeed;
    state.spawnTimer = 0;
    state.spawnInterval = 0.55;
    state.elapsed = 0;
    state.targetX = 0;
    state.targetY = 0;
    state.combo = 0;
    state.comboTimer = 0;
    shipGroup.position.set(0,0,4);
    trailHistory.length = 0;
    renderLives();
    scoreVal.textContent = '0';
    comboLabel.style.opacity = 0;
  }

  function startGame(){
    resetGame();
    state.running = true;
    startOverlay.classList.add('hidden');
    overOverlay.classList.add('hidden');
  }

  function endGame(){
    state.running = false;
    state.best = Math.max(state.best, state.score);
    finalScoreEl.textContent = Math.floor(state.score);
    finalBestEl.textContent = Math.floor(state.best);
    overOverlay.classList.remove('hidden');
  }

  document.getElementById('startBtn').addEventListener('click', startGame);
  document.getElementById('retryBtn').addEventListener('click', startGame);

  // ---------------------------------------------------------------
  // Collision helper
  // ---------------------------------------------------------------
  const shipRadius = 0.55;
  function hits(obj){
    const dx = obj.mesh.position.x - shipGroup.position.x;
    const dy = obj.mesh.position.y - shipGroup.position.y;
    const dz = obj.mesh.position.z - shipGroup.position.z;
    const distSq = dx*dx + dy*dy + dz*dz;
    const r = obj.radius + shipRadius;
    return distSq < r*r;
  }

  // ---------------------------------------------------------------
  // Main loop
  // ---------------------------------------------------------------
  const clock = new THREE.Clock();

  function update(dt){
    if(!state.running) return;

    state.elapsed += dt;
    if(state.invuln > 0) state.invuln -= dt;

    // difficulty ramp
    state.speed = Math.min(state.maxSpeed, state.baseSpeed + state.elapsed * 0.012);
    state.spawnInterval = Math.max(0.16, 0.55 - state.elapsed*0.004);

    // steering: smooth follow toward target
    updateKeyboardTarget(dt);
    const followSpeed = 6.0;
    shipGroup.position.x += (state.targetX - shipGroup.position.x) * Math.min(1, followSpeed*dt);
    shipGroup.position.y += (state.targetY - shipGroup.position.y) * Math.min(1, followSpeed*dt);

    // bank the ship visually
    const dx = state.targetX - shipGroup.position.x;
    const dy = state.targetY - shipGroup.position.y;
    shipGroup.rotation.z = THREE.MathUtils.lerp(shipGroup.rotation.z, -dx*0.25, 0.15);
    shipGroup.rotation.x = THREE.MathUtils.lerp(shipGroup.rotation.x, dy*0.15, 0.15);

    // camera follows ship subtly
    camera.position.x += ((shipGroup.position.x*0.35) - camera.position.x) * 0.08;
    camera.position.y += ((shipGroup.position.y*0.35) - camera.position.y) * 0.08;
    if(state.shake > 0){
      camera.position.x += (Math.random()-0.5) * state.shake;
      camera.position.y += (Math.random()-0.5) * state.shake;
      state.shake *= 0.85;
      if(state.shake < 0.001) state.shake = 0;
    }
    camera.lookAt(shipGroup.position.x*0.5, shipGroup.position.y*0.5, shipGroup.position.z - 6);

    // trail
    trailHistory.unshift(shipGroup.position.clone());
    if(trailHistory.length > TRAIL_LEN) trailHistory.pop();
    for(let i=0;i<TRAIL_LEN;i++){
      const p = trailHistory[i] || shipGroup.position;
      trailPos[i*3] = p.x + (Math.random()-0.5)*0.05;
      trailPos[i*3+1] = p.y + (Math.random()-0.5)*0.05;
      trailPos[i*3+2] = p.z + 0.7;
    }
    trailGeo.attributes.position.needsUpdate = true;

    // move world forward (objects and rings travel toward camera)
    const dz = state.speed * dt * 34;

    for(const ring of rings){
      ring.position.z += dz;
      if(ring.position.z > camera.position.z + 10){
        ring.position.z -= RING_COUNT * RING_SPACING;
      }
      ring.material.opacity = 0.2 + 0.15*Math.sin(state.elapsed*2 + ring.position.z*0.05);
    }

    starsNear.position.z += dz * 0.6;
    if(starsNear.position.z > 120) starsNear.position.z -= 240;

    // spawn
    state.spawnTimer -= dt;
    if(state.spawnTimer <= 0){
      state.spawnTimer = state.spawnInterval;
      if(Math.random() < 0.32){
        spawnOrb();
      } else {
        spawnRock();
      }
    }

    // update objects
    for(let i = activeObjects.length-1; i>=0; i--){
      const o = activeObjects[i];
      o.mesh.position.z += dz;
      o.mesh.rotation.x += o.spin.x * (1+state.speed);
      o.mesh.rotation.y += o.spin.y * (1+state.speed);
      if(o.type === 'orb'){
        o.mesh.rotation.y += 0.04;
        o.mesh.position.y += Math.sin(state.elapsed*3 + o.mesh.position.x) * 0.003;
      }

      // collision check only when near ship z
      if(o.mesh.position.z > shipGroup.position.z - 2 && o.mesh.position.z < shipGroup.position.z + 2){
        if(hits(o)){
          if(o.type === 'orb'){
            state.combo += 1;
            state.comboTimer = 2.2;
            const gain = 10 * Math.min(5, 1 + state.combo*0.15);
            state.score += gain;
            scene.remove(o.mesh);
            activeObjects.splice(i,1);
            continue;
          } else if(state.invuln <= 0){
            state.lives -= 1;
            state.invuln = 1.6;
            state.shake = 0.35;
            flashHit();
            renderLives();
            scene.remove(o.mesh);
            activeObjects.splice(i,1);
            if(state.lives <= 0){
              endGame();
            }
            continue;
          }
        }
      }

      // cull passed objects
      if(o.mesh.position.z > camera.position.z + 6){
        scene.remove(o.mesh);
        activeObjects.splice(i,1);
      }
    }

    // combo decay
    if(state.comboTimer > 0){
      state.comboTimer -= dt;
      if(state.comboTimer <= 0){ state.combo = 0; }
    }

    // passive score for distance survived
    state.score += dt * 4 * (1 + state.speed*0.3);

    // ship flicker while invulnerable
    shipBody.material.opacity = 1;
    shipGroup.visible = !(state.invuln > 0 && Math.floor(state.invuln*12)%2===0);

    // HUD update
    scoreVal.textContent = Math.floor(state.score);
    speedbar.style.width = (10 + (state.speed/state.maxSpeed)*90) + '%';
    if(state.combo > 1){
      comboLabel.style.opacity = 1;
      comboLabel.textContent = 'Combo x' + (1+Math.floor(state.combo*0.15*10)/10).toFixed(1);
    } else {
      comboLabel.style.opacity = 0;
    }
  }

  function animate(){
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    starsFar.rotation.y += dt*0.002;
    update(dt);
    renderer.render(scene, camera);
  }
  animate();

  renderLives();
})();
