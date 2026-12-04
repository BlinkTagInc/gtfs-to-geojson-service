import type { GroupBy, Layer } from 'gtfs-to-geojson';
import Image from 'next/image';

const layerDescriptions = {
  network: 'Route lines and served stops in one file.',
  'route-lines': 'One line feature per route.',
  'shape-lines': 'Individual shapes from shapes.txt.',
  'stop-points': 'Served stops as points.',
  'service-areas': 'GTFS Flex zones from locations.geojson.',
  'stop-buffers': 'A buffer around each served stop.',
  'stop-coverage': 'Stop buffers dissolved into one feature.',
  'route-buffers': 'A buffer around each route.',
  'route-coverage': 'Route buffers dissolved into one feature.',
  'bounding-box': 'A rectangle enclosing the route lines.',
  'convex-hull': 'A convex polygon enclosing the served stops.',
} satisfies Record<Layer, string>;

const layers = Object.keys(layerDescriptions) as Layer[];

export interface MapOptions {
  groupBy: GroupBy;
  layers: Layer[];
  bufferRadiusMeters: number;
}

export const OptionsEditor = ({
  options,
  setOptions,
}: {
  options: MapOptions;
  setOptions: (options: MapOptions) => void;
}) => {
  const nextLayer = layers.find((layer) => !options.layers.includes(layer));

  return (
    <>
      <div className="mt-4 flex flex-row justify-between items-center">
        <h2 className="mb-0">GTFS-to-GeoJSON Options</h2>
        <a
          href="https://github.com/BlinkTagInc/gtfs-to-geojson#configuration"
          target="_blank"
          className="text-sm"
          rel="noopener"
        >
          View Documentation
        </a>
      </div>

      <div className="mt-2 space-y-4">
        {options.layers.map((layer, index) => (
          <div key={layer}>
            <label
              htmlFor={`layer-${index}`}
              className="block text-sm font-medium text-gray-700"
            >
              Output layer
            </label>
            <div className="flex items-center gap-2">
              <select
                id={`layer-${index}`}
                className="mt-1 w-full p-2 border border-gray-300 rounded-sm"
                value={layer}
                onChange={(event) => {
                  const updated = [...options.layers];
                  updated[index] = event.target.value as Layer;
                  setOptions({ ...options, layers: updated });
                }}
              >
                {layers
                  .filter(
                    (choice) =>
                      choice === layer || !options.layers.includes(choice),
                  )
                  .map((choice) => (
                    <option key={choice} value={choice}>
                      {choice}
                    </option>
                  ))}
              </select>
              {options.layers.length > 1 && (
                <button
                  type="button"
                  className="no-style"
                  aria-label={`Remove ${layer}`}
                  onClick={() =>
                    setOptions({
                      ...options,
                      layers: options.layers.filter(
                        (choice) => choice !== layer,
                      ),
                    })
                  }
                >
                  Remove
                </button>
              )}
            </div>
            <div className="mt-2 text-center">
              <div className="text-sm">{layerDescriptions[layer]}</div>
              <Image
                className="mx-auto"
                width={320}
                height={265}
                src={`/examples/v4/${layer}.svg`}
                alt={`Example of the ${layer} layer`}
              />
              <a href={`/examples/v4/${layer}.geojson`} download>
                Download Example GeoJSON
              </a>
              <br />
              <a
                href="https://geojson.io"
                className="text-blue-600 hover:text-blue-800 underline"
                onClick={async (event) => {
                  event.preventDefault();
                  try {
                    const response = await fetch(
                      `/examples/v4/${layer}.geojson`,
                    );
                    if (!response.ok) {
                      throw new Error('Failed to load example file');
                    }
                    const geojson = await response.json();
                    window.location.href = `https://geojson.io/#data=data:application/json,${encodeURIComponent(JSON.stringify(geojson))}`;
                  } catch (error) {
                    console.error('Error loading example:', error);
                    alert('Failed to load example. Please try again later.');
                  }
                }}
              >
                View Example on geojson.io
              </a>
            </div>
          </div>
        ))}
        {nextLayer && (
          <button
            type="button"
            className="no-style"
            onClick={() =>
              setOptions({ ...options, layers: [...options.layers, nextLayer] })
            }
          >
            Add layer
          </button>
        )}

        {options.layers.some(
          (layer) => layer.endsWith('-buffers') || layer.endsWith('-coverage'),
        ) && (
          <div>
            <label
              htmlFor="bufferRadiusMeters"
              className="block text-sm font-medium text-gray-700"
            >
              Buffer radius (meters)
            </label>
            <input
              type="number"
              id="bufferRadiusMeters"
              className="mt-1 w-full p-2 border border-gray-300 rounded-sm"
              value={options.bufferRadiusMeters}
              onChange={(event) =>
                setOptions({
                  ...options,
                  bufferRadiusMeters: Number(event.target.value),
                })
              }
            />
          </div>
        )}

        <div>
          <label
            htmlFor="groupBy"
            className="block text-sm font-medium text-gray-700"
          >
            Group output by
          </label>
          <select
            id="groupBy"
            className="mt-1 w-full p-2 border border-gray-300 rounded-sm"
            value={options.groupBy}
            onChange={(event) =>
              setOptions({ ...options, groupBy: event.target.value as GroupBy })
            }
          >
            <option value="source">Entire feed</option>
            <option value="route">Route (both directions)</option>
            <option value="route-direction">Route and direction</option>
            <option value="shape">Shape ID</option>
          </select>
        </div>
      </div>
    </>
  );
};
