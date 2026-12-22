import { productName } from "@fletcher/core";

export function App() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-neutral-950 text-neutral-100">
      <h1 className="font-semibold text-4xl">{productName}</h1>
    </main>
  );
}
