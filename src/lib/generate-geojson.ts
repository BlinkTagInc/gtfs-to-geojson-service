import { join } from 'node:path';
import {
  exportGeoJSON,
  type GeoJSONConfig,
  type GeoJSONExportOptions,
  type GroupBy,
  type Layer,
} from 'gtfs-to-geojson';

const legacyFormats = {
  envelope: 'bounding-box',
  convex: 'convex-hull',
  stops: 'stop-points',
  'stops-buffer': 'stop-buffers',
  'stops-dissolved': 'stop-coverage',
  lines: 'route-lines',
  'lines-buffer': 'route-buffers',
  'lines-dissolved': 'route-coverage',
  'lines-and-stops': 'network',
} satisfies Record<string, Layer>;

const legacyGroups = {
  agency: 'source',
  route: 'route-direction',
  shape: 'shape',
} satisfies Record<string, GroupBy>;

export const MAX_INPUT_SIZE = 100 * 1024 * 1024;

type Schedule = NonNullable<
  NonNullable<GeoJSONConfig['sources']>[number]['schedule']
>;
export type RequestOptions = Pick<GeoJSONConfig, 'export' | 'sources'> & {
  outputFormat?: keyof typeof legacyFormats;
  outputType?: keyof typeof legacyGroups;
  bufferSizeMeters?: number;
  coordinatePrecision?: number;
  startDate?: string | number;
  endDate?: string | number;
  ignoreDuplicates?: boolean;
  ignoreErrors?: boolean;
  downloadTimeout?: number;
  csvOptions?: NonNullable<Schedule['import']>['csv'];
};

function exportOptions(options: RequestOptions): GeoJSONExportOptions {
  const { outputFormat = 'lines-and-stops', outputType = 'agency' } = options;
  if (
    !Object.hasOwn(legacyFormats, outputFormat) ||
    !Object.hasOwn(legacyGroups, outputType)
  ) {
    throw new Error('Invalid outputFormat or outputType.');
  }
  if (
    options.export !== undefined &&
    (!options.export ||
      typeof options.export !== 'object' ||
      Array.isArray(options.export))
  ) {
    throw new Error('export must be an object.');
  }

  const settings: GeoJSONExportOptions = {
    layers: [legacyFormats[outputFormat]],
    groupBy: legacyGroups[outputType],
    coordinateDecimals: options.coordinatePrecision,
  };
  if (options.bufferSizeMeters !== undefined) {
    settings.bufferRadiusMeters = options.bufferSizeMeters;
  }
  if (options.startDate !== undefined) {
    settings.serviceDate = {
      start: Number(options.startDate),
      end: options.endDate === undefined ? undefined : Number(options.endDate),
    };
  } else if (options.endDate !== undefined) {
    settings.serviceDate = { end: Number(options.endDate) };
  }
  return { ...settings, ...options.export };
}

export async function generateGeoJSON(
  input: { path: string } | { url: string },
  options: RequestOptions = {},
  tempDir: string,
) {
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw new Error('Options must be a configuration object.');
  }
  if (options.ignoreErrors) {
    throw new Error('GTFS-to-GeoJSON v4 no longer supports ignoreErrors.');
  }
  if (
    options.sources !== undefined &&
    (!Array.isArray(options.sources) ||
      options.sources.length !== 1 ||
      !options.sources[0])
  ) {
    throw new Error('This service accepts one GTFS source per request.');
  }
  const source = options.sources?.[0];
  if (
    source !== undefined &&
    (typeof source !== 'object' || Array.isArray(source))
  ) {
    throw new Error('sources[0] must be an object.');
  }
  const schedule = source?.schedule;
  if (
    schedule !== undefined &&
    (!schedule || typeof schedule !== 'object' || Array.isArray(schedule))
  ) {
    throw new Error('sources[0].schedule must be an object.');
  }
  const importOptions = schedule?.import;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const conversion = exportGeoJSON({
      database: { path: ':memory:' },
      sources: [
        {
          sourceId: source?.sourceId ?? 'default',
          schedule: {
            ...input,
            ...('url' in input && {
              requestHeaders: schedule?.requestHeaders,
              timeoutMs: schedule?.timeoutMs ?? options.downloadTimeout,
            }),
            defaultAgencyId: schedule?.defaultAgencyId,
            excludeFiles: schedule?.excludeFiles,
            import: {
              archive: { maxCompressedBytes: MAX_INPUT_SIZE },
              csv: importOptions?.csv ?? options.csvOptions,
              validation: {
                onDuplicateKey: options.ignoreDuplicates
                  ? 'keep-first'
                  : 'reject',
                ...importOptions?.validation,
              },
            },
          },
        },
      ],
      export: {
        ...exportOptions(options),
        outputDirectory: join(tempDir, 'output'),
        overwrite: false,
        archive: true,
      },
      reporting: {
        level: process.env.NODE_ENV === 'development' ? 'info' : 'warn',
        reporter: ({ level, message }) => console[level](message),
      },
    });
    const { archivePath } = await Promise.race([
      conversion,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () =>
            reject(
              new Error(
                'GTFS processing timed out. Try the command line version of GTFS-to-GeoJSON instead.',
              ),
            ),
          280000,
        );
      }),
    ]);
    if (!archivePath) {
      throw new Error('GTFS-to-GeoJSON did not produce a ZIP archive.');
    }
    return archivePath;
  } catch (error) {
    if (error instanceof Error && error.message.includes('ENOSPC')) {
      throw new Error(
        'Insufficient disk space. File is too large to process. Try the command line version of GTFS-to-GeoJSON instead.',
        { cause: error },
      );
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
