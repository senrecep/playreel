// Records the picture and the sound of the game to a clip that the player can save. Only the platform, no library.

// Safari plays only MP4 well, and MP4 is what people can send on, so ask for it first.
const TYPES = [
  'video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.640028,opus', 'video/mp4',
  'video/webm;codecs=vp9,opus', 'video/webm',
];

export interface Clip { blob: Blob; name: string }

/** `sound` is the last node before the speakers, such as the master gain. */
export function createRecorder(canvas: HTMLCanvasElement, sound?: AudioNode, fps = 60) {
  const type = typeof MediaRecorder === 'undefined' || !canvas.captureStream ? undefined : TYPES.find((t) => MediaRecorder.isTypeSupported(t));
  let recorder: MediaRecorder | undefined, tap: MediaStreamAudioDestinationNode | undefined, parts: Blob[] = [];
  const release = () => {
    recorder?.stream.getTracks().forEach((track) => track.stop());
    if (tap) sound?.disconnect(tap);
    recorder = tap = undefined;
  };

  return {
    /** False on an old browser: hide the button. */
    supported: type !== undefined,
    /** Call it after the first click, when the AudioContext runs. False when it cannot record. */
    start(): boolean {
      if (!type || recorder) return false;
      const stream = canvas.captureStream(fps);
      if (sound) {
        tap = (sound.context as AudioContext).createMediaStreamDestination();
        sound.connect(tap);
        stream.addTrack(tap.stream.getAudioTracks()[0]);
      }
      parts = [];
      recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 12_000_000 });
      recorder.ondataavailable = ({ data }) => { if (data.size) parts.push(data); };
      // In pieces, so a crash of the encoder in a long clip does not lose all of it.
      recorder.start(1000);
      return true;
    },
    /** The clip, or null when nothing was recorded. */
    async stop(name = 'clip'): Promise<Clip | null> {
      const running = recorder;
      if (!running) return null;
      if (running.state !== 'inactive') await new Promise((done) => { running.onstop = done; running.stop(); });
      release();
      const plain = running.mimeType.split(';')[0];
      return parts.length ? { blob: new Blob(parts, { type: plain }), name: `${name}.${plain === 'video/mp4' ? 'mp4' : 'webm'}` } : null;
    },
    save({ blob, name }: Clip): void {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = name;
      link.click();
      // Some browsers read the file only after the click has returned.
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    },
  };
}
