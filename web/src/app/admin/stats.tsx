export const percent = (part: number, total: number) => (total ? Math.round((part / total) * 100) : 0)

/** People move from left to right as lunch goes on: no QR yet, QR ready, redeemed. */
export function Stats({ total, issued, redeemed }: { total: number; issued: number; redeemed: number }) {
  const parts = [
    { kind: 'redeemed', label: 'Redeemed', value: redeemed },
    { kind: 'ready', label: 'QR ready, not used', value: issued - redeemed },
    { kind: 'none', label: 'No QR yet', value: total - issued },
  ]
  return (
    <section className="stats">
      <p className="headline"><strong>{redeemed}</strong> of {total} people have had lunch <span>({percent(redeemed, total)}%)</span></p>
      <div className="meter" aria-hidden="true">
        {parts.map((part) => part.value > 0 && <i key={part.kind} data-kind={part.kind} style={{ flexGrow: part.value }} title={`${part.label}: ${part.value}`} />)}
      </div>
      <dl>
        {parts.map((part) => <div key={part.kind}><dt><i data-kind={part.kind} />{part.label}</dt><dd>{part.value}</dd></div>)}
        <div><dt>QR codes issued</dt><dd>{issued}</dd></div>
        <div><dt>Still to eat</dt><dd>{total - redeemed}</dd></div>
      </dl>
    </section>
  )
}
