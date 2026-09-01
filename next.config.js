/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  // Pin the workspace root: a stray lockfile in the home directory
  // otherwise makes Next/Turbopack treat ~ as the project root.
  turbopack: {
    root: __dirname,
  },
  outputFileTracingRoot: __dirname,
  trailingSlash: true,
  images: {
    unoptimized: true
  }
}

module.exports = nextConfig