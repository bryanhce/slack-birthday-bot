module.exports = {
  extends: ['airbnb-base', 'airbnb-typescript/base', 'prettier'],
  plugins: ['prettier'],
  parserOptions: {
    project: './tsconfig.eslint.json',
  },
  env: {
    jest: true,
  },
  rules: {
    // Override any Airbnb rules you don't want
  },
  overrides: [
    {
      files: ['tests/**/*.ts', 'jest.config.ts'],
      rules: {
        'import/no-extraneous-dependencies': [
          'error',
          { devDependencies: true },
        ],
      },
    },
  ],
};
