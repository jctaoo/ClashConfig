import { toast } from "sonner";

// Subscription URLs use byte mode. Version 40 at correction level L holds 2,953 bytes.
const maxQrCodeBytes = 2953;

export const subscriptionQrCodeOptions = {
  size: 512,
  level: "L",
  marginSize: 4,
  style: { width: "100%", height: "100%" },
  "aria-label": "订阅链接二维码",
} as const;

export function canEncodeSubscriptionQrCode(url: string) {
  return url.length > 0 && url.length <= maxQrCodeBytes && new TextEncoder().encode(url).length <= maxQrCodeBytes;
}

function encodeQrCodePng(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error("二维码 PNG 编码失败"));
      }
    }, "image/png");
  });
}

export async function downloadSubscriptionQrCode(canvas: HTMLCanvasElement | null) {
  if (!canvas) {
    toast.error("无法获取二维码");
    return;
  }

  try {
    const png = await encodeQrCodePng(canvas);
    const url = URL.createObjectURL(png);
    const link = document.createElement("a");
    link.href = url;
    link.download = "clash-subscription-qrcode.png";

    try {
      link.click();
    } finally {
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
    }

    toast.success("二维码已下载");
  } catch {
    toast.error("下载失败");
  }
}

export async function copySubscriptionQrCode(canvas: HTMLCanvasElement | null) {
  if (!canvas) {
    toast.error("无法获取二维码");
    return;
  }

  if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
    toast.error("浏览器不支持复制图片，请下载二维码");
    return;
  }

  try {
    // Start the clipboard write in the click handler while the PNG is being encoded.
    await navigator.clipboard.write([new ClipboardItem({ "image/png": encodeQrCodePng(canvas) })]);
    toast.success("已复制二维码图片");
  } catch {
    toast.error("复制二维码失败，请下载二维码");
  }
}
