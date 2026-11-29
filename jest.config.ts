import type { Config } from 'jest'
import nextJest from 'next/jest.js'

const createJestConfig = nextJest({ dir: './' })

const config: Config = {
  testEnvironment: 'jsdom',
  roots: ['<rootDir>/__tests__'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  // 全局 setup: jest-dom 匹配器 + IntersectionObserver polyfill(framer-motion whileInView)
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
}

async function createConfig() {
  const nextConfig = await createJestConfig(config)()

  return {
    ...nextConfig,
    moduleNameMapper: {
      // Each season needs a distinct URL for the background transition tests.
      '^\\.\\./\\.\\./public/assets/background/(.+\\.png)$': '<rootDir>/public/assets/background/$1',
      ...nextConfig.moduleNameMapper,
    },
    transform: {
      '/public/assets/background/.+\\.png$': '<rootDir>/scripts/season-image-transformer.mjs',
      ...nextConfig.transform,
    },
  }
}

export default createConfig
