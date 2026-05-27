import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="flex-1 flex flex-col items-center justify-center px-6 py-24">
      <div className="max-w-3xl text-center space-y-8">
        <h1 className="text-5xl md:text-7xl font-bold tracking-tight">
          Landing pages, built by AI.
        </h1>
        <p className="text-xl text-muted-foreground leading-relaxed">
          Describe what you want. Get a beautiful, production-ready landing page in
          seconds. Edit by chat or code. Export or host — your choice.
        </p>
        <div className="flex gap-3 justify-center pt-4">
          <Button render={<Link href="/login" />} size="lg">
            Get started
          </Button>
          <Button render={<Link href="https://github.com/anthropics/claude-code" />} size="lg" variant="outline">
            Learn more
          </Button>
        </div>
      </div>
    </main>
  );
}
