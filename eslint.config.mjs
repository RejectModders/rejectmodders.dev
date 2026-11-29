import nextConfig from "eslint-config-next"

const eslintConfig = [
  ...nextConfig,
  {
    ignores: [".idea/**", ".next/**", "test-results/**", "playwright-report/**"],
  },
]

export default eslintConfig
