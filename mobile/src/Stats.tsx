import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import type { Client, Event } from './api'
import { Body, color, Heading, Problem, useLive } from './ui'

export function Stats({ api, event, onSignedOut }: { api: Client; event: Event; onSignedOut: () => void }) {
  const { data, error, loading, refresh } = useLive(() => api.event(event.id), onSignedOut, 5)
  const { total, issued, redeemed } = data ?? event
  const share = total ? Math.round((redeemed / total) * 100) : 0
  const rows: [string, number | string][] = [
    ['Eligible students', total], ['Coupons generated', issued], ['Redeemed', redeemed], ['Remaining', total - redeemed], ['Redeemed so far', `${share}%`],
  ]
  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }} refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} />}>
      <Text style={styles.headline}><Text style={styles.big}>{redeemed}</Text> of {total} have had lunch</Text>
      <View style={styles.meter}><View style={{ flex: redeemed, backgroundColor: color.action }} /><View style={{ flex: Math.max(total - redeemed, total ? 0 : 1), backgroundColor: color.line }} /></View>
      <Problem>{error}</Problem>
      {rows.map(([label, value]) => <View key={label} style={styles.row}><Body>{label}</Body><Heading style={{ fontSize: 24 }}>{value}</Heading></View>)}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  headline: { fontSize: 20, color: color.ink },
  big: { fontFamily: 'sans-serif-condensed', fontSize: 72, fontWeight: '700' },
  meter: { flexDirection: 'row', height: 16, borderRadius: 4, overflow: 'hidden' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderColor: color.line, paddingVertical: 8 },
})
