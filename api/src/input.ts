import { BadRequestException } from '@nestjs/common';
export function body(value: unknown, keys: string[]): Record<string,unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(k=>!keys.includes(k))) throw new BadRequestException('Invalid request fields');
  return value as Record<string,unknown>;
}
export function text(value: unknown, min: number, max: number): string {
  if (typeof value!=='string' || value.trim().length<min || value.trim().length>max || /[\u0000-\u001f\u007f]/.test(value)) throw new BadRequestException('Invalid text');
  return value.trim();
}
export function uuid(value: unknown): string {
  if (typeof value!=='string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) throw new BadRequestException('Invalid ID');
  return value.toLowerCase();
}
