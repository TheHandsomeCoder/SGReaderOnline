#!/usr/bin/env node

import { SGFile } from './SGFile.js';
import { mkdir } from 'fs/promises';
import path from 'path';

async function main(): Promise<void> {
  const args = process.argv.slice(2);

  if (args.length < 1 || args.length > 2) {
    console.log('Usage: sgreader <input.sg2|input.sg3> [output-directory]');
    console.log('');
    console.log('Extracts all images from a Sierra game .sg2 or .sg3 file to PNG format.');
    console.log('');
    console.log('Arguments:');
    console.log('  input.sg2|input.sg3  Path to the SG file to extract');
    console.log('  output-directory     Optional. Directory to save extracted images.');
    console.log('                       Defaults to ./extracted/<basename>');
    console.log('');
    console.log('Examples:');
    console.log('  sgreader c3.sg3');
    console.log('  sgreader c3.sg3 ./output');
    process.exit(1);
  }

  const inputFile = args[0];
  const outputDir = args[1];

  try {
    console.log(`Loading ${inputFile}...`);
    const sgFile = new SGFile(inputFile);
    await sgFile.load();

    console.log(`Successfully loaded ${sgFile.totalImageCount()} images from ${sgFile.bitmapCount()} bitmaps`);

    // Determine output directory
    const baseOutputDir = outputDir || path.join('./extracted', sgFile.basename());
    await mkdir(baseOutputDir, { recursive: true });

    console.log(`Extracting images to ${baseOutputDir}...`);

    let extractedCount = 0;
    let errorCount = 0;

    // Extract all images
    for (let i = 0; i < sgFile.totalImageCount(); i++) {
      try {
        const image = sgFile.image(i);
        if (!image) continue;

        const jimpImage = await sgFile.getImage(i);
        if (!jimpImage) {
          console.log(`Failed to extract image ${i}: ${sgFile.errorMessage(i)}`);
          errorCount++;
          continue;
        }

        const filename = path.join(baseOutputDir, `image_${i.toString().padStart(5, '0')}.png`);
        await jimpImage.writeAsync(filename);
        extractedCount++;

        if (extractedCount % 100 === 0) {
          console.log(`Extracted ${extractedCount} images...`);
        }
      } catch (err) {
        const error = err as Error;
        console.error(`Error extracting image ${i}:`, error.message);
        errorCount++;
      }
    }

    console.log('');
    console.log(`Extraction complete!`);
    console.log(`  Successfully extracted: ${extractedCount} images`);
    if (errorCount > 0) {
      console.log(`  Errors: ${errorCount}`);
    }
    console.log(`  Output directory: ${baseOutputDir}`);

  } catch (err) {
    const error = err as Error;
    console.error('Error:', error.message);
    process.exit(1);
  }
}

main();
