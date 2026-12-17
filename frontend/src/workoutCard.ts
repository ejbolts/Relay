// The drawing is shared with the app (see workoutCardDrawing.ts); this adds the web's logo, PNG
// export and download.
export {
  cardioWorkoutForSharing,
  defaultWorkoutCardStats,
  workoutCardStats,
  workoutCardSvg,
  type CardStat,
  type WorkoutCardLayout,
  type WorkoutCardStat,
  type WorkoutCardStyle,
} from './workoutCardDrawing';

// The installed app already has this logo. Keep the exported SVG self-contained without
// shipping the same PNG a second time as base64 in the share dialog's JavaScript.
export async function workoutCardLogo(): Promise<string> {
  const response = await fetch('/relay-logo.png');
  if (!response.ok) throw new Error('Could not load the card logo.');
  const blob = await response.blob();
  if (blob.type !== 'image/png') throw new Error('Could not load the card logo.');
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the card logo.'));
    reader.readAsDataURL(blob);
  });
}

export function workoutCardPreview(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export async function workoutCardPng(svg: string): Promise<Blob> {
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('Could not prepare the card. Try again.'));
    image.src = workoutCardPreview(svg);
  });
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Image export is unavailable in this browser.');
  context.drawImage(image, 0, 0);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error('Could not export the image. Try again.')),
      'image/png',
    ),
  );
}

export function downloadWorkoutCard(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  // Give the browser time to start the download before releasing the URL.
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
