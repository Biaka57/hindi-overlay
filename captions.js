/* Only translate the newest cue. A slow translation must never replace a newer one. */
function createCueQueue(translate, draw, failed) {
  const cache = new Map();
  let active = false, pending = "", current = "", generation = 0;
  async function run() {
    if (active) return;
    active = true;
    try {
      while (pending) {
        const text = pending, token = generation;
        pending = "";
        try {
          const english = await translate(text);
          if (token !== generation) continue;
          if (!english.trim()) throw Error("Empty translation");
          cache.set(text, english);
          if (cache.size > 100) cache.delete(cache.keys().next().value);
          if (current === text) draw(english);
        } catch {
          if (token === generation && current === text) failed();
        }
      }
    } finally {
      active = false;
    }
  }
  return {
    update(value) {
      const text = value.replace(/\s+/g," ").trim();
      if (current === text) return;
      current = text;
      pending = "";
      if (!text) { draw(""); return; }
      if (cache.has(text)) { draw(cache.get(text)); return; }
      pending = text;
      run();
    },
    reset() {
      generation++;
      current = pending = "";
      cache.clear();
      draw("");
    }
  };
}
if (typeof module !== "undefined") module.exports = createCueQueue;
