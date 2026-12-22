import QRCode from "qrcode";

interface DynamicQrCodeProps {
  value: string;
  fillColor: string;
  borderRadiusPx: number;
  sizePx?: number;
}

/**
 * Renders a real, camera-scannable ISO/IEC 18004 QR Code SVG inside a pure #FFFFFF box
 * with a locked 10px (>=4-module) quiet zone per Cardén v1.1 specification.
 */
export function DynamicQrCode({
  value,
  fillColor,
  borderRadiusPx,
  sizePx = 96,
}: DynamicQrCodeProps) {
  const qr = QRCode.create(value || "https://carden.id", {
    errorCorrectionLevel: "M",
  });
  const count = qr.modules.size;
  const data = qr.modules.data;

  const rects: Array<{ x: number; y: number }> = [];
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (data[r * count + c]) {
        rects.push({ x: c, y: r });
      }
    }
  }

  return (
    <div
      className="p-[10px] shrink-0 shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
      style={{
        backgroundColor: "#FFFFFF",
        borderRadius: `${borderRadiusPx}px`,
      }}
    >
      <svg
        viewBox={`0 0 ${count} ${count}`}
        width={sizePx}
        height={sizePx}
        shapeRendering="crispEdges"
        role="img"
        aria-label={`QR Code for ${value}`}
        className="block"
      >
        <rect x="0" y="0" width={count} height={count} fill="#FFFFFF" />
        {rects.map((pt) => (
          <rect
            key={`${pt.x}-${pt.y}`}
            x={pt.x}
            y={pt.y}
            width="1"
            height="1"
            fill={fillColor}
          />
        ))}
      </svg>
    </div>
  );
}
