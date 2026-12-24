import js from '@eslint/js'
import globals from 'globals'

export default [
  js.configs.recommended,
  { files: ['**/*.js'], languageOptions: { sourceType: 'commonjs', globals: globals.node } },
  { files: ['src/**/*.js'], languageOptions: { sourceType: 'script', globals: globals.amd } },
  { files: ['__tests__/**/*.js'], languageOptions: { globals: globals.jest } }
]
