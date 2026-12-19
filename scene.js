"use strict";

// A tiny orthographic renderer. Meshes are built once, then shared by the two
// speech bubbles, the face, satellites and highlights. No external textures.
(() => {
  const canvas = document.querySelector("#orbit");
  const stage = canvas.closest(".stage");
  const hero = stage.closest(".hero");
  const preference = matchMedia("(prefers-reduced-motion: reduce)");
  const stopped = () =>
    preference.matches || document.documentElement.classList.contains("paused");
  let inView = false,
    renderer,
    frame = 0,
    last = 0,
    time = 0,
    surprise = -10;
  let lightweight = false,
    slowFrames = 0,
    winkTimer;
  const target = [0, 0],
    pointer = [0, 0];
  const { sin, cos, abs, pow, hypot, PI, max, min } = Math;
  const clamp = (v, a = -1, b = 1) => max(a, min(b, v));
  const unit = ([x, y, z]) => {
    const len = hypot(x, y, z) || 1;
    return [x / len, y / len, z / len];
  };
  const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));

  // Intersect rays from the centre with a soft union of a cushion and a tapered tail.
  function bubbleDistance(x, y, z) {
    const body =
      pow(
        pow(abs(x), 2.32) +
          pow(abs(y / 0.813), 2.32) +
          pow(abs(z / 0.61), 2.32),
        1 / 2.32,
      ) - 1;
    const k = clamp(((-x - 0.42) * 0.342 + (-y - 0.52) * 0.45) / 0.319, 0, 1);
    const tail =
      hypot(x + 0.42 + 0.342 * k, y + 0.52 + 0.45 * k, z) - (0.29 - 0.226 * k);
    const blend = max(0.16 - abs(body - tail), 0);
    return min(body, tail) - (blend * blend) / 0.64;
  }
  function bubble(u, v) {
    const a = (v - 0.5) * PI,
      b = u * PI * 2;
    const w = cos(a) * cos(b);
    const dir = [
      0.62 * sin(a) + 0.7846 * w,
      0.7846 * sin(a) - 0.62 * w,
      cos(a) * sin(b),
    ];
    let lo = 0,
      hi = 1.45;
    for (let i = 0; i < 16; i++) {
      const r = (lo + hi) * 0.5;
      if (bubbleDistance(dir[0] * r, dir[1] * r, dir[2] * r) < 0) lo = r;
      else hi = r;
    }
    const pos = dir.map((n) => n * hi);
    const normal = unit(
      range(3, (i) => {
        const d = [...pos];
        d[i] += 0.002;
        const plus = bubbleDistance(...d);
        d[i] -= 0.004;
        return plus - bubbleDistance(...d);
      }),
    );
    return [...pos, ...normal];
  }
  function ball(u, v) {
    const a = (v - 0.5) * PI,
      b = 2 * PI * u;
    const p = [cos(a) * cos(b), sin(a), cos(a) * sin(b)];
    return [...p, ...p];
  }
  function spark(u, v) {
    // Smooth four-pointed silhouette with a rounded bevel.
    const a = 2 * PI * u,
      b = (v - 0.5) * PI;
    const r = (t) => 0.26 + 0.74 * pow(1 - 0.97 * abs(sin(2 * t)), 3);
    const polar = r(a),
      dr = (r(a + 0.001) - r(a - 0.001)) / 0.002;
    const nx = cos(a) * polar + sin(a) * dr,
      ny = sin(a) * polar - cos(a) * dr;
    const nz = sin(b) * hypot(nx, ny) * 2;
    return [
      cos(a) * polar * cos(b),
      sin(a) * polar * cos(b),
      0.18 * sin(b),
      ...unit([nx * cos(b), ny * cos(b), nz]),
    ];
  }
  function smile(u, v) {
    const a = (u - 0.5) * 2.25,
      b = v * 2 * PI;
    const R = 0.261 + 0.041 * cos(b);
    return [
      sin(a) * R,
      0.015 - cos(a) * R,
      0.585 + 0.041 * sin(b),
      sin(a) * cos(b),
      -cos(a) * cos(b),
      sin(b),
    ];
  }

  const vertex = `
    attribute vec3 position, normal;
    uniform mat3 rotation;
    uniform vec3 offset, scale;
    varying vec3 N;
    varying vec3 point;
    void main() {
      point = rotation * (position * scale) + offset;
      N = rotation * (normal / scale);
      gl_Position = vec4(point.x/1.8,point.y/1.66,-point.z/5.,1.);
    }`;
  const fragment = `
    precision highp float;
    varying vec3 N;
    varying vec3 point;
    uniform int material;
    uniform float phase;
    float shine(vec3 n, vec3 l, float e) {
      return pow(max(dot(n,normalize(l)),0.),e);
    }
    // Reflections of elongated soft boxes in a violet/blue studio.
    float panel(vec3 r,vec3 centre,vec3 axis,vec2 size){
      vec3 c=normalize(centre);
      vec3 y=normalize(cross(c,axis));
      vec3 x=cross(y,c);
      vec2 uv=vec2(dot(r,x),dot(r,y))/size;
      float d=dot(uv,uv);
      return smoothstep(.0,.45,dot(r,c))*(.56*exp(-d*.9)+.48*(1.-smoothstep(.46,1.14,d)));
    }
    void main(){
      vec3 n=normalize(N);
      vec3 r=reflect(vec3(0.,0.,-1.),n);
      float side=1.-clamp(n.z,0.,1.);
      float key=dot(n,normalize(vec3(-.55,.84,.38)));
      float t=.5+.5*key;
      vec3 deep=vec3(.14,.042,.50);
      vec3 mid=vec3(.435,.253,.98);
      vec3 light=vec3(.85,.73,1.);
      if(material==1){deep=vec3(.22,.19,.63);mid=vec3(.66,.71,1.);light=vec3(.99,1.,1.);}
      if(material==2){deep=vec3(.012,.004,.083);mid=vec3(.042,.014,.115);light=vec3(.12,.07,.25);}
      if(material==3){deep=vec3(.092,.037,.43);mid=vec3(.31,.19,.83);light=vec3(.67,.55,1.);}
      if(material==4){deep=vec3(.2,.17,.67);mid=vec3(.61,.45,1.);light=vec3(.99,.89,1.);}
      vec3 col=mix(deep,mid,smoothstep(.04,.61,t));
      col=mix(col,light,smoothstep(.57,1.1,t));
      float upper=panel(r,vec3(-.58+.08*sin(phase),.82,.12),vec3(.82,.58,-.22),vec2(.52,.135));
      float stripe=panel(r,vec3(.83,.25,-.47),vec3(-.2,1.,.24),vec2(.45,.083));
      float glint=shine(n, vec3(-.32,.45,.81),150.);
      if(material==2||material==3){
        col+=vec3(.39,.39,.69)*shine(n,vec3(-.5,.65,.55),12.);
        col+=vec3(.47,.49,.75)*glint+.22*upper;
        col+=vec3(.27,.19,.56)*pow(side,2.);
      }else{
        col+=vec3(.12,.19,.85)*shine(n,vec3(.81,-.6,.28),10.);
        col+=vec3(.55,.17,.38)*shine(n,vec3(-.65,-.8,.34),9.);
        col+=vec3(.41,.45,.93)*shine(n,vec3(.62,.76,.22),10.);
        col+=vec3(.82,.49,.53)*shine(n,vec3(-.23,-.96,.24),38.);
        col+=vec3(.38,.5,.6)*shine(n,vec3(-.95,.08,.1),13.);
        col+=vec3(.4,.24,.45)*pow(side,3.);
        col+=vec3(.57,.61,.75)*upper+.83*stripe*vec3(.48,.84,1.);
        col+=vec3(.8,.68,.82)*shine(n,vec3(-.49,.69,.52),200.);
        col+=vec3(.7,.58,.66)*shine(n,vec3(.83,.26,.48),310.);
        col+=vec3(.54,.39,.73)*panel(r,vec3(-.71,-.42,-.53),vec3(-.35,.91,-.12),vec2(.44,.07));
        col+=vec3(.56,.78,.93)*smoothstep(.63,1.,side);
        if(material==0){
          float occ=1.-smoothstep(.29,.91,length(point.xy-vec2(.98,-.71)));
          col*=1.-.42*occ;
        }
      }
      gl_FragColor=vec4(col,1.);
    }`;

  // Column-major matrices let each facial feature move with its parent.
  const apply = (m, v) =>
    range(3, (i) => m[i] * v[0] + m[i + 3] * v[1] + m[i + 6] * v[2]);
  function rotate(y, x, z) {
    const a = cos(y),
      b = sin(y),
      c = cos(x),
      d = sin(x),
      e = cos(z),
      f = sin(z);
    return [
      e * a - f * d * b,
      f * a + e * d * b,
      -c * b,
      -f * c,
      e * c,
      d,
      e * b + f * d * a,
      f * b - e * d * a,
      c * a,
    ];
  }
  function init() {
    const gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: true,
      failIfMajorPerformanceCaveat: true,
      premultipliedAlpha: true,
      powerPreference: "low-power",
    });
    if (!gl) return;
    const program = gl.createProgram();
    function attach(type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER, vertex);
    attach(gl.FRAGMENT_SHADER, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const U = Object.fromEntries(
      ["rotation", "scale", "offset", "material", "phase"].map((k) => [
        k,
        gl.getUniformLocation(program, k),
      ]),
    );
    const pos = gl.getAttribLocation(program, "position"),
      norm = gl.getAttribLocation(program, "normal");
    gl.enableVertexAttribArray(pos);
    gl.enableVertexAttribArray(norm);
    gl.enable(gl.DEPTH_TEST);
    function buffer(type, data) {
      const b = gl.createBuffer();
      gl.bindBuffer(type, b);
      gl.bufferData(type, data, gl.STATIC_DRAW);
      return b;
    }
    function mesh(fn, cols, rows) {
      const vertices = [],
        indices = [];
      for (let j = 0; j <= rows; j++)
        for (let i = 0; i <= cols; i++) {
          vertices.push(...fn(i / cols, j / rows));
          if (i < cols && j < rows) {
            const a = j * (cols + 1) + i,
              b = a + cols + 1;
            indices.push(a, b, a + 1, a + 1, b, b + 1);
          }
        }
      return {
        v: buffer(gl.ARRAY_BUFFER, new Float32Array(vertices)),
        i: buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices)),
        count: indices.length,
      };
    }
    const body = mesh(bubble, 112, 88),
      sphere = mesh(ball, 36, 28),
      arc = mesh(smile, 40, 16),
      star = mesh(spark, 128, 18);
    function draw(geo, material, rot, offset, scale) {
      gl.bindBuffer(gl.ARRAY_BUFFER, geo.v);
      gl.vertexAttribPointer(pos, 3, gl.FLOAT, false, 24, 0);
      gl.vertexAttribPointer(norm, 3, gl.FLOAT, false, 24, 12);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, geo.i);
      gl.uniformMatrix3fv(U.rotation, false, rot);
      gl.uniform3fv(U.offset, offset);
      gl.uniform3fv(U.scale, scale);
      gl.uniform1i(U.material, material);
      gl.drawElements(gl.TRIANGLES, geo.count, gl.UNSIGNED_SHORT, 0);
    }
    return (t, x, y, pop) => {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform1f(U.phase, t * 0.72);
      const jump = sin(PI * clamp(pop, 0, 1));
      function character(small) {
        const rot = small
          ? rotate(
              0.23 + 0.09 * x,
              0.13 - 0.08 * y,
              -0.22 + 0.05 * sin(t * 1.35),
            )
          : rotate(
              -0.24 + 0.28 * x + 0.062 * sin(0.95 * t),
              0.045 - 0.22 * y + 0.06 * sin(t * 0.73),
              0.18 + 0.044 * cos(t * 1.2) + 0.22 * jump,
            );
        const size = small ? 0.514 : 1.077 + 0.042 * jump;
        const centre = small
          ? [0.83 + 0.07 * x, -0.68 + 0.058 * cos(1.8 * t) + 0.05 * y, 1.13]
          : [-0.15, 0.19 + 0.058 * sin(1.46 * t) + 0.17 * jump, 0];
        function part(geo, mat, p, s) {
          const off = apply(rot, p).map((v, i) => centre[i] + size * v);
          draw(
            geo,
            mat,
            rot,
            off,
            s.map((v) => v * size),
          );
        }
        part(body, small ? 1 : 0, [0, 0, 0], [small ? -1 : 1, 1, 1]);
        if (small) {
          for (let i = -1; i <= 1; i++) {
            const dy = 0.124 * pow(max(0, sin(t * 4 - i * 0.9)), 4);
            part(
              sphere,
              3,
              [i * 0.355, dy, 0.618 - 0.032 * abs(i)],
              [0.105, 0.105, 0.078],
            );
          }
        } else {
          const blink = pow(max(0, cos(t * 1.44 + 2)), 125);
          for (const i of [-1, 1]) {
            const shut = max(blink, i === 1 ? jump : 0);
            part(
              sphere,
              2,
              [i * 0.28 + 0.045 * x, 0.164 + 0.025 * y, 0.582],
              [0.077, 0.147 - 0.12 * shut, 0.072],
            );
            part(
              sphere,
              2,
              [i * 0.235, 0.015 - 0.261 * cos(1.125), 0.585],
              [0.041, 0.041, 0.041],
            );
          }
          part(arc, 2, [0, 0, 0], [1, 1, 1]);
        }
      }
      character(false);
      character(true);
      for (const [a, b, s, k] of [
        [1.15, 0.94, 0.21, 0],
        [-1.38, -0.36, 0.14, 1],
        [1.49, 0.36, 0.065, 2],
        [-0.64, -1.18, 0.068, 3],
      ]) {
        draw(
          star,
          4,
          rotate(sin(t + k) * 0.45, 0.12, 0.15 * sin(t + k) + jump * PI),
          [a - 0.05 * x, b + 0.055 * sin(t * 1.7 + k) - 0.05 * y, 0.4],
          [s, s * 1.13, s],
        );
      }
      for (const [a, b, s, k] of [
        [-1.27, 0.89, 0.105, 0],
        [1.43, -0.25, 0.074, 1],
        [0.65, 1.29, 0.044, 2],
        [-0.97, -1.02, 0.052, 3],
      ]) {
        draw(
          sphere,
          k % 2 ? 1 : 0,
          rotate(0, 0, 0),
          [
            a + 0.06 * sin(k + t * 0.82) - x * 0.13,
            b + 0.065 * cos(k + t * 1.17) - y * 0.12,
            0,
          ],
          [s, s, s],
        );
      }
    };
  }
  function tick(now) {
    frame = 0;
    if (!inView || stopped() || document.hidden) return;
    // Switch to pre-rendered layers if the GPU cannot sustain the scene.
    if (last && now - last > 70) slowFrames++;
    else slowFrames = max(0, slowFrames - 1);
    if (slowFrames >= 5) {
      lightweight = true;
      renderer = null;
      stage.classList.remove("live");
      canvas.width = canvas.height = 1;
      return;
    }
    if (now - last >= 1000 / 60 - 1) {
      const dt = min(0.06, (now - last) / 1000);
      last = now;
      time += dt;
      for (let i = 0; i < 2; i++)
        pointer[i] += (target[i] - pointer[i]) * (1 - Math.exp(-dt * 5.8));
      renderer(time, ...pointer, time - surprise);
      stage.classList.add("live");
    }
    frame = requestAnimationFrame(tick);
  }
  function resize() {
    if (lightweight) return;
    const width = Math.min(
      1080,
      Math.round(stage.clientWidth * Math.min(devicePixelRatio, 2)),
    );
    canvas.width = width;
    canvas.height = Math.round((width * 1.66) / 1.8);
  }
  function sync() {
    cancelAnimationFrame(frame);
    if (stopped() || !inView || document.hidden) {
      target.fill(0);
      stage.style.removeProperty("--yaw");
      stage.style.removeProperty("--pitch");
      stage.classList.remove("winked");
    }
    if (lightweight || stopped() || !inView || document.hidden) {
      stage.classList.remove("live");
      return;
    }
    if (!renderer) {
      try {
        renderer = init();
      } catch (e) {
        console.warn("Using static illustration", e);
      }
      if (!renderer) {
        lightweight = true;
        return;
      }
    }
    last = 0;
    slowFrames = 0;
    frame = requestAnimationFrame(tick);
  }
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    cancelAnimationFrame(frame);
    renderer = null;
    stage.classList.remove("live");
  });
  canvas.addEventListener("webglcontextrestored", sync);
  hero.addEventListener("pointermove", (e) => {
    if (stopped() || e.pointerType !== "mouse") return;
    const r = stage.getBoundingClientRect();
    target[0] = clamp(((e.clientX - r.left) / r.width) * 2 - 1);
    target[1] = clamp(1 - ((e.clientY - r.top) / r.height) * 2);
    if (lightweight) {
      stage.style.setProperty("--yaw", target[0] * 10 + "deg");
      stage.style.setProperty("--pitch", -target[1] * 9 + "deg");
    }
  });
  hero.addEventListener("pointerleave", () => {
    target.fill(0);
    stage.style.removeProperty("--yaw");
    stage.style.removeProperty("--pitch");
  });
  stage.addEventListener("click", () => {
    if (stopped()) return;
    surprise = time;
    if (lightweight) {
      clearTimeout(winkTimer);
      stage.classList.add("winked");
      winkTimer = setTimeout(() => stage.classList.remove("winked"), 440);
    }
  });
  new ResizeObserver(resize).observe(stage);
  new IntersectionObserver((entries) => {
    inView = entries[0].isIntersecting;
    sync();
  }).observe(stage);
  new MutationObserver(sync).observe(document.documentElement, {
    attributeFilter: ["class"],
  });
  preference.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
})();
