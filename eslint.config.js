const { defineConfig } = require('eslint/config')
const expo = require('eslint-config-expo/flat')

module.exports = defineConfig([
  expo,
  { ignores: ['dist/**', 'example/**'] },
  {
    // Los SharedValue de Reanimated se escriben con `.value = x`; la regla del
    // compilador de React lo confunde con mutar el argumento de un hook.
    rules: { 'react-hooks/immutability': 'off' },
  },
])
