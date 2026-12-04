import { createReadStream, statSync } from 'node:fs';
import { rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { track } from '@vercel/analytics/server';
import { NextResponse } from 'next/server';
import { temporaryDirectory } from 'tempy';
import {
  generateGeoJSON,
  MAX_INPUT_SIZE,
  type RequestOptions,
} from '@/lib/generate-geojson';

export const maxDuration = 300; // 5 minutes

// Size limits in bytes
const MAX_OUTPUT_SIZE = 500 * 1024 * 1024; // 500 MB output file

// CORS headers configuration
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Max-Age': '86400',
};

// Handle preflight OPTIONS requests
export const OPTIONS = async () => {
  return new NextResponse(null, {
    status: 200,
    headers: corsHeaders,
  });
};

export const POST = async (request: Request) => {
  const formData = await request.formData();
  const file = formData.get('file');

  if (!(file instanceof File)) {
    return NextResponse.json(
      {
        error: 'No files received',
        success: false,
      },
      {
        status: 400,
        headers: corsHeaders,
      },
    );
  }

  // Validate input file size
  if (file.size > MAX_INPUT_SIZE) {
    return NextResponse.json(
      {
        error: `File too large (${(file.size / (1024 * 1024)).toFixed(1)} MB). Maximum size is ${MAX_INPUT_SIZE / (1024 * 1024)} MB.  Try the command line version of GTFS-to-GeoJSON instead.`,
        success: false,
      },
      {
        status: 413,
        headers: corsHeaders,
      },
    );
  }

  let tempDir: string | null = null;

  try {
    // Write file to temporary directory
    tempDir = temporaryDirectory();
    const gtfsPath = join(tempDir, 'input.zip');

    await writeFile(gtfsPath, new Uint8Array(await file.arrayBuffer()));

    const options = formData.get('options');

    let parsedOptions: RequestOptions | undefined;
    if (options) {
      try {
        parsedOptions = JSON.parse(options as string);
      } catch (error) {
        console.error(error);
        if (tempDir) {
          await rm(tempDir, { recursive: true, force: true });
        }

        return NextResponse.json(
          {
            error: 'Invalid options JSON',
            success: false,
          },
          {
            status: 400,
            headers: corsHeaders,
          },
        );
      }
    }

    const zipFilePath = await generateGeoJSON(
      { path: gtfsPath },
      parsedOptions,
      tempDir,
    );

    const fileStats = statSync(zipFilePath);

    // Validate output size
    if (fileStats.size > MAX_OUTPUT_SIZE) {
      throw new Error(
        `Unzipped GTFS file is too large (${(fileStats.size / (1024 * 1024)).toFixed(1)} MB). Maximum size is ${MAX_OUTPUT_SIZE / (1024 * 1024)} MB.  Try the command line version of GTFS-to-GeoJSON instead.`,
      );
    }
    const fileStream = createReadStream(zipFilePath);

    return new NextResponse(
      new ReadableStream({
        async start(controller) {
          fileStream.on('data', (chunk) => {
            controller.enqueue(chunk); // Send chunks to the stream
          });

          fileStream.on('end', async () => {
            controller.close();
            try {
              await track('GTFS Uploaded');
              if (tempDir) {
                await rm(tempDir, { recursive: true, force: true });
              }
            } catch (error) {
              console.error('Error during cleanup:', error);
            }
          });

          fileStream.on('error', async (err) => {
            console.error('Error reading file:', err);
            controller.error(err);
            try {
              if (tempDir) {
                await rm(tempDir, { recursive: true, force: true });
              }
            } catch (error) {
              console.error('Error during cleanup:', error);
            }
          });
        },
      }),
      {
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/zip',
          'Content-Disposition': 'attachment; filename="geojson.zip"',
          'Content-Length': fileStats.size.toString(), // Set the content length
        },
      },
    );
  } catch (error) {
    console.error('Error occurred:', error);

    // Cleanup temp directory on error
    try {
      if (tempDir) {
        await rm(tempDir, { recursive: true, force: true });
      }
    } catch (cleanupError) {
      console.error('Error during cleanup:', cleanupError);
    }

    const errorMessage =
      error instanceof Error ? error.message : 'Unable to process GTFS';

    return NextResponse.json(
      {
        error: errorMessage,
        success: false,
      },
      {
        status: 400,
        headers: corsHeaders,
      },
    );
  }
};
