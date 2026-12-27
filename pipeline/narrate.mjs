// Shared edge-tts narration helper used by every render-*.mjs script.
// edge_tts intermittently throws NoAudioReceived for reasons external to
// this pipeline (transient Microsoft-service flakiness) — retrying the
// exact same call has always eventually succeeded in practice, so this
// wraps every call in automatic retries instead of requiring a human to
// notice a failed render and re-run the whole script by hand each time.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { parseFile } from "music-metadata";

const execFileAsync = promisify(execFile);

const MAX_ATTEMPTS = 8;
const BASE_DELAY_MS = 2000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function narrate(text, outPath, voice = "en-IN-NeerjaExpressiveNeural") {
  let lastErr;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      await execFileAsync("python", [
        "-m", "edge_tts", "--voice", voice,
        "--text", text, "--write-media", outPath,
      ]);
      const meta = await parseFile(outPath);
      return meta.format.duration ?? 3;
    } catch (err) {
      lastErr = err;
      console.error(`[narrate] attempt ${attempt}/${MAX_ATTEMPTS} failed: ${err.message ?? err}`);
      if (attempt < MAX_ATTEMPTS) await sleep(BASE_DELAY_MS * attempt);
    }
  }
  throw new Error(`narrate() failed after ${MAX_ATTEMPTS} attempts: ${lastErr?.message ?? lastErr}`);
}
