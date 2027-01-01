import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist', 'ios', 'android'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true },
      ],
      // Text that changes size or weight when picked pushes everything around it. Change the colour instead.
      'no-restricted-syntax': [
        'error',
        ...['ConditionalExpression', 'LogicalExpression'].map((kind) => ({
          selector: `${kind} > Literal[value=/(^|\\s)([\\w-]+:)*(font-(light|normal|medium|semibold|bold)|text-(xs|sm|base|lg|xl|\\dxl|\\[\\d)|tracking-|leading-)/]`,
          message: 'Text must not change size or weight with state: it moves the layout. Change its colour instead.',
        })),
      ],
    },
  },
)
