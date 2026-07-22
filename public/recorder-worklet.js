class RecorderProcessor extends AudioWorkletProcessor {
  constructor() {
    super();

    this.buffer = [];
    this.bufferLength = 0;
    this.targetSamples = 4800;
  }

  process(inputs) {
    const input = inputs[0];

    if (!input?.[0]) {
      return true;
    }

    const channel = input[0];

    const chunk = new Float32Array(channel.length);

    chunk.set(channel);

    this.buffer.push(chunk);

    this.bufferLength += chunk.length;

    if (this.bufferLength >= this.targetSamples) {
      const float32 = new Float32Array(this.bufferLength);

      let offset = 0;

      for (const part of this.buffer) {
        float32.set(part, offset);

        offset += part.length;
      }

      const pcm16 = new Int16Array(float32.length);

      for (let i = 0; i < float32.length; i++) {
        const sample = Math.max(-1, Math.min(1, float32[i]));

        pcm16[i] = sample < 0 ? sample * 32768 : sample * 32767;
      }

      // Direct Int16Array again
      this.port.postMessage(pcm16, [pcm16.buffer]);

      this.buffer = [];
      this.bufferLength = 0;
    }

    return true;
  }
}

registerProcessor("recorder", RecorderProcessor);
