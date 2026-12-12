import { Stack } from 'expo-router'
import { GestureHandlerRootView } from 'react-native-gesture-handler'

import { c } from '@/theme/tokens'

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.nocheProfunda }}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.nocheProfunda } }} />
    </GestureHandlerRootView>
  )
}
