/** @type {import('next').NextConfig} */
const config = {
  transpilePackages: ['rs7-shared'],
  env: {
    POSTGRES_URL: process.env.POSTGRES_URL
  }
}

export default config
