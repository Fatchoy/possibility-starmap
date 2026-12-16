/* 可能性星图 · 音效：纯 WebAudio 合成，没有任何素材文件 */
var Snd = (function () {
  var ctx = null, master = null, noiseBuf = null;
  var muted = false;
  var SCALE = [0, 2, 4, 7, 9]; // 大调五声音阶

  function ensure() {
    if (ctx) return ctx;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.55;
      master.connect(ctx.destination);
      var len = Math.floor(ctx.sampleRate * 1.2);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ctx = null; }
    return ctx;
  }

  function ok() {
    if (muted) return false;
    var c = ensure();
    if (!c) return false;
    if (c.state === 'suspended') { try { c.resume(); } catch (e) {} }
    return true;
  }

  function tone(freq, opt) {
    opt = opt || {};
    if (!ok()) return;
    var t0 = ctx.currentTime + (opt.when || 0);
    var dur = opt.dur || 0.25;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(opt.gain || 0.07, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    var o = ctx.createOscillator();
    o.type = opt.type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (opt.to) o.frequency.exponentialRampToValueAtTime(opt.to, t0 + dur);
    o.connect(g);
    g.connect(master);
    o.start(t0);
    o.stop(t0 + dur + 0.06);
  }

  // 点亮技能：连点成旋律（五声音阶往上爬）
  function light(step) {
    if (!ok()) return;
    var s = Math.max(0, Math.min(step || 0, 14));
    var deg = 12 * Math.floor(s / 5) + SCALE[s % 5];
    var f = 392 * Math.pow(2, deg / 12); // G4 起
    tone(f, { dur: 0.34, gain: 0.085, type: 'sine' });
    tone(f * 2, { dur: 0.2, gain: 0.022, type: 'triangle' });
  }

  // 降级 / 清零
  function down() {
    tone(240, { dur: 0.16, gain: 0.05, type: 'sine', to: 130 });
  }

  // 发现一个方向：和弦上行
  function discover() {
    if (!ok()) return;
    var notes = [523.25, 659.25, 783.99, 1046.5];
    for (var i = 0; i < notes.length; i++) {
      tone(notes[i], { when: i * 0.075, dur: 0.55, gain: 0.07, type: 'sine' });
      tone(notes[i] * 2, { when: i * 0.075, dur: 0.25, gain: 0.018, type: 'sine' });
    }
    tone(130.81, { dur: 0.9, gain: 0.055, type: 'sine' });
    tone(1568, { when: 0.32, dur: 0.5, gain: 0.022, type: 'sine' });
  }

  // 接入软件：气流声
  function addSw() {
    if (!ok()) return;
    var t0 = ctx.currentTime;
    var src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.1;
    bp.frequency.setValueAtTime(260, t0);
    bp.frequency.exponentialRampToValueAtTime(1900, t0 + 0.34);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.075, t0 + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
    src.connect(bp); bp.connect(g); g.connect(master);
    src.start(t0); src.stop(t0 + 0.55);
    tone(196, { dur: 0.4, gain: 0.04, type: 'sine' });
    tone(392, { when: 0.06, dur: 0.45, gain: 0.03, type: 'sine' });
  }

  // 细小 UI 音
  function tick() {
    tone(880, { dur: 0.06, gain: 0.03, type: 'triangle' });
  }

  function setMuted(m) {
    muted = !!m;
    if (master && ctx) master.gain.value = muted ? 0 : 0.55;
  }
  function unlock() {
    var c = ensure();
    if (c && c.state === 'suspended') { try { c.resume(); } catch (e) {} }
  }
  function isMuted() { return muted; }

  return { light: light, down: down, discover: discover, addSw: addSw, tick: tick, setMuted: setMuted, unlock: unlock, isMuted: isMuted };
})();
