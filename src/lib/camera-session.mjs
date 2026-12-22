export function createCameraRequestGate() {
  let generation = 0;
  return {
    begin() {
      generation += 1;
      return generation;
    },
    invalidate() {
      generation += 1;
      return generation;
    },
    isCurrent(token) {
      return Number.isInteger(token) && token === generation;
    },
  };
}

export function stopMediaStream(stream) {
  if (!stream || typeof stream.getTracks !== 'function') return 0;
  const tracks = stream.getTracks();
  for (const track of tracks) {
    try {
      track.stop();
    } catch {
      // Stop every remaining track even if a browser track throws.
    }
  }
  return tracks.length;
}
