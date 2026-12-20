/**
 * Browser-generated 1080x1080 safe awareness share card (no external libraries).
 *
 * PRIVACY GUARANTEE:
 * Only draws the category phrase, broad public locality, tagged authority handles,
 * and the independent Nigrani AI attribution. Never draws the resident's photo,
 * name, contact details, landmark, exact coordinates, or report reference.
 */

import { formatIncidentCategory } from '../../types/analysis';

export const SHARE_CARD_SIZE = 1080;
export const SHARE_CARD_FILENAME = 'nigrani-awareness-card.png';
export const SHARE_CARD_ATTRIBUTION = 'via Nigrani AI — independent citizen tool';

export interface ShareCardInput {
  categoryPhrase: string;
  publicLocality: string;
  handles: string[];
}

export function extractCategoryPhrase(
  draftText: string,
  reviewedCategory?: string | null
): string {
  if (reviewedCategory && reviewedCategory.trim()) {
    const label = formatIncidentCategory(reviewedCategory.trim());
    return label.toLowerCase().includes('reported')
      ? label
      : `${label} reported`;
  }

  const match = draftText.match(/^([^\n.]+?)\s+reported\s+in\b/i);
  if (match && match[1].trim()) {
    return `${match[1].trim()} reported`;
  }

  return 'Environmental incident reported';
}

export function formatHandlesList(handles: Array<string | null | undefined>): string[] {
  return handles
    .map((raw) => (raw || '').trim().replace(/^@+/, ''))
    .filter((handle) => handle.length > 0)
    .map((handle) => `@${handle}`);
}

export function buildShareCardLines(input: ShareCardInput): string[] {
  const safeHandles = formatHandlesList(input.handles);
  const lines = [
    'CITIZEN INCIDENT REPORT',
    input.categoryPhrase.trim() || 'Environmental incident reported',
    input.publicLocality.trim() || 'the reported area',
  ];
  if (safeHandles.length > 0) {
    lines.push(safeHandles.join('  '));
  }
  lines.push(SHARE_CARD_ATTRIBUTION);
  return lines;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const result: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      result.push(current);
      if (result.length >= maxLines - 1) {
        current = words.slice(i).join(' ');
        break;
      }
      current = words[i];
    }
  }
  result.push(current);
  return result.slice(0, maxLines);
}

export function drawShareCard(
  canvas: HTMLCanvasElement,
  input: ShareCardInput
): boolean {
  canvas.width = SHARE_CARD_SIZE;
  canvas.height = SHARE_CARD_SIZE;

  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  const padding = 96;
  const maxWidth = SHARE_CARD_SIZE - padding * 2;
  const lines = buildShareCardLines(input);
  const eyebrow = lines[0];
  const categoryLine = lines[1];
  const localityLine = lines[2];
  const handlesLine = lines.length === 5 ? lines[3] : null;
  const footerLine = lines[lines.length - 1];

  // Clean white civic alert background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, SHARE_CARD_SIZE, SHARE_CARD_SIZE);

  // Subtle inner card surface with crisp border rule
  ctx.fillStyle = '#E2E5EA';
  ctx.fillRect(45, 45, SHARE_CARD_SIZE - 90, SHARE_CARD_SIZE - 90);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(48, 48, SHARE_CARD_SIZE - 96, SHARE_CARD_SIZE - 96);

  // Top signal-red accent bar
  ctx.fillStyle = '#D62839';
  ctx.fillRect(48, 48, SHARE_CARD_SIZE - 96, 20);

  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  // Eyebrow
  ctx.fillStyle = '#59616E';
  ctx.font = '600 26px "Inter Variable", system-ui, sans-serif';
  ctx.fillText(eyebrow, padding, 134);

  // Category headline
  ctx.fillStyle = '#111418';
  ctx.font = '700 68px "Archivo Variable", "Inter Variable", system-ui, sans-serif';
  const categoryLines = wrapText(ctx, categoryLine, maxWidth, 3);
  let y = 212;
  categoryLines.forEach((line) => {
    ctx.fillText(line, padding, y);
    y += 86;
  });

  // Broad locality
  y = Math.max(y + 44, 500);
  ctx.fillStyle = '#59616E';
  ctx.font = '600 24px "Inter Variable", system-ui, sans-serif';
  ctx.fillText('REPORTED AREA', padding, y);
  y += 42;

  ctx.fillStyle = '#2A2F38';
  ctx.font = '600 44px "Inter Variable", system-ui, sans-serif';
  const localityLines = wrapText(ctx, localityLine, maxWidth, 2);
  localityLines.forEach((line) => {
    ctx.fillText(line, padding, y);
    y += 58;
  });

  // Tagged handles (when present)
  if (handlesLine) {
    y = Math.max(y + 46, 700);
    ctx.fillStyle = '#B01E2E';
    ctx.font = '600 34px ui-monospace, SFMono-Regular, Menlo, monospace';
    const handleLines = wrapText(ctx, handlesLine, maxWidth, 2);
    handleLines.forEach((line) => {
      ctx.fillText(line, padding, y);
      y += 48;
    });
  }

  // Divider rule
  ctx.fillStyle = '#E2E5EA';
  ctx.fillRect(padding, 892, maxWidth, 2);

  // Footer attribution
  ctx.fillStyle = '#59616E';
  ctx.font = '500 28px "Inter Variable", system-ui, sans-serif';
  ctx.fillText(footerLine, padding, 926);

  return true;
}

export async function generateShareCardBlob(
  input: ShareCardInput
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  const drawn = drawShareCard(canvas, input);
  if (!drawn) {
    throw new Error('Could not draw the share card image in this browser.');
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('Could not generate the PNG share card image.'));
      }
    }, 'image/png');
  });
}

export async function generateShareCardFile(
  input: ShareCardInput
): Promise<File> {
  const blob = await generateShareCardBlob(input);
  return new File([blob], SHARE_CARD_FILENAME, { type: 'image/png' });
}
