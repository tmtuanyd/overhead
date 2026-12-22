/** Server-rendered. Sits exactly where the app puts its own title, so nothing moves. */
export function Splash() {
  return (
    <div className="px-4 pt-3 lg:px-7 lg:pt-7">
      <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">Overhead</h1>
      <p className="text-sm text-dim lg:text-base">Loading every active satellite.</p>
    </div>
  );
}
