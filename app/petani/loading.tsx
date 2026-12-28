export default function LoadingPetani() {
  return (
    <div className="p-4 max-w-7xl mx-auto space-y-6 animate-pulse">
      {/* Header skeleton */}
      <div className="space-y-2">
        <div className="h-6 w-56 bg-stone-200 rounded"></div>
        <div className="h-3.5 w-72 bg-stone-100 rounded"></div>
      </div>

      {/* Stats cards skeleton */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="bg-white p-4 rounded-2xl border border-stone-200 space-y-2">
            <div className="h-3 w-28 bg-stone-200 rounded"></div>
            <div className="h-6 w-20 bg-stone-200 rounded"></div>
          </div>
        ))}
      </div>

      {/* Full-width harvest grid skeleton */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3">
            <div className="h-40 bg-stone-100 rounded-xl"></div>
            <div className="h-4 w-32 bg-stone-200 rounded"></div>
            <div className="h-3 w-24 bg-stone-100 rounded"></div>
          </div>
        ))}
      </div>
    </div>
  );
}
