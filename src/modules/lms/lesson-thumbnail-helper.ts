/**
 * Zero-migration helper to store and read cinematic Netflix-style lesson thumbnails
 * inside `course_lessons.body_text` using an invisible metadata header comment.
 */

const THUMB_REGEX = /<!--\s*HOTM_THUMB:([^>\s]+)\s*-->/i;

export function extractLessonThumbnail(bodyText?: string | null): string | null {
  if (!bodyText) return null;
  const match = bodyText.match(THUMB_REGEX);
  const url = match?.[1]?.trim();
  if (!url) return null;
  if (url.startsWith('https://') || url.startsWith('http://') || url.startsWith('data:image/')) {
    return url;
  }
  return null;
}

export function stripLessonThumbnailMeta(bodyText?: string | null): string {
  if (!bodyText) return '';
  return bodyText.replace(THUMB_REGEX, '').replace(/^\s*\n/, '');
}

export function injectLessonThumbnail(bodyText: string | null | undefined, imageUrl: string): string {
  const cleanBody = stripLessonThumbnailMeta(bodyText);
  const cleanUrl = imageUrl.trim();
  if (!cleanUrl) return cleanBody;
  return `<!-- HOTM_THUMB:${cleanUrl} -->\n${cleanBody}`.trim();
}
