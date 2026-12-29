/* BEAM — small WebGL2 helpers: programs, render targets, textures, instanced buffers. No state hidden elsewhere. */

export function makeGL(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  if (!gl) return null;
  const hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
  gl.getExtension('OES_texture_float_linear');
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.disable(gl.DEPTH_TEST);

  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error('shader: ' + gl.getShaderInfoLog(s));
    return s;
  };
  // program with its uniform locations collected once
  const program = (vs, fs) => {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error('link: ' + gl.getProgramInfoLog(p));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  };

  // render target; hdr = half-float when the GPU can render to it
  const target = (w, h, float) => {
    const t = { fb: gl.createFramebuffer(), tex: gl.createTexture(), w: 0, h: 0, float: float && hdr };
    t.size = (w2, h2) => {
      w2 = Math.max(1, w2 | 0); h2 = Math.max(1, h2 | 0);
      if (w2 === t.w && h2 === t.h) return;
      t.w = w2; t.h = h2;
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      if (t.float) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w2, h2, 0, gl.RGBA, gl.HALF_FLOAT, null);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w2, h2, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
    };
    t.size(w, h);
    return t;
  };

  // texture from a 2D canvas (premultiplied alpha, mipmapped so that the swing of the view does not shimmer)
  const texture = () => {
    const t = { tex: gl.createTexture(), w: 1, h: 1 };
    t.set = cv => {
      t.w = cv.width; t.h = cv.height;
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    };
    return t;
  };

  // unit quad (two triangles as a strip) shared by every draw: attribute 0
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);

  // vertex array for a plain quad
  const plain = gl.createVertexArray();
  gl.bindVertexArray(plain);
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  // instanced set: `sizes` are the float counts of attributes 1..n, laid out in one interleaved buffer
  const instances = (sizes, dynamic) => {
    const stride = sizes.reduce((a, b) => a + b, 0);
    const o = { vao: gl.createVertexArray(), buf: gl.createBuffer(), n: 0, stride };
    gl.bindVertexArray(o.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, o.buf);
    let off = 0;
    sizes.forEach((sz, i) => {
      gl.enableVertexAttribArray(i + 1);
      gl.vertexAttribPointer(i + 1, sz, gl.FLOAT, false, stride * 4, off * 4);
      gl.vertexAttribDivisor(i + 1, 1);
      off += sz;
    });
    o.set = (data, count) => {
      o.n = count;
      gl.bindBuffer(gl.ARRAY_BUFFER, o.buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    };
    o.update = (data, count) => {
      o.n = count;
      gl.bindBuffer(gl.ARRAY_BUFFER, o.buf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * stride);
    };
    o.draw = () => { if (o.n) { gl.bindVertexArray(o.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, o.n); } };
    return o;
  };

  const bind = (unit, tex) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); };
  const to = t => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null);
    gl.viewport(0, 0, t ? t.w : gl.drawingBufferWidth, t ? t.h : gl.drawingBufferHeight);
  };
  const fill = () => { gl.bindVertexArray(plain); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };

  return { gl, program, target, texture, instances, bind, to, fill };
}
