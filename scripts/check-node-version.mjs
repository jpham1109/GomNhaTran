// Runs before `npm run build` (the `prebuild` script), locally and on Vercel.
// Prints the Node.js version the build actually uses and fails the build if
// it doesn't match package.json `engines.node` (major version, e.g. "22.x"),
// so a successful deployment proves which Node.js version built it.

import { readFileSync } from 'node:fs'

const { engines } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const required = /^(\d+)\.x$/.exec(engines?.node ?? '')?.[1]
const actual = process.versions.node.split('.')[0]

console.log(`Node.js ${process.version} (required ${engines?.node ?? 'unspecified'})`)
if (!required) {
  console.error('package.json engines.node must be of the form "<major>.x".')
  process.exit(1)
}
if (actual !== required) {
  console.error(`Node.js ${required}.x is required; this build is running ${process.version}.`)
  process.exit(1)
}
