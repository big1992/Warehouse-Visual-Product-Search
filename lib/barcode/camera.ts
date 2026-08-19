export async function frameToFile(video: HTMLVideoElement) {
  if (!video.videoWidth || !video.videoHeight) throw new Error("กล้องยังไม่พร้อม กรุณารอสักครู่");
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("อุปกรณ์นี้ไม่สามารถจับภาพจากกล้องได้");
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.9));
  if (!blob) throw new Error("จับภาพจากกล้องไม่สำเร็จ");
  return new File([blob], `camera-${Date.now()}.webp`, { type: "image/webp" });
}
