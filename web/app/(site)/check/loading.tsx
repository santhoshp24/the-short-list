export default function Loading() {
  return (
    <main className="mx-auto flex max-w-6xl animate-pulse flex-col gap-6 px-4 py-8 sm:px-8">
      <div className="h-14 w-72 rounded-2xl bg-soft" />
      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <div className="hidden h-80 rounded-2xl bg-soft lg:block" />
        <div className="h-[60vh] rounded-2xl bg-soft" />
      </div>
    </main>
  );
}
