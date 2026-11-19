import { env, pipeline } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js';

env.allowLocalModels = false;
env.backends.onnx.wasm.numThreads = 1;

const model = 'onnx-community/SmolLM2-135M-Instruct-ONNX-MHA';
let generator;

self.onmessage = async ({ data: prompt }) => {
  try {
    generator ??= await pipeline('text-generation', model, { device: 'wasm', dtype: 'q8' });
    const choices = ['A', 'B', 'C', ' A', ' B', ' C'].map(letter =>
      generator.tokenizer.encode(letter, { add_special_tokens: false })
    ).filter(ids => ids.length === 1).map(([id]) => id);

    // The model scores the plan labels. Mask every unrelated token before decoding.
    const onlyChoices = (_, logits) => {
      const scores = choices.map(id => logits.data[id]);
      logits.data.fill(-Infinity);
      choices.forEach((id, i) => { logits.data[id] = scores[i]; });
      return logits;
    };
    const result = await generator([{ role: 'user', content: prompt }], {
      max_new_tokens: 1, do_sample: false, logits_processor: [onlyChoices]
    });
    const generation = result[0].generated_text;
    const text = typeof generation === 'string' ? generation : generation.findLast(turn => turn.role === 'assistant')?.content;
    self.postMessage({ text });
  } catch (error) {
    console.error("On-device model failed:", error.message);
    self.postMessage({ error: true });
  }
};
