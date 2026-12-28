export default function LoadingRestoran() {
  return (
    <div className="p-4 max-w-7xl mx-auto space-y-4 animate-pulse">
      {/* Header skeleton */}
      <div className="flex justify-between items-center pb-2">
        <div className="space-y-2">
          <div className="h-6 w-52 bg-stone-200 rounded"></div>
          <div className="h-3.5 w-72 bg-stone-100 rounded"></div>
        </div>
        <div className="h-8 w-44 bg-stone-200 rounded"></div>
      </div>

      {/* Grid skeleton */}
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Products */}
        <div className="w-full lg:w-[70%] space-y-4">
          <div className="h-10 bg-stone-200 rounded-xl"></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
                <div className="h-44 bg-stone-100"></div>
                <div className="p-4 space-y-2.5">
                  <div className="h-4 w-36 bg-stone-200 rounded"></div>
                  <div className="h-3 w-20 bg-stone-100 rounded"></div>
                  <div className="h-9 bg-stone-200 rounded-xl mt-3"></div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Cart sidebar */}
        <div className="w-full lg:w-[30%] bg-white rounded-2xl border border-stone-200 p-5 h-72 space-y-3">
          <div className="h-4 w-32 bg-stone-200 rounded"></div>
          <div className="h-20 bg-stone-100 rounded-xl"></div>
          <div className="h-10 bg-stone-200 rounded-xl mt-4"></div>
        </div>
      </div>
    </div>
  );
}
