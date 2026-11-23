/**
 * Generates the Caveat WOFF2 subset for the header wordmark.
 * Vite runs this during development and builds, writing the font to .generated/.
 */
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import subsetFont from "subset-font";

const components = new URL("../src/client/components/", import.meta.url);

// Read the same label as the header so text edits also update the font subset.
const wordmarkText = JSON.parse(await readFile(new URL("wordmark-text.json", components), "utf8"));
if (typeof wordmarkText !== "string" || !wordmarkText.trim()) {
  throw new Error("wordmark-text.json must contain non-empty text.");
}

const sourceFont = await readFile(new URL("./fonts/Caveat.ttf", import.meta.url));
const wordmarkFont = await subsetFont(sourceFont, wordmarkText, {
  targetFormat: "woff2",
  // Match the static weight declared in header.css.
  variationAxes: { wght: 500 },
});

const outputDirectory = fileURLToPath(new URL(".generated/", components));
await mkdir(outputDirectory, { recursive: true });

// Keep the previous font available until its replacement is fully written.
const temporaryDirectory = await mkdtemp(join(outputDirectory, "wordmark-"));
const temporaryFont = join(temporaryDirectory, "font.woff2");
try {
  await writeFile(temporaryFont, wordmarkFont);
  await rename(temporaryFont, join(outputDirectory, "caveat-wordmark.woff2"));
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
}
