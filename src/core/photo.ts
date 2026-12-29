/** Fotka pro umělou inteligenci: zmenšená, otočená správně a bez údajů o místě pořízení. Nikam se neukládá. */
export async function shrink(file: Blob, max = 1600): Promise<string> {
  let img: ImageBitmap; try { img = await createImageBitmap(file); } catch { throw new Error('Tenhle obrázek neumím otevřít. Zkuste ho vyfotit přímo v Úkolixu.'); }
  const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height); img.close(); return c.toDataURL('image/jpeg', 0.82);
}
/** Obrázek ze schránky nebo přetažený myší. */
export const imageFrom = (d: DataTransfer | null): File | null => [...(d?.files ?? [])].find((f) => f.type.startsWith('image/')) ?? null;
