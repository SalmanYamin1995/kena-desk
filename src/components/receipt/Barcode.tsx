import { code128 } from "@/lib/barcode";

export function Barcode({ value }: { value: string }) {
  const widths = [...code128(value)].map(Number);
  const quiet = 10;
  const total = widths.reduce((a, b) => a + b, quiet * 2);
  let x = quiet;
  return (
    <svg viewBox={`0 0 ${total} 50`} preserveAspectRatio="none" className="h-12 w-full" shapeRendering="crispEdges" role="img" aria-label={`Barcode ${value}`}>
      {widths.map((w, i) => {
        const bar = i % 2 === 0 ? <rect key={i} x={x} width={w} height="50" fill="#000" /> : null;
        x += w;
        return bar;
      })}
    </svg>
  );
}
