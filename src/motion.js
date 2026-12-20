function prepareTrack(name, keys, duration) {
  if (!Array.isArray(keys) || !keys.length) throw new TypeError(`Empty track: ${name}`);
  const points = [];
  let previous = -1;
  for (const key of keys) {
    if (!Array.isArray(key) || key.length !== 2 || !Number.isFinite(key[0]) || !Number.isFinite(key[1])) {
      throw new TypeError(`Expected a finite [time, value] pair in ${name}`);
    }
    const [time, value] = key;
    if (time < 0 || time > duration || time <= previous) {
      throw new RangeError(`Key times in ${name} must increase within [0, duration]`);
    }
    points.push([time, value]);
    previous = time;
  }
  return time => {
    if (time <= points[0][0]) return points[0][1];
    for (let i = 1; i < points.length; i++) {
      const [end, b] = points[i];
      if (time > end) continue;
      const [start, a] = points[i - 1];
      const u = (time - start) / (end - start);
      const t = u * u * (3 - 2 * u);
      return (1 - t) * a + t * b;
    }
    return points[points.length - 1][1];
  };
}

// Sample in seconds, independent of playback order. Loops wrap at duration.
export function createClip({ duration, tracks, loop = true }) {
  if (!Number.isFinite(duration) || duration <= 0) throw new RangeError('Expected a positive duration');
  if (typeof loop !== 'boolean') throw new TypeError('Expected a boolean loop flag');
  if (!tracks || typeof tracks !== 'object' || Array.isArray(tracks) || !Object.keys(tracks).length) {
    throw new TypeError('Expected a nonempty object of named tracks');
  }
  const channels = Object.entries(tracks).map(([name, keys]) => [name, prepareTrack(name, keys, duration)]);
  return seconds => {
    if (!Number.isFinite(seconds)) throw new TypeError('Expected finite seconds');
    let time = loop ? seconds % duration : seconds;
    if (loop && time < 0) time += duration;
    return Object.fromEntries(channels.map(([name, sample]) => [name, sample(time)]));
  };
}

// Frequency in Hz, damping ratio (1 = critical). One instance per moving part.
export function spring(frequency = 2.6, damping = 0.65, initial = 0) {
  if (!Number.isFinite(frequency) || frequency <= 0 ||
      !Number.isFinite(damping) || damping < 0 || !Number.isFinite(initial)) {
    throw new RangeError('Invalid frequency, damping or initial position');
  }
  const omega = 2 * Math.PI * frequency;
  let x = initial, v = 0;
  return (target, dtSeconds) => {
    if (!Number.isFinite(target) || !Number.isFinite(dtSeconds) || dtSeconds < 0) {
      throw new RangeError('Expected a finite target and nonnegative time step');
    }
    if (dtSeconds === 0) return x;
    // Integrate in angular time. Skip catch-up after prolonged suspension.
    const span = omega * dtSeconds;
    if (span > 256) {
      v = 0;
      x = target;
      return x;
    }
    const steps = Math.max(1, Math.ceil(span * 24));
    const h = span / steps;
    for (let i = 0; i < steps; i++) {
      v = (v + h * (target - x)) / (1 + 2 * h * damping);
      x += h * v;
    }
    return x;
  };
}
