import { defineConfig } from "eslint/config";
import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';

export default defineConfig([
  { ignores: ['dist/**', 'apps/web/dist/**', '.aws-sam/**', '**/.venv/**'] },
  { files: ['apps/api/src/**/*.ts', 'packages/core/src/**/*.ts', 'tests/**/*.ts'],
    extends: [eslint.configs.recommended, ...tseslint.configs.recommended] },
  { files: ['apps/web/src/**/*.{ts,tsx}'],
    extends: [eslint.configs.recommended, ...tseslint.configs.recommended] },
]);
