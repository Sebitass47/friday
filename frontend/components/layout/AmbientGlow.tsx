// Soft glows behind the content so .glass surfaces have something to refract.
// Colors come from the active theme (--glow-1..3 in globals.css).
export default function AmbientGlow() {
  return (
    <div aria-hidden className="fixed inset-0 -z-10 overflow-hidden pointer-events-none">
      <div className="absolute -top-40 left-[18%] w-[760px] h-[760px] rounded-full bg-[radial-gradient(closest-side,var(--glow-1),transparent)]" />
      <div className="absolute top-[30%] -right-40 w-[700px] h-[700px] rounded-full bg-[radial-gradient(closest-side,var(--glow-2),transparent)]" />
      <div className="absolute -bottom-52 left-[30%] w-[760px] h-[760px] rounded-full bg-[radial-gradient(closest-side,var(--glow-3),transparent)]" />
    </div>
  )
}
