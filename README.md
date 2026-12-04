# GTFS to GeoJSON as a Service

This project is a Next.js app that runs on a server and uses [GTFS-to-geojson](https://github.com/BlinkTagInc/gtfs-to-geojson) to generate GeoJSON from transit data in GTFS format.

Try it out at https://geojson.gtfstohtml.com/.

## Setup

Use Node.js 24.22.3 or later and pnpm 12.26.0.

    pnpm install --frozen-lockfile

## Running Locally

    pnpm dev

Run `pnpm lint` to check the code with Biome and `pnpm format` to apply formatting. The pre-commit hook runs Biome on staged files.

## Setting up in production

    git clone https://github.com/BlinkTagInc/gtfs-to-geojson-service.git
    cd gtfs-to-geojson-service
    pnpm install --frozen-lockfile
    pnpm lint
    pnpm build
    pnpm start

## Contributing

Pull requests are welcome, as is feedback and [reporting issues](https://github.com/blinktaginc/gtfs-to-geojson-service/issues).
