export const CENTRE = 'Penetration Testing Centre (PTC)'

export function Logo() {
  return <img src="/bits-wilp-logo.png" width={323} height={124} alt="BITS Pilani, Work Integrated Learning Programmes" />
}

/** The official logo has white lettering, so it always sits on navy. */
export const BrandBar = () => <div className="brand"><Logo /></div>
